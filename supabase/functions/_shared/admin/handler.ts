import {
  createServiceClient,
  createSupabaseGuardDeps,
  requireAdminRequest,
  type AdminContext,
  type AdminServiceClient,
} from './guard.ts';
import {
  AdminHttpError,
  handlePreflight,
  jsonOk,
  resolveAllowedOrigin,
  toErrorResponse,
} from './http.ts';
import type { AdminRole } from './rbac.ts';

export interface AdminHandlerContext {
  req: Request;
  url: URL;
  ctx: AdminContext;
  service: AdminServiceClient;
  origin: string;
}

export interface AdminHandlerOptions {
  /**
   * Rol mínimo requerido para acceder a la función.
   * Las rutas/métodos que exigen un rol mayor deben volver a validar con `requireRole` / `isRoleAtLeast`.
   */
  minRole: AdminRole;
  /** Métodos HTTP aceptados (sin contar OPTIONS). */
  allowedMethods?: readonly string[];
}

/**
 * Envoltorio común para las Edge Functions administrativas:
 *  - CORS estricto por origen exacto (preflight OPTIONS incluido).
 *  - Verificación opcional de método HTTP permitido.
 *  - Autenticación JWT + MFA `aal2` + claim `app_metadata.admin_role` + estado vivo en `admin_usuarios`.
 *  - Serialización uniforme de respuestas `{ ok: true, data }` y errores `{ ok: false, error }`.
 */
export function createAdminHandler(
  options: AdminHandlerOptions,
  handler: (args: AdminHandlerContext) => Promise<unknown>,
): (req: Request) => Promise<Response> {
  return async (req: Request): Promise<Response> => {
    const preflight = handlePreflight(req);
    if (preflight) return preflight;

    const origin = resolveAllowedOrigin(req);
    if (!origin) {
      return toErrorResponse(
        new AdminHttpError(403, 'CORS_FORBIDDEN', 'Origen no autorizado.'),
        null,
      );
    }

    try {
      if (
        options.allowedMethods &&
        !options.allowedMethods.includes(req.method)
      ) {
        throw new AdminHttpError(
          405,
          'METHOD_NOT_ALLOWED',
          'Método HTTP no permitido.',
        );
      }

      const service = createServiceClient();
      const ctx = await requireAdminRequest(
        req,
        { minRole: options.minRole },
        createSupabaseGuardDeps(service),
      );
      const url = new URL(req.url);
      const result = await handler({ req, url, ctx, service, origin });
      if (result instanceof Response) return result;
      return jsonOk(result, origin);
    } catch (error) {
      return toErrorResponse(error, origin);
    }
  };
}
