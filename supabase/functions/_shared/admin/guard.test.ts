import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import {
  decodeJwtPayload,
  requireAdminRequest,
  type AdminGuardDeps,
  type VerifiedActor,
} from './guard.ts';
import { AdminHttpError } from './http.ts';
import { getAdminClaimRole, isRoleAtLeast } from './rbac.ts';

function makeToken(payload: Record<string, unknown>): string {
  const encode = (value: unknown) =>
    btoa(JSON.stringify(value))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.firma`;
}

function requestWithToken(token?: string): Request {
  const headers = new Headers();
  if (token !== undefined) headers.set('Authorization', `Bearer ${token}`);
  return new Request('https://example.test/functions/v1/admin-dashboard', {
    method: 'GET',
    headers,
  });
}

function actor(overrides: Partial<VerifiedActor> = {}): VerifiedActor {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'admin@ensenas.test',
    appMetadata: { admin_role: 'SUPER_ADMIN' },
    aal: 'aal2',
    ...overrides,
  };
}

function deps(
  overrides: Partial<AdminGuardDeps> = {},
): AdminGuardDeps {
  return {
    verifyToken: async () => actor(),
    findAdmin: async () => ({ rol: 'SUPER_ADMIN', activo: true }),
    ...overrides,
  };
}

async function expectHttpError(
  promise: Promise<unknown>,
  status: number,
  code: string,
): Promise<void> {
  const error = await assertRejects(
    () => promise,
    AdminHttpError,
  );
  assertEquals(error.status, status);
  assertEquals(error.code, code);
}

Deno.test('rbac: jerarquía de roles y claim en app_metadata', () => {
  assertEquals(isRoleAtLeast('SUPER_ADMIN', 'EDITOR'), true);
  assertEquals(isRoleAtLeast('MODERADOR', 'EDITOR'), false);
  assertEquals(getAdminClaimRole({ admin_role: 'EDITOR' }), 'EDITOR');
  assertEquals(getAdminClaimRole({ admin_role: 'OTRO' }), null);
  assertEquals(getAdminClaimRole(null), null);
  assertEquals(getAdminClaimRole({ rol: 'SUPER_ADMIN' }), null);
});

Deno.test('jwt: decodeJwtPayload extrae aal del payload', () => {
  const token = makeToken({ aal: 'aal2', sub: 'x' });
  const payload = decodeJwtPayload(token);
  assertEquals(payload?.aal, 'aal2');
  assertEquals(decodeJwtPayload('no-es-jwt'), null);
});

Deno.test('guard: rechaza sin token (401)', async () => {
  await expectHttpError(
    requireAdminRequest(requestWithToken(), { minRole: 'MODERADOR' }, deps()),
    401,
    'AUTH_TOKEN_MISSING',
  );
});

Deno.test('guard: rechaza token inválido (401)', async () => {
  await expectHttpError(
    requireAdminRequest(
      requestWithToken('token-invalido'),
      { minRole: 'MODERADOR' },
      deps({ verifyToken: async () => null }),
    ),
    401,
    'AUTH_TOKEN_INVALID',
  );
});

Deno.test('guard: exige MFA aal2 (403)', async () => {
  await expectHttpError(
    requireAdminRequest(
      requestWithToken(makeToken({ aal: 'aal1' })),
      { minRole: 'MODERADOR' },
      deps({ verifyToken: async () => actor({ aal: 'aal1' }) }),
    ),
    403,
    'MFA_REQUIRED',
  );
});

Deno.test('guard: exige claim admin_role en app_metadata (403)', async () => {
  await expectHttpError(
    requireAdminRequest(
      requestWithToken(makeToken({ aal: 'aal2' })),
      { minRole: 'MODERADOR' },
      deps({ verifyToken: async () => actor({ appMetadata: {} }) }),
    ),
    403,
    'ADMIN_CLAIM_REQUIRED',
  );
});

Deno.test('guard: admin desactivado es rechazado aunque el claim siga (403)', async () => {
  await expectHttpError(
    requireAdminRequest(
      requestWithToken(makeToken({ aal: 'aal2' })),
      { minRole: 'MODERADOR' },
      deps({ findAdmin: async () => ({ rol: 'SUPER_ADMIN', activo: false }) }),
    ),
    403,
    'ADMIN_INACTIVE',
  );
});

Deno.test('guard: el rol en vivo de la tabla manda sobre el claim (403)', async () => {
  await expectHttpError(
    requireAdminRequest(
      requestWithToken(makeToken({ aal: 'aal2' })),
      { minRole: 'EDITOR' },
      deps({
        verifyToken: async () => actor({ appMetadata: { admin_role: 'SUPER_ADMIN' } }),
        findAdmin: async () => ({ rol: 'MODERADOR', activo: true }),
      }),
    ),
    403,
    'INSUFFICIENT_ROLE',
  );
});

Deno.test('guard: admin activo con MFA y rol suficiente autoriza', async () => {
  const ctx = await requireAdminRequest(
    requestWithToken(makeToken({ aal: 'aal2' })),
    { minRole: 'MODERADOR' },
    deps({
      findAdmin: async () => ({ rol: 'EDITOR', activo: true }),
    }),
  );
  assertEquals(ctx.userId, '11111111-1111-4111-8111-111111111111');
  assertEquals(ctx.rol, 'EDITOR');
  assertEquals(ctx.claimRole, 'SUPER_ADMIN');
});
