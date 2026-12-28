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
  sanitizeSearchTerm,
  searchAccentInsensitiveIds,
} from '../_shared/admin/pagination.ts';
import {
  deleteObjects,
  getObjectBytes,
  headObject,
  presignPutObject,
} from '../_shared/r2.ts';
import {
  MODEL_BUCKET,
  MODEL_MIME_ALLOWED,
  MODELO_TIPOS,
  MODEL_VERSION_REGEX,
  MAX_LABELS_BYTES,
  MAX_MODEL_BYTES,
  LABELS_MIME_ALLOWED,
  isValidSha256Hex,
  parseLabelsText,
  sanitizePathSegment,
} from '../_shared/admin/catalogRules.ts';
import { validateBinarySignature } from '../_shared/admin/fileSignatures.ts';

const uuidSchema = z.string().uuid();

const nullableNotes = z
  .string()
  .max(2000)
  .nullable()
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  });

const baseModelSchema = z.object({
  tipo_modelo: z.enum(MODELO_TIPOS),
  version_codigo: z
    .string()
    .trim()
    .min(5)
    .max(20)
    .regex(MODEL_VERSION_REGEX, 'Usa versionado semántico (ej. 1.0.0).'),
  notas_cambio: nullableNotes,
  categorias_cubiertas: z
    .array(uuidSchema)
    .min(1, 'Selecciona al menos una categoría cubierta.')
    .max(100)
    .refine((ids) => new Set(ids).size === ids.length, 'Categorías duplicadas.'),
  exactitud: z.number().min(0).max(1).nullable().optional(),
  macro_f1: z.number().min(0).max(1).nullable().optional(),
});

const prepareSchema = baseModelSchema.extend({
  archivos: z.object({
    modelo: z.object({
      file_name: z.string().trim().min(1).max(200),
      tamano_bytes: z.number().int().positive(),
    }),
    labels: z.object({
      file_name: z.string().trim().min(1).max(200),
      tamano_bytes: z.number().int().positive(),
    }),
  }),
});

const confirmSchema = baseModelSchema.extend({
  idempotency_key: z.string().trim().min(8).max(120),
  archivos: z.object({
    modelo: z.object({ storage_path: z.string().trim().min(5).max(300) }),
    labels: z.object({ storage_path: z.string().trim().min(5).max(300) }),
  }),
});

const activateSchema = z.object({
  id: uuidSchema,
  motivo: z.string().trim().max(300).optional(),
});

const rollbackSchema = z.object({
  tipo_modelo: z.enum(MODELO_TIPOS),
  motivo: z.string().trim().max(300).optional(),
});

type ModeloRow = {
  id: string;
  version_codigo: string;
  tipo_modelo: string;
  modelo_path: string;
  modelo_sha256: string;
  labels_path: string;
  num_clases: number;
  tamano_bytes: number;
  es_vigente: boolean;
  notas_cambio: string | null;
  categorias_cubiertas: string[];
  exactitud: number | null;
  macro_f1: number | null;
  created_at: string;
  updated_at: string;
};

type VigenteResumenRow = {
  id: string;
  version_codigo: string;
  tipo_modelo: string;
  modelo_sha256: string;
  num_clases: number;
  tamano_bytes: number;
  updated_at: string;
};

function buildResumenVigentes(vRows: VigenteResumenRow[]) {
  return {
    estatico_alfabeto:
      vRows.find((r) => r.tipo_modelo === 'ESTATICO_ALFABETO') ?? null,
    estatico_numeros:
      vRows.find((r) => r.tipo_modelo === 'ESTATICO_NUMEROS') ?? null,
    dinamico: vRows.find((r) => r.tipo_modelo === 'DINAMICO') ?? null,
    cortesia_cuerpo:
      vRows.find((r) => r.tipo_modelo === 'CORTESIA_CUERPO') ?? null,
    estatico: vRows.find((r) => r.tipo_modelo === 'ESTATICO') ?? null,
  };
}

function isModeloTipoFilter(value: string | null): value is (typeof MODELO_TIPOS)[number] {
  return value !== null && (MODELO_TIPOS as readonly string[]).includes(value);
}

function mapDbError(error: { code?: string; message?: string }, fallback: string): AdminHttpError {
  switch (error.code) {
    case '23505':
      return new AdminHttpError(409, 'DUPLICATE_VERSION', 'Ya existe un modelo con ese código de versión.');
    case '23514':
      return new AdminHttpError(422, 'VALIDATION_ERROR', 'Los datos del modelo no cumplen las restricciones.');
    case 'P0002':
      return new AdminHttpError(404, 'NOT_FOUND', 'El modelo solicitado no existe.');
    case 'P0005':
      return new AdminHttpError(409, 'IDEMPOTENCY_CONFLICT', 'La clave de idempotencia ya fue utilizada en otra operación.');
    default:
      console.error('[admin-ai-models] db error:', error.code);
      return new AdminHttpError(500, 'INTERNAL_ERROR', fallback);
  }
}

function getModelBucketConfig(): {
  maxBytes: number;
  allowedMimes: string[];
} {
  return {
    maxBytes: MAX_MODEL_BYTES,
    allowedMimes: [...MODEL_MIME_ALLOWED],
  };
}

function assertVersionFolders(
  tipoModelo: string,
  versionCodigo: string,
): { folder: string; tipoFolder: string; versionSegment: string } {
  const tipoFolder = tipoModelo.toLowerCase();
  const versionSegment = sanitizePathSegment(versionCodigo);
  return { folder: `${tipoFolder}/${versionSegment}`, tipoFolder, versionSegment };
}

function assertModelPath(path: string, expectedPrefix: string, extension: 'tflite' | 'txt'): void {
  const escaped = expectedPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escaped}/[A-Za-z0-9-]+\\.${extension}$`);
  if (!pattern.test(path)) {
    throw new AdminHttpError(
      422,
      'INVALID_STORAGE_PATH',
      'La ruta del artefacto no corresponde a una subida autorizada.',
    );
  }
}

async function validateCategoriasExistentes(
  service: AdminServiceClient,
  categorias: string[],
): Promise<void> {
  const { data, error } = await service
    .from('categorias')
    .select('id')
    .in('id', categorias);
  if (error) throw mapDbError(error, 'No se pudieron validar las categorías cubiertas.');
  const rows = (Array.isArray(data) ? data : []) as Array<{ id: string }>;
  if (rows.length !== categorias.length) {
    throw new AdminHttpError(
      422,
      'INVALID_CATEGORIES',
      'Una o más categorías cubiertas no existen en el catálogo.',
    );
  }
}

async function assertVersionUnica(
  service: AdminServiceClient,
  tipoModelo: string,
  versionCodigo: string,
): Promise<void> {
  const { data, error } = await service
    .from('versiones_modelo_ia')
    .select('id')
    .eq('tipo_modelo', tipoModelo)
    .eq('version_codigo', versionCodigo)
    .maybeSingle();
  if (error) throw mapDbError(error, 'No se pudo validar el código de versión.');
  if (data) {
    throw new AdminHttpError(
      409,
      'DUPLICATE_VERSION',
      'Ya existe un modelo de ese tipo con ese código de versión.',
    );
  }
}

async function verifyStoredModel(
  row: ModeloRow,
): Promise<{ size: number; labels: string[] }> {
  if (
    !row.modelo_path ||
    !row.labels_path ||
    !isValidSha256Hex(row.modelo_sha256) ||
    !row.num_clases ||
    row.num_clases <= 0
  ) {
    throw new AdminHttpError(422, 'INVALID_MODEL', 'El modelo no tiene artefacto o etiquetas válidas.');
  }

  const [modelHead, labelsHead] = await Promise.all([
    headObject(MODEL_BUCKET, row.modelo_path),
    headObject(MODEL_BUCKET, row.labels_path),
  ]).catch((error) => {
    console.error('[admin-ai-models] R2 headObject failed:', error instanceof Error ? error.message : error);
    throw new AdminHttpError(500, 'INTERNAL_ERROR', 'No se pudo verificar el modelo en R2.');
  });

  if (!modelHead.exists) {
    throw new AdminHttpError(422, 'MODEL_OBJECT_MISSING', 'El artefacto del modelo no existe en almacenamiento.');
  }
  if (Number.isFinite(modelHead.size) && modelHead.size > 0 && modelHead.size !== row.tamano_bytes) {
    throw new AdminHttpError(422, 'MODEL_SIZE_MISMATCH', 'El tamaño real del modelo no coincide con el registrado.');
  }

  if (!labelsHead.exists) {
    throw new AdminHttpError(422, 'LABELS_OBJECT_MISSING', 'El archivo de etiquetas no existe en almacenamiento.');
  }

  const [modelBuffer, labelsBuffer] = await Promise.all([
    getObjectBytes(MODEL_BUCKET, row.modelo_path),
    getObjectBytes(MODEL_BUCKET, row.labels_path),
  ]).catch((error) => {
    console.error('[admin-ai-models] R2 getObjectBytes failed:', error instanceof Error ? error.message : error);
    throw new AdminHttpError(500, 'INTERNAL_ERROR', 'No se pudieron leer los artefactos del modelo desde R2.');
  });

  if (!modelBuffer) {
    throw new AdminHttpError(422, 'MODEL_OBJECT_MISSING', 'No se pudo leer el artefacto del modelo.');
  }
  const modelSize =
    Number.isFinite(modelHead.size) && modelHead.size > 0
      ? modelHead.size
      : modelBuffer.byteLength;
  if (modelSize <= 0) {
    throw new AdminHttpError(422, 'MODEL_OBJECT_EMPTY', 'El artefacto del modelo está vacío.');
  }
  if (modelSize !== row.tamano_bytes) {
    throw new AdminHttpError(422, 'MODEL_SIZE_MISMATCH', 'El tamaño real del modelo no coincide con el registrado.');
  }
  const modelSignature = validateBinarySignature('tflite', new Uint8Array(modelBuffer));
  if (!modelSignature.ok) {
    throw new AdminHttpError(
      422,
      'INVALID_FILE_SIGNATURE',
      modelSignature.error ?? 'El artefacto no es un archivo TensorFlow Lite válido.',
    );
  }
  const realSha = await sha256Hex(modelBuffer);
  if (realSha !== row.modelo_sha256) {
    throw new AdminHttpError(
      422,
      'HASH_MISMATCH',
      'El hash SHA-256 real del modelo no coincide con el registrado. No se puede activar.',
    );
  }

  if (!labelsBuffer) {
    throw new AdminHttpError(422, 'LABELS_OBJECT_MISSING', 'No se pudo leer el archivo de etiquetas.');
  }
  if (labelsBuffer.byteLength <= 0) {
    throw new AdminHttpError(422, 'LABELS_OBJECT_EMPTY', 'El archivo de etiquetas está vacío.');
  }
  const labelsSignature = validateBinarySignature('utf8-text', new Uint8Array(labelsBuffer));
  if (!labelsSignature.ok) {
    throw new AdminHttpError(
      422,
      'INVALID_FILE_SIGNATURE',
      labelsSignature.error ?? 'El archivo de etiquetas no es texto plano UTF-8 válido.',
    );
  }
  const labelsText = new TextDecoder().decode(labelsBuffer);
  const parsedLabels = parseLabelsText(labelsText);
  if (parsedLabels.errors.length > 0) {
    throw new AdminHttpError(422, 'INVALID_LABELS', parsedLabels.errors.join(' '));
  }
  if (parsedLabels.labels.length !== row.num_clases) {
    throw new AdminHttpError(
      422,
      'LABELS_MISMATCH',
      'El número de etiquetas no coincide con las clases registradas.',
    );
  }
  return { size: modelSize, labels: parsedLabels.labels };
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
    const minRole = req.method === 'GET' ? 'EDITOR' : 'SUPER_ADMIN';
    const ctx = await requireAdminRequest(
      req,
      { minRole },
      createSupabaseGuardDeps(service),
    );
    if (
      !consumeRateLimit(`${ctx.userId}:admin-ai-models`, {
        limit: 60,
        windowMs: 60_000,
      })
    ) {
      throw new AdminHttpError(429, 'RATE_LIMITED', 'Demasiadas solicitudes. Espera un momento.');
    }

    const url = new URL(req.url);
    const action = url.searchParams.get('action');

    // ------------------------------------------------------------------ GET
    if (req.method === 'GET') {
      const id = url.searchParams.get('id');
      if (id) {
        if (!uuidSchema.safeParse(id).success) {
          throw new AdminHttpError(400, 'INVALID_ID', 'Identificador de modelo inválido.');
        }
        const { data, error } = await service
          .from('versiones_modelo_ia')
          .select('*')
          .eq('id', id)
          .maybeSingle();
        if (error) throw mapDbError(error, 'No se pudo consultar el modelo IA.');
        if (!data) throw new AdminHttpError(404, 'NOT_FOUND', 'El modelo solicitado no existe.');
        return jsonOk({ item: data as ModeloRow }, origin);
      }

      const tipo = url.searchParams.get('tipo_modelo');
      const q = sanitizeSearchTerm(url.searchParams.get('q'), 50);
      const { page, pageSize, from, to } = parsePaginationParams(url);

      let matchedIds: string[] | null = null;
      if (q) {
        matchedIds = await searchAccentInsensitiveIds(service, 'modelos', q);
        if (matchedIds && matchedIds.length === 0) {
          const { data: vigentes } = await service
            .from('versiones_modelo_ia')
            .select(
              'id, version_codigo, tipo_modelo, modelo_sha256, num_clases, tamano_bytes, updated_at',
            )
            .eq('es_vigente', true);
          const vRows = (Array.isArray(vigentes) ? vigentes : []) as VigenteResumenRow[];
          return jsonOk(
            {
              ...buildPaginatedResult([], page, pageSize, 0),
              bucket: MODEL_BUCKET,
              resumenVigentes: buildResumenVigentes(vRows),
            },
            origin,
          );
        }
      }

      const MODELO_LIST_SELECT =
        'id, version_codigo, tipo_modelo, modelo_sha256, num_clases, tamano_bytes, es_vigente, categorias_cubiertas, exactitud, macro_f1, created_at, updated_at';
      let query = service
        .from('versiones_modelo_ia')
        .select(MODELO_LIST_SELECT, { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(from, to);
      if (matchedIds) query = query.in('id', matchedIds);
      if (isModeloTipoFilter(tipo)) {
        query = query.eq('tipo_modelo', tipo);
      }
      const [{ data, error, count }, { data: vigentesData }] = await Promise.all([
        query,
        service
          .from('versiones_modelo_ia')
          .select(
            'id, version_codigo, tipo_modelo, modelo_sha256, num_clases, tamano_bytes, updated_at',
          )
          .eq('es_vigente', true),
      ]);
      if (error) throw mapDbError(error, 'No se pudieron listar los modelos IA.');
      const items = (Array.isArray(data) ? data : []) as Array<Record<string, unknown>>;
      const total = typeof count === 'number' ? count : items.length;
      const vRows = (Array.isArray(vigentesData) ? vigentesData : []) as VigenteResumenRow[];
      return jsonOk(
        {
          ...buildPaginatedResult(items, page, pageSize, total),
          bucket: MODEL_BUCKET,
          resumenVigentes: buildResumenVigentes(vRows),
        },
        origin,
      );
    }

    // ---------------------------------------------------- POST prepare
    if (req.method === 'POST' && action === 'prepare') {
      const payload = await parseJsonBody(req, prepareSchema);
      if (!payload.archivos.modelo.file_name.toLowerCase().endsWith('.tflite')) {
        throw new AdminHttpError(422, 'INVALID_MODEL_FILE', 'El artefacto del modelo debe ser un archivo .tflite.');
      }
      if (!payload.archivos.labels.file_name.toLowerCase().endsWith('.txt')) {
        throw new AdminHttpError(422, 'INVALID_LABELS_FILE', 'El archivo de etiquetas debe ser un .txt.');
      }
      const bucket = getModelBucketConfig();
      if (payload.archivos.modelo.tamano_bytes > bucket.maxBytes) {
        throw new AdminHttpError(422, 'FILE_TOO_LARGE', `El modelo supera el límite de ${bucket.maxBytes} bytes.`);
      }
      if (payload.archivos.labels.tamano_bytes > MAX_LABELS_BYTES) {
        throw new AdminHttpError(422, 'LABELS_TOO_LARGE', 'El archivo de etiquetas supera 1 MB.');
      }
      await validateCategoriasExistentes(service, payload.categorias_cubiertas);
      await assertVersionUnica(service, payload.tipo_modelo, payload.version_codigo);

      const { folder } = assertVersionFolders(payload.tipo_modelo, payload.version_codigo);
      const modelPath = `${folder}/${crypto.randomUUID()}.tflite`;
      const labelsPath = `${folder}/${crypto.randomUUID()}.txt`;
      let modelSigned: { signedUrl: string; expiresInSeconds: number; cacheControl: string };
      let labelsSigned: { signedUrl: string; expiresInSeconds: number; cacheControl: string };
      try {
        [modelSigned, labelsSigned] = await Promise.all([
          presignPutObject(MODEL_BUCKET, modelPath, 3600),
          presignPutObject(MODEL_BUCKET, labelsPath, 3600),
        ]);
      } catch (signError) {
        console.error('[admin-ai-models] presignPutObject failed:', signError instanceof Error ? signError.message : signError);
        throw new AdminHttpError(500, 'INTERNAL_ERROR', 'No se pudieron preparar las URLs de subida.');
      }
      return jsonOk(
        {
          bucket: MODEL_BUCKET,
          tipo_modelo: payload.tipo_modelo,
          version_codigo: payload.version_codigo,
          archivos: {
            modelo: {
              path: modelPath,
              token: '',
              signedUrl: modelSigned.signedUrl,
              cacheControl: modelSigned.cacheControl,
            },
            labels: {
              path: labelsPath,
              token: '',
              signedUrl: labelsSigned.signedUrl,
              cacheControl: labelsSigned.cacheControl,
            },
          },
        },
        origin,
      );
    }

    // ---------------------------------------------------- POST confirm
    if (req.method === 'POST' && action === 'confirm') {
      const payload = await parseJsonBody(req, confirmSchema);
      const { folder } = assertVersionFolders(payload.tipo_modelo, payload.version_codigo);
      const modelPath = payload.archivos.modelo.storage_path;
      const labelsPath = payload.archivos.labels.storage_path;
      assertModelPath(modelPath, folder, 'tflite');
      assertModelPath(labelsPath, folder, 'txt');
      if (modelPath === labelsPath) {
        throw new AdminHttpError(422, 'INVALID_STORAGE_PATH', 'Las rutas de modelo y etiquetas deben ser distintas.');
      }

      await validateCategoriasExistentes(service, payload.categorias_cubiertas);
      await assertVersionUnica(service, payload.tipo_modelo, payload.version_codigo);

      const bucket = getModelBucketConfig();
      const compensate = async () => {
        await deleteObjects(MODEL_BUCKET, [modelPath, labelsPath]).catch(() => undefined);
      };

      let inserted = false;
      try {
        const [modelHead, labelsHead] = await Promise.all([
          headObject(MODEL_BUCKET, modelPath),
          headObject(MODEL_BUCKET, labelsPath),
        ]);
        if (!modelHead.exists) {
          throw new AdminHttpError(422, 'MODEL_OBJECT_MISSING', 'El artefacto del modelo no fue encontrado en almacenamiento.');
        }
        if (!labelsHead.exists) {
          throw new AdminHttpError(422, 'LABELS_OBJECT_MISSING', 'El archivo de etiquetas no fue encontrado en almacenamiento.');
        }
        if (Number.isFinite(modelHead.size) && modelHead.size > bucket.maxBytes) {
          throw new AdminHttpError(422, 'FILE_TOO_LARGE', 'El modelo supera el límite del bucket.');
        }
        if (Number.isFinite(labelsHead.size) && labelsHead.size > MAX_LABELS_BYTES) {
          throw new AdminHttpError(422, 'LABELS_TOO_LARGE', 'El archivo de etiquetas supera 1 MB.');
        }

        const modelMime = modelHead.contentType;
        const labelsMime = labelsHead.contentType;
        if (!modelMime || (!bucket.allowedMimes.includes(modelMime) && !MODEL_MIME_ALLOWED.includes(modelMime))) {
          throw new AdminHttpError(422, 'INVALID_MIME', 'El tipo MIME real del modelo no está permitido.');
        }
        if (!labelsMime || (!bucket.allowedMimes.includes(labelsMime) && !LABELS_MIME_ALLOWED.includes(labelsMime))) {
          throw new AdminHttpError(422, 'INVALID_MIME', 'El tipo MIME real de las etiquetas no está permitido.');
        }

        const [modelBuffer, labelsBuffer] = await Promise.all([
          getObjectBytes(MODEL_BUCKET, modelPath),
          getObjectBytes(MODEL_BUCKET, labelsPath),
        ]);
        if (!modelBuffer) {
          throw new AdminHttpError(422, 'MODEL_OBJECT_MISSING', 'No se pudo leer el artefacto del modelo.');
        }
        const modelSize =
          Number.isFinite(modelHead.size) && modelHead.size > 0
            ? modelHead.size
            : modelBuffer.byteLength;
        if (!Number.isFinite(modelSize) || modelSize <= 0) {
          throw new AdminHttpError(422, 'MODEL_OBJECT_EMPTY', 'El artefacto del modelo está vacío.');
        }
        if (modelSize > bucket.maxBytes) {
          throw new AdminHttpError(422, 'FILE_TOO_LARGE', 'El modelo supera el límite del bucket.');
        }
        const modelSignature = validateBinarySignature('tflite', new Uint8Array(modelBuffer));
        if (!modelSignature.ok) {
          throw new AdminHttpError(
            422,
            'INVALID_FILE_SIGNATURE',
            modelSignature.error ?? 'El artefacto no es un archivo TensorFlow Lite válido.',
          );
        }
        const modelSha = await sha256Hex(modelBuffer);

        if (!labelsBuffer) {
          throw new AdminHttpError(422, 'LABELS_OBJECT_MISSING', 'No se pudo leer el archivo de etiquetas.');
        }
        const labelsSize =
          Number.isFinite(labelsHead.size) && labelsHead.size > 0
            ? labelsHead.size
            : labelsBuffer.byteLength;
        if (!Number.isFinite(labelsSize) || labelsSize <= 0) {
          throw new AdminHttpError(422, 'LABELS_OBJECT_EMPTY', 'El archivo de etiquetas está vacío.');
        }
        if (labelsSize > MAX_LABELS_BYTES) {
          throw new AdminHttpError(422, 'LABELS_TOO_LARGE', 'El archivo de etiquetas supera 1 MB.');
        }
        const labelsSignature = validateBinarySignature('utf8-text', new Uint8Array(labelsBuffer));
        if (!labelsSignature.ok) {
          throw new AdminHttpError(
            422,
            'INVALID_FILE_SIGNATURE',
            labelsSignature.error ?? 'El archivo de etiquetas no es texto plano UTF-8 válido.',
          );
        }
        const parsedLabels = parseLabelsText(new TextDecoder().decode(labelsBuffer));
        if (parsedLabels.errors.length > 0) {
          throw new AdminHttpError(422, 'INVALID_LABELS', parsedLabels.errors.join(' '));
        }

        const { data: rpcData, error } = await service.rpc(
          'admin_confirmar_modelo_ia_idempotente',
          {
            p_idempotency_key: payload.idempotency_key,
            p_admin_id: ctx.userId,
            p_version_codigo: payload.version_codigo,
            p_tipo_modelo: payload.tipo_modelo,
            p_modelo_path: modelPath,
            p_modelo_sha256: modelSha,
            p_labels_path: labelsPath,
            p_num_clases: parsedLabels.labels.length,
            p_tamano_bytes: Math.round(modelSize),
            p_notas_cambio: payload.notas_cambio ?? null,
            p_categorias_cubiertas: payload.categorias_cubiertas,
            p_exactitud: payload.exactitud ?? null,
            p_macro_f1: payload.macro_f1 ?? null,
          },
        );
        if (error || !rpcData) throw mapDbError(error ?? {}, 'No se pudo registrar el modelo de IA.');
        inserted = true;
        const item = rpcData as ModeloRow;
        await registrarAuditoriaAdmin(service, {
          adminId: ctx.userId,
          accion: 'REGISTRAR_MODELO_IA',
          entidad: 'versiones_modelo_ia',
          entidadId: item.id,
          resumenNuevo: {
            id: item.id,
            versionCodigo: item.version_codigo,
            tipoModelo: item.tipo_modelo,
            sha256: item.modelo_sha256,
            numClases: item.num_clases,
            tamanoBytes: item.tamano_bytes,
          },
        });
        return jsonOk({ item }, origin);
      } catch (error) {
        if (!inserted) {
          // Compensación segura: no borrar si otro request ya persistió el modelo.
          const { data: existingRef } = await service
            .from('versiones_modelo_ia')
            .select('id')
            .eq('modelo_path', modelPath)
            .maybeSingle();
          if (!existingRef) {
            await compensate();
          }
        }
        throw error;
      }
    }

    // ---------------------------------------------------- POST activate
    if (req.method === 'POST' && action === 'activate') {
      const payload = await parseJsonBody(req, activateSchema);
      const { data: targetData, error: targetError } = await service
        .from('versiones_modelo_ia')
        .select('*')
        .eq('id', payload.id)
        .maybeSingle();
      if (targetError) throw mapDbError(targetError, 'No se pudo consultar el modelo.');
      if (!targetData) throw new AdminHttpError(404, 'NOT_FOUND', 'El modelo no existe.');
      const target = targetData as ModeloRow;
      await verifyStoredModel(target);

      const { data: previousData } = await service
        .from('versiones_modelo_ia')
        .select('*')
        .eq('tipo_modelo', target.tipo_modelo)
        .eq('es_vigente', true)
        .neq('id', target.id)
        .maybeSingle();
      const previous = (previousData as ModeloRow | null) ?? null;

      const { data: rpcData, error: rpcError } = await service.rpc('admin_activar_modelo', {
        p_modelo_id: target.id,
      });
      if (rpcError || !rpcData) {
        throw mapDbError(rpcError ?? {}, 'No se pudo activar el modelo.');
      }
      const activacion = rpcData as {
        modeloId: string;
        versionCodigo: string;
        tipoModelo: string;
        anteriorId: string | null;
      };
      await registrarAuditoriaAdmin(service, {
        adminId: ctx.userId,
        accion: 'ACTIVAR_MODELO_IA',
        entidad: 'versiones_modelo_ia',
        entidadId: target.id,
        resumenAnterior: previous
          ? {
              vigenteId: previous.id,
              versionCodigo: previous.version_codigo,
              tipoModelo: previous.tipo_modelo,
            }
          : { vigenteId: null, tipoModelo: target.tipo_modelo },
        resumenNuevo: {
          vigenteId: target.id,
          versionCodigo: target.version_codigo,
          tipoModelo: target.tipo_modelo,
        },
        motivo: payload.motivo ?? null,
      });

      const { data: refreshed } = await service
        .from('versiones_modelo_ia')
        .select('*')
        .eq('id', target.id)
        .maybeSingle();
      return jsonOk(
        {
          activacion,
          item: (refreshed as ModeloRow | null) ?? { ...target, es_vigente: true },
        },
        origin,
      );
    }

    // ---------------------------------------------------- POST rollback
    if (req.method === 'POST' && action === 'rollback') {
      const payload = await parseJsonBody(req, rollbackSchema);
      const { data: currentData, error: currentError } = await service
        .from('versiones_modelo_ia')
        .select('*')
        .eq('tipo_modelo', payload.tipo_modelo)
        .eq('es_vigente', true)
        .maybeSingle();
      if (currentError) throw mapDbError(currentError, 'No se pudo consultar el modelo vigente.');
      if (!currentData) {
        throw new AdminHttpError(404, 'NO_ACTIVE_MODEL', 'No hay un modelo vigente para ese tipo.');
      }
      const current = currentData as ModeloRow;

      let target: ModeloRow | null = null;
      const { data: audits, error: auditError } = await service
        .from('bitacora_admin')
        .select('resumen_anterior, resumen_nuevo, creado_en')
        .eq('entidad', 'versiones_modelo_ia')
        .eq('accion', 'ACTIVAR_MODELO_IA')
        .order('creado_en', { ascending: false })
        .limit(30);
      if (auditError) {
        console.error('[admin-ai-models] audit lookup failed:', auditError.code);
      } else {
        const rows = (Array.isArray(audits) ? audits : []) as Array<{
          resumen_anterior: { vigenteId?: string | null } | null;
          resumen_nuevo: { vigenteId?: string | null } | null;
        }>;
        const match = rows.find(
          (row) =>
            row.resumen_nuevo?.vigenteId === current.id &&
            typeof row.resumen_anterior?.vigenteId === 'string' &&
            row.resumen_anterior.vigenteId !== current.id,
        );
        const previousId = match?.resumen_anterior?.vigenteId;
        if (previousId) {
          const { data: prevData } = await service
            .from('versiones_modelo_ia')
            .select('*')
            .eq('id', previousId)
            .eq('tipo_modelo', payload.tipo_modelo)
            .maybeSingle();
          target = (prevData as ModeloRow | null) ?? null;
        }
      }

      if (!target) {
        const { data: fallback } = await service
          .from('versiones_modelo_ia')
          .select('*')
          .eq('tipo_modelo', payload.tipo_modelo)
          .neq('id', current.id)
          .order('created_at', { ascending: false })
          .limit(5);
        const candidates = (Array.isArray(fallback) ? fallback : []) as ModeloRow[];
        target = candidates.find((row) => Boolean(row.modelo_path && row.labels_path)) ?? null;
      }
      if (!target) {
        throw new AdminHttpError(409, 'NO_ROLLBACK_TARGET', 'No hay una versión anterior válida para revertir.');
      }

      await verifyStoredModel(target);
      const { data: rpcData, error: rpcError } = await service.rpc('admin_activar_modelo', {
        p_modelo_id: target.id,
      });
      if (rpcError || !rpcData) {
        throw mapDbError(rpcError ?? {}, 'No se pudo revertir el modelo.');
      }
      await registrarAuditoriaAdmin(service, {
        adminId: ctx.userId,
        accion: 'ROLLBACK_MODELO_IA',
        entidad: 'versiones_modelo_ia',
        entidadId: target.id,
        resumenAnterior: {
          vigenteId: current.id,
          versionCodigo: current.version_codigo,
          tipoModelo: current.tipo_modelo,
        },
        resumenNuevo: {
          vigenteId: target.id,
          versionCodigo: target.version_codigo,
          tipoModelo: target.tipo_modelo,
        },
        motivo: payload.motivo ?? null,
      });
      return jsonOk(
        {
          activacion: rpcData,
          item: { ...target, es_vigente: true },
          rollback: true,
        },
        origin,
      );
    }

    throw new AdminHttpError(405, 'METHOD_NOT_ALLOWED', 'Método o acción no permitidos.');
  } catch (error) {
    return toErrorResponse(error, origin);
  }
});
