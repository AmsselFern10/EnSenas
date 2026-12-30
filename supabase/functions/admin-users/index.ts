import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { z } from 'npm:zod@3';
import { registrarAuditoriaAdmin } from '../_shared/admin/audit.ts';
import type { AdminServiceClient } from '../_shared/admin/guard.ts';
import {
  createServiceClient,
  createSupabaseGuardDeps,
  requireAdminRequest,
} from '../_shared/admin/guard.ts';
import {
  AdminHttpError,
  handlePreflight,
  jsonOk,
  parseJsonBody,
  resolveAllowedOrigin,
  toErrorResponse,
} from '../_shared/admin/http.ts';
import { consumeRateLimit } from '../_shared/admin/rateLimit.ts';
import {
  buildPaginatedResult,
  parsePaginationParams,
  sanitizeSearchTerm,
  searchAccentInsensitiveIds,
} from '../_shared/admin/pagination.ts';
import { ESTADOS_CUENTA } from '../_shared/admin/contentRules.ts';

const uuidSchema = z.string().uuid();

const cambiarEstadoSchema = z.object({
  id: uuidSchema,
  estado_cuenta: z.enum(ESTADOS_CUENTA),
  motivo: z.string().trim().max(500).optional(),
});

type PerfilRow = {
  id: string;
  alias: string;
  estado_cuenta: string;
  motivo_suspension: string | null;
  suspendido_en: string | null;
  created_at: string;
  updated_at: string;
};

interface RpcEstadoCuentaResult {
  anterior: PerfilRow;
  item: PerfilRow;
  adminDesactivado: boolean;
  rolAdminAnterior: string | null;
}

const PERFIL_SELECT =
  'id, alias, estado_cuenta, motivo_suspension, suspendido_en, created_at, updated_at';

function mapDbError(error: { code?: string; message?: string }, fallback: string): AdminHttpError {
  if (error.code === 'P0004' || error.message?.includes('LAST_SUPER_ADMIN')) {
    return new AdminHttpError(
      409,
      'CANNOT_SUSPEND_LAST_SUPER_ADMIN',
      'No se puede suspender al último superadministrador activo del sistema.',
    );
  }
  if (error.code === 'P0003' || error.message?.includes('ALREADY_IN_STATE')) {
    return new AdminHttpError(
      409,
      'ALREADY_IN_STATE',
      'La cuenta ya se encuentra en ese estado.',
    );
  }
  if (error.message?.includes('REASON_REQUIRED')) {
    return new AdminHttpError(
      422,
      'REASON_REQUIRED',
      'Para suspender una cuenta debes indicar un motivo de entre 5 y 500 caracteres.',
    );
  }
  switch (error.code) {
    case '23514':
      return new AdminHttpError(
        422,
        'VALIDATION_ERROR',
        'Los datos no cumplen las restricciones de la cuenta (motivo de suspensión obligatorio entre 5 y 500 caracteres).',
      );
    case 'P0002':
      return new AdminHttpError(404, 'NOT_FOUND', 'El perfil solicitado no existe.');
    default:
      console.error('[admin-users] db error:', error.code);
      return new AdminHttpError(500, 'INTERNAL_ERROR', fallback);
  }
}

async function handleListado(
  url: URL,
  service: AdminServiceClient,
): Promise<unknown> {
  const q = sanitizeSearchTerm(url.searchParams.get('q'));
  const estado = url.searchParams.get('estado_cuenta');
  const { page, pageSize, from, to } = parsePaginationParams(url);

  let matchedIds: string[] | null = null;
  if (q) {
    matchedIds = await searchAccentInsensitiveIds(service, 'usuarios', q);
    if (matchedIds && matchedIds.length === 0) {
      return buildPaginatedResult([], page, pageSize, 0);
    }
  }

  let query = service
    .from('perfiles')
    .select(PERFIL_SELECT, { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);
  if (matchedIds) query = query.in('id', matchedIds);
  if (estado && ESTADOS_CUENTA.includes(estado as (typeof ESTADOS_CUENTA)[number])) {
    query = query.eq('estado_cuenta', estado);
  }
  const { data, error, count } = await query;
  if (error) throw mapDbError(error, 'No se pudieron listar los perfiles.');
  const items = (Array.isArray(data) ? data : []) as PerfilRow[];
  const total = typeof count === 'number' ? count : items.length;
  return buildPaginatedResult(items, page, pageSize, total);
}

async function handleCambiarEstado(
  req: Request,
  service: AdminServiceClient,
  adminId: string,
): Promise<unknown> {
  const payload = await parseJsonBody(req, cambiarEstadoSchema);
  if (payload.id === adminId && payload.estado_cuenta === 'SUSPENDIDO') {
    throw new AdminHttpError(
      422,
      'CANNOT_SUSPEND_SELF',
      'No puedes suspender tu propia cuenta administrativa.',
    );
  }

  const motivo = (payload.motivo ?? '').trim();
  if (payload.estado_cuenta === 'SUSPENDIDO' && (motivo.length < 5 || motivo.length > 500)) {
    throw new AdminHttpError(
      422,
      'REASON_REQUIRED',
      'Para suspender una cuenta debes indicar un motivo de entre 5 y 500 caracteres.',
    );
  }

  // Transacción atómica en BD:
  //  - Bloquea filas y prohíbe suspender al último SUPER_ADMIN activo.
  //  - Actualiza `perfiles` y, si es admin activo, desactiva `admin_usuarios`.
  const { data: rpcData, error: rpcError } = await service.rpc(
    'admin_cambiar_estado_cuenta',
    {
      p_usuario_id: payload.id,
      p_estado_cuenta: payload.estado_cuenta,
      p_motivo: motivo || null,
    },
  );
  if (rpcError || !rpcData) {
    throw mapDbError(rpcError ?? {}, 'No se pudo actualizar el estado de la cuenta.');
  }
  const result = rpcData as RpcEstadoCuentaResult;
  const { anterior, item, adminDesactivado, rolAdminAnterior } = result;

  // Bloqueo/desbloqueo simultáneo en Supabase Auth (GoTrue).
  const { error: authError } = await service.auth.admin.updateUserById(payload.id, {
    ban_duration: payload.estado_cuenta === 'SUSPENDIDO' ? '876000h' : 'none',
  });
  if (authError) {
    console.error('[admin-users] auth ban update failed:', authError.status ?? authError.code);
    await service
      .from('perfiles')
      .update({
        estado_cuenta: anterior.estado_cuenta,
        motivo_suspension: anterior.motivo_suspension,
        suspendido_en: anterior.suspendido_en,
      })
      .eq('id', payload.id);
    if (adminDesactivado) {
      await service
        .from('admin_usuarios')
        .update({ activo: true })
        .eq('usuario_id', payload.id);
    }
    throw new AdminHttpError(
      502,
      'AUTH_SUSPENSION_FAILED',
      'No se pudo aplicar el bloqueo de acceso en Supabase Auth; la cuenta no fue modificada.',
    );
  }

  await registrarAuditoriaAdmin(service, {
    adminId,
    accion:
      payload.estado_cuenta === 'SUSPENDIDO'
        ? 'SUSPENDER_CUENTA'
        : 'REACTIVAR_CUENTA',
    entidad: 'perfiles',
    entidadId: item.id,
    resumenAnterior: anterior,
    resumenNuevo: { ...item, adminDesactivado },
    motivo: motivo || null,
  });

  if (adminDesactivado) {
    await registrarAuditoriaAdmin(service, {
      adminId,
      accion: 'DESACTIVAR_ADMIN_POR_SUSPENSION',
      entidad: 'admin_usuarios',
      entidadId: item.id,
      resumenAnterior: { rol: rolAdminAnterior, activo: true },
      resumenNuevo: { rol: rolAdminAnterior, activo: false },
      motivo: motivo || 'Desactivación automática al suspender la cuenta.',
    });
  }

  return { item, adminDesactivado };
}

Deno.serve(async (req: Request): Promise<Response> => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  const origin = resolveAllowedOrigin(req);
  if (!origin) {
    return toErrorResponse(
      new AdminHttpError(403, 'ORIGIN_NOT_ALLOWED', 'Origen no permitido.'),
      null,
    );
  }

  try {
    const service = createServiceClient();
    const ctx = await requireAdminRequest(
      req,
      { minRole: 'SUPER_ADMIN' },
      createSupabaseGuardDeps(service),
    );
    if (
      !consumeRateLimit(`${ctx.userId}:admin-users`, {
        limit: 120,
        windowMs: 60_000,
      })
    ) {
      throw new AdminHttpError(429, 'RATE_LIMITED', 'Demasiadas solicitudes. Espera un momento.');
    }

    if (req.method === 'GET') {
      return jsonOk(await handleListado(new URL(req.url), service), origin);
    }
    if (req.method === 'PATCH') {
      return jsonOk(await handleCambiarEstado(req, service, ctx.userId), origin);
    }
    throw new AdminHttpError(405, 'METHOD_NOT_ALLOWED', 'Método no permitido para usuarios.');
  } catch (error) {
    return toErrorResponse(error, origin);
  }
});
