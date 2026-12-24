import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { z } from 'npm:zod@3';
import { registrarAuditoriaAdmin } from '../_shared/admin/audit.ts';
import type { AdminServiceClient } from '../_shared/admin/guard.ts';
import { sha256Hex } from '../_shared/admin/crypto.ts';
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
} from '../_shared/admin/pagination.ts';
import {
  deleteObjects,
  getObjectBytes,
  getObjectPrefixBytes,
  getR2PublicUrl,
  headObject,
  listObjects,
  presignPutObject,
} from '../_shared/r2.ts';
import {
  MAGIC_PREFIX_BYTES,
  expectedFormatForMime,
  validateBinarySignature,
  type UploadBinaryFormat,
} from '../_shared/admin/fileSignatures.ts';
import { staleUpdateError } from '../_shared/admin/concurrency.ts';
import {
  resolveGlosaMatches,
  type SenaGlosaOption,
} from '../_shared/admin/mediaBatchRules.ts';
import {
  MAX_MEDIA_BYTES,
  MEDIA_BUCKET,
  MEDIA_MIME_EXTENSIONS,
  MEDIA_TIPOS,
  isAllowedMediaMimeForTipo,
  isAllowedPosterMime,
} from '../_shared/admin/catalogRules.ts';

const uuidSchema = z.string().uuid();

const signUploadSchema = z.object({
  sena_id: uuidSchema,
  tipo_recurso: z.enum(MEDIA_TIPOS),
  mime_type: z.string().trim().min(3).max(80),
  tamano_bytes: z.number().int().positive(),
  file_name: z.string().trim().min(1).max(200).optional(),
  reemplaza_a_id: uuidSchema.nullable().optional(),
  poster: z
    .object({
      mime_type: z.literal('image/webp'),
      tamano_bytes: z.number().int().positive().max(2_097_152),
    })
    .optional(),
});

const nullablePoster = z
  .string()
  .max(300)
  .nullable()
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  });

const sha256Schema = z.string().trim().toLowerCase().regex(/^[a-f0-9]{64}$/);

const confirmSchema = z.object({
  sena_id: uuidSchema,
  tipo_recurso: z.enum(MEDIA_TIPOS),
  etiqueta: z.string().trim().min(1).max(40),
  storage_path: z.string().trim().min(5).max(300),
  poster_path: nullablePoster,
  duracion_ms: z.number().int().positive().max(3_600_000).nullable().optional(),
  es_referencial: z.boolean().optional(),
  es_principal: z.boolean().optional(),
  orden: z.number().int().min(0).max(32767).optional(),
  reemplaza_a_id: uuidSchema.nullable().optional(),
  sha256_hex: sha256Schema,
  idempotency_key: z.string().trim().min(8).max(120),
  motivo: z.string().trim().max(300).optional(),
});

const metadataPatchSchema = z.object({
  id: uuidSchema,
  expected_updated_at: z.string().trim().min(10).max(64),
  etiqueta: z.string().trim().min(1).max(40).optional(),
  poster_path: nullablePoster,
  duracion_ms: z.number().int().positive().max(3_600_000).nullable().optional(),
  es_referencial: z.boolean().optional(),
  es_principal: z.boolean().optional(),
  orden: z.number().int().min(0).max(32767).optional(),
  activo: z.boolean().optional(),
  motivo: z.string().trim().max(300).optional(),
});

const cleanupSchema = z.object({
  sena_id: uuidSchema.optional(),
  motivo: z.string().trim().max(300).optional(),
});

const resolveGlosasSchema = z.object({
  glosas: z.array(z.string().trim().min(1).max(80)).min(1).max(300),
});

const deleteMediaSchema = z.object({
  id: uuidSchema,
  motivo: z
    .string()
    .trim()
    .min(5, 'El motivo debe tener al menos 5 caracteres.')
    .max(300, 'El motivo no puede superar 300 caracteres.'),
  expected_updated_at: z.string().trim().min(10).max(64).optional(),
});

const discardUploadSchema = z.object({
  storage_path: z.string().trim().min(5).max(300),
  poster_path: nullablePoster,
  motivo: z.string().trim().max(300).optional(),
});

const SAFE_UPLOAD_PATH_PATTERN =
  /^senas\/[0-9a-f-]{36}\/(video|avatar|imagen|posters)\/[0-9a-f-]{36}\.(mp4|webp|png)$/i;

type MultimediaRow = {
  id: string;
  sena_id: string;
  tipo_recurso: string;
  etiqueta: string;
  storage_path: string;
  poster_path: string | null;
  mime_type: string | null;
  duracion_ms: number | null;
  tamano_bytes: number;
  es_referencial: boolean;
  es_principal: boolean;
  orden: number;
  activo: boolean;
  created_at: string;
  updated_at: string;
  hash_sha256?: string | null;
  reemplazadoId?: string | null;
};

const MAX_POSTER_BYTES = 2_097_152;

function mapDbError(error: { code?: string; message?: string }, fallback: string): AdminHttpError {
  switch (error.code) {
    case '23505':
      return new AdminHttpError(409, 'CONFLICT', 'Conflicto de unicidad (revisa el orden o el principal).');
    case '23514':
      return new AdminHttpError(422, 'VALIDATION_ERROR', 'Los datos no cumplen las restricciones de multimedia.');
    case '23503':
      return new AdminHttpError(422, 'INVALID_REFERENCE', 'La seña o referencia indicada no existe.');
    case 'P0002':
      return new AdminHttpError(404, 'NOT_FOUND', 'El registro solicitado no existe.');
    case 'P0005':
      return new AdminHttpError(409, 'IDEMPOTENCY_CONFLICT', 'La clave de idempotencia ya fue utilizada en otra operación.');
    default:
      console.error('[admin-media] db error:', error.code);
      return new AdminHttpError(500, 'INTERNAL_ERROR', fallback);
  }
}

function publicUrlFor(storagePath: string): string {
  return getR2PublicUrl(MEDIA_BUCKET, storagePath);
}

function withPublicUrl(row: MultimediaRow): MultimediaRow & { publicUrl: string } {
  return { ...row, publicUrl: publicUrlFor(row.storage_path) };
}

function validatePosterPath(posterPath: string | null | undefined): void {
  if (!posterPath) return;
  if (
    posterPath.startsWith('/') ||
    posterPath.includes('\\') ||
    /(^|\/)\.\.(\/|$)/.test(posterPath) ||
    !isAllowedPosterMime(posterPath.endsWith('.png') ? 'image/png' : 'image/webp') ||
    !/\.(webp|png)$/i.test(posterPath)
  ) {
    throw new AdminHttpError(
      422,
      'INVALID_POSTER_PATH',
      'La ruta del póster debe ser relativa, sin ".." y terminar en .webp o .png.',
    );
  }
}

function expectedExtensionFor(tipo: string): string {
  return tipo === 'IMAGEN' ? '(webp|png)' : 'mp4';
}

function assertStoragePathShape(
  path: string,
  senaId: string,
  tipo: string,
): void {
  const safeSena = senaId.replace(/[^a-zA-Z0-9-]/g, '');
  const tipoFolder = tipo.toLowerCase();
  const ext = expectedExtensionFor(tipo);
  const pattern = new RegExp(
    `^senas/${safeSena}/${tipoFolder}/[A-Za-z0-9-]+\\.${ext}$`,
  );
  if (!pattern.test(path)) {
    throw new AdminHttpError(
      422,
      'INVALID_STORAGE_PATH',
      'La ruta de almacenamiento no corresponde a una subida autorizada para esta seña.',
    );
  }
}

function getMediaBucketConfig(): {
  maxBytes: number;
  allowedMimes: string[];
} {
  return {
    maxBytes: MAX_MEDIA_BYTES,
    allowedMimes: Object.keys(MEDIA_MIME_EXTENSIONS),
  };
}

async function listFolderRecursive(prefix: string): Promise<string[]> {
  try {
    const items = await listObjects(MEDIA_BUCKET, prefix ? `${prefix}/` : '');
    return items.map((item) => item.key);
  } catch (error) {
    console.error('[admin-media] R2 listObjects failed:', error instanceof Error ? error.message : error);
    throw new AdminHttpError(500, 'INTERNAL_ERROR', 'No se pudo listar el almacenamiento.');
  }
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
    const url = new URL(req.url);
    const action = url.searchParams.get('action');
    const service = createServiceClient();
    const minRole =
      req.method === 'DELETE' || (req.method === 'POST' && action === 'cleanup-orphans')
        ? 'SUPER_ADMIN'
        : 'EDITOR';
    const ctx = await requireAdminRequest(
      req,
      { minRole },
      createSupabaseGuardDeps(service),
    );
    if (
      !consumeRateLimit(`${ctx.userId}:admin-media`, {
        // La cola masiva usa 2 solicitudes por archivo (sign-upload + confirm)
        // con concurrencia acotada; 240/min permite lotes de hasta 80 archivos.
        limit: 240,
        windowMs: 60_000,
      })
    ) {
      throw new AdminHttpError(429, 'RATE_LIMITED', 'Demasiadas solicitudes. Espera un momento.');
    }

    // ------------------------------------------------------------------ GET
    if (req.method === 'GET') {
      const senaId = url.searchParams.get('sena_id');
      if (!senaId || !uuidSchema.safeParse(senaId).success) {
        throw new AdminHttpError(400, 'INVALID_SENA_ID', 'Debes indicar una seña válida.');
      }
      const { data: sena, error: senaError } = await service
        .from('senas')
        .select('id')
        .eq('id', senaId)
        .maybeSingle();
      if (senaError) throw mapDbError(senaError, 'No se pudo consultar la seña.');
      if (!sena) throw new AdminHttpError(404, 'NOT_FOUND', 'La seña no existe.');

      const { page, pageSize, from, to } = parsePaginationParams(url, 20, 50);
      const sha256Param = url.searchParams.get('sha256');
      let sha256Filter: string | null = null;
      if (sha256Param !== null && sha256Param.trim() !== '') {
        const parsedSha = sha256Schema.safeParse(sha256Param);
        if (!parsedSha.success) {
          throw new AdminHttpError(400, 'INVALID_SHA256', 'La huella SHA-256 indicada no es válida.');
        }
        sha256Filter = parsedSha.data;
      }
      let query = service
        .from('multimedia_senas')
        .select('*', { count: 'exact' })
        .eq('sena_id', senaId)
        .order('orden', { ascending: true })
        .order('created_at', { ascending: true })
        .range(from, to);
      if (sha256Filter) query = query.eq('hash_sha256', sha256Filter);
      const { data, error, count } = await query;
      if (error) throw mapDbError(error, 'No se pudo listar la multimedia.');
      const items = (Array.isArray(data) ? data : []) as MultimediaRow[];
      const total = typeof count === 'number' ? count : items.length;
      const paged = buildPaginatedResult(
        items.map((row) => withPublicUrl(row)),
        page,
        pageSize,
        total,
      );
      return jsonOk({ ...paged, bucket: MEDIA_BUCKET }, origin);
    }

    // -------------------------------------------------------- POST sign-upload
    if (req.method === 'POST' && action === 'sign-upload') {
      const payload = await parseJsonBody(req, signUploadSchema);
      const { data: sena, error: senaError } = await service
        .from('senas')
        .select('id')
        .eq('id', payload.sena_id)
        .maybeSingle();
      if (senaError) throw mapDbError(senaError, 'No se pudo consultar la seña.');
      if (!sena) throw new AdminHttpError(404, 'NOT_FOUND', 'La seña no existe.');

      const mime = payload.mime_type.trim().toLowerCase();
      if (!isAllowedMediaMimeForTipo(payload.tipo_recurso, mime)) {
        throw new AdminHttpError(
          422,
          'INVALID_MIME',
          payload.tipo_recurso === 'IMAGEN'
            ? 'Las imágenes deben ser image/webp o image/png.'
            : 'Los videos/avatares deben ser video/mp4.',
        );
      }
      const bucket = getMediaBucketConfig();
      if (!bucket.allowedMimes.includes(mime)) {
        throw new AdminHttpError(422, 'INVALID_MIME', 'El tipo MIME no está permitido por el bucket.');
      }
      if (payload.tamano_bytes > bucket.maxBytes) {
        throw new AdminHttpError(
          422,
          'FILE_TOO_LARGE',
          `El archivo supera el límite de ${bucket.maxBytes} bytes.`,
        );
      }
      if (payload.reemplaza_a_id) {
        const { data: old, error: oldError } = await service
          .from('multimedia_senas')
          .select('id, sena_id')
          .eq('id', payload.reemplaza_a_id)
          .maybeSingle();
        if (oldError) throw mapDbError(oldError, 'No se pudo consultar el activo a reemplazar.');
        if (!old || (old as { sena_id: string }).sena_id !== payload.sena_id) {
          throw new AdminHttpError(422, 'INVALID_REPLACE_TARGET', 'El activo a reemplazar no pertenece a la seña.');
        }
      }

      const extension = MEDIA_MIME_EXTENSIONS[mime];
      if (!extension) throw new AdminHttpError(422, 'INVALID_MIME', 'Tipo MIME no soportado.');
      const folder = `senas/${payload.sena_id}/${payload.tipo_recurso.toLowerCase()}`;
      const path = `${folder}/${crypto.randomUUID()}.${extension}`;

      let signed: { signedUrl: string; expiresInSeconds: number; cacheControl: string };
      let posterSigned: { path: string; signedUrl: string; expiresInSeconds: number; cacheControl: string } | null = null;
      try {
        signed = await presignPutObject(MEDIA_BUCKET, path, 3600);
        if (payload.poster) {
          const posterPath = `senas/${payload.sena_id}/posters/${crypto.randomUUID()}.webp`;
          const p = await presignPutObject(MEDIA_BUCKET, posterPath, 3600);
          posterSigned = {
            path: posterPath,
            signedUrl: p.signedUrl,
            expiresInSeconds: p.expiresInSeconds,
            cacheControl: p.cacheControl,
          };
        }
      } catch (signError) {
        console.error('[admin-media] presignPutObject failed:', signError instanceof Error ? signError.message : signError);
        throw new AdminHttpError(500, 'INTERNAL_ERROR', 'No se pudo preparar la subida del archivo.');
      }
      return jsonOk(
        {
          bucket: MEDIA_BUCKET,
          path,
          token: '',
          signedUrl: signed.signedUrl,
          expiresInSeconds: signed.expiresInSeconds,
          cacheControl: signed.cacheControl,
          poster: posterSigned,
        },
        origin,
      );
    }

    // ------------------------------------------------------------- POST confirm
    if (req.method === 'POST' && action === 'confirm') {
      const payload = await parseJsonBody(req, confirmSchema);
      validatePosterPath(payload.poster_path);
      assertStoragePathShape(payload.storage_path, payload.sena_id, payload.tipo_recurso);
      if (payload.poster_path && payload.poster_path === payload.storage_path) {
        throw new AdminHttpError(422, 'INVALID_POSTER_PATH', 'La ruta del póster no puede coincidir con la del archivo principal.');
      }

      const cleanupUploaded = async () => {
        const keys = [payload.storage_path];
        if (payload.poster_path) keys.push(payload.poster_path);
        await deleteObjects(MEDIA_BUCKET, keys).catch(() => undefined);
      };

      const { data: sena, error: senaError } = await service
        .from('senas')
        .select('id')
        .eq('id', payload.sena_id)
        .maybeSingle();
      if (senaError) throw mapDbError(senaError, 'No se pudo consultar la seña.');
      if (!sena) throw new AdminHttpError(404, 'NOT_FOUND', 'La seña no existe.');

      const bucket = getMediaBucketConfig();
      const head = await headObject(MEDIA_BUCKET, payload.storage_path).catch((error) => {
        console.error('[admin-media] headObject failed:', error instanceof Error ? error.message : error);
        throw new AdminHttpError(500, 'INTERNAL_ERROR', 'No se pudo verificar el archivo en R2.');
      });
      if (!head.exists) {
        throw new AdminHttpError(404, 'UPLOAD_NOT_FOUND', 'El archivo no fue encontrado en almacenamiento.');
      }

      const realSize = head.size;
      const rawContentType = head.contentType;
      if (!Number.isFinite(realSize) || realSize <= 0) {
        await cleanupUploaded();
        throw new AdminHttpError(422, 'EMPTY_UPLOAD', 'El archivo subido está vacío.');
      }
      if (realSize > bucket.maxBytes) {
        await cleanupUploaded();
        throw new AdminHttpError(422, 'FILE_TOO_LARGE', 'El archivo supera el límite del bucket.');
      }
      if (
        !rawContentType ||
        !bucket.allowedMimes.includes(rawContentType) ||
        !isAllowedMediaMimeForTipo(payload.tipo_recurso, rawContentType)
      ) {
        await cleanupUploaded();
        throw new AdminHttpError(
          422,
          'INVALID_MIME',
          'El tipo MIME real del archivo no es compatible con el recurso elegido.',
        );
      }
      if (payload.tipo_recurso === 'IMAGEN' && payload.duracion_ms !== undefined && payload.duracion_ms !== null) {
        await cleanupUploaded();
        throw new AdminHttpError(422, 'VALIDATION_ERROR', 'Las imágenes no deben tener duración.');
      }

      let expectedFormat: UploadBinaryFormat | null = null;
      if (payload.tipo_recurso === 'IMAGEN') {
        const detected = expectedFormatForMime(rawContentType);
        expectedFormat = detected === 'webp' || detected === 'png' ? detected : null;
      } else {
        expectedFormat = rawContentType === 'video/mp4' ? 'mp4' : null;
      }
      if (!expectedFormat) {
        await cleanupUploaded();
        throw new AdminHttpError(422, 'INVALID_MIME', 'El formato del archivo no es compatible con el tipo de recurso.');
      }

      let prefix: Uint8Array | null;
      try {
        prefix = await getObjectPrefixBytes(MEDIA_BUCKET, payload.storage_path, MAGIC_PREFIX_BYTES);
      } catch (error) {
        console.error('[admin-media] signature read failed:', error instanceof Error ? error.message : error);
        throw new AdminHttpError(500, 'INTERNAL_ERROR', 'No se pudo verificar la firma binaria del archivo en R2.');
      }
      if (!prefix) {
        await cleanupUploaded();
        throw new AdminHttpError(404, 'UPLOAD_NOT_FOUND', 'El archivo no fue encontrado en almacenamiento.');
      }
      const signature = validateBinarySignature(expectedFormat, prefix);
      if (!signature.ok) {
        await cleanupUploaded();
        throw new AdminHttpError(
          422,
          'INVALID_FILE_SIGNATURE',
          signature.error ?? 'El archivo no corresponde al formato declarado.',
        );
      }

      let fullBuffer: ArrayBuffer | null;
      try {
        fullBuffer = await getObjectBytes(MEDIA_BUCKET, payload.storage_path);
      } catch (error) {
        console.error('[admin-media] hash read failed:', error instanceof Error ? error.message : error);
        throw new AdminHttpError(500, 'INTERNAL_ERROR', 'No se pudo verificar la integridad del archivo en R2.');
      }
      if (!fullBuffer) {
        await cleanupUploaded();
        throw new AdminHttpError(404, 'UPLOAD_NOT_FOUND', 'El archivo no fue encontrado en almacenamiento.');
      }
      const realSha = await sha256Hex(fullBuffer);
      if (realSha !== payload.sha256_hex) {
        await cleanupUploaded();
        throw new AdminHttpError(
          422,
          'HASH_MISMATCH',
          'La huella SHA-256 del archivo no coincide con la calculada en el navegador. Vuelve a seleccionarlo e inténtalo de nuevo.',
        );
      }

      if (payload.poster_path) {
        const posterHead = await headObject(MEDIA_BUCKET, payload.poster_path).catch((error) => {
          console.error('[admin-media] poster headObject failed:', error instanceof Error ? error.message : error);
          throw new AdminHttpError(500, 'INTERNAL_ERROR', 'No se pudo verificar la miniatura en R2.');
        });
        if (!posterHead.exists) {
          await cleanupUploaded();
          throw new AdminHttpError(422, 'POSTER_OBJECT_MISSING', 'La miniatura generada no fue encontrada en almacenamiento.');
        }
        if (!Number.isFinite(posterHead.size) || posterHead.size <= 0 || posterHead.size > MAX_POSTER_BYTES) {
          await cleanupUploaded();
          throw new AdminHttpError(422, 'INVALID_POSTER', 'La miniatura está vacía o supera el tamaño permitido (2 MiB).');
        }
        const posterExt: 'webp' | 'png' = payload.poster_path.toLowerCase().endsWith('.png') ? 'png' : 'webp';
        const posterMime = posterHead.contentType;
        const posterFormat = posterMime ? expectedFormatForMime(posterMime) : null;
        if (!posterMime || posterFormat !== posterExt) {
          await cleanupUploaded();
          throw new AdminHttpError(422, 'INVALID_POSTER', 'El tipo MIME real de la miniatura no coincide con su extensión.');
        }
        let posterPrefix: Uint8Array | null;
        try {
          posterPrefix = await getObjectPrefixBytes(MEDIA_BUCKET, payload.poster_path, MAGIC_PREFIX_BYTES);
        } catch (error) {
          console.error('[admin-media] poster signature read failed:', error instanceof Error ? error.message : error);
          throw new AdminHttpError(500, 'INTERNAL_ERROR', 'No se pudo verificar la firma binaria de la miniatura.');
        }
        if (!posterPrefix) {
          await cleanupUploaded();
          throw new AdminHttpError(422, 'POSTER_OBJECT_MISSING', 'La miniatura no fue encontrada en almacenamiento.');
        }
        const posterSig = validateBinarySignature(posterExt, posterPrefix);
        if (!posterSig.ok) {
          await cleanupUploaded();
          throw new AdminHttpError(
            422,
            'INVALID_POSTER_SIGNATURE',
            posterSig.error ?? 'La miniatura no tiene una firma WebP/PNG válida.',
          );
        }
      }

      let previousRow: MultimediaRow | null = null;
      if (payload.reemplaza_a_id) {
        const { data: oldData, error: oldError } = await service
          .from('multimedia_senas')
          .select('*')
          .eq('id', payload.reemplaza_a_id)
          .maybeSingle();
        if (oldError) throw mapDbError(oldError, 'No se pudo consultar el activo a reemplazar.');
        if (!oldData || (oldData as MultimediaRow).sena_id !== payload.sena_id) {
          await cleanupUploaded();
          throw new AdminHttpError(422, 'INVALID_REPLACE_TARGET', 'El activo a reemplazar no pertenece a la seña.');
        }
        previousRow = oldData as MultimediaRow;
      }

      const { data: rpcData, error: rpcError } = await service.rpc(
        'admin_confirmar_multimedia_idempotente',
        {
          p_idempotency_key: payload.idempotency_key,
          p_admin_id: ctx.userId,
          p_sena_id: payload.sena_id,
          p_tipo_recurso: payload.tipo_recurso,
          p_etiqueta: payload.etiqueta,
          p_storage_path: payload.storage_path,
          p_poster_path: payload.poster_path ?? null,
          p_mime_type: rawContentType,
          p_duracion_ms: payload.duracion_ms ?? null,
          p_tamano_bytes: Math.round(realSize),
          p_hash_sha256: realSha,
          p_es_referencial:
            payload.es_referencial ?? payload.tipo_recurso === 'IMAGEN',
          p_es_principal: payload.es_principal ?? false,
          p_orden: payload.orden ?? 0,
          p_reemplaza_a_id: payload.reemplaza_a_id ?? null,
        },
      );

      if (rpcError || !rpcData) {
        // Compensación segura: nunca borrar un objeto ya referenciado en PostgreSQL.
        const { data: existingRef } = await service
          .from('multimedia_senas')
          .select('id')
          .eq('storage_path', payload.storage_path)
          .maybeSingle();
        if (!existingRef) {
          await cleanupUploaded();
        }
        throw mapDbError(rpcError ?? {}, 'No se pudo persistir el registro multimedia.');
      }

      const item = rpcData as MultimediaRow;
      await registrarAuditoriaAdmin(service, {
        adminId: ctx.userId,
        accion: payload.reemplaza_a_id ? 'REEMPLAZAR_MULTIMEDIA' : 'REGISTRAR_MULTIMEDIA',
        entidad: 'multimedia_senas',
        entidadId: item.id,
        resumenAnterior: previousRow,
        resumenNuevo: item,
        motivo: payload.motivo ?? null,
      });
      return jsonOk({ item: withPublicUrl(item) }, origin);
    }

    // -------------------------------------------------- POST resolve-glosas
    if (req.method === 'POST' && action === 'resolve-glosas') {
      const payload = await parseJsonBody(req, resolveGlosasSchema);
      const pageSize = 500;
      const senas: SenaGlosaOption[] = [];
      const categoriaNombres = new Map<string, string>();
      for (let from = 0; from < 20000; from += pageSize) {
        const { data, error } = await service
          .from('senas')
          .select('id, glosa, nombre_comun, categoria_id, activo')
          .order('id', { ascending: true })
          .range(from, from + pageSize - 1);
        if (error) {
          throw mapDbError(error, 'No se pudieron consultar las señas para emparejar archivos.');
        }
        const rows = (Array.isArray(data) ? data : []) as SenaGlosaOption[];
        senas.push(...rows);
        if (rows.length < pageSize) break;
      }
      for (let from = 0; from < 5000; from += pageSize) {
        const { data, error } = await service
          .from('categorias')
          .select('id, nombre')
          .order('id', { ascending: true })
          .range(from, from + pageSize - 1);
        if (error) {
          throw mapDbError(error, 'No se pudieron consultar las categorías.');
        }
        const rows = (Array.isArray(data) ? data : []) as Array<{
          id: string;
          nombre: string;
        }>;
        for (const row of rows) categoriaNombres.set(row.id, row.nombre);
        if (rows.length < pageSize) break;
      }
      const resolution = resolveGlosaMatches(payload.glosas, senas, categoriaNombres);
      const matchedIds = Array.from(
        new Set(
          Object.values(resolution.coincidencias)
            .filter((match): match is NonNullable<typeof match> => Boolean(match))
            .map((match) => match.sena_id),
        ),
      );
      const mediaBySena = new Map<string, Array<Record<string, unknown>>>();
      if (matchedIds.length > 0) {
        const { data: mediaData, error: mediaError } = await service
          .from('multimedia_senas')
          .select('id, sena_id, tipo_recurso, etiqueta, orden, activo')
          .in('sena_id', matchedIds)
          .order('orden', { ascending: true });
        if (mediaError) {
          throw mapDbError(mediaError, 'No se pudo consultar la multimedia existente de las señas.');
        }
        for (const row of (Array.isArray(mediaData) ? mediaData : []) as Array<{
          id: string;
          sena_id: string;
          tipo_recurso: string;
          etiqueta: string;
          orden: number;
          activo: boolean;
        }>) {
          const bucket = mediaBySena.get(row.sena_id) ?? [];
          bucket.push({
            id: row.id,
            tipo_recurso: row.tipo_recurso,
            etiqueta: row.etiqueta,
            orden: row.orden,
            activo: row.activo,
          });
          mediaBySena.set(row.sena_id, bucket);
        }
      }
      const coincidencias: Record<string, unknown> = {};
      for (const [key, match] of Object.entries(resolution.coincidencias)) {
        coincidencias[key] = match
          ? { ...match, media: mediaBySena.get(match.sena_id) ?? [] }
          : null;
      }
      return jsonOk(
        { coincidencias, ambiguos: resolution.ambiguos },
        origin,
      );
    }

    // -------------------------------------------------- POST discard-upload
    if (req.method === 'POST' && action === 'discard-upload') {
      const payload = await parseJsonBody(req, discardUploadSchema);
      const paths = [
        payload.storage_path,
        ...(payload.poster_path ? [payload.poster_path] : []),
      ];
      for (const path of paths) {
        if (!SAFE_UPLOAD_PATH_PATTERN.test(path)) {
          throw new AdminHttpError(
            422,
            'INVALID_STORAGE_PATH',
            'La ruta a descartar no corresponde a una subida administrativa válida.',
          );
        }
      }
      const [byStorage, byPoster] = await Promise.all([
        service
          .from('multimedia_senas')
          .select('storage_path, poster_path')
          .in('storage_path', paths),
        service
          .from('multimedia_senas')
          .select('storage_path, poster_path')
          .in('poster_path', paths),
      ]);
      if (byStorage.error) {
        throw mapDbError(byStorage.error, 'No se pudieron verificar las referencias multimedia.');
      }
      if (byPoster.error) {
        throw mapDbError(byPoster.error, 'No se pudieron verificar las referencias de pósters.');
      }
      const referenced = new Set<string>();
      for (const row of [
        ...(Array.isArray(byStorage.data) ? byStorage.data : []),
        ...(Array.isArray(byPoster.data) ? byPoster.data : []),
      ] as Array<{ storage_path: string | null; poster_path: string | null }>) {
        if (row.storage_path) referenced.add(row.storage_path);
        if (row.poster_path) referenced.add(row.poster_path);
      }
      const orphans = paths.filter((path) => !referenced.has(path));
      if (orphans.length > 0) {
        try {
          await deleteObjects(MEDIA_BUCKET, orphans);
        } catch (error) {
          console.error(
            '[admin-media] discardUploaded failed:',
            error instanceof Error ? error.message : error,
          );
          throw new AdminHttpError(
            500,
            'INTERNAL_ERROR',
            'No se pudo limpiar el archivo descartado en almacenamiento.',
          );
        }
        await registrarAuditoriaAdmin(service, {
          adminId: ctx.userId,
          accion: 'DESCARTAR_SUBIDA_MULTIMEDIA',
          entidad: 'multimedia_senas',
          entidadId: null,
          resumenNuevo: { removedPaths: orphans, checkedPaths: paths },
          motivo: payload.motivo ?? 'Limpieza compensatoria de subida fallida o cancelada',
        });
      }
      return jsonOk({ removed: orphans.length > 0, removedPaths: orphans }, origin);
    }

    // ---------------------------------------------------- POST cleanup-orphans
    if (req.method === 'POST' && action === 'cleanup-orphans') {
      const payload = await parseJsonBody(req, cleanupSchema);
      const prefix = payload.sena_id ? `senas/${payload.sena_id}` : 'senas';
      const storagePaths = await listFolderRecursive(prefix);
      if (storagePaths.length === 0) {
        return jsonOk({ removed: [], removedCount: 0, checked: 0 }, origin);
      }
      let refQuery = service.from('multimedia_senas').select('storage_path, poster_path');
      if (payload.sena_id) {
        refQuery = refQuery.eq('sena_id', payload.sena_id);
      }
      const { data: refs, error: refError } = await refQuery;
      if (refError) throw mapDbError(refError, 'No se pudieron consultar las referencias multimedia.');
      const referenced = new Set<string>();
      for (const row of (Array.isArray(refs) ? refs : []) as Array<{
        storage_path: string;
        poster_path: string | null;
      }>) {
        if (row.storage_path) referenced.add(row.storage_path);
        if (row.poster_path) referenced.add(row.poster_path);
      }
      const orphans = storagePaths.filter((p) => !referenced.has(p));
      const removed: string[] = [];
      for (let i = 0; i < orphans.length; i += 100) {
        const chunk = orphans.slice(i, i + 100);
        try {
          await deleteObjects(MEDIA_BUCKET, chunk);
        } catch (removeError) {
          console.error('[admin-media] remove orphans failed:', removeError instanceof Error ? removeError.message : removeError);
          throw new AdminHttpError(500, 'INTERNAL_ERROR', 'No se pudieron limpiar todos los objetos huérfanos.');
        }
        removed.push(...chunk);
      }
      await registrarAuditoriaAdmin(service, {
        adminId: ctx.userId,
        accion: 'LIMPIAR_HUERFANOS_MULTIMEDIA',
        entidad: 'multimedia_senas',
        entidadId: payload.sena_id ?? null,
        resumenNuevo: { removedCount: removed.length, prefix },
        motivo: payload.motivo ?? null,
      });
      return jsonOk({ removed, removedCount: removed.length, checked: storagePaths.length }, origin);
    }

    // ----------------------------------------------------- PATCH metadata
    if (req.method === 'PATCH' && action === 'metadata') {
      const payload = await parseJsonBody(req, metadataPatchSchema);
      validatePosterPath(payload.poster_path);
      const { data: existingData, error: findError } = await service
        .from('multimedia_senas')
        .select('*')
        .eq('id', payload.id)
        .maybeSingle();
      if (findError) throw mapDbError(findError, 'No se pudo consultar el activo.');
      if (!existingData) throw new AdminHttpError(404, 'NOT_FOUND', 'El activo multimedia no existe.');
      const existing = existingData as MultimediaRow;

      if (
        existing.tipo_recurso === 'IMAGEN' &&
        payload.duracion_ms !== undefined &&
        payload.duracion_ms !== null
      ) {
        throw new AdminHttpError(422, 'VALIDATION_ERROR', 'Las imágenes no deben tener duración.');
      }

      const patch: Record<string, unknown> = {};
      if (payload.etiqueta !== undefined) patch.etiqueta = payload.etiqueta;
      if (payload.poster_path !== undefined) patch.poster_path = payload.poster_path;
      if (payload.duracion_ms !== undefined) patch.duracion_ms = payload.duracion_ms;
      if (payload.es_referencial !== undefined) patch.es_referencial = payload.es_referencial;
      if (payload.orden !== undefined) patch.orden = payload.orden;
      if (payload.activo !== undefined) patch.activo = payload.activo;
      if (payload.es_principal !== undefined) patch.es_principal = payload.es_principal;
      if (payload.activo === false) patch.es_principal = false;
      if (Object.keys(patch).length === 0) {
        throw new AdminHttpError(400, 'EMPTY_PATCH', 'No se enviaron cambios para el activo.');
      }

      // Verificación optimista antes de tocar otros registros (p. ej. principal).
      const { data: freshRow, error: freshError } = await service
        .from('multimedia_senas')
        .select('id')
        .eq('id', payload.id)
        .eq('updated_at', payload.expected_updated_at)
        .maybeSingle();
      if (freshError) throw mapDbError(freshError, 'No se pudo verificar la versión del activo multimedia.');
      if (!freshRow) throw staleUpdateError();

      if (payload.es_principal === true && payload.activo !== false) {
        const { error: clearError } = await service
          .from('multimedia_senas')
          .update({ es_principal: false })
          .eq('sena_id', existing.sena_id)
          .eq('es_principal', true)
          .neq('id', payload.id);
        if (clearError) throw mapDbError(clearError, 'No se pudo actualizar el activo principal.');
      }

      const { data, error } = await service
        .from('multimedia_senas')
        .update(patch)
        .eq('id', payload.id)
        .eq('updated_at', payload.expected_updated_at)
        .select('*')
        .maybeSingle();
      if (error) throw mapDbError(error, 'No se pudo actualizar el activo multimedia.');
      if (!data) throw staleUpdateError();
      const item = data as MultimediaRow;
      const activeChanged = payload.activo !== undefined && payload.activo !== existing.activo;
      const accion = activeChanged
        ? payload.activo
          ? 'REACTIVAR_MULTIMEDIA'
          : 'DESACTIVAR_MULTIMEDIA'
        : 'EDITAR_MULTIMEDIA';
      await registrarAuditoriaAdmin(service, {
        adminId: ctx.userId,
        accion,
        entidad: 'multimedia_senas',
        entidadId: item.id,
        resumenAnterior: existing,
        resumenNuevo: item,
        motivo: payload.motivo ?? null,
      });
      return jsonOk({ item: withPublicUrl(item) }, origin);
    }

    // -------------------------------------------------------------- DELETE
    if (req.method === 'DELETE') {
      const payload = await parseJsonBody(req, deleteMediaSchema);
      const { data, error } = await service.rpc('admin_eliminar_multimedia', {
        p_admin_id: ctx.userId,
        p_media_id: payload.id,
        p_motivo: payload.motivo,
        p_expected_updated_at: payload.expected_updated_at ?? null,
      });
      if (error) {
        if (error.code === 'P0013') throw staleUpdateError();
        if (error.code === '22023') {
          throw new AdminHttpError(422, 'VALIDATION_ERROR', 'El motivo debe tener entre 5 y 300 caracteres.');
        }
        throw mapDbError(error, 'No se pudo eliminar el archivo multimedia.');
      }
      const result = (data ?? { eliminadaId: payload.id }) as {
        eliminadaId?: string;
        senaId?: string;
        promovidoPrincipalId?: string | null;
        rutasR2?: unknown;
      };
      const keys = Array.isArray(result.rutasR2)
        ? result.rutasR2.filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
        : [];
      if (keys.length > 0) {
        try {
          await deleteObjects(MEDIA_BUCKET, keys);
        } catch (delError) {
          console.error(
            '[admin-media] cleanup R2 after delete failed:',
            delError instanceof Error ? delError.message : delError,
          );
        }
      }
      return jsonOk(result, origin);
    }

    throw new AdminHttpError(405, 'METHOD_NOT_ALLOWED', 'Método o acción no permitidos.');
  } catch (error) {
    return toErrorResponse(error, origin);
  }
});
