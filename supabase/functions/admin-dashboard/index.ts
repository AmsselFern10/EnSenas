import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {
  AdminHttpError,
  handlePreflight,
  jsonOk,
  resolveAllowedOrigin,
  toErrorResponse,
} from '../_shared/admin/http.ts';
import {
  createServiceClient,
  createSupabaseGuardDeps,
  requireAdminRequest,
} from '../_shared/admin/guard.ts';
import { consumeRateLimit } from '../_shared/admin/rateLimit.ts';
import {
  MAX_MEDIA_BYTES,
  MAX_MODEL_BYTES,
  MAX_RESOURCES_BYTES,
  MEDIA_BUCKET,
  MODEL_BUCKET,
  R2_FREE_TIER_QUOTA_BYTES,
  RESOURCES_BUCKET,
} from '../_shared/admin/catalogRules.ts';
import { listObjects, type R2Bucket } from '../_shared/r2.ts';

const R2_DASHBOARD_BUCKETS: ReadonlyArray<{
  bucket: R2Bucket;
  limiteArchivoBytes: number;
}> = [
  { bucket: MEDIA_BUCKET, limiteArchivoBytes: MAX_MEDIA_BYTES },
  { bucket: MODEL_BUCKET, limiteArchivoBytes: MAX_MODEL_BYTES },
  { bucket: RESOURCES_BUCKET, limiteArchivoBytes: MAX_RESOURCES_BYTES },
];

interface R2BucketMetric {
  bucket: R2Bucket;
  limiteArchivoBytes: number;
  objetos: number;
  usadoBytes: number;
  porcentajeCuotaTotal: number;
}

interface R2StorageSummary {
  cuotaTotalBytes: number;
  usadoTotalBytes: number;
  objetosTotal: number;
  porcentajeCuotaTotal: number;
  buckets: R2BucketMetric[];
}

function toQuotaPercent(used: number, quota: number): number {
  if (!Number.isFinite(used) || used <= 0 || quota <= 0) return 0;
  return Number(Math.min(100, (used / quota) * 100).toFixed(2));
}

async function fetchR2StorageMetrics(): Promise<R2StorageSummary> {
  const buckets = await Promise.all(
    R2_DASHBOARD_BUCKETS.map(async ({ bucket, limiteArchivoBytes }) => {
      try {
        const objects = await listObjects(bucket);
        const usadoBytes = objects.reduce((acc, item) => acc + item.size, 0);
        return {
          bucket,
          limiteArchivoBytes,
          objetos: objects.length,
          usadoBytes,
          porcentajeCuotaTotal: toQuotaPercent(
            usadoBytes,
            R2_FREE_TIER_QUOTA_BYTES,
          ),
        };
      } catch (error) {
        console.error(
          `[admin-dashboard] R2 metrics failed for ${bucket}:`,
          error instanceof Error ? error.message : error,
        );
        return {
          bucket,
          limiteArchivoBytes,
          objetos: 0,
          usadoBytes: 0,
          porcentajeCuotaTotal: 0,
        };
      }
    }),
  );

  buckets.sort((a, b) => a.bucket.localeCompare(b.bucket));
  const usadoTotalBytes = buckets.reduce((acc, item) => acc + item.usadoBytes, 0);
  const objetosTotal = buckets.reduce((acc, item) => acc + item.objetos, 0);

  return {
    cuotaTotalBytes: R2_FREE_TIER_QUOTA_BYTES,
    usadoTotalBytes,
    objetosTotal,
    porcentajeCuotaTotal: toQuotaPercent(
      usadoTotalBytes,
      R2_FREE_TIER_QUOTA_BYTES,
    ),
    buckets,
  };
}

/**
 * GET /functions/v1/admin-dashboard
 * Requiere JWT de administrador con MFA (aal2) y admin_usuarios.activo = true.
 * Devuelve métricas agregadas reales, modelos IA vigentes por tipo
 * especializado (estático alfabeto, estático números, dinámico, cortesía cuerpo)
 * y consumo de Cloudflare R2 separado por cuota total compartida (10 GiB) vs.
 * límite máximo por archivo individual.
 */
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
    if (req.method !== 'GET') {
      throw new AdminHttpError(
        405,
        'METHOD_NOT_ALLOWED',
        'Método no permitido para este recurso.',
      );
    }

    const service = createServiceClient();
    const ctx = await requireAdminRequest(
      req,
      { minRole: 'MODERADOR' },
      createSupabaseGuardDeps(service),
    );

    if (
      !consumeRateLimit(`${ctx.userId}:admin-dashboard`, {
        limit: 60,
        windowMs: 60_000,
      })
    ) {
      throw new AdminHttpError(
        429,
        'RATE_LIMITED',
        'Demasiadas solicitudes. Espera un momento antes de reintentar.',
      );
    }

    const { data, error } = await service.rpc('admin_dashboard_metricas');
    if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
      console.error(
        '[admin-dashboard] rpc admin_dashboard_metricas failed:',
        error?.code ?? 'invalid_shape',
      );
      throw new AdminHttpError(
        500,
        'INTERNAL_ERROR',
        'No se pudieron obtener las métricas en este momento.',
      );
    }

    const envRaw = (Deno.env.get('ADMIN_ENV_LABEL') ?? 'PRUEBAS')
      .trim()
      .toUpperCase();
    const entorno = envRaw === 'PRODUCCION' ? 'PRODUCCION' : 'PRUEBAS';

    const almacenamiento = await fetchR2StorageMetrics();
    const raw = data as Record<string, unknown>;
    const rawModelos = raw.modelosIa as
      | {
          estatico_alfabeto?: unknown;
          estatico_numeros?: unknown;
          dinamico?: unknown;
          cortesia_cuerpo?: unknown;
          estatico?: unknown;
        }
      | undefined;

    const payload = {
      generadoEn: raw.generadoEn,
      catalogo: raw.catalogo,
      moderacion: raw.moderacion,
      cuentas: raw.cuentas,
      modelosIa: {
        estatico_alfabeto: rawModelos?.estatico_alfabeto ?? null,
        estatico_numeros: rawModelos?.estatico_numeros ?? null,
        dinamico: rawModelos?.dinamico ?? null,
        cortesia_cuerpo: rawModelos?.cortesia_cuerpo ?? null,
        estatico: rawModelos?.estatico ?? null,
      },
      almacenamiento,
      entorno,
      contexto: { rol: ctx.rol },
    };

    return jsonOk(payload, origin, 200);
  } catch (error) {
    return toErrorResponse(error, origin);
  }
});
