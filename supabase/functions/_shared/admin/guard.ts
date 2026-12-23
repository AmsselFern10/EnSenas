import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { AdminHttpError } from './http.ts';
import {
  getAdminClaimRole,
  isAdminRole,
  isRoleAtLeast,
  type AdminRole,
} from './rbac.ts';

// Cliente sin tipos generados: el panel usa PostgREST genérico y valida en
// cada Edge Function. Se evita el `never` que produce ReturnType<typeof createClient>.
// deno-lint-ignore no-explicit-any
export type AdminServiceClient = SupabaseClient<any, 'public', any>;

export interface VerifiedActor {
  id: string;
  email: string | null;
  appMetadata: unknown;
  aal: string | null;
}

export interface AdminRow {
  rol: AdminRole;
  activo: boolean;
}

export interface AdminGuardDeps {
  verifyToken: (token: string) => Promise<VerifiedActor | null>;
  findAdmin: (userId: string) => Promise<AdminRow | null>;
}

export interface RequireAdminOptions {
  minRole: AdminRole;
}

export interface AdminContext {
  userId: string;
  email: string | null;
  claimRole: AdminRole;
  rol: AdminRole;
  token: string;
}

export function createServiceClient(): AdminServiceClient {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) {
    console.error('[admin-guard] Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
    throw new AdminHttpError(
      500,
      'CONFIG_ERROR',
      'Configuración del servidor incompleta.',
    );
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const encoded = parts[1];
  if (!encoded) return null;
  try {
    const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function createSupabaseGuardDeps(
  service: AdminServiceClient,
): AdminGuardDeps {
  return {
    async verifyToken(token: string): Promise<VerifiedActor | null> {
      const { data, error } = await service.auth.getUser(token);
      if (error || !data.user) return null;
      const payload = decodeJwtPayload(token);
      const aal =
        payload && typeof payload.aal === 'string' ? payload.aal : null;
      return {
        id: data.user.id,
        email: data.user.email ?? null,
        appMetadata: data.user.app_metadata ?? null,
        aal,
      };
    },

    async findAdmin(userId: string): Promise<AdminRow | null> {
      const { data, error } = await service
        .from('admin_usuarios')
        .select('rol, activo')
        .eq('usuario_id', userId)
        .maybeSingle();

      if (error) {
        console.error('[admin-guard] admin_usuarios lookup failed:', error.code);
        throw new AdminHttpError(
          500,
          'INTERNAL_ERROR',
          'No se pudo verificar el acceso administrativo.',
        );
      }
      if (!data) return null;

      const row = data as { rol?: unknown; activo?: unknown };
      if (!isAdminRole(row.rol)) {
        console.error('[admin-guard] rol administrativo inválido en BD');
        throw new AdminHttpError(
          500,
          'INTERNAL_ERROR',
          'Configuración de acceso administrativo inválida.',
        );
      }
      return { rol: row.rol, activo: row.activo === true };
    },
  };
}

/**
 * Guard RBAC server-side (doble capa):
 *  1. JWT válido (GoTrue) + MFA aal2.
 *  2. Reclamo en app_metadata (`admin_role`) presente y válido.
 *  3. Consulta en vivo a admin_usuarios: activo = true y rol >= minRole.
 * El rol de la tabla es la autoridad final (revocación/cambio inmediato).
 */
export async function requireAdminRequest(
  req: Request,
  options: RequireAdminOptions,
  deps: AdminGuardDeps,
): Promise<AdminContext> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    throw new AdminHttpError(
      401,
      'AUTH_TOKEN_MISSING',
      'Inicia sesión para continuar.',
    );
  }
  const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
  const token = match?.[1];
  if (!token) {
    throw new AdminHttpError(
      401,
      'AUTH_TOKEN_INVALID',
      'El token de sesión no es válido.',
    );
  }

  const actor = await deps.verifyToken(token);
  if (!actor) {
    throw new AdminHttpError(
      401,
      'AUTH_TOKEN_INVALID',
      'Tu sesión no es válida o expiró. Inicia sesión nuevamente.',
    );
  }

  if (actor.aal !== 'aal2') {
    throw new AdminHttpError(
      403,
      'MFA_REQUIRED',
      'Se requiere verificación en dos pasos (MFA) para acceder al panel.',
    );
  }

  const claimRole = getAdminClaimRole(actor.appMetadata);
  if (!claimRole) {
    throw new AdminHttpError(
      403,
      'ADMIN_CLAIM_REQUIRED',
      'Tu cuenta no tiene un rol administrativo asignado.',
    );
  }

  const adminRow = await deps.findAdmin(actor.id);
  if (!adminRow) {
    throw new AdminHttpError(
      403,
      'ADMIN_NOT_FOUND',
      'Tu cuenta no está autorizada como administradora.',
    );
  }
  if (!adminRow.activo) {
    throw new AdminHttpError(
      403,
      'ADMIN_INACTIVE',
      'Tu cuenta administrativa está inactiva.',
    );
  }
  if (!isRoleAtLeast(adminRow.rol, options.minRole)) {
    throw new AdminHttpError(
      403,
      'INSUFFICIENT_ROLE',
      'No tienes permisos suficientes para esta operación.',
    );
  }

  return {
    userId: actor.id,
    email: actor.email,
    claimRole,
    rol: adminRow.rol,
    token,
  };
}
