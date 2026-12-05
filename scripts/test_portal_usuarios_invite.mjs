import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AUTH_EMAIL_LOOKUP_ERROR,
  executeInviteRoleRollback,
  findAuthUserIdByEmail,
  inviteAbortIfLookupFailed,
  inviteRoleRollbackPlan,
  userCreatedByThisInvite,
} from '../supabase/functions/portal-usuarios/invite_helpers.mjs';

test('findAuthUserIdByEmail: error en listUsers falla cerrado', async () => {
  const lookup = await findAuthUserIdByEmail(async () => ({
    data: null,
    error: { message: 'upstream' },
  }), 'socio@example.test');
  assert.equal(lookup.ok, false);
  assert.equal(lookup.errorMessage, AUTH_EMAIL_LOOKUP_ERROR);
  const gate = inviteAbortIfLookupFailed(lookup);
  assert.equal(gate.abort, true);
  assert.equal(gate.status, 500);
  assert.equal(gate.error, AUTH_EMAIL_LOOKUP_ERROR);
});

test('findAuthUserIdByEmail: correo existente antes de invitar', async () => {
  const lookup = await findAuthUserIdByEmail(async () => ({
    data: {
      users: [
        { id: 'u-existing', email: 'Socio@Example.Test' },
      ],
    },
    error: null,
  }), 'socio@example.test');
  assert.deepEqual(lookup, { ok: true, userId: 'u-existing' });
  const gate = inviteAbortIfLookupFailed(lookup);
  assert.deepEqual(gate, { abort: false, userId: 'u-existing' });
  assert.equal(userCreatedByThisInvite(gate.userId), false);
});

test('findAuthUserIdByEmail: sin cuenta previa', async () => {
  const lookup = await findAuthUserIdByEmail(async () => ({
    data: { users: [] },
    error: null,
  }), 'nuevo@example.test');
  assert.deepEqual(lookup, { ok: true, userId: null });
  assert.equal(userCreatedByThisInvite(null), true);
});

test('rollback de roles: solo fila socio si el usuario ya existía', async () => {
  const planExisting = inviteRoleRollbackPlan({
    userCreatedByInvite: false,
    socioRoleAddedByThisInvite: true,
  });
  assert.deepEqual(planExisting, { removeAllRoles: false, removeSocioRoleOnly: true });

  const deletes = [];
  const admin = {
    from() {
      return {
        delete() {
          return {
            eq(col, val) {
              const chain = { col, val, second: null };
              const self = {
                eq(col2, val2) {
                  chain.second = { col: col2, val: val2 };
                  deletes.push(chain);
                  return Promise.resolve({});
                },
                then(resolve) {
                  deletes.push(chain);
                  resolve({});
                },
              };
              return self;
            },
          };
        },
      };
    },
  };

  await executeInviteRoleRollback(admin, 'user-1', planExisting);
  assert.equal(deletes.length, 1);
  assert.equal(deletes[0].col, 'user_id');
  assert.equal(deletes[0].val, 'user-1');
  assert.deepEqual(deletes[0].second, { col: 'rol', val: 'socio' });

  const planKeepSocio = inviteRoleRollbackPlan({
    userCreatedByInvite: false,
    socioRoleAddedByThisInvite: false,
  });
  deletes.length = 0;
  await executeInviteRoleRollback(admin, 'user-1', planKeepSocio);
  assert.equal(deletes.length, 0);

  const planNewUser = inviteRoleRollbackPlan({
    userCreatedByInvite: true,
    socioRoleAddedByThisInvite: true,
  });
  assert.equal(planNewUser.removeAllRoles, true);
  deletes.length = 0;
  await executeInviteRoleRollback(admin, 'user-1', planNewUser);
  assert.equal(deletes.length, 1);
  assert.equal(deletes[0].col, 'user_id');
  assert.equal(deletes[0].second, null);
});