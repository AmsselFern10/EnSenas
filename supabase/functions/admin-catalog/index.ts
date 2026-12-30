import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { z } from 'npm:zod@3';
import { registrarAuditoriaAdmin } from '../_shared/admin/audit.ts';
import {
  CATEGORIA_GRUPOS,
  MEDIA_BUCKET,
  SENA_TIPOS,
  isCameraCategory,
  isOfficialBaseCategory,
  normalizeComparableText,
  normalizeGlosa,
  validateSocioculturalText,
} from '../_shared/admin/catalogRules.ts';
import { deleteObjects } from '../_shared/r2.ts';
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
  parseBooleanParam,
  parsePaginationParams,
  sanitizeSearchTerm,
  searchAccentInsensitiveIds,
} from '../_shared/admin/pagination.ts';
import { staleUpdateError } from '../_shared/admin/concurrency.ts';
import {
  MAX_SIGN_IMPORT_ROWS,
  SENA_IMPORT_COLUMNS,
  SENA_IMPORT_COLUMN_KEYS,
  SENA_IMPORT_REQUIRED_KEYS,
  SIGN_IMPORT_POLICIES,
  SIGN_IMPORT_WRITE_MODES,
  senaRowToImportValues,
  validateSignImportBatch,
  type ExistingSena,
  type ImportCategoria,
} from '../_shared/admin/tabularImport.ts';
import {
  BULK_SENA_OPERATIONS,
  MAX_BULK_SENAS,
  isCompletitudType,
  validateBulkSenaRequest,
} from '../_shared/admin/bulkSignRules.ts';

const uuidSchema = z.string().uuid();

const categoriaBaseSchema = z.object({
  nombre: z.string().trim().min(2).max(60),
  grupo: z.enum(CATEGORIA_GRUPOS),
  icono: z.string().trim().min(1).max(50),
  orden: z.number().int().min(0).max(32767),
  activo: z.boolean().optional(),
});

const categoriaCreateSchema = categoriaBaseSchema;

const expectedUpdatedAtSchema = z.string().trim().min(10).max(64);

const categoriaPatchSchema = categoriaBaseSchema.partial().extend({
  id: uuidSchema,
  expected_updated_at: expectedUpdatedAtSchema,
  ocultar_senas: z.boolean().optional(),
  motivo: z.string().trim().max(300).optional(),
});

const deleteMotivoSchema = z
  .string()
  .trim()
  .min(5, 'El motivo debe tener al menos 5 caracteres.')
  .max(300, 'El motivo no puede superar 300 caracteres.');

const deleteItemSchema = z.object({
  id: uuidSchema,
  motivo: deleteMotivoSchema,
  expected_updated_at: expectedUpdatedAtSchema.optional(),
});

const bulkDeleteSenasSchema = z.object({
  ids: z.array(uuidSchema).min(1).max(MAX_BULK_SENAS),
  motivo: deleteMotivoSchema,
});

const nullableText = (max: number) =>
  z
    .string()
    .max(max)
    .nullable()
    .optional()
    .transform((value) => {
      if (value === undefined) return undefined;
      if (value === null) return null;
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    });

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (usa YYYY-MM-DD).')
  .nullable()
  .optional();

const senaBaseSchema = z.object({
  categoria_id: uuidSchema,
  glosa: z.string().trim().min(1).max(60),
  nombre_comun: z.string().trim().min(2).max(80),
  tipo: z.enum(SENA_TIPOS),
  definicion: nullableText(2000),
  contexto_uso: nullableText(1000),
  advertencia: nullableText(500),
  configuracion_mano: z.string().trim().min(2).max(80),
  punto_articulacion: z.string().trim().min(2).max(80),
  orientacion_palma: z.string().trim().min(2).max(80),
  movimiento_trazo: z.string().trim().min(2).max(120),
  orden_en_categoria: z.number().int().min(0).max(32767),
  soporta_camara: z.boolean().optional(),
  validada_en: isoDateSchema,
  activo: z.boolean().optional(),
});

const senaCreateSchema = senaBaseSchema;
const senaPatchSchema = senaBaseSchema.partial().extend({
  id: uuidSchema,
  expected_updated_at: expectedUpdatedAtSchema,
  motivo: z.string().trim().max(300).optional(),
});

const signImportRowSchema = z.object({
  fila: z.number().int().min(1).max(1_000_000),
  valores: z.record(z.string(), z.string().max(5000)),
});

const signImportBaseSchema = z.object({
  archivo_nombre: z.string().trim().min(1).max(200),
  modo_escritura: z.enum(SIGN_IMPORT_WRITE_MODES),
  columnas_presentes: z.array(z.string().trim().min(1).max(60)).max(50),
  filas: z.array(signImportRowSchema).max(1000),
});

const signImportApplySchema = signImportBaseSchema.extend({
  politica_errores: z.enum(SIGN_IMPORT_POLICIES),
  idempotency_key: z.string().trim().min(8).max(120),
  motivo: z.string().trim().max(300).optional(),
});

const bulkSenasSchema = z.object({
  scope: z.enum(['SELECTION', 'CATEGORY']),
  ids: z.array(uuidSchema).max(MAX_BULK_SENAS).optional(),
  categoria_id: uuidSchema.optional(),
  operacion: z.enum(BULK_SENA_OPERATIONS),
  valor_boolean: z.boolean().optional(),
  fecha: z.string().trim().max(20).optional(),
  categoria_destino_id: uuidSchema.optional(),
  motivo: z.string().trim().max(300).optional(),
});

const reorderCategorySchema = z.object({
  categoria_id: uuidSchema,
  ordered_ids: z.array(uuidSchema).min(1).max(MAX_BULK_SENAS),
  motivo: z.string().trim().max(300).optional(),
});

type CategoriaRow = {
  id: string;
  nombre: string;
  grupo: string;
  icono: string;
  orden: number;
  activo: boolean;
  created_at: string;
  updated_at: string;
};

type SenaRow = {
  id: string;
  categoria_id: string;
  glosa: string;
  nombre_comun: string;
  tipo: string;
  definicion: string | null;
  contexto_uso: string | null;
  advertencia: string | null;
  configuracion_mano: string;
  punto_articulacion: string;
  orientacion_palma: string;
  movimiento_trazo: string;
  orden_en_categoria: number;
  soporta_camara: boolean;
  validada_en: string | null;
  activo: boolean;
  created_at: string;
  updated_at: string;
};

const CATEGORIA_LIST_SELECT =
  'id, nombre, grupo, icono, orden, activo, updated_at';

const SENA_LIST_SELECT =
  'id, categoria_id, glosa, nombre_comun, tipo, orden_en_categoria, soporta_camara, validada_en, activo, updated_at';

function mapDbError(error: { code?: string; message?: string }, fallback: string): AdminHttpError {
  switch (error.code) {
    case '23505':
      return new AdminHttpError(409, 'CONFLICT', 'Ya existe un registro con esos datos.');
    case '23514':
      return new AdminHttpError(422, 'VALIDATION_ERROR', 'Los datos no cumplen las restricciones del catálogo.');
    case '23503':
      return new AdminHttpError(422, 'INVALID_REFERENCE', 'La referencia indicada no existe.');
    case 'P0002':
      return new AdminHttpError(404, 'NOT_FOUND', 'El registro solicitado no existe.');
    default:
      console.error('[admin-catalog] db error:', error.code);
      return new AdminHttpError(500, 'INTERNAL_ERROR', fallback);
  }
}

function mapDeleteRpcError(error: { code?: string; message?: string }, fallback: string): AdminHttpError {
  switch (error.code) {
    case 'P0010':
      return new AdminHttpError(
        409,
        'HAS_PRACTICE_HISTORY',
        'No se puede eliminar definitivamente porque esta seña ya tiene historial de práctica. Oculta la seña en su lugar.',
      );
    case 'P0011':
      return new AdminHttpError(
        409,
        'CATEGORY_NOT_EMPTY',
        'No se puede eliminar la categoría porque aún contiene señas registradas.',
      );
    case 'P0012':
      return new AdminHttpError(
        409,
        'BASE_CATEGORY_PROTECTED',
        'Las categorías base oficiales no pueden eliminarse definitivamente.',
      );
    case 'P0013':
      return staleUpdateError();
    case 'P0002':
      return new AdminHttpError(404, 'NOT_FOUND', 'El registro solicitado no existe.');
    case '22023':
      return new AdminHttpError(422, 'VALIDATION_ERROR', 'El motivo debe tener entre 5 y 300 caracteres.');
    default:
      return mapDbError(error, fallback);
  }
}

async function cleanupR2BestEffort(rutas: unknown): Promise<void> {
  const keys = Array.isArray(rutas)
    ? rutas.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
  if (keys.length === 0) return;
  try {
    await deleteObjects(MEDIA_BUCKET, keys);
  } catch (err) {
    console.error(
      '[admin-catalog] cleanupR2BestEffort failed:',
      err instanceof Error ? err.message : err,
    );
  }
}

async function assertUniqueCategoria(
  service: AdminServiceClient,
  nombre: string,
  excludeId?: string,
): Promise<void> {
  const { data, error } = await service
    .from('categorias')
    .select('id, nombre');
  if (error) throw mapDbError(error, 'No se pudo validar el nombre de la categoría.');
  const target = normalizeComparableText(nombre);
  const rows = (Array.isArray(data) ? data : []) as Array<{ id: string; nombre: string }>;
  if (rows.some((row) => row.id !== excludeId && normalizeComparableText(row.nombre) === target)) {
    throw new AdminHttpError(409, 'DUPLICATE_CATEGORY', 'Ya existe una categoría con ese nombre.');
  }
}

async function assertUniqueCategoriaOrden(
  service: AdminServiceClient,
  orden: number,
  excludeId?: string,
): Promise<void> {
  let query = service
    .from('categorias')
    .select('id, nombre')
    .eq('orden', orden);
  if (excludeId) query = query.neq('id', excludeId);
  const { data, error } = await query.limit(1);
  if (error) throw mapDbError(error, 'No se pudo validar el orden de la categoría.');
  const conflict = (Array.isArray(data) ? data[0] : null) as { id: string; nombre: string } | null;
  if (conflict) {
    throw new AdminHttpError(
      409,
      'DUPLICATE_ORDER',
      `Ya existe otra categoría ("${conflict.nombre}") con el orden ${orden}. Elige un número distinto.`,
    );
  }
}

async function assertUniqueSenaOrden(
  service: AdminServiceClient,
  categoriaId: string,
  ordenEnCategoria: number,
  excludeId?: string,
): Promise<void> {
  let query = service
    .from('senas')
    .select('id, glosa')
    .eq('categoria_id', categoriaId)
    .eq('orden_en_categoria', ordenEnCategoria);
  if (excludeId) query = query.neq('id', excludeId);
  const { data, error } = await query.limit(1);
  if (error) throw mapDbError(error, 'No se pudo validar el orden de la seña.');
  const conflict = (Array.isArray(data) ? data[0] : null) as { id: string; glosa: string } | null;
  if (conflict) {
    throw new AdminHttpError(
      409,
      'DUPLICATE_ORDER',
      `Ya existe otra seña ("${conflict.glosa}") en esta categoría con el orden ${ordenEnCategoria}. Elige un número distinto.`,
    );
  }
}

async function assertUniqueSena(
  service: AdminServiceClient,
  input: { id?: string; categoria_id: string; glosa: string; nombre_comun: string },
): Promise<void> {
  const { data: byGlosa, error: glosaError } = await service
    .from('senas')
    .select('id, glosa')
    .eq('glosa', input.glosa);
  if (glosaError) throw mapDbError(glosaError, 'No se pudo validar la glosa.');
  const glosaRows = (Array.isArray(byGlosa) ? byGlosa : []) as Array<{ id: string; glosa: string }>;
  if (glosaRows.some((row) => row.id !== input.id)) {
    throw new AdminHttpError(409, 'DUPLICATE_GLOSA', 'Ya existe una seña con esa glosa.');
  }

  const { data: byCategory, error: catError } = await service
    .from('senas')
    .select('id, glosa, nombre_comun')
    .eq('categoria_id', input.categoria_id);
  if (catError) throw mapDbError(catError, 'No se pudo validar duplicados en la categoría.');
  const catRows = (Array.isArray(byCategory) ? byCategory : []) as Array<{
    id: string;
    glosa: string;
    nombre_comun: string;
  }>;
  const targetNombre = normalizeComparableText(input.nombre_comun);
  const targetGlosa = normalizeComparableText(input.glosa);
  const duplicate = catRows.find(
    (row) =>
      row.id !== input.id &&
      (normalizeComparableText(row.nombre_comun) === targetNombre ||
        normalizeComparableText(row.glosa) === targetGlosa),
  );
  if (duplicate) {
    throw new AdminHttpError(
      409,
      'DUPLICATE_SIGN',
      'Ya existe una seña con esa glosa o nombre común dentro de la categoría.',
    );
  }
}

async function loadCategoria(
  service: AdminServiceClient,
  categoriaId: string,
): Promise<CategoriaRow | null> {
  const { data, error } = await service
    .from('categorias')
    .select('*')
    .eq('id', categoriaId)
    .maybeSingle();
  if (error) throw mapDbError(error, 'No se pudo consultar la categoría.');
  return (data as CategoriaRow | null) ?? null;
}

async function computeCameraWarnings(
  service: AdminServiceClient,
  categoria: CategoriaRow,
): Promise<string[]> {
  const warnings: string[] = [];
  if (!isCameraCategory(categoria.nombre)) {
    warnings.push(
      'La categoría no pertenece a las 5 categorías habilitadas oficialmente para cámara IA (Alfabeto, Números, Familia y personas, Estados de ánimo, Saludos y normas de cortesía).',
    );
  }
  const { data, error } = await service
    .from('versiones_modelo_ia')
    .select('id, tipo_modelo, categorias_cubiertas, es_vigente')
    .eq('es_vigente', true);
  if (error) {
    console.error('[admin-catalog] no se pudieron leer modelos vigentes:', error.code);
    warnings.push('No se pudo verificar la cobertura del modelo de IA vigente.');
    return warnings;
  }
  const models = (Array.isArray(data) ? data : []) as Array<{
    id: string;
    tipo_modelo: string;
    categorias_cubiertas: string[] | null;
  }>;
  const covered = models.some((model) =>
    Array.isArray(model.categorias_cubiertas) &&
    model.categorias_cubiertas.includes(categoria.id),
  );
  if (!covered) {
    warnings.push(
      `Ningún modelo IA vigente cubre la categoría "${categoria.nombre}"; la seña no tendrá verificación por cámara hasta publicar o actualizar un modelo.`,
    );
  }
  return warnings;
}

async function loadSignImportContext(
  service: AdminServiceClient,
): Promise<{ categorias: ImportCategoria[]; senas: ExistingSena[] }> {
  const pageSize = 500;
  const categorias: ImportCategoria[] = [];
  const senas: ExistingSena[] = [];

  for (let from = 0; from < 5000; from += pageSize) {
    const { data, error } = await service
      .from('categorias')
      .select('id, nombre, activo')
      .order('orden', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) {
      throw mapDbError(error, 'No se pudieron consultar las categorías para la importación.');
    }
    const rows = (Array.isArray(data) ? data : []) as ImportCategoria[];
    categorias.push(...rows);
    if (rows.length < pageSize) break;
  }

  for (let from = 0; from < 20000; from += pageSize) {
    const { data, error } = await service
      .from('senas')
      .select('*')
      .order('glosa', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) {
      throw mapDbError(error, 'No se pudieron consultar las señas para la importación.');
    }
    const rows = (Array.isArray(data) ? data : []) as ExistingSena[];
    senas.push(...rows);
    if (rows.length < pageSize) break;
  }

  return { categorias, senas };
}

function mapBulkRpcError(
  error: { code?: string; message?: string },
  fallback: string,
): AdminHttpError {
  switch (error.code) {
    case '23505':
      return new AdminHttpError(
        409,
        'DUPLICATE_SIGN_NAME',
        'Ya existe una seña con el mismo nombre común en la categoría destino. Revisa los nombres antes de reasignar.',
      );
    case '40001':
      return new AdminHttpError(
        409,
        'CATEGORY_SEQUENCE_STALE',
        'La categoría cambió mientras se procesaba la operación. Recarga los datos e inténtalo de nuevo.',
      );
    case '54000':
      return new AdminHttpError(
        422,
        'BULK_LIMIT_EXCEEDED',
        (error.message ?? '').includes('ORDER_OVERFLOW')
          ? 'No hay posiciones de orden disponibles al final de la categoría destino.'
          : `La operación supera el máximo seguro de ${MAX_BULK_SENAS} señas por transacción.`,
      );
    case '42501':
      return new AdminHttpError(
        403,
        'FORBIDDEN',
        'Tu cuenta administrativa no está activa para realizar esta operación.',
      );
    case '22023':
      return new AdminHttpError(
        422,
        'VALIDATION_ERROR',
        (error.message ?? '').includes('MOTIVO_REQUERIDO')
          ? 'Indica un motivo de al menos 3 caracteres para el cambio de visibilidad.'
          : 'Los parámetros de la operación masiva no son válidos.',
      );
    case 'P0002':
      return new AdminHttpError(
        404,
        'NOT_FOUND',
        'Alguna seña o categoría de la operación ya no existe. Recarga e inténtalo de nuevo.',
      );
    default:
      return mapDbError(error, fallback);
  }
}

async function resolveBulkTargetIds(
  service: AdminServiceClient,
  payload: {
    scope: 'SELECTION' | 'CATEGORY';
    ids?: string[];
    categoria_id?: string;
  },
): Promise<string[]> {
  if (payload.scope === 'SELECTION') {
    const ids = Array.from(new Set(payload.ids ?? []));
    if (ids.length === 0) {
      throw new AdminHttpError(
        422,
        'BULK_EMPTY',
        'Selecciona al menos una seña para aplicar la acción masiva.',
      );
    }
    if (ids.length > MAX_BULK_SENAS) {
      throw new AdminHttpError(
        422,
        'BULK_TOO_LARGE',
        `La operación supera el máximo seguro de ${MAX_BULK_SENAS} señas por transacción.`,
      );
    }
    return ids;
  }

  if (!payload.categoria_id) {
    throw new AdminHttpError(
      422,
      'CATEGORY_REQUIRED',
      'Debes indicar la categoría sobre la que se aplicará la acción masiva.',
    );
  }
  const categoria = await loadCategoria(service, payload.categoria_id);
  if (!categoria) {
    throw new AdminHttpError(404, 'NOT_FOUND', 'La categoría seleccionada no existe.');
  }
  const { data, error } = await service
    .from('senas')
    .select('id')
    .eq('categoria_id', payload.categoria_id)
    .order('orden_en_categoria', { ascending: true })
    .order('id', { ascending: true })
    .range(0, MAX_BULK_SENAS);
  if (error) {
    throw mapDbError(error, 'No se pudieron consultar las señas de la categoría.');
  }
  const ids = (Array.isArray(data) ? data : [])
    .map((row) => (row as { id?: string }).id)
    .filter((id): id is string => Boolean(id));
  if (ids.length === 0) {
    throw new AdminHttpError(
      422,
      'NO_TARGETS',
      'La categoría seleccionada no tiene señas para actualizar.',
    );
  }
  if (ids.length > MAX_BULK_SENAS) {
    throw new AdminHttpError(
      422,
      'BULK_TOO_LARGE',
      `La categoría supera el máximo seguro de ${MAX_BULK_SENAS} señas por transacción.`,
    );
  }
  return ids;
}

async function computeBulkCameraWarnings(
  service: AdminServiceClient,
  ids: string[],
): Promise<string[]> {
  const { data: senasData, error: senasError } = await service
    .from('senas')
    .select('categoria_id')
    .in('id', ids);
  if (senasError) {
    console.error('[admin-catalog] no se pudieron leer categorías de señas:', senasError.code);
    return [];
  }
  const categoriaIds = Array.from(
    new Set(
      (Array.isArray(senasData) ? senasData : [])
        .map((row) => (row as { categoria_id?: string }).categoria_id)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  if (categoriaIds.length === 0) return [];

  const [categoriasRes, modelosRes] = await Promise.all([
    service.from('categorias').select('id, nombre').in('id', categoriaIds),
    service
      .from('versiones_modelo_ia')
      .select('categorias_cubiertas')
      .eq('es_vigente', true),
  ]);
  if (categoriasRes.error || modelosRes.error) {
    console.error('[admin-catalog] no se pudo verificar cobertura de modelos IA.');
    return [];
  }
  const covered = new Set<string>();
  for (const model of (Array.isArray(modelosRes.data) ? modelosRes.data : []) as Array<{
    categorias_cubiertas: string[] | null;
  }>) {
    for (const id of model.categorias_cubiertas ?? []) covered.add(id);
  }
  const uncoveredNames = ((Array.isArray(categoriasRes.data) ? categoriasRes.data : []) as Array<{
    id: string;
    nombre: string;
  }>)
    .filter((categoria) => !covered.has(categoria.id))
    .map((categoria) => `«${categoria.nombre}»`);
  if (uncoveredNames.length === 0) return [];
  return [
    `Aviso: las categorías ${uncoveredNames.join(', ')} aún no están cubiertas por los modelos de IA vigentes. Las señas quedarán marcadas con soporte de cámara, pero la práctica con cámara no estará disponible hasta publicar un modelo compatible.`,
  ];
}

function assertImportBatchShape(input: {
  filas: Array<{ fila: number; valores: Record<string, string> }>;
  columnas_presentes: string[];
}): void {
  if (input.filas.length === 0) {
    throw new AdminHttpError(
      422,
      'EMPTY_BATCH',
      'El archivo no contiene filas de datos para analizar.',
    );
  }
  if (input.filas.length > MAX_SIGN_IMPORT_ROWS) {
    throw new AdminHttpError(
      422,
      'BATCH_TOO_LARGE',
      `El lote tiene ${input.filas.length} filas y el máximo seguro es ${MAX_SIGN_IMPORT_ROWS} por importación. Divide el archivo en lotes más pequeños.`,
    );
  }
  const present = new Set(input.columnas_presentes);
  const missing = SENA_IMPORT_REQUIRED_KEYS.filter((key) => !present.has(key));
  if (missing.length > 0) {
    const labels = SENA_IMPORT_COLUMNS.filter((column) => missing.includes(column.key))
      .map((column) => column.label)
      .join(', ');
    throw new AdminHttpError(
      422,
      'MISSING_COLUMNS',
      `Faltan columnas obligatorias en el archivo: ${labels}. Descarga la plantilla oficial para revisar los encabezados.`,
    );
  }
}

async function handleCategorias(
  req: Request,
  url: URL,
  service: AdminServiceClient,
  adminId: string,
): Promise<unknown> {
  if (req.method === 'GET') {
    const id = url.searchParams.get('id');
    if (id) {
      if (!uuidSchema.safeParse(id).success) {
        throw new AdminHttpError(400, 'INVALID_ID', 'Identificador de categoría inválido.');
      }
      const existing = await loadCategoria(service, id);
      if (!existing) throw new AdminHttpError(404, 'NOT_FOUND', 'La categoría no existe.');
      return {
        item: {
          ...existing,
          esBase: isOfficialBaseCategory(existing.nombre),
          esCategoriaCamara: isCameraCategory(existing.nombre),
        },
        warnings: [],
      };
    }

    const q = sanitizeSearchTerm(url.searchParams.get('q'), 50);
    const activo = parseBooleanParam(url.searchParams.get('activo'));
    const { page, pageSize, from, to } = parsePaginationParams(url);

    let matchedIds: string[] | null = null;
    if (q) {
      matchedIds = await searchAccentInsensitiveIds(service, 'categorias', q);
      if (matchedIds && matchedIds.length === 0) {
        return buildPaginatedResult([], page, pageSize, 0);
      }
    }

    let query = service
      .from('categorias')
      .select(CATEGORIA_LIST_SELECT, { count: 'exact' })
      .order('orden', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to);
    if (matchedIds) query = query.in('id', matchedIds);
    if (activo !== null) query = query.eq('activo', activo);
    const { data, error, count } = await query;
    if (error) throw mapDbError(error, 'No se pudieron listar las categorías.');
    const rows = (Array.isArray(data) ? data : []) as Array<
      Pick<CategoriaRow, 'id' | 'nombre' | 'grupo' | 'icono' | 'orden' | 'activo' | 'updated_at'>
    >;
    const activeCounts = new Map<string, number>();
    const totalCounts = new Map<string, number>();
    if (rows.length > 0) {
      const { data: senaCountsData } = await service
        .from('senas')
        .select('categoria_id, activo')
        .in(
          'categoria_id',
          rows.map((r) => r.id),
        );
      for (const senaRow of (Array.isArray(senaCountsData) ? senaCountsData : []) as Array<{
        categoria_id: string;
        activo: boolean;
      }>) {
        totalCounts.set(senaRow.categoria_id, (totalCounts.get(senaRow.categoria_id) ?? 0) + 1);
        if (senaRow.activo) {
          activeCounts.set(senaRow.categoria_id, (activeCounts.get(senaRow.categoria_id) ?? 0) + 1);
        }
      }
    }
    const items = rows.map((row) => ({
      ...row,
      esBase: isOfficialBaseCategory(row.nombre),
      esCategoriaCamara: isCameraCategory(row.nombre),
      senas_activas_count: activeCounts.get(row.id) ?? 0,
      senas_total_count: totalCounts.get(row.id) ?? 0,
    }));
    const total = typeof count === 'number' ? count : items.length;
    return buildPaginatedResult(items, page, pageSize, total);
  }

  if (req.method === 'POST') {
    const payload = await parseJsonBody(req, categoriaCreateSchema);
    await assertUniqueCategoria(service, payload.nombre);
    await assertUniqueCategoriaOrden(service, payload.orden);
    const { data, error } = await service
      .from('categorias')
      .insert({
        nombre: payload.nombre,
        grupo: payload.grupo,
        icono: payload.icono,
        orden: payload.orden,
        activo: payload.activo ?? true,
      })
      .select('*')
      .single();
    if (error) throw mapDbError(error, 'No se pudo crear la categoría.');
    const item = data as CategoriaRow;
    await registrarAuditoriaAdmin(service, {
      adminId,
      accion: 'CREAR_CATEGORIA',
      entidad: 'categorias',
      entidadId: item.id,
      resumenNuevo: item,
    });
    return {
      item: {
        ...item,
        esBase: isOfficialBaseCategory(item.nombre),
        esCategoriaCamara: isCameraCategory(item.nombre),
      },
      warnings: [],
    };
  }

  if (req.method === 'PATCH') {
    const payload = await parseJsonBody(req, categoriaPatchSchema);
    const existing = await loadCategoria(service, payload.id);
    if (!existing) {
      throw new AdminHttpError(404, 'NOT_FOUND', 'La categoría no existe.');
    }
    if (payload.nombre !== undefined) {
      await assertUniqueCategoria(service, payload.nombre, payload.id);
    }
    if (payload.orden !== undefined && payload.orden !== existing.orden) {
      await assertUniqueCategoriaOrden(service, payload.orden, payload.id);
    }
    const metadataPatch: Record<string, unknown> = {};
    if (payload.nombre !== undefined) metadataPatch.nombre = payload.nombre;
    if (payload.grupo !== undefined) metadataPatch.grupo = payload.grupo;
    if (payload.icono !== undefined) metadataPatch.icono = payload.icono;
    if (payload.orden !== undefined) metadataPatch.orden = payload.orden;

    const activoCambio = payload.activo !== undefined && payload.activo !== existing.activo;
    if (Object.keys(metadataPatch).length === 0 && !activoCambio) {
      throw new AdminHttpError(400, 'EMPTY_PATCH', 'No se enviaron cambios para la categoría.');
    }

    let currentRow = existing;
    let senasOcultadas = 0;
    let senasOcultasActuales = 0;
    const warnings: string[] = [];

    if (Object.keys(metadataPatch).length > 0) {
      const { data, error } = await service
        .from('categorias')
        .update(metadataPatch)
        .eq('id', payload.id)
        .eq('updated_at', payload.expected_updated_at)
        .select('*')
        .maybeSingle();
      if (error) throw mapDbError(error, 'No se pudo actualizar la categoría.');
      if (!data) throw staleUpdateError();
      currentRow = data as CategoriaRow;
      if (!activoCambio) {
        await registrarAuditoriaAdmin(service, {
          adminId,
          accion: 'EDITAR_CATEGORIA',
          entidad: 'categorias',
          entidadId: currentRow.id,
          resumenAnterior: existing,
          resumenNuevo: currentRow,
          motivo: payload.motivo ?? null,
        });
      }
    }

    if (activoCambio) {
      const nextActivo = Boolean(payload.activo);
      const { data: rpcData, error: rpcError } = await service.rpc(
        'admin_cambiar_visibilidad_categoria',
        {
          p_admin_id: adminId,
          p_categoria_id: payload.id,
          p_activo: nextActivo,
          p_ocultar_senas: payload.ocultar_senas ?? true,
          p_motivo: payload.motivo ?? null,
          p_expected_updated_at: currentRow.updated_at,
        },
      );
      if (rpcError) {
        throw mapDeleteRpcError(rpcError, 'No se pudo cambiar la visibilidad de la categoría.');
      }
      const resultObj = (rpcData ?? {}) as {
        item?: CategoriaRow;
        senasOcultadas?: number;
        senasOcultasActuales?: number;
      };
      if (resultObj.item) currentRow = resultObj.item;
      senasOcultadas = Number(resultObj.senasOcultadas ?? 0);
      senasOcultasActuales = Number(resultObj.senasOcultasActuales ?? 0);

      if (!nextActivo && isOfficialBaseCategory(currentRow.nombre)) {
        warnings.push(
          `Categoría base oficial ocultada: se ocultaron ${senasOcultadas} señas visibles y sus métricas quedarán excluidas hasta reactivarla.`,
        );
      } else if (!nextActivo && senasOcultadas > 0) {
        warnings.push(
          `Se ocultaron ${senasOcultadas} señas visibles junto con la categoría.`,
        );
      } else if (nextActivo && senasOcultasActuales > 0) {
        warnings.push(
          `Categoría reactivada. Tiene ${senasOcultasActuales} seña(s) oculta(s) que no se reactivaron automáticamente.`,
        );
      }
    }

    return {
      item: {
        ...currentRow,
        esBase: isOfficialBaseCategory(currentRow.nombre),
        esCategoriaCamara: isCameraCategory(currentRow.nombre),
      },
      senasOcultadas,
      senasOcultasActuales,
      warnings,
    };
  }

  if (req.method === 'DELETE') {
    const payload = await parseJsonBody(req, deleteItemSchema);
    const { data, error } = await service.rpc('admin_eliminar_categoria', {
      p_admin_id: adminId,
      p_categoria_id: payload.id,
      p_motivo: payload.motivo,
      p_expected_updated_at: payload.expected_updated_at ?? null,
    });
    if (error) {
      throw mapDeleteRpcError(error, 'No se pudo eliminar la categoría.');
    }
    return data ?? { eliminadaId: payload.id };
  }

  throw new AdminHttpError(405, 'METHOD_NOT_ALLOWED', 'Método no permitido para categorías.');
}

async function handleSenas(
  req: Request,
  url: URL,
  service: AdminServiceClient,
  adminId: string,
): Promise<unknown> {
  if (req.method === 'GET') {
    const action = url.searchParams.get('action');
    if (action === 'next-order') {
      const categoriaId = url.searchParams.get('categoria_id');
      if (!categoriaId || !uuidSchema.safeParse(categoriaId).success) {
        throw new AdminHttpError(400, 'INVALID_ID', 'Categoría inválida.');
      }
      const { data, error } = await service.rpc('admin_siguiente_orden_sena', {
        p_categoria_id: categoriaId,
      });
      if (error) throw mapDbError(error, 'No se pudo calcular el siguiente orden.');
      const nextOrder = typeof data === 'number' && data > 0 ? Math.floor(data) : 1;
      return { nextOrder };
    }

    if (action === 'completion-summary') {
      const { data, error } = await service.rpc('admin_resumen_completitud_senas');
      if (error) {
        throw mapDbError(error, 'No se pudo calcular el semáforo de completitud.');
      }
      return data ?? {
        sinMultimedia: 0,
        sinValidar: 0,
        camaraSinModelo: 0,
      };
    }

    if (action === 'category-sequence') {
      const categoriaId = url.searchParams.get('categoria_id');
      if (!categoriaId || !uuidSchema.safeParse(categoriaId).success) {
        throw new AdminHttpError(
          400,
          'INVALID_ID',
          'Debes seleccionar una categoría válida para ordenar.',
        );
      }
      const categoria = await loadCategoria(service, categoriaId);
      if (!categoria) {
        throw new AdminHttpError(404, 'NOT_FOUND', 'La categoría solicitada no existe.');
      }
      const { data, error } = await service
        .from('senas')
        .select('id, glosa, nombre_comun, orden_en_categoria, activo')
        .eq('categoria_id', categoriaId)
        .order('orden_en_categoria', { ascending: true })
        .order('glosa', { ascending: true })
        .order('id', { ascending: true })
        .range(0, MAX_BULK_SENAS);
      if (error) {
        throw mapDbError(error, 'No se pudieron consultar las señas de la categoría.');
      }
      const items = (Array.isArray(data) ? data : []) as Array<{
        id: string;
        glosa: string;
        nombre_comun: string;
        orden_en_categoria: number;
        activo: boolean;
      }>;
      if (items.length > MAX_BULK_SENAS) {
        throw new AdminHttpError(
          422,
          'CATEGORY_TOO_LARGE',
          `La categoría supera el máximo seguro de ${MAX_BULK_SENAS} señas para reordenar en una sola transacción.`,
        );
      }
      return {
        categoria: {
          id: categoria.id,
          nombre: categoria.nombre,
          activo: categoria.activo,
        },
        items,
      };
    }

    if (action === 'export') {
      const categoriaId = url.searchParams.get('categoria_id');
      if (!categoriaId || !uuidSchema.safeParse(categoriaId).success) {
        throw new AdminHttpError(
          400,
          'INVALID_ID',
          'Debes seleccionar una categoría válida para exportar.',
        );
      }
      const categoria = await loadCategoria(service, categoriaId);
      if (!categoria) {
        throw new AdminHttpError(404, 'NOT_FOUND', 'La categoría solicitada no existe.');
      }
      const { data, error } = await service
        .from('senas')
        .select('*')
        .eq('categoria_id', categoriaId)
        .order('orden_en_categoria', { ascending: true })
        .order('glosa', { ascending: true });
      if (error) {
        throw mapDbError(error, 'No se pudieron consultar las señas de la categoría.');
      }
      const rows = (Array.isArray(data) ? data : []) as ExistingSena[];
      return {
        categoria: {
          id: categoria.id,
          nombre: categoria.nombre,
          activo: categoria.activo,
        },
        columnas: SENA_IMPORT_COLUMN_KEYS,
        filas: rows.map((row) => senaRowToImportValues(row, categoria.nombre)),
      };
    }

    const id = url.searchParams.get('id');
    if (id) {
      if (!uuidSchema.safeParse(id).success) {
        throw new AdminHttpError(400, 'INVALID_ID', 'Identificador de seña inválido.');
      }
      const { data, error } = await service.from('senas').select('*').eq('id', id).maybeSingle();
      if (error) throw mapDbError(error, 'No se pudo consultar la seña.');
      if (!data) throw new AdminHttpError(404, 'NOT_FOUND', 'La seña no existe.');
      return { item: data as SenaRow, warnings: [] };
    }

    const q = sanitizeSearchTerm(url.searchParams.get('q'), 50);
    const categoriaId = url.searchParams.get('categoria_id');
    const activo = parseBooleanParam(url.searchParams.get('activo'));
    const tipo = url.searchParams.get('tipo');
    const soportaCamara = parseBooleanParam(url.searchParams.get('soporta_camara'));
    const { page, pageSize, from, to } = parsePaginationParams(url);
    const completitudRaw = url.searchParams.get('completitud');
    let completitudIds: string[] | null = null;
    if (completitudRaw) {
      if (!isCompletitudType(completitudRaw)) {
        throw new AdminHttpError(
          400,
          'INVALID_COMPLETITUD',
          'Filtro de completitud inválido (usa sin_multimedia, sin_validar o camara_sin_modelo).',
        );
      }
      const { data: completionData, error: completionError } = await service.rpc(
        'admin_senas_completitud_ids',
        { p_tipo: completitudRaw },
      );
      if (completionError) {
        throw mapDbError(completionError, 'No se pudo aplicar el filtro de completitud.');
      }
      completitudIds = Array.isArray(completionData) ? (completionData as string[]) : [];
      if (completitudIds.length === 0) {
        return buildPaginatedResult([], page, pageSize, 0);
      }
    }

    let matchedIds: string[] | null = null;
    if (q) {
      matchedIds = await searchAccentInsensitiveIds(service, 'senas', q);
      if (matchedIds && matchedIds.length === 0) {
        return buildPaginatedResult([], page, pageSize, 0);
      }
    }
    if (completitudIds && matchedIds) {
      const searchSet = new Set(matchedIds);
      matchedIds = completitudIds.filter((id) => searchSet.has(id));
    } else if (completitudIds) {
      matchedIds = completitudIds;
    }
    if (matchedIds && matchedIds.length === 0) {
      return buildPaginatedResult([], page, pageSize, 0);
    }

    let query = service
      .from('senas')
      .select(SENA_LIST_SELECT, { count: 'exact' })
      .order('categoria_id', { ascending: true })
      .order('orden_en_categoria', { ascending: true })
      .order('glosa', { ascending: true })
      .range(from, to);
    if (matchedIds) query = query.in('id', matchedIds);
    if (categoriaId) {
      if (!uuidSchema.safeParse(categoriaId).success) {
        throw new AdminHttpError(400, 'INVALID_ID', 'Categoría inválida.');
      }
      query = query.eq('categoria_id', categoriaId);
    }
    if (activo !== null) query = query.eq('activo', activo);
    if (tipo === 'ESTATICA' || tipo === 'DINAMICA') query = query.eq('tipo', tipo);
    if (soportaCamara !== null) query = query.eq('soporta_camara', soportaCamara);

    const { data, error, count } = await query;
    if (error) throw mapDbError(error, 'No se pudieron listar las señas.');
    const rows = (Array.isArray(data) ? data : []) as Array<
      Pick<
        SenaRow,
        | 'id'
        | 'categoria_id'
        | 'glosa'
        | 'nombre_comun'
        | 'tipo'
        | 'orden_en_categoria'
        | 'soporta_camara'
        | 'validada_en'
        | 'activo'
        | 'updated_at'
      >
    >;

    const mediaCounts = new Map<string, number>();
    if (rows.length > 0) {
      const { data: mediaData, error: mediaError } = await service
        .from('multimedia_senas')
        .select('sena_id')
        .eq('activo', true)
        .in(
          'sena_id',
          rows.map((row) => row.id),
        );
      if (mediaError) {
        console.error('[admin-catalog] no se pudo contar multimedia:', mediaError.code);
      } else {
        for (const row of (Array.isArray(mediaData) ? mediaData : []) as Array<{ sena_id: string }>) {
          mediaCounts.set(row.sena_id, (mediaCounts.get(row.sena_id) ?? 0) + 1);
        }
      }
    }

    const items = rows.map((row) => ({
      ...row,
      multimedia_activos_count: mediaCounts.get(row.id) ?? 0,
    }));
    const total = typeof count === 'number' ? count : items.length;
    return buildPaginatedResult(items, page, pageSize, total);
  }

  if (req.method === 'POST') {
    const action = url.searchParams.get('action');

    if (action === 'bulk-delete') {
      const payload = await parseJsonBody(req, bulkDeleteSenasSchema);
      const uniqueIds = Array.from(new Set(payload.ids));
      const eliminadas: string[] = [];
      const omitidasPorHistorial: string[] = [];
      const errores: Array<{ id: string; codigo: string; mensaje: string }> = [];
      const orphanPaths: string[] = [];

      for (const senaId of uniqueIds) {
        const { data, error } = await service.rpc('admin_eliminar_sena', {
          p_admin_id: adminId,
          p_sena_id: senaId,
          p_motivo: payload.motivo,
          p_expected_updated_at: null,
        });
        if (error) {
          if (error.code === 'P0010') {
            omitidasPorHistorial.push(senaId);
          } else {
            const mapped = mapDeleteRpcError(error, 'No se pudo eliminar la seña.');
            errores.push({ id: senaId, codigo: mapped.code, mensaje: mapped.message });
          }
          continue;
        }
        eliminadas.push(senaId);
        const rutas = (data as { rutasR2?: unknown } | null)?.rutasR2;
        if (Array.isArray(rutas)) {
          for (const ruta of rutas) {
            if (typeof ruta === 'string' && ruta.trim().length > 0) orphanPaths.push(ruta);
          }
        }
      }

      if (orphanPaths.length > 0) {
        await cleanupR2BestEffort(Array.from(new Set(orphanPaths)));
      }

      return {
        eliminadas,
        omitidasPorHistorial,
        errores,
        totalSolicitadas: uniqueIds.length,
      };
    }

    if (action === 'bulk-update') {
      const payload = await parseJsonBody(req, bulkSenasSchema);
      const validation = validateBulkSenaRequest(payload);
      if (!validation.ok) {
        throw new AdminHttpError(422, validation.code, validation.message);
      }

      const warnings: string[] = [];
      let categoriaDestinoNombre: string | null = null;
      if (payload.operacion === 'REASIGNAR_CATEGORIA') {
        if (!payload.categoria_destino_id) {
          throw new AdminHttpError(
            422,
            'CATEGORY_REQUIRED',
            'Selecciona una categoría destino para reasignar las señas.',
          );
        }
        const destino = await loadCategoria(service, payload.categoria_destino_id);
        if (!destino) {
          throw new AdminHttpError(
            422,
            'INVALID_REFERENCE',
            'La categoría destino indicada no existe.',
          );
        }
        categoriaDestinoNombre = destino.nombre;
        if (!destino.activo) {
          warnings.push(
            `La categoría destino «${destino.nombre}» está inactiva; las señas reasignadas quedarán ocultas en la app móvil hasta reactivarla.`,
          );
        }
      }

      const ids = await resolveBulkTargetIds(service, payload);
      if (payload.operacion === 'SOPORTA_CAMARA' && payload.valor_boolean === true) {
        warnings.push(...(await computeBulkCameraWarnings(service, ids)));
      }
      const contexto = {
        scope: payload.scope,
        origenCategoriaId:
          payload.scope === 'CATEGORY' ? (payload.categoria_id ?? null) : null,
        categoriaDestinoNombre,
        advertencias: warnings,
      };
      const { data, error } = await service.rpc('admin_actualizar_senas_masivo', {
        p_admin_id: adminId,
        p_operacion: payload.operacion,
        p_ids: ids,
        p_valor_boolean: payload.valor_boolean ?? null,
        p_fecha: payload.fecha ?? null,
        p_categoria_destino: payload.categoria_destino_id ?? null,
        p_motivo: payload.motivo ?? null,
        p_contexto: contexto,
      });
      if (error) {
        throw mapBulkRpcError(error, 'No se pudo completar la operación masiva.');
      }
      if (!data) {
        throw new AdminHttpError(
          500,
          'INTERNAL_ERROR',
          'El servidor no devolvió el resultado de la operación masiva.',
        );
      }
      return { ...(data as Record<string, unknown>), warnings };
    }

    if (action === 'reorder-category') {
      const payload = await parseJsonBody(req, reorderCategorySchema);
      const categoria = await loadCategoria(service, payload.categoria_id);
      if (!categoria) {
        throw new AdminHttpError(404, 'NOT_FOUND', 'La categoría solicitada no existe.');
      }
      const { data, error } = await service.rpc('admin_reordenar_categoria_senas', {
        p_admin_id: adminId,
        p_categoria_id: payload.categoria_id,
        p_ordered_ids: payload.ordered_ids,
        p_motivo: payload.motivo ?? null,
      });
      if (error) {
        throw mapBulkRpcError(error, 'No se pudo guardar el nuevo orden de la categoría.');
      }
      if (!data) {
        throw new AdminHttpError(
          500,
          'INTERNAL_ERROR',
          'El servidor no devolvió el resultado del reordenamiento.',
        );
      }
      return { ...(data as Record<string, unknown>), warnings: [] };
    }

    if (action === 'import-dry-run') {
      const payload = await parseJsonBody(req, signImportBaseSchema, 4_000_000);
      assertImportBatchShape(payload);
      const context = await loadSignImportContext(service);
      const validation = validateSignImportBatch({
        filas: payload.filas,
        columnasPresentes: payload.columnas_presentes,
        categorias: context.categorias,
        existentes: context.senas,
        modoEscritura: payload.modo_escritura,
      });
      return {
        archivo_nombre: payload.archivo_nombre,
        modo_escritura: payload.modo_escritura,
        max_filas: MAX_SIGN_IMPORT_ROWS,
        resumen: validation.resumen,
        filas: validation.filas,
      };
    }

    if (action === 'import-apply') {
      const payload = await parseJsonBody(req, signImportApplySchema, 4_000_000);

      // Idempotencia: un reintento con la misma clave devuelve el lote ya aplicado
      // sin revalidar contra un estado que ya cambió por el propio lote.
      const { data: existingIdem, error: idemError } = await service
        .from('admin_idempotencia')
        .select('admin_id, operacion, respuesta')
        .eq('clave', payload.idempotency_key)
        .maybeSingle();
      if (idemError) {
        throw mapDbError(idemError, 'No se pudo verificar la clave de idempotencia.');
      }
      if (existingIdem) {
        const stored = existingIdem as {
          admin_id: string;
          operacion: string;
          respuesta: unknown;
        };
        if (stored.admin_id !== adminId || stored.operacion !== 'import-senas') {
          throw new AdminHttpError(
            409,
            'IDEMPOTENCY_CONFLICT',
            'La clave de idempotencia ya fue utilizada en otra operación.',
          );
        }
        return stored.respuesta ?? {};
      }

      assertImportBatchShape(payload);
      const context = await loadSignImportContext(service);
      const validation = validateSignImportBatch({
        filas: payload.filas,
        columnasPresentes: payload.columnas_presentes,
        categorias: context.categorias,
        existentes: context.senas,
        modoEscritura: payload.modo_escritura,
      });

      if (
        payload.politica_errores === 'TODO_O_NADA' &&
        validation.resumen.conErrores > 0
      ) {
        throw new AdminHttpError(
          422,
          'IMPORT_HAS_ERRORS',
          `No se aplicó nada: el lote contiene ${validation.resumen.conErrores} fila(s) con errores. Corrige el archivo o elige «Importar solo válidas y omitir con error».`,
        );
      }
      if (validation.resumen.aplicables === 0) {
        throw new AdminHttpError(
          422,
          'IMPORT_NOTHING_TO_APPLY',
          'El lote no tiene filas nuevas ni cambios que aplicar.',
        );
      }

      const omitidasDetalle = validation.filas
        .filter((row) => row.estado === 'error')
        .map((row) => ({
          fila: row.fila,
          glosa: row.glosa,
          motivos: row.incidencias
            .filter((incident) => incident.severidad === 'error')
            .map((incident) => `${incident.columna}: ${incident.motivo}`),
        }));

      const meta = {
        archivo: payload.archivo_nombre,
        modoEscritura: payload.modo_escritura,
        politicaErrores: payload.politica_errores,
        total: validation.resumen.total,
        conAdvertencias: validation.resumen.conAdvertencias,
        sinCambios: validation.resumen.sinCambios,
        omitidas: validation.resumen.conErrores,
        aplicables: validation.resumen.aplicables,
        camposActualizados: validation.resumen.camposActualizados,
        omitidasDetalle,
        motivo: payload.motivo ?? null,
      };

      const { data: rpcData, error: rpcError } = await service.rpc(
        'admin_importar_senas_lote',
        {
          p_admin_id: adminId,
          p_idempotency_key: payload.idempotency_key,
          p_modo_escritura: payload.modo_escritura,
          p_politica_errores: payload.politica_errores,
          p_operaciones: validation.operaciones,
          p_meta: meta,
        },
      );
      if (rpcError) {
        if (rpcError.code === 'P0005') {
          throw new AdminHttpError(
            409,
            'IDEMPOTENCY_CONFLICT',
            'La clave de idempotencia ya fue utilizada en otra operación.',
          );
        }
        throw mapDbError(rpcError, 'No se pudo aplicar la importación masiva.');
      }
      if (!rpcData) {
        throw new AdminHttpError(
          500,
          'INTERNAL_ERROR',
          'El servidor no devolvió el resultado de la importación.',
        );
      }
      return rpcData;
    }

    const payload = await parseJsonBody(req, senaCreateSchema);
    const glosa = normalizeGlosa(payload.glosa);
    if (glosa.length > 60) {
      throw new AdminHttpError(422, 'VALIDATION_ERROR', 'La glosa normalizada supera 60 caracteres.');
    }
    const categoria = await loadCategoria(service, payload.categoria_id);
    if (!categoria) {
      throw new AdminHttpError(422, 'INVALID_REFERENCE', 'La categoría indicada no existe.');
    }
    await assertUniqueSena(service, {
      categoria_id: payload.categoria_id,
      glosa,
      nombre_comun: payload.nombre_comun,
    });
    await assertUniqueSenaOrden(service, payload.categoria_id, payload.orden_en_categoria);

    const social = validateSocioculturalText({
      definicion: payload.definicion ?? null,
      contexto_uso: payload.contexto_uso ?? null,
      advertencia: payload.advertencia ?? null,
    });
    if (social.errors.length > 0) {
      throw new AdminHttpError(422, 'SOCIOCULTURAL_VALIDATION', social.errors.join(' '));
    }

    const warnings: string[] = [...social.warnings];
    if (!categoria.activo) {
      warnings.push('La categoría está inactiva; la seña no se mostrará en la app móvil hasta reactivarla.');
    }
    if (payload.soporta_camara === true) {
      warnings.push(...(await computeCameraWarnings(service, categoria)));
    }

    const { data, error } = await service
      .from('senas')
      .insert({
        categoria_id: payload.categoria_id,
        glosa,
        nombre_comun: payload.nombre_comun,
        tipo: payload.tipo,
        definicion: payload.definicion ?? null,
        contexto_uso: payload.contexto_uso ?? null,
        advertencia: payload.advertencia ?? null,
        configuracion_mano: payload.configuracion_mano,
        punto_articulacion: payload.punto_articulacion,
        orientacion_palma: payload.orientacion_palma,
        movimiento_trazo: payload.movimiento_trazo,
        orden_en_categoria: payload.orden_en_categoria,
        soporta_camara: payload.soporta_camara ?? false,
        validada_en: payload.validada_en ?? null,
        activo: payload.activo ?? true,
      })
      .select('*')
      .single();
    if (error) throw mapDbError(error, 'No se pudo crear la seña.');
    const item = data as SenaRow;
    await registrarAuditoriaAdmin(service, {
      adminId,
      accion: 'CREAR_SENA',
      entidad: 'senas',
      entidadId: item.id,
      resumenNuevo: item,
    });
    return { item, warnings };
  }

  if (req.method === 'PATCH') {
    const payload = await parseJsonBody(req, senaPatchSchema);
    const { data: existingData, error: findError } = await service
      .from('senas')
      .select('*')
      .eq('id', payload.id)
      .maybeSingle();
    if (findError) throw mapDbError(findError, 'No se pudo consultar la seña.');
    if (!existingData) throw new AdminHttpError(404, 'NOT_FOUND', 'La seña no existe.');
    const existing = existingData as SenaRow;

    const nextCategoriaId = payload.categoria_id ?? existing.categoria_id;
    const nextGlosa = payload.glosa !== undefined ? normalizeGlosa(payload.glosa) : existing.glosa;
    if (nextGlosa.length > 60) {
      throw new AdminHttpError(422, 'VALIDATION_ERROR', 'La glosa normalizada supera 60 caracteres.');
    }
    const nextNombre = payload.nombre_comun ?? existing.nombre_comun;
    const nextDefinicion = payload.definicion !== undefined ? payload.definicion : existing.definicion;
    const nextContexto = payload.contexto_uso !== undefined ? payload.contexto_uso : existing.contexto_uso;
    const nextAdvertencia = payload.advertencia !== undefined ? payload.advertencia : existing.advertencia;

    const categoria = await loadCategoria(service, nextCategoriaId);
    if (!categoria) {
      throw new AdminHttpError(422, 'INVALID_REFERENCE', 'La categoría indicada no existe.');
    }
    if (
      payload.categoria_id !== undefined ||
      payload.glosa !== undefined ||
      payload.nombre_comun !== undefined
    ) {
      await assertUniqueSena(service, {
        id: payload.id,
        categoria_id: nextCategoriaId,
        glosa: nextGlosa,
        nombre_comun: nextNombre,
      });
    }
    const nextOrden = payload.orden_en_categoria ?? existing.orden_en_categoria;
    if (nextCategoriaId !== existing.categoria_id || nextOrden !== existing.orden_en_categoria) {
      await assertUniqueSenaOrden(service, nextCategoriaId, nextOrden, payload.id);
    }

    const social = validateSocioculturalText({
      definicion: nextDefinicion,
      contexto_uso: nextContexto,
      advertencia: nextAdvertencia,
    });
    if (social.errors.length > 0) {
      throw new AdminHttpError(422, 'SOCIOCULTURAL_VALIDATION', social.errors.join(' '));
    }

    const patch: Record<string, unknown> = {};
    if (payload.categoria_id !== undefined) patch.categoria_id = payload.categoria_id;
    if (payload.glosa !== undefined) patch.glosa = nextGlosa;
    if (payload.nombre_comun !== undefined) patch.nombre_comun = payload.nombre_comun;
    if (payload.tipo !== undefined) patch.tipo = payload.tipo;
    if (payload.definicion !== undefined) patch.definicion = payload.definicion;
    if (payload.contexto_uso !== undefined) patch.contexto_uso = payload.contexto_uso;
    if (payload.advertencia !== undefined) patch.advertencia = payload.advertencia;
    if (payload.configuracion_mano !== undefined) patch.configuracion_mano = payload.configuracion_mano;
    if (payload.punto_articulacion !== undefined) patch.punto_articulacion = payload.punto_articulacion;
    if (payload.orientacion_palma !== undefined) patch.orientacion_palma = payload.orientacion_palma;
    if (payload.movimiento_trazo !== undefined) patch.movimiento_trazo = payload.movimiento_trazo;
    if (payload.orden_en_categoria !== undefined) patch.orden_en_categoria = payload.orden_en_categoria;
    if (payload.soporta_camara !== undefined) patch.soporta_camara = payload.soporta_camara;
    if (payload.validada_en !== undefined) patch.validada_en = payload.validada_en;
    if (payload.activo !== undefined) patch.activo = payload.activo;
    if (Object.keys(patch).length === 0) {
      throw new AdminHttpError(400, 'EMPTY_PATCH', 'No se enviaron cambios para la seña.');
    }

    const warnings: string[] = [...social.warnings];
    if (!categoria.activo) {
      warnings.push('La categoría está inactiva; la seña no se mostrará en la app móvil hasta reactivarla.');
    }
    const nextSoportaCamara =
      payload.soporta_camara !== undefined ? payload.soporta_camara : existing.soporta_camara;
    if (nextSoportaCamara) {
      warnings.push(...(await computeCameraWarnings(service, categoria)));
    }

    const { data, error } = await service
      .from('senas')
      .update(patch)
      .eq('id', payload.id)
      .eq('updated_at', payload.expected_updated_at)
      .select('*')
      .maybeSingle();
    if (error) throw mapDbError(error, 'No se pudo actualizar la seña.');
    if (!data) throw staleUpdateError();
    const item = data as SenaRow;
    const activoCambio = payload.activo !== undefined && payload.activo !== existing.activo;
    const accion = activoCambio
      ? payload.activo
        ? 'REACTIVAR_SENA'
        : 'DESACTIVAR_SENA'
      : 'EDITAR_SENA';
    await registrarAuditoriaAdmin(service, {
      adminId,
      accion,
      entidad: 'senas',
      entidadId: item.id,
      resumenAnterior: existing,
      resumenNuevo: item,
      motivo: payload.motivo ?? null,
    });
    return { item, warnings };
  }

  if (req.method === 'DELETE') {
    const payload = await parseJsonBody(req, deleteItemSchema);
    const { data, error } = await service.rpc('admin_eliminar_sena', {
      p_admin_id: adminId,
      p_sena_id: payload.id,
      p_motivo: payload.motivo,
      p_expected_updated_at: payload.expected_updated_at ?? null,
    });
    if (error) {
      throw mapDeleteRpcError(error, 'No se pudo eliminar la seña.');
    }
    const result = (data ?? { eliminadaId: payload.id }) as Record<string, unknown>;
    await cleanupR2BestEffort(result.rutasR2);
    return result;
  }

  throw new AdminHttpError(405, 'METHOD_NOT_ALLOWED', 'Método no permitido para señas.');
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
    const requiresSuperAdmin =
      req.method === 'DELETE' || (req.method === 'POST' && action === 'bulk-delete');
    const service = createServiceClient();
    const ctx = await requireAdminRequest(
      req,
      { minRole: requiresSuperAdmin ? 'SUPER_ADMIN' : 'EDITOR' },
      createSupabaseGuardDeps(service),
    );

    if (
      !consumeRateLimit(`${ctx.userId}:admin-catalog`, {
        limit: 120,
        windowMs: 60_000,
      })
    ) {
      throw new AdminHttpError(429, 'RATE_LIMITED', 'Demasiadas solicitudes. Espera un momento.');
    }

    const resource = url.searchParams.get('resource');
    if (resource === 'categorias') {
      return jsonOk(await handleCategorias(req, url, service, ctx.userId), origin);
    }
    if (resource === 'senas') {
      return jsonOk(await handleSenas(req, url, service, ctx.userId), origin);
    }
    throw new AdminHttpError(400, 'INVALID_RESOURCE', 'Recurso no válido (usa categorias o senas).');
  } catch (error) {
    return toErrorResponse(error, origin);
  }
});
