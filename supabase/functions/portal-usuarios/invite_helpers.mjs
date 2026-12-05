/** Spanish error when Auth admin listUsers fails (fail closed before invite). */
export const AUTH_EMAIL_LOOKUP_ERROR =
  'No pudimos verificar si ese correo ya tiene cuenta. Intenta de nuevo en un momento.';

/**
 * @param {(opts: { page: number; perPage: number }) => Promise<{ data?: { users?: { id: string; email?: string | null }[] }; error?: { message: string } | null }>} listUsers
 * @param {string} email
 */
export async function findAuthUserIdByEmail(listUsers, email) {
  const target = email.trim().toLowerCase();
  let page = 1;
  const perPage = 200;
  for (;;) {
    const { data, error } = await listUsers({ page, perPage });
    if (error) {
      return { ok: false, errorMessage: AUTH_EMAIL_LOOKUP_ERROR };
    }
    const users = data?.users ?? [];
    if (!users.length) {
      return { ok: true, userId: null };
    }
    const hit = users.find((u) => u.email?.trim().toLowerCase() === target);
    if (hit) return { ok: true, userId: hit.id };
    if (users.length < perPage) return { ok: true, userId: null };
    page += 1;
  }
}

/** @param {string | null} existingUserId */
export function userCreatedByThisInvite(existingUserId) {
  return existingUserId == null;
}

/**
 * @param {{ ok: boolean; errorMessage?: string; userId?: string | null }} lookup
 */
export function inviteAbortIfLookupFailed(lookup) {
  if (!lookup.ok) {
    return { abort: true, status: 500, error: lookup.errorMessage };
  }
  return { abort: false, userId: lookup.userId ?? null };
}

export const SOCIO_ROLE_PRECHECK_ERROR =
  'No pudimos verificar los roles del usuario antes de invitar. Intenta de nuevo en un momento.';
export const SOCIO_ROLE_PRECHECK_CODE = 'invite_socio_role_lookup_failed';

/**
 * @param {{ data?: { rol?: string } | null; error?: { message?: string } | null }} query
 */
export function socioRolePrecheckFromQuery(query) {
  if (query.error) {
    return {
      ok: false,
      status: 500,
      body: { error: SOCIO_ROLE_PRECHECK_ERROR, code: SOCIO_ROLE_PRECHECK_CODE },
    };
  }
  const socioRoleExistedBefore = !!query.data;
  return {
    ok: true,
    socioRoleExistedBefore,
    socioRoleAddedByThisInvite: !socioRoleExistedBefore,
  };
}

/**
 * @param {{ userCreatedByInvite: boolean; socioRoleAddedByThisInvite: boolean }} flags
 */
export function inviteRoleRollbackPlan({ userCreatedByInvite, socioRoleAddedByThisInvite }) {
  return {
    removeAllRoles: userCreatedByInvite,
    removeSocioRoleOnly: !userCreatedByInvite && socioRoleAddedByThisInvite,
  };
}

/**
 * @param {{ from: (t: string) => { delete: () => { eq: (c: string, v: string) => { eq?: (c2: string, v2: string) => Promise<unknown> } & Promise<unknown> } } }} admin
 * @param {string} invitedId
 * @param {{ removeAllRoles: boolean; removeSocioRoleOnly: boolean }} plan
 */
export async function executeInviteRoleRollback(admin, invitedId, plan) {
  if (plan.removeAllRoles) {
    await admin.from('usuario_roles').delete().eq('user_id', invitedId);
    return;
  }
  if (plan.removeSocioRoleOnly) {
    await admin.from('usuario_roles').delete().eq('user_id', invitedId).eq('rol', 'socio');
  }
}