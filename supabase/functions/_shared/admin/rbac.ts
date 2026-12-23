/**
 * RBAC administrativo del panel web EnSeñas.
 * Este módulo es puro (sin dependencias de Deno/Supabase) para poder testearlo
 * de forma aislada. La autorización definitiva se valida en servidor en cada
 * Edge Function; el cliente solo usa estos helpers para UX.
 */

export const ADMIN_ROLES = ['SUPER_ADMIN', 'EDITOR', 'MODERADOR'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

/** Jerarquía de privilegio mínimo: MODERADOR < EDITOR < SUPER_ADMIN. */
export const ADMIN_ROLE_LEVEL: Readonly<Record<AdminRole, number>> = {
  MODERADOR: 1,
  EDITOR: 2,
  SUPER_ADMIN: 3,
};

/** Clave del reclamo administrativo en app_metadata (nunca user_metadata). */
export const ADMIN_CLAIM_KEY = 'admin_role';

export function isAdminRole(value: unknown): value is AdminRole {
  return (
    typeof value === 'string' &&
    (ADMIN_ROLES as readonly string[]).includes(value)
  );
}

export function isRoleAtLeast(role: AdminRole, minRole: AdminRole): boolean {
  return ADMIN_ROLE_LEVEL[role] >= ADMIN_ROLE_LEVEL[minRole];
}

export function getAdminClaimRole(appMetadata: unknown): AdminRole | null {
  if (
    typeof appMetadata !== 'object' ||
    appMetadata === null ||
    Array.isArray(appMetadata)
  ) {
    return null;
  }
  const raw = (appMetadata as Record<string, unknown>)[ADMIN_CLAIM_KEY];
  return isAdminRole(raw) ? raw : null;
}
