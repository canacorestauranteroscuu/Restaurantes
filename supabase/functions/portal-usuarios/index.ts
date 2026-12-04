import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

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
  email: string;
  socio_id: string;
  nombre?: string;
};

type RemoveBody = {
  action: "remove";
  socio_id: string;
  user_id: string;
};

type ActionBody = InviteBody | RemoveBody;

function adminClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) {
    throw new Error("Configuración del servidor incompleta");
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function requirePresidente(
  req: Request,
): Promise<{ userId: string; origin: string | null } | Response> {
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
    .eq("user_id", userData.user.id)
    .eq("rol", "presidente");

  if (rolesError) {
    return json({ error: "No se pudo verificar su rol" }, 500, origin);
  }
  if (!roles?.length) {
    return json({ error: "Solo la Presidencia puede administrar usuarios" }, 403, origin);
  }

  return { userId: userData.user.id, origin };
}

async function handleInvite(body: InviteBody, origin: string | null): Promise<Response> {
  const email = body.email?.trim().toLowerCase();
  const socioId = body.socio_id;
  const nombre = body.nombre?.trim() ?? "";

  if (!email || !socioId) {
    return json({ error: "Faltan el correo o el restaurante" }, 400, origin);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: "El correo no es válido" }, 400, origin);
  }

  const admin = adminClient();

  const { count, error: countError } = await admin
    .from("cuentas_socio")
    .select("id", { count: "exact", head: true })
    .eq("socio_id", socioId);

  if (countError) {
    return json({ error: "No se pudo revisar las cuentas del restaurante" }, 500, origin);
  }
  if ((count ?? 0) >= 2) {
    return json({ error: "Este restaurante ya tiene el máximo de 2 usuarios" }, 409, origin);
  }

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

  const { error: roleError } = await admin.from("usuario_roles").upsert(
    { user_id: invitedId, rol: "socio" },
    { onConflict: "user_id,rol", ignoreDuplicates: true },
  );
  if (roleError) {
    return json({ error: "No se pudo asignar el rol de socio" }, 500, origin);
  }

  const { error: cuentaError } = await admin.from("cuentas_socio").insert({
    socio_id: socioId,
    user_id: invitedId,
  });
  if (cuentaError) {
    if (cuentaError.message.includes("maximo 2 cuentas")) {
      return json({ error: "Este restaurante ya tiene el máximo de 2 usuarios" }, 409, origin);
    }
    return json({ error: "No se pudo vincular el usuario al restaurante" }, 500, origin);
  }

  if (nombre) {
    await admin.from("perfiles_portal").upsert({
      user_id: invitedId,
      nombre,
    });
  }

  return json({ ok: true, user_id: invitedId, email }, 200, origin);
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

  const auth = await requirePresidente(req);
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
    return json({ error: "Acción no reconocida" }, 400, auth.origin);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Error interno";
    return json({ error: msg }, 500, auth.origin);
  }
});