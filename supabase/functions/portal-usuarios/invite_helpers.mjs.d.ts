export const AUTH_EMAIL_LOOKUP_ERROR: string;

export type AuthEmailLookup =
  | { ok: true; userId: string | null }
  | { ok: false; errorMessage: string };

export function findAuthUserIdByEmail(
  listUsers: (opts: { page: number; perPage: number }) => Promise<{
    data?: { users?: { id: string; email?: string | null }[] };
    error?: { message: string } | null;
  }>,
  email: string,
): Promise<AuthEmailLookup>;

export function userCreatedByThisInvite(existingUserId: string | null): boolean;

export function inviteAbortIfLookupFailed(
  lookup: AuthEmailLookup,
):
  | { abort: true; status: 500; error: string }
  | { abort: false; userId: string | null };

export function inviteRoleRollbackPlan(flags: {
  userCreatedByInvite: boolean;
  socioRoleAddedByThisInvite: boolean;
}): { removeAllRoles: boolean; removeSocioRoleOnly: boolean };

export function executeInviteRoleRollback(
  admin: import("@supabase/supabase-js").SupabaseClient,
  invitedId: string,
  plan: { removeAllRoles: boolean; removeSocioRoleOnly: boolean },
): Promise<void>;