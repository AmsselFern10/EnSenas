/**
 * Helpers puros para construir y sanear rutas internas de autenticación.
 * La persistencia de retorno pendiente vive en `authRepository`.
 */
export function sanitizeReturnTo(
  raw: string | string[] | null | undefined,
): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  if (!clean || !clean.startsWith('/') || clean.startsWith('//')) {
    return null;
  }
  if (clean.startsWith('/(auth)') || clean === '/auth') return null;
  return clean;
}

export function resolvePostAuthRoute(
  raw: string | string[] | null | undefined,
): string {
  return sanitizeReturnTo(raw) ?? '/(tabs)';
}

export function buildAuthAccessHref(
  returnTo?: string | string[] | null,
): string {
  const clean = sanitizeReturnTo(returnTo);
  return clean
    ? `/(auth)/access?returnTo=${encodeURIComponent(clean)}`
    : '/(auth)/access';
}

export function buildEmailAuthHref(
  returnTo?: string | string[] | null,
): string {
  const clean = sanitizeReturnTo(returnTo);
  return clean
    ? `/(auth)/login?returnTo=${encodeURIComponent(clean)}`
    : '/(auth)/login';
}
