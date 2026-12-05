import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";
import {
  executeInviteRoleRollback,
  findAuthUserIdByEmail as findAuthUserIdByEmailImpl,
  inviteAbortIfLookupFailed,
  inviteRoleRollbackPlan,
  socioRolePrecheckFromQuery,
  userCreatedByThisInvite,
} from "./invite_helpers.mjs";

const ALLOWED_ORIGINS = new Set([
  "https://sercanaco.com",
  "https://www.sercanaco.com",
]);

const corsHeaders = (origin: string | null): Record<string, string> => {
  const allow = origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://sercanaco.com";
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
};

const json = (
  body: unknown,
  status: number,
  origin: string | null,
): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });

type InviteBody = {
  action: "invite";
  contacto_id: string;
};

function parseMexicanMobile(raw: string): { ok: true; e164: string } | { ok: false; error: string } {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (d.startsWith("52") && d.length === 12) d = d.slice(2);
  if (d.length !== 10) {
    return { ok: false, error: "El celular debe tener 10 dígitos (sin clave de país)." };
  }
  if (!/^[1-9]\d{9}$/.test(d)) {
    return { ok: false, error: "Escribe un celular válido de 10 dígitos." };
  }
  return { ok: true, e164: `+52${d}` };
}

type RemoveBody = {
  action: "remove";
  socio_id: string;
  user_id: string;
};

type ChangeRoleBody = {
  action: "change_role";
  user_id: string;
  tier: "socio" | "mesa_directiva";
};

type ActionBody = InviteBody | RemoveBody | ChangeRoleBody;

const MESA_DIRECTIVA_ROLES = new Set(["presidente", "tesorero", "mesa_directiva"]);

function adminClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) {
    throw new Error("Configuración del servidor incompleta");
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function deleteAuthUser(admin: SupabaseClient, userId: string): Promise<void> {
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) {
    console.error("invite_cleanup_delete_user_failed", userId, error.message);
  }
}

async function lookupAuthUserIdByEmail(
  admin: SupabaseClient,
  email: string,
) {
  return findAuthUserIdByEmailImpl(
    (opts) => admin.auth.admin.listUsers(opts),
    email,
  );
}

type MesaAuth = {
  userId: string;
  origin: string | null;
  userClient: SupabaseClient;
  roles: string[];
};

async function requireMesaDirectiva(
  req: Request,
): Promise<MesaAuth | Response> {
  const origin = req.headers.get("Origin");
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return json({ error: "Falta la autorización" }, 401, origin);
  }

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !anonKey) {
    return json({ error: "Configuración del servidor incompleta" }, 500, origin);
  }

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return json({ error: "Sesión no válida o vencida" }, 401, origin);
  }

  const { data: roles, error: rolesError } = await userClient
    .from("usuario_roles")
    .select("rol")
    .eq("user_id", userData.user.id);

  if (rolesError) {
    return json({ error: "No se pudo verificar tu rol" }, 500, origin);
  }
  const roleList = (roles ?? []).map((r) => r.rol);
  const esMesa = roleList.some((r) => MESA_DIRECTIVA_ROLES.has(r));
  if (!esMesa) {
    return json({ error: "Solo la mesa directiva puede administrar usuarios y roles" }, 403, origin);
  }

  return { userId: userData.user.id, origin, userClient, roles: roleList };
}

async function handleChangeRole(
  body: ChangeRoleBody,
  actorId: string,
  origin: string | null,
  userClient: SupabaseClient,
): Promise<Response> {
  const userId = body.user_id?.trim();
  const tier = body.tier;
  if (!userId || (tier !== "socio" && tier !== "mesa_directiva")) {
    return json({ error: "Faltan el usuario o el rol destino" }, 400, origin);
  }
  if (userId === actorId) {
    return json({ error: "No puedes cambiar tu propio rol" }, 400, origin);
  }

  const admin = adminClient();
  const { data: targetRoles, error: targetError } = await admin
    .from("usuario_roles")
    .select("rol")
    .eq("user_id", userId);
  if (targetError) {
    return json({ error: "No se pudo leer el rol del usuario" }, 500, origin);
  }
  if ((targetRoles ?? []).some((r) => r.rol === "presidente")) {
    return json({ error: "El rol de Presidencia no se cambia desde el portal" }, 403, origin);
  }

  const { error: rpcError } = await userClient.rpc("cambiar_rol_portal_usuario", {
    p_user_id: userId,
    p_tier: tier,
  });
  if (rpcError) {
    const msg = rpcError.message.includes("solo presidencia")
      ? "Solo la presidencia puede cambiar roles del portal"
      : rpcError.message.includes("al menos un presidente")
        ? "Debe quedar al menos una persona con rol de Presidencia"
        : rpcError.message.includes("su propio rol")
          ? "No puedes cambiar tu propio rol"
          : rpcError.message.includes("vinculado")
            ? "El usuario debe estar vinculado a un contacto de socio"
          : "No se pudo actualizar el rol";
    return json({ error: msg }, 400, origin);
  }

  return json({ ok: true, user_id: userId, tier }, 200, origin);
}

async function handleInvite(body: InviteBody, origin: string | null): Promise<Response> {
  const contactoId = body.contacto_id?.trim();
  if (!contactoId) {
    return json({ error: "Falta el contacto del roster" }, 400, origin);
  }

  const admin = adminClient();

  const { data: contacto, error: contactoError } = await admin
    .from("socio_contactos")
    .select("id, socio_id, nombre, email, telefono, auth_user_id")
    .eq("id", contactoId)
    .maybeSingle();

  if (contactoError) {
    return json({ error: "No se pudo leer el contacto" }, 500, origin);
  }
  if (!contacto) {
    return json({ error: "No se encontró ese contacto en el roster" }, 404, origin);
  }
  if (contacto.auth_user_id) {
    return json({ error: "Este contacto ya tiene usuario vinculado" }, 409, origin);
  }

  const email = String(contacto.email ?? "").trim().toLowerCase();
  const nombre = String(contacto.nombre ?? "").trim();
  const telefonoStored = String(contacto.telefono ?? "").trim();
  const socioId = contacto.socio_id;

  if (!email || !nombre) {
    return json({ error: "El contacto debe tener nombre y correo en el roster" }, 400, origin);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: "El correo del roster no es válido" }, 400, origin);
  }
  if (!telefonoStored) {
    return json({ error: "Agrega el teléfono en el roster antes de invitar" }, 400, origin);
  }
  const phone = parseMexicanMobile(telefonoStored);
  if (!phone.ok) {
    return json({ error: "El teléfono del roster no es un celular válido de México" }, 400, origin);
  }

  const authLookup = await lookupAuthUserIdByEmail(admin, email);
  const lookupGate = inviteAbortIfLookupFailed(authLookup);
  if (lookupGate.abort) {
    return json({ error: lookupGate.error }, lookupGate.status, origin);
  }
  const authUserIdBeforeInvite = lookupGate.userId;

  const { error: reservaError } = await admin.rpc("reservar_slot_cuenta_socio", { p_socio_id: socioId });
  if (reservaError) {
    const msg = reservaError.message.includes("maximo 2")
      ? "Este restaurante ya tiene el máximo de 2 usuarios"
      : "No se pudo reservar el lugar para el usuario";
    return json({ error: msg }, 409, origin);
  }

  // Dos invitaciones simultáneas al mismo correo nuevo pueden pasar la búsqueda antes de crear la cuenta;
  // inviteUserByEmail puede fallar en la segunda o reutilizar el usuario recién creado (TOCTOU).
  const { data: inviteData, error: inviteError } = await admin.auth.admin.inviteUserByEmail(
    email,
    { redirectTo: "https://sercanaco.com/portal/" },
  );

  if (inviteError || !inviteData.user) {
    const msg = inviteError?.message?.includes("already")
      ? "Ese correo ya tiene cuenta; asigne el usuario desde la Presidencia"
      : "No se pudo enviar la invitación";
    return json({ error: msg }, 400, origin);
  }

  const invitedId = inviteData.user.id;
  const userCreatedByInvite = userCreatedByThisInvite(authUserIdBeforeInvite);

  const rollbackInviteRoles = async (socioRoleAddedByThisInvite: boolean) => {
    const plan = inviteRoleRollbackPlan({
      userCreatedByInvite,
      socioRoleAddedByThisInvite,
    });
    await executeInviteRoleRollback(admin, invitedId, plan);
  };

  const rollbackInviteUser = async () => {
    if (!userCreatedByInvite) return;
    await deleteAuthUser(admin, invitedId);
  };

  const { data: existingSocioRole, error: existingSocioRoleError } = await admin
    .from("usuario_roles")
    .select("rol")
    .eq("user_id", invitedId)
    .eq("rol", "socio")
    .maybeSingle();
  const socioPrecheck = socioRolePrecheckFromQuery({
    data: existingSocioRole,
    error: existingSocioRoleError,
  });
  if (!socioPrecheck.ok) {
    await rollbackInviteUser();
    console.error("invite_socio_role_lookup_failed", invitedId, existingSocioRoleError?.message);
    return json(socioPrecheck.body, socioPrecheck.status, origin);
  }
  const { socioRoleAddedByThisInvite } = socioPrecheck;

  const { error: roleError } = await admin.from("usuario_roles").upsert(
    { user_id: invitedId, rol: "socio" },
    { onConflict: "user_id,rol", ignoreDuplicates: true },
  );
  if (roleError) {
    await rollbackInviteUser();
    console.error("invite_role_failed", invitedId, roleError.message);
    return json({ error: "No se pudo asignar el rol de socio" }, 500, origin);
  }

  const { error: cuentaError } = await admin.from("cuentas_socio").insert({
    socio_id: socioId,
    user_id: invitedId,
  });
  if (cuentaError) {
    await rollbackInviteRoles(socioRoleAddedByThisInvite);
    await rollbackInviteUser();
    if (cuentaError.message.includes("maximo 2 cuentas")) {
      return json({ error: "Este restaurante ya tiene el máximo de 2 usuarios" }, 409, origin);
    }
    console.error("invite_cuenta_failed", invitedId, cuentaError.message);
    return json({ error: "No se pudo vincular el usuario al restaurante" }, 500, origin);
  }

  const { error: contactoLinkError } = await admin
    .from("socio_contactos")
    .update({
      auth_user_id: invitedId,
      invited_at: new Date().toISOString(),
      telefono: phone.e164,
      nombre,
    })
    .eq("id", contactoId);
  if (contactoLinkError) {
    await admin.from("cuentas_socio").delete().eq("socio_id", socioId).eq("user_id", invitedId);
    await rollbackInviteRoles(socioRoleAddedByThisInvite);
    await rollbackInviteUser();
    console.error("invite_contacto_link_failed", invitedId, contactoLinkError.message);
    return json({ error: "No se pudo vincular el contacto del roster" }, 500, origin);
  }

  return json({ ok: true, user_id: invitedId, email, contacto_id: contactoId }, 200, origin);
}

async function handleRemove(body: RemoveBody, origin: string | null): Promise<Response> {
  const socioId = body.socio_id;
  const userId = body.user_id;
  if (!socioId || !userId) {
    return json({ error: "Faltan el restaurante o el usuario" }, 400, origin);
  }

  const admin = adminClient();
  const { data: deleted, error } = await admin
    .from("cuentas_socio")
    .delete()
    .eq("socio_id", socioId)
    .eq("user_id", userId)
    .select("id");

  if (error) {
    return json({ error: "No se pudo quitar el usuario del restaurante" }, 500, origin);
  }
  if (!deleted?.length) {
    return json({ error: "Ese usuario no está vinculado a este restaurante" }, 404, origin);
  }

  const { error: unlinkError } = await admin
    .from("socio_contactos")
    .update({ auth_user_id: null, invited_at: null })
    .eq("socio_id", socioId)
    .eq("auth_user_id", userId);
  if (unlinkError) {
    return json({ error: "Usuario quitado pero no se pudo actualizar el roster" }, 500, origin);
  }

  return json({ ok: true }, 200, origin);
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  if (req.method !== "POST") {
    return json({ error: "Método no permitido" }, 405, origin);
  }

  const auth = await requireMesaDirectiva(req);
  if (auth instanceof Response) {
    return auth;
  }

  let body: ActionBody;
  try {
    body = await req.json() as ActionBody;
  } catch {
    return json({ error: "Cuerpo de la petición inválido" }, 400, auth.origin);
  }

  try {
    if (body.action === "invite") {
      return await handleInvite(body, auth.origin);
    }
    if (body.action === "remove") {
      return await handleRemove(body, auth.origin);
    }
    if (body.action === "change_role") {
      if (!auth.roles.includes("presidente")) {
        return json({ error: "Solo la presidencia puede cambiar roles del portal" }, 403, auth.origin);
      }
      return await handleChangeRole(body, auth.userId, auth.origin, auth.userClient);
    }
    return json({ error: "Acción no reconocida" }, 400, auth.origin);
  } catch (e) {
    console.error("portal_usuarios_unhandled", e);
    return json({ error: "No se pudo completar la acción" }, 500, auth.origin);
  }
});