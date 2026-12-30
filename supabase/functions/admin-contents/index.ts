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
  MAX_FAQ_TARGET_PAGE_SIZE,
  buildPaginatedResult,
  parseBooleanParam,
  parsePaginationParams,
  sanitizeSearchTerm,
  searchAccentInsensitiveIds,
} from '../_shared/admin/pagination.ts';
import {
  MAX_RESOURCES_BYTES,
  RESOURCES_BUCKET,
} from '../_shared/admin/catalogRules.ts';
import {
  ARTICULO_TIPOS,
  INSTITUCION_TIPOS,
  RECURSO_TIPOS,
  RESOURCES_MIME_EXTENSIONS,
  areCoordinatesValid,
  assertFaqSingleTarget,
  isSafeHttpsUrl,
  isSafeRelativeObjectPath,
  isValidIsoDate,
  isValidResourceStoragePath,
  isValidSlug,
  unescapeLiteralNewlines,
  validateQuizJsonb,
} from '../_shared/admin/contentRules.ts';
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
} from '../_shared/admin/fileSignatures.ts';
import { staleUpdateError } from '../_shared/admin/concurrency.ts';

const uuidSchema = z.string().uuid();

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

const nullableDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (usa YYYY-MM-DD).')
  .nullable()
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  });

const articuloBaseSchema = z.object({
  slug: z.string().trim().min(1).max(60),
  tipo: z.enum(ARTICULO_TIPOS),
  titulo: z.string().trim().min(1).max(150),
  subtitulo: nullableText(200),
  cuerpo_markdown: z.string().trim().min(1).max(100_000),
  portada_path: nullableText(500),
  fuente_referencia: nullableText(300),
  quiz_jsonb: z.unknown().optional(),
  revisado_en: nullableDate,
  orden: z.number().int().min(0).max(32767),
  activo: z.boolean().optional(),
  visible_en_app: z.boolean().optional(),
});
const expectedUpdatedAtSchema = z.string().trim().min(10).max(64);
const articuloCreateSchema = articuloBaseSchema;
const articuloPatchSchema = articuloBaseSchema.partial().extend({
  id: uuidSchema,
  expected_updated_at: expectedUpdatedAtSchema,
  motivo: z.string().trim().max(300).optional(),
});

const deleteContentSchema = z.object({
  id: uuidSchema,
  motivo: z
    .string()
    .trim()
    .min(5, 'El motivo debe tener al menos 5 caracteres.')
    .max(300, 'El motivo no puede superar 300 caracteres.'),
  expected_updated_at: expectedUpdatedAtSchema.optional(),
});

const institucionBaseSchema = z.object({
  nombre: z.string().trim().min(1).max(120),
  tipo: z.enum(INSTITUCION_TIPOS),
  departamento: z.string().trim().min(1).max(40),
  municipio: z.string().trim().min(1).max(60),
  direccion: z.string().trim().min(1).max(500),
  telefono: nullableText(30),
  latitud: z.number().min(-90).max(90).nullable().optional(),
  longitud: z.number().min(-180).max(180).nullable().optional(),
  verificado_en: nullableDate,
  activo: z.boolean().optional(),
});
const institucionCreateSchema = institucionBaseSchema;
const institucionPatchSchema = institucionBaseSchema.partial().extend({
  id: uuidSchema,
  expected_updated_at: expectedUpdatedAtSchema,
  motivo: z.string().trim().max(300).optional(),
});

const faqBaseSchema = z.object({
  tema: z.string().trim().min(2).max(40),
  pregunta: z.string().trim().min(3).max(500),
  respuesta: z.string().trim().min(3).max(3000),
  sena_id: uuidSchema.nullable().optional(),
  articulo_id: uuidSchema.nullable().optional(),
  institucion_id: uuidSchema.nullable().optional(),
  recurso_id: uuidSchema.nullable().optional(),
  orden: z.number().int().min(0).max(32767),
  activo: z.boolean().optional(),
});
const faqCreateSchema = faqBaseSchema;
const faqPatchSchema = faqBaseSchema.partial().extend({
  id: uuidSchema,
  expected_updated_at: expectedUpdatedAtSchema,
  motivo: z.string().trim().max(300).optional(),
});

const recursoBaseSchema = z.object({
  slug: z.string().trim().min(1).max(60),
  titulo: z.string().trim().min(1).max(150),
  descripcion: nullableText(2000),
  tipo_recurso: z.enum(RECURSO_TIPOS),
  storage_path: nullableText(300),
  url_externa: nullableText(500),
  es_local_bundle: z.boolean().optional(),
  tamano_bytes: z.number().int().positive().max(MAX_RESOURCES_BYTES).nullable().optional(),
  mime_type: nullableText(80),
  thumbnail_path: nullableText(300),
  orden: z.number().int().min(0).max(32767),
  activo: z.boolean().optional(),
});
const recursoCreateSchema = recursoBaseSchema;
const recursoPatchSchema = recursoBaseSchema.partial().extend({
  id: uuidSchema,
  expected_updated_at: expectedUpdatedAtSchema,
  motivo: z.string().trim().max(300).optional(),
});
const signResourceUploadSchema = z.object({
  file_name: z.string().trim().min(1).max(200),
  mime_type: z.string().trim().min(3).max(80),
  tamano_bytes: z.number().int().positive(),
});
const cleanupResourceOrphansSchema = z.object({
  motivo: z.string().trim().max(300).optional(),
});

type ArticuloRow = {
  id: string;
  slug: string;
  tipo: string;
  titulo: string;
  subtitulo: string | null;
  cuerpo_markdown: string;
  portada_path: string | null;
  fuente_referencia: string | null;
  quiz_jsonb: unknown;
  revisado_en: string | null;
  orden: number;
  activo: boolean;
  visible_en_app: boolean;
  created_at: string;
  updated_at: string;
};

type InstitucionRow = {
  id: string;
  nombre: string;
  tipo: string;
  departamento: string;
  municipio: string;
  direccion: string;
  telefono: string | null;
  latitud: number | null;
  longitud: number | null;
  verificado_en: string | null;
  activo: boolean;
  created_at: string;
  updated_at: string;
};

type FaqRow = {
  id: string;
  tema: string;
  pregunta: string;
  respuesta: string;
  sena_id: string | null;
  articulo_id: string | null;
  institucion_id: string | null;
  recurso_id: string | null;
  orden: number;
  activo: boolean;
  visible_en_app: boolean;
  created_at: string;
  updated_at: string;
};

type RecursoRow = {
  id: string;
  slug: string;
  titulo: string;
  descripcion: string | null;
  tipo_recurso: string;
  storage_path: string | null;
  url_externa: string | null;
  es_local_bundle: boolean;
  tamano_bytes: number | null;
  mime_type: string | null;
  thumbnail_path: string | null;
  orden: number;
  activo: boolean;
  visible_en_app: boolean;
  created_at: string;
  updated_at: string;
};

function mapDbError(error: { code?: string; message?: string }, fallback: string): AdminHttpError {
  switch (error.code) {
    case '23505':
      return new AdminHttpError(409, 'CONFLICT', 'Ya existe un registro con ese slug o dato único.');
    case '23514':
      return new AdminHttpError(422, 'VALIDATION_ERROR', 'Los datos no cumplen las restricciones del contenido.');
    case '23503':
      return new AdminHttpError(422, 'INVALID_REFERENCE', 'La referencia indicada no existe.');
    case 'P0002':
      return new AdminHttpError(404, 'NOT_FOUND', 'El registro solicitado no existe.');
    default:
      console.error('[admin-contents] db error:', error.code);
      return new AdminHttpError(500, 'INTERNAL_ERROR', fallback);
  }
}

const ARTICULO_LIST_SELECT =
  'id, slug, tipo, titulo, subtitulo, portada_path, revisado_en, orden, activo, visible_en_app, quiz_jsonb, updated_at';

const DIRECTORIO_LIST_SELECT =
  'id, nombre, tipo, departamento, municipio, direccion, telefono, latitud, longitud, verificado_en, activo, updated_at';

const FAQ_LIST_SELECT =
  'id, tema, pregunta, sena_id, articulo_id, institucion_id, recurso_id, orden, activo, updated_at';

const RECURSO_LIST_SELECT =
  'id, slug, titulo, tipo_recurso, storage_path, url_externa, es_local_bundle, tamano_bytes, mime_type, orden, activo, updated_at';

function assertSlug(slug: string): void {
  if (!isValidSlug(slug)) {
    throw new AdminHttpError(
      422,
      'INVALID_SLUG',
      'El slug debe usar minúsculas, números y guiones (3 a 60 caracteres, sin guiones dobles).',
    );
  }
}

function assertDateOrNull(value: string | null, label: string): void {
  if (value !== null && !isValidIsoDate(value)) {
    throw new AdminHttpError(422, 'INVALID_DATE', `${label} no es una fecha válida (YYYY-MM-DD).`);
  }
}

async function assertUniqueSlug(
  service: AdminServiceClient,
  table: 'articulos_culturales' | 'recursos',
  slug: string,
  excludeId?: string,
): Promise<void> {
  let query = service.from(table).select('id').eq('slug', slug);
  if (excludeId) query = query.neq('id', excludeId);
  const { data, error } = await query.limit(1);
  if (error) throw mapDbError(error, 'No se pudo validar el slug.');
  if (Array.isArray(data) && data.length > 0) {
    throw new AdminHttpError(409, 'DUPLICATE_SLUG', 'Ya existe un registro con ese slug.');
  }
}

async function assertUniqueContentOrden(
  service: AdminServiceClient,
  table: 'articulos_culturales' | 'preguntas_frecuentes' | 'recursos',
  orden: number,
  excludeId?: string,
): Promise<void> {
  const labelField = table === 'preguntas_frecuentes' ? 'pregunta' : 'titulo';
  let query = service
    .from(table)
    .select(`id, ${labelField}`)
    .eq('orden', orden);
  if (excludeId) query = query.neq('id', excludeId);
  const { data, error } = await query.limit(1);
  if (error) throw mapDbError(error, 'No se pudo validar el orden.');
  const conflict = (Array.isArray(data) ? data[0] : null) as Record<string, unknown> | null;
  if (conflict) {
    throw new AdminHttpError(
      409,
      'DUPLICATE_ORDER',
      `Ya existe otro registro con el orden ${orden}. Elige un número distinto.`,
    );
  }
}

function validateArticuloFields(input: {
  slug: string;
  portada_path: string | null;
  revisado_en: string | null;
  quiz_jsonb: unknown;
  cuerpo_markdown: string;
}): { quiz: unknown } {
  assertSlug(input.slug);
  if (input.portada_path !== null && !isSafeHttpsUrl(input.portada_path)) {
    throw new AdminHttpError(
      422,
      'INVALID_COVER_URL',
      'La portada debe ser una URL HTTPS absoluta o quedar vacía.',
    );
  }
  assertDateOrNull(input.revisado_en, 'revisado_en');
  if (input.cuerpo_markdown.trim().length < 10) {
    throw new AdminHttpError(422, 'VALIDATION_ERROR', 'El cuerpo del artículo es demasiado corto.');
  }
  const quiz = validateQuizJsonb(input.quiz_jsonb ?? null);
  if (quiz.errors.length > 0) {
    throw new AdminHttpError(422, 'INVALID_QUIZ', quiz.errors.join(' '));
  }
  return { quiz: quiz.questions };
}

function validateInstitucionFields(input: {
  latitud?: number | null;
  longitud?: number | null;
  verificado_en: string | null;
}): void {
  assertDateOrNull(input.verificado_en, 'verificado_en');
  if (!areCoordinatesValid(input.latitud ?? null, input.longitud ?? null)) {
    throw new AdminHttpError(
      422,
      'INVALID_COORDINATES',
      'Latitud y longitud deben ir juntas, dentro de rango y no ser (0, 0).',
    );
  }
}

async function assertFaqTargetExists(
  service: AdminServiceClient,
  target: {
    sena_id: string | null;
    articulo_id: string | null;
    institucion_id: string | null;
    recurso_id: string | null;
  },
): Promise<void> {
  if (!assertFaqSingleTarget(target)) {
    throw new AdminHttpError(
      422,
      'INVALID_FAQ_TARGET',
      'La pregunta frecuente puede enlazar como máximo un destino (seña, artículo, institución o recurso).',
    );
  }
  const checks: Array<[string, string | null, string]> = [
    ['senas', target.sena_id, 'seña'],
    ['articulos_culturales', target.articulo_id, 'artículo'],
    ['directorio_apoyo', target.institucion_id, 'institución'],
    ['recursos', target.recurso_id, 'recurso'],
  ];
  for (const [table, id, label] of checks) {
    if (!id) continue;
    const { data, error } = await service.from(table).select('id').eq('id', id).maybeSingle();
    if (error) throw mapDbError(error, `No se pudo validar el destino (${label}).`);
    if (!data) {
      throw new AdminHttpError(422, 'INVALID_REFERENCE', `El destino seleccionado (${label}) no existe.`);
    }
  }
}

function withRecursoPublicUrl(row: RecursoRow): RecursoRow & { publicUrl: string | null } {
  const path = row.storage_path;
  if (!path || !isSafeRelativeObjectPath(path)) {
    return { ...row, publicUrl: null };
  }
  try {
    return { ...row, publicUrl: getR2PublicUrl(RESOURCES_BUCKET, path) };
  } catch {
    return { ...row, publicUrl: null };
  }
}

interface VerifiedResourceObject {
  size: number;
  mimeType: string;
}

async function verifyResourceObject(storagePath: string): Promise<VerifiedResourceObject> {
  if (!isValidResourceStoragePath(storagePath)) {
    throw new AdminHttpError(
      422,
      'INVALID_STORAGE_PATH',
      'La ruta del recurso debe ser relativa al bucket recursos (recursos/{uuid}.{ext}) y sin "..".',
    );
  }
  let head;
  try {
    head = await headObject(RESOURCES_BUCKET, storagePath);
  } catch (error) {
    console.error(
      '[admin-contents] R2 headObject failed:',
      error instanceof Error ? error.message : error,
    );
    throw new AdminHttpError(500, 'INTERNAL_ERROR', 'No se pudo verificar el archivo en Cloudflare R2.');
  }
  if (!head.exists) {
    throw new AdminHttpError(422, 'RESOURCE_OBJECT_MISSING', 'El archivo del recurso no existe en Cloudflare R2.');
  }
  if (!Number.isFinite(head.size) || head.size <= 0) {
    throw new AdminHttpError(422, 'RESOURCE_OBJECT_EMPTY', 'El archivo del recurso está vacío.');
  }
  if (head.size > MAX_RESOURCES_BYTES) {
    throw new AdminHttpError(422, 'FILE_TOO_LARGE', 'El archivo del recurso supera el límite de 15 MiB.');
  }
  const actualMime = head.contentType;
  const expectedExt = RESOURCES_MIME_EXTENSIONS[actualMime];
  if (!expectedExt) {
    throw new AdminHttpError(
      422,
      'INVALID_MIME',
      'El tipo MIME real del archivo no está permitido en el bucket recursos.',
    );
  }
  const pathExt = storagePath.slice(storagePath.lastIndexOf('.') + 1).toLowerCase();
  const extMatches =
    pathExt === expectedExt || (expectedExt === 'jpg' && pathExt === 'jpeg');
  if (!extMatches) {
    throw new AdminHttpError(
      422,
      'INVALID_MIME',
      'La extensión del archivo no coincide con su tipo MIME real.',
    );
  }

  const expectedFormat = expectedFormatForMime(actualMime);
  if (!expectedFormat) {
    throw new AdminHttpError(422, 'INVALID_MIME', 'El tipo MIME real del archivo no está permitido.');
  }
  let bytes: Uint8Array;
  try {
    if (expectedFormat === 'utf8-text') {
      const fullBuffer = await getObjectBytes(RESOURCES_BUCKET, storagePath);
      if (!fullBuffer) {
        throw new AdminHttpError(422, 'RESOURCE_OBJECT_MISSING', 'El archivo del recurso no existe en Cloudflare R2.');
      }
      bytes = new Uint8Array(fullBuffer);
    } else {
      const prefix = await getObjectPrefixBytes(
        RESOURCES_BUCKET,
        storagePath,
        MAGIC_PREFIX_BYTES,
      );
      if (!prefix) {
        throw new AdminHttpError(422, 'RESOURCE_OBJECT_MISSING', 'El archivo del recurso no existe en Cloudflare R2.');
      }
      bytes = prefix;
    }
  } catch (error) {
    if (error instanceof AdminHttpError) throw error;
    console.error(
      '[admin-contents] R2 signature read failed:',
      error instanceof Error ? error.message : error,
    );
    throw new AdminHttpError(500, 'INTERNAL_ERROR', 'No se pudo verificar la firma binaria del archivo.');
  }
  const signature = validateBinarySignature(expectedFormat, bytes);
  if (!signature.ok) {
    throw new AdminHttpError(
      422,
      'INVALID_FILE_SIGNATURE',
      signature.error ?? 'El archivo no coincide con el formato declarado.',
    );
  }
  return { size: Math.round(head.size), mimeType: actualMime };
}

function validateRecursoFields(input: {
  slug: string;
  tipo_recurso: string;
  storage_path: string | null;
  url_externa: string | null;
  es_local_bundle: boolean;
  thumbnail_path: string | null;
}): void {
  assertSlug(input.slug);
  if (input.url_externa !== null && !isSafeHttpsUrl(input.url_externa)) {
    throw new AdminHttpError(
      422,
      'INVALID_EXTERNAL_URL',
      'La URL externa debe ser una dirección HTTPS absoluta válida.',
    );
  }
  if (input.tipo_recurso === 'ENLACE' && input.url_externa === null) {
    throw new AdminHttpError(422, 'INVALID_ORIGIN', 'Un recurso de tipo ENLACE requiere una URL externa.');
  }
  if (input.storage_path !== null && !isValidResourceStoragePath(input.storage_path)) {
    throw new AdminHttpError(
      422,
      'INVALID_STORAGE_PATH',
      'La ruta del recurso debe tener la forma recursos/{uuid}.{ext} y sin "..".',
    );
  }
  if (input.thumbnail_path !== null && !isSafeRelativeObjectPath(input.thumbnail_path)) {
    throw new AdminHttpError(422, 'INVALID_THUMBNAIL_PATH', 'La ruta de miniatura no es segura.');
  }
  if (!input.storage_path && !input.url_externa && !input.es_local_bundle) {
    throw new AdminHttpError(
      422,
      'INVALID_ORIGIN',
      'El recurso debe tener un archivo en R2, una URL externa o marcarse como incluido en la app.',
    );
  }
}

async function loadRow<T>(
  service: AdminServiceClient,
  table: string,
  id: string,
  label: string,
): Promise<T | null> {
  const { data, error } = await service.from(table).select('*').eq('id', id).maybeSingle();
  if (error) throw mapDbError(error, `No se pudo consultar ${label}.`);
  return (data as T | null) ?? null;
}

async function deleteContentRecord(
  service: AdminServiceClient,
  adminId: string,
  tabla: 'articulos_culturales' | 'preguntas_frecuentes' | 'directorio_apoyo' | 'recursos',
  req: Request,
): Promise<Record<string, unknown>> {
  const payload = await parseJsonBody(req, deleteContentSchema);
  const { data, error } = await service.rpc('admin_eliminar_contenido', {
    p_admin_id: adminId,
    p_tabla: tabla,
    p_id: payload.id,
    p_motivo: payload.motivo,
    p_expected_updated_at: payload.expected_updated_at ?? null,
  });
  if (error) {
    if (error.code === 'P0013') throw staleUpdateError();
    if (error.code === '22023') {
      throw new AdminHttpError(422, 'VALIDATION_ERROR', 'El motivo debe tener entre 5 y 300 caracteres.');
    }
    throw mapDbError(error, 'No se pudo eliminar el registro.');
  }
  const result = (data ?? { eliminadaId: payload.id, tabla }) as Record<string, unknown>;
  if (tabla === 'recursos' && Array.isArray(result.rutasR2)) {
    const keys = result.rutasR2.filter(
      (k): k is string => typeof k === 'string' && k.trim().length > 0,
    );
    if (keys.length > 0) {
      try {
        await deleteObjects(RESOURCES_BUCKET, keys);
      } catch (err) {
        console.error(
          '[admin-contents] cleanup R2 after delete failed:',
          err instanceof Error ? err.message : err,
        );
      }
    }
  }
  return result;
}

async function handleArticulos(
  req: Request,
  url: URL,
  service: AdminServiceClient,
  adminId: string,
): Promise<unknown> {
  if (req.method === 'GET') {
    const id = url.searchParams.get('id');
    if (id) {
      if (!uuidSchema.safeParse(id).success) {
        throw new AdminHttpError(400, 'INVALID_ID', 'Identificador de artículo inválido.');
      }
      const existing = await loadRow<ArticuloRow>(service, 'articulos_culturales', id, 'el artículo');
      if (!existing) throw new AdminHttpError(404, 'NOT_FOUND', 'El artículo no existe.');
      return {
        item: {
          ...existing,
          cuerpo_markdown: unescapeLiteralNewlines(existing.cuerpo_markdown),
        },
      };
    }

    const q = sanitizeSearchTerm(url.searchParams.get('q'));
    const tipo = url.searchParams.get('tipo');
    const activo = parseBooleanParam(url.searchParams.get('activo'));
    const visibleEnApp = parseBooleanParam(url.searchParams.get('visible_en_app'));
    const { page, pageSize, from, to } = parsePaginationParams(url);

    let matchedIds: string[] | null = null;
    if (q) {
      matchedIds = await searchAccentInsensitiveIds(service, 'articulos', q);
      if (matchedIds && matchedIds.length === 0) {
        return buildPaginatedResult([], page, pageSize, 0);
      }
    }

    let query = service
      .from('articulos_culturales')
      .select(ARTICULO_LIST_SELECT, { count: 'exact' })
      .order('orden', { ascending: true })
      .order('created_at', { ascending: false })
      .range(from, to);
    if (matchedIds) query = query.in('id', matchedIds);
    if (tipo && ARTICULO_TIPOS.includes(tipo as (typeof ARTICULO_TIPOS)[number])) {
      query = query.eq('tipo', tipo);
    }
    if (activo !== null) query = query.eq('activo', activo);
    if (visibleEnApp !== null) query = query.eq('visible_en_app', visibleEnApp);
    const { data, error, count } = await query;
    if (error) throw mapDbError(error, 'No se pudieron listar los artículos.');
    const rows = (Array.isArray(data) ? data : []) as Array<{
      id: string;
      slug: string;
      tipo: string;
      titulo: string;
      subtitulo: string | null;
      portada_path: string | null;
      revisado_en: string | null;
      orden: number;
      activo: boolean;
      visible_en_app: boolean;
      quiz_jsonb: unknown;
      updated_at: string;
    }>;
    const items = rows.map(({ quiz_jsonb, ...rest }) => {
      const countQuiz = Array.isArray(quiz_jsonb) ? quiz_jsonb.length : 0;
      return {
        ...rest,
        tiene_quiz: countQuiz > 0,
        num_preguntas_quiz: countQuiz,
      };
    });
    const total = typeof count === 'number' ? count : items.length;
    return buildPaginatedResult(items, page, pageSize, total);
  }

  if (req.method === 'POST') {
    const payload = await parseJsonBody(req, articuloCreateSchema, 160 * 1024);
    await assertUniqueSlug(service, 'articulos_culturales', payload.slug);
    await assertUniqueContentOrden(service, 'articulos_culturales', payload.orden);
    const cuerpoNormalizado = unescapeLiteralNewlines(payload.cuerpo_markdown).trim();
    const { quiz } = validateArticuloFields({
      slug: payload.slug,
      portada_path: payload.portada_path ?? null,
      revisado_en: payload.revisado_en ?? null,
      quiz_jsonb: payload.quiz_jsonb,
      cuerpo_markdown: cuerpoNormalizado,
    });
    const { data, error } = await service
      .from('articulos_culturales')
      .insert({
        slug: payload.slug,
        tipo: payload.tipo,
        titulo: payload.titulo,
        subtitulo: payload.subtitulo ?? null,
        cuerpo_markdown: cuerpoNormalizado,
        portada_path: payload.portada_path ?? null,
        fuente_referencia: payload.fuente_referencia ?? null,
        quiz_jsonb: quiz,
        revisado_en: payload.revisado_en ?? null,
        orden: payload.orden,
        activo: payload.activo ?? true,
        visible_en_app: payload.visible_en_app ?? true,
      })
      .select('*')
      .single();
    if (error) throw mapDbError(error, 'No se pudo crear el artículo.');
    const item = data as ArticuloRow;
    await registrarAuditoriaAdmin(service, {
      adminId,
      accion: 'CREAR_ARTICULO',
      entidad: 'articulos_culturales',
      entidadId: item.id,
      resumenNuevo: item,
    });
    return { item };
  }

  if (req.method === 'PATCH') {
    const payload = await parseJsonBody(req, articuloPatchSchema, 160 * 1024);
    const existing = await loadRow<ArticuloRow>(service, 'articulos_culturales', payload.id, 'el artículo');
    if (!existing) throw new AdminHttpError(404, 'NOT_FOUND', 'El artículo no existe.');
    if (payload.slug !== undefined) {
      await assertUniqueSlug(service, 'articulos_culturales', payload.slug, payload.id);
    }
    if (payload.orden !== undefined && payload.orden !== existing.orden) {
      await assertUniqueContentOrden(service, 'articulos_culturales', payload.orden, payload.id);
    }
    const nextSlug = payload.slug ?? existing.slug;
    const nextPortada = payload.portada_path !== undefined ? payload.portada_path : existing.portada_path;
    const nextRevisado = payload.revisado_en !== undefined ? payload.revisado_en : existing.revisado_en;
    const nextCuerpo =
      payload.cuerpo_markdown !== undefined
        ? unescapeLiteralNewlines(payload.cuerpo_markdown).trim()
        : unescapeLiteralNewlines(existing.cuerpo_markdown);
    const nextQuizRaw =
      payload.quiz_jsonb !== undefined ? payload.quiz_jsonb : existing.quiz_jsonb;
    const { quiz } = validateArticuloFields({
      slug: nextSlug,
      portada_path: nextPortada,
      revisado_en: nextRevisado,
      quiz_jsonb: nextQuizRaw,
      cuerpo_markdown: nextCuerpo,
    });

    const patch: Record<string, unknown> = {};
    if (payload.slug !== undefined) patch.slug = payload.slug;
    if (payload.tipo !== undefined) patch.tipo = payload.tipo;
    if (payload.titulo !== undefined) patch.titulo = payload.titulo;
    if (payload.subtitulo !== undefined) patch.subtitulo = payload.subtitulo;
    if (payload.cuerpo_markdown !== undefined) patch.cuerpo_markdown = nextCuerpo;
    if (payload.portada_path !== undefined) patch.portada_path = payload.portada_path;
    if (payload.fuente_referencia !== undefined) patch.fuente_referencia = payload.fuente_referencia;
    if (payload.quiz_jsonb !== undefined) patch.quiz_jsonb = quiz;
    if (payload.revisado_en !== undefined) patch.revisado_en = payload.revisado_en;
    if (payload.orden !== undefined) patch.orden = payload.orden;
    if (payload.activo !== undefined) patch.activo = payload.activo;
    if (payload.visible_en_app !== undefined) patch.visible_en_app = payload.visible_en_app;
    if (Object.keys(patch).length === 0) {
      throw new AdminHttpError(400, 'EMPTY_PATCH', 'No se enviaron cambios para el artículo.');
    }
    const { data, error } = await service
      .from('articulos_culturales')
      .update(patch)
      .eq('id', payload.id)
      .eq('updated_at', payload.expected_updated_at)
      .select('*')
      .maybeSingle();
    if (error) throw mapDbError(error, 'No se pudo actualizar el artículo.');
    if (!data) throw staleUpdateError();
    const item = data as ArticuloRow;
    const activoCambio = payload.activo !== undefined && payload.activo !== existing.activo;
    const visibilidadCambio =
      payload.visible_en_app !== undefined && payload.visible_en_app !== existing.visible_en_app;
    const accion = activoCambio
      ? payload.activo
        ? 'REACTIVAR_ARTICULO'
        : 'DESACTIVAR_ARTICULO'
      : visibilidadCambio
        ? payload.visible_en_app
          ? 'MOSTRAR_ARTICULO_APP'
          : 'SOLO_TUTOR_ARTICULO'
        : 'EDITAR_ARTICULO';
    await registrarAuditoriaAdmin(service, {
      adminId,
      accion,
      entidad: 'articulos_culturales',
      entidadId: item.id,
      resumenAnterior: existing,
      resumenNuevo: item,
      motivo: payload.motivo ?? null,
    });
    return { item };
  }

  if (req.method === 'DELETE') {
    return deleteContentRecord(service, adminId, 'articulos_culturales', req);
  }

  throw new AdminHttpError(405, 'METHOD_NOT_ALLOWED', 'Método no permitido para artículos.');
}

async function handleDirectorio(
  req: Request,
  url: URL,
  service: AdminServiceClient,
  adminId: string,
): Promise<unknown> {
  if (req.method === 'GET') {
    const id = url.searchParams.get('id');
    if (id) {
      if (!uuidSchema.safeParse(id).success) {
        throw new AdminHttpError(400, 'INVALID_ID', 'Identificador de institución inválido.');
      }
      const existing = await loadRow<InstitucionRow>(service, 'directorio_apoyo', id, 'la institución');
      if (!existing) throw new AdminHttpError(404, 'NOT_FOUND', 'La institución no existe.');
      return { item: existing };
    }

    const q = sanitizeSearchTerm(url.searchParams.get('q'));
    const tipo = url.searchParams.get('tipo');
    const activo = parseBooleanParam(url.searchParams.get('activo'));
    const { page, pageSize, from, to } = parsePaginationParams(url);

    let matchedIds: string[] | null = null;
    if (q) {
      matchedIds = await searchAccentInsensitiveIds(service, 'directorio', q);
      if (matchedIds && matchedIds.length === 0) {
        return buildPaginatedResult([], page, pageSize, 0);
      }
    }

    let query = service
      .from('directorio_apoyo')
      .select(DIRECTORIO_LIST_SELECT, { count: 'exact' })
      .order('departamento', { ascending: true })
      .order('nombre', { ascending: true })
      .range(from, to);
    if (matchedIds) query = query.in('id', matchedIds);
    if (tipo && INSTITUCION_TIPOS.includes(tipo as (typeof INSTITUCION_TIPOS)[number])) {
      query = query.eq('tipo', tipo);
    }
    if (activo !== null) query = query.eq('activo', activo);
    const { data, error, count } = await query;
    if (error) throw mapDbError(error, 'No se pudo listar el directorio.');
    const items = (Array.isArray(data) ? data : []) as Array<Record<string, unknown>>;
    const total = typeof count === 'number' ? count : items.length;
    return buildPaginatedResult(items, page, pageSize, total);
  }

  if (req.method === 'POST') {
    const payload = await parseJsonBody(req, institucionCreateSchema);
    validateInstitucionFields({
      latitud: payload.latitud ?? null,
      longitud: payload.longitud ?? null,
      verificado_en: payload.verificado_en ?? null,
    });
    const { data, error } = await service
      .from('directorio_apoyo')
      .insert({
        nombre: payload.nombre,
        tipo: payload.tipo,
        departamento: payload.departamento,
        municipio: payload.municipio,
        direccion: payload.direccion,
        telefono: payload.telefono ?? null,
        latitud: payload.latitud ?? null,
        longitud: payload.longitud ?? null,
        verificado_en: payload.verificado_en ?? null,
        activo: payload.activo ?? true,
      })
      .select('*')
      .single();
    if (error) throw mapDbError(error, 'No se pudo crear la institución.');
    const item = data as InstitucionRow;
    await registrarAuditoriaAdmin(service, {
      adminId,
      accion: 'CREAR_INSTITUCION',
      entidad: 'directorio_apoyo',
      entidadId: item.id,
      resumenNuevo: item,
    });
    return { item };
  }

  if (req.method === 'PATCH') {
    const payload = await parseJsonBody(req, institucionPatchSchema);
    const existing = await loadRow<InstitucionRow>(service, 'directorio_apoyo', payload.id, 'la institución');
    if (!existing) throw new AdminHttpError(404, 'NOT_FOUND', 'La institución no existe.');
    const nextLat = payload.latitud !== undefined ? payload.latitud : existing.latitud;
    const nextLon = payload.longitud !== undefined ? payload.longitud : existing.longitud;
    const nextVerificado =
      payload.verificado_en !== undefined ? payload.verificado_en : existing.verificado_en;
    validateInstitucionFields({
      latitud: nextLat,
      longitud: nextLon,
      verificado_en: nextVerificado,
    });
    const patch: Record<string, unknown> = {};
    if (payload.nombre !== undefined) patch.nombre = payload.nombre;
    if (payload.tipo !== undefined) patch.tipo = payload.tipo;
    if (payload.departamento !== undefined) patch.departamento = payload.departamento;
    if (payload.municipio !== undefined) patch.municipio = payload.municipio;
    if (payload.direccion !== undefined) patch.direccion = payload.direccion;
    if (payload.telefono !== undefined) patch.telefono = payload.telefono;
    if (payload.latitud !== undefined) patch.latitud = payload.latitud;
    if (payload.longitud !== undefined) patch.longitud = payload.longitud;
    if (payload.verificado_en !== undefined) patch.verificado_en = payload.verificado_en;
    if (payload.activo !== undefined) patch.activo = payload.activo;
    if (Object.keys(patch).length === 0) {
      throw new AdminHttpError(400, 'EMPTY_PATCH', 'No se enviaron cambios para la institución.');
    }
    const { data, error } = await service
      .from('directorio_apoyo')
      .update(patch)
      .eq('id', payload.id)
      .eq('updated_at', payload.expected_updated_at)
      .select('*')
      .maybeSingle();
    if (error) throw mapDbError(error, 'No se pudo actualizar la institución.');
    if (!data) throw staleUpdateError();
    const item = data as InstitucionRow;
    const activoCambio = payload.activo !== undefined && payload.activo !== existing.activo;
    const accion = activoCambio
      ? payload.activo
        ? 'REACTIVAR_INSTITUCION'
        : 'DESACTIVAR_INSTITUCION'
      : 'EDITAR_INSTITUCION';
    await registrarAuditoriaAdmin(service, {
      adminId,
      accion,
      entidad: 'directorio_apoyo',
      entidadId: item.id,
      resumenAnterior: existing,
      resumenNuevo: item,
      motivo: payload.motivo ?? null,
    });
    return { item };
  }

  if (req.method === 'DELETE') {
    return deleteContentRecord(service, adminId, 'directorio_apoyo', req);
  }

  throw new AdminHttpError(405, 'METHOD_NOT_ALLOWED', 'Método no permitido para el directorio.');
}

async function handleFaq(
  req: Request,
  url: URL,
  service: AdminServiceClient,
  adminId: string,
): Promise<unknown> {
  if (req.method === 'GET') {
    const id = url.searchParams.get('id');
    if (id) {
      if (!uuidSchema.safeParse(id).success) {
        throw new AdminHttpError(400, 'INVALID_ID', 'Identificador de pregunta inválido.');
      }
      const existing = await loadRow<FaqRow>(service, 'preguntas_frecuentes', id, 'la pregunta frecuente');
      if (!existing) throw new AdminHttpError(404, 'NOT_FOUND', 'La pregunta frecuente no existe.');
      return { item: existing };
    }

    const q = sanitizeSearchTerm(url.searchParams.get('q'));
    const activo = parseBooleanParam(url.searchParams.get('activo'));
    const { page, pageSize, from, to } = parsePaginationParams(url);

    let matchedIds: string[] | null = null;
    if (q) {
      matchedIds = await searchAccentInsensitiveIds(service, 'faq', q);
      if (matchedIds && matchedIds.length === 0) {
        return buildPaginatedResult([], page, pageSize, 0);
      }
    }

    let query = service
      .from('preguntas_frecuentes')
      .select(FAQ_LIST_SELECT, { count: 'exact' })
      .order('orden', { ascending: true })
      .order('created_at', { ascending: false })
      .range(from, to);
    if (matchedIds) query = query.in('id', matchedIds);
    if (activo !== null) query = query.eq('activo', activo);
    const { data, error, count } = await query;
    if (error) throw mapDbError(error, 'No se pudieron listar las preguntas frecuentes.');
    const rows = (Array.isArray(data) ? data : []) as Array<{
      id: string;
      tema: string;
      pregunta: string;
      sena_id: string | null;
      articulo_id: string | null;
      institucion_id: string | null;
      recurso_id: string | null;
      orden: number;
      activo: boolean;
      updated_at: string;
    }>;

    // Resuelve etiquetas solo de los destinos presentes en la página actual.
    const senaIds = rows.map((r) => r.sena_id).filter((v): v is string => Boolean(v));
    const artIds = rows.map((r) => r.articulo_id).filter((v): v is string => Boolean(v));
    const instIds = rows.map((r) => r.institucion_id).filter((v): v is string => Boolean(v));
    const recIds = rows.map((r) => r.recurso_id).filter((v): v is string => Boolean(v));

    const [senasRes, artsRes, instsRes, recsRes] = await Promise.all([
      senaIds.length > 0
        ? service.from('senas').select('id, glosa, nombre_comun').in('id', senaIds)
        : Promise.resolve({ data: [] }),
      artIds.length > 0
        ? service.from('articulos_culturales').select('id, titulo').in('id', artIds)
        : Promise.resolve({ data: [] }),
      instIds.length > 0
        ? service.from('directorio_apoyo').select('id, nombre').in('id', instIds)
        : Promise.resolve({ data: [] }),
      recIds.length > 0
        ? service.from('recursos').select('id, titulo').in('id', recIds)
        : Promise.resolve({ data: [] }),
    ]);

    const senaLabels = new Map(
      ((senasRes.data ?? []) as Array<{ id: string; glosa: string; nombre_comun: string }>).map(
        (r) => [r.id, `${r.glosa} · ${r.nombre_comun}`],
      ),
    );
    const artLabels = new Map(
      ((artsRes.data ?? []) as Array<{ id: string; titulo: string }>).map((r) => [r.id, r.titulo]),
    );
    const instLabels = new Map(
      ((instsRes.data ?? []) as Array<{ id: string; nombre: string }>).map((r) => [r.id, r.nombre]),
    );
    const recLabels = new Map(
      ((recsRes.data ?? []) as Array<{ id: string; titulo: string }>).map((r) => [r.id, r.titulo]),
    );

    const items = rows.map((row) => {
      let destino_label: string | null = null;
      if (row.sena_id) destino_label = senaLabels.get(row.sena_id) ?? null;
      else if (row.articulo_id) destino_label = artLabels.get(row.articulo_id) ?? null;
      else if (row.institucion_id) destino_label = instLabels.get(row.institucion_id) ?? null;
      else if (row.recurso_id) destino_label = recLabels.get(row.recurso_id) ?? null;
      return { ...row, destino_label };
    });

    const total = typeof count === 'number' ? count : items.length;
    return buildPaginatedResult(items, page, pageSize, total);
  }

  if (req.method === 'POST') {
    const payload = await parseJsonBody(req, faqCreateSchema);
    const target = {
      sena_id: payload.sena_id ?? null,
      articulo_id: payload.articulo_id ?? null,
      institucion_id: payload.institucion_id ?? null,
      recurso_id: payload.recurso_id ?? null,
    };
    await assertFaqTargetExists(service, target);
    await assertUniqueContentOrden(service, 'preguntas_frecuentes', payload.orden);
    const { data, error } = await service
      .from('preguntas_frecuentes')
      .insert({
        tema: payload.tema,
        pregunta: payload.pregunta,
        respuesta: payload.respuesta,
        ...target,
        orden: payload.orden,
        activo: payload.activo ?? true,
      })
      .select('*')
      .single();
    if (error) throw mapDbError(error, 'No se pudo crear la pregunta frecuente.');
    const item = data as FaqRow;
    await registrarAuditoriaAdmin(service, {
      adminId,
      accion: 'CREAR_FAQ',
      entidad: 'preguntas_frecuentes',
      entidadId: item.id,
      resumenNuevo: item,
    });
    return { item };
  }

  if (req.method === 'PATCH') {
    const payload = await parseJsonBody(req, faqPatchSchema);
    const existing = await loadRow<FaqRow>(service, 'preguntas_frecuentes', payload.id, 'la pregunta frecuente');
    if (!existing) throw new AdminHttpError(404, 'NOT_FOUND', 'La pregunta frecuente no existe.');
    const nextTarget = {
      sena_id: payload.sena_id !== undefined ? payload.sena_id : existing.sena_id,
      articulo_id: payload.articulo_id !== undefined ? payload.articulo_id : existing.articulo_id,
      institucion_id:
        payload.institucion_id !== undefined ? payload.institucion_id : existing.institucion_id,
      recurso_id: payload.recurso_id !== undefined ? payload.recurso_id : existing.recurso_id,
    };
    await assertFaqTargetExists(service, nextTarget);
    if (payload.orden !== undefined && payload.orden !== existing.orden) {
      await assertUniqueContentOrden(service, 'preguntas_frecuentes', payload.orden, payload.id);
    }
    const patch: Record<string, unknown> = {};
    if (payload.tema !== undefined) patch.tema = payload.tema;
    if (payload.pregunta !== undefined) patch.pregunta = payload.pregunta;
    if (payload.respuesta !== undefined) patch.respuesta = payload.respuesta;
    if (payload.sena_id !== undefined) patch.sena_id = payload.sena_id;
    if (payload.articulo_id !== undefined) patch.articulo_id = payload.articulo_id;
    if (payload.institucion_id !== undefined) patch.institucion_id = payload.institucion_id;
    if (payload.recurso_id !== undefined) patch.recurso_id = payload.recurso_id;
    if (payload.orden !== undefined) patch.orden = payload.orden;
    if (payload.activo !== undefined) patch.activo = payload.activo;
    if (payload.visible_en_app !== undefined) patch.visible_en_app = payload.visible_en_app;
    if (Object.keys(patch).length === 0) {
      throw new AdminHttpError(400, 'EMPTY_PATCH', 'No se enviaron cambios para la pregunta frecuente.');
    }
    const { data, error } = await service
      .from('preguntas_frecuentes')
      .update(patch)
      .eq('id', payload.id)
      .eq('updated_at', payload.expected_updated_at)
      .select('*')
      .maybeSingle();
    if (error) throw mapDbError(error, 'No se pudo actualizar la pregunta frecuente.');
    if (!data) throw staleUpdateError();
    const item = data as FaqRow;
    const activoCambio = payload.activo !== undefined && payload.activo !== existing.activo;
    const accion = activoCambio
      ? payload.activo
        ? 'REACTIVAR_FAQ'
        : 'DESACTIVAR_FAQ'
      : 'EDITAR_FAQ';
    await registrarAuditoriaAdmin(service, {
      adminId,
      accion,
      entidad: 'preguntas_frecuentes',
      entidadId: item.id,
      resumenAnterior: existing,
      resumenNuevo: item,
      motivo: payload.motivo ?? null,
    });
    return { item };
  }

  if (req.method === 'DELETE') {
    return deleteContentRecord(service, adminId, 'preguntas_frecuentes', req);
  }

  throw new AdminHttpError(405, 'METHOD_NOT_ALLOWED', 'Método no permitido para preguntas frecuentes.');
}

async function handleFaqTargets(
  url: URL,
  service: AdminServiceClient,
): Promise<unknown> {
  const type = url.searchParams.get('type');
  const q = sanitizeSearchTerm(url.searchParams.get('q'));
  const exactId = url.searchParams.get('id');
  const { page, pageSize, from, to } = parsePaginationParams(
    url,
    15,
    MAX_FAQ_TARGET_PAGE_SIZE,
  );

  const allowedTypes = ['sena', 'articulo', 'institucion', 'recurso'] as const;
  if (!type || !allowedTypes.includes(type as (typeof allowedTypes)[number])) {
    throw new AdminHttpError(
      400,
      'INVALID_TARGET_TYPE',
      'Indica el tipo de destino (sena, articulo, institucion o recurso).',
    );
  }
  const targetType = type as (typeof allowedTypes)[number];

  if (exactId && !uuidSchema.safeParse(exactId).success) {
    throw new AdminHttpError(400, 'INVALID_ID', 'Identificador de destino inválido.');
  }

  const rpcResource =
    targetType === 'sena'
      ? 'senas'
      : targetType === 'articulo'
        ? 'articulos'
        : targetType === 'institucion'
          ? 'directorio'
          : 'recursos';

  let matchedIds: string[] | null = null;
  if (!exactId && q) {
    matchedIds = await searchAccentInsensitiveIds(service, rpcResource, q, 200);
    if (matchedIds && matchedIds.length === 0) {
      return buildPaginatedResult([], page, pageSize, 0);
    }
  }

  if (targetType === 'sena') {
    let query = service
      .from('senas')
      .select('id, glosa, nombre_comun', { count: 'exact' })
      .eq('activo', true)
      .order('glosa', { ascending: true })
      .range(from, to);
    if (exactId) query = query.eq('id', exactId);
    else if (matchedIds) query = query.in('id', matchedIds);
    const { data, error, count } = await query;
    if (error) throw mapDbError(error, 'No se pudieron buscar señas.');
    const items = ((data ?? []) as Array<{ id: string; glosa: string; nombre_comun: string }>).map(
      (row) => ({ id: row.id, label: `${row.glosa} · ${row.nombre_comun}` }),
    );
    return buildPaginatedResult(items, page, pageSize, typeof count === 'number' ? count : items.length);
  }

  if (targetType === 'articulo') {
    let query = service
      .from('articulos_culturales')
      .select('id, titulo, visible_en_app', { count: 'exact' })
      .eq('activo', true)
      .order('titulo', { ascending: true })
      .range(from, to);
    if (exactId) query = query.eq('id', exactId);
    else if (matchedIds) query = query.in('id', matchedIds);
    const { data, error, count } = await query;
    if (error) throw mapDbError(error, 'No se pudieron buscar artículos.');
    const items = ((data ?? []) as Array<{ id: string; titulo: string; visible_en_app: boolean }>).map(
      (row) => ({
        id: row.id,
        label: row.visible_en_app ? row.titulo : `${row.titulo} (Solo Tutor LSN)`,
        visible_en_app: row.visible_en_app,
      }),
    );
    return buildPaginatedResult(items, page, pageSize, typeof count === 'number' ? count : items.length);
  }

  if (targetType === 'institucion') {
    let query = service
      .from('directorio_apoyo')
      .select('id, nombre', { count: 'exact' })
      .eq('activo', true)
      .order('nombre', { ascending: true })
      .range(from, to);
    if (exactId) query = query.eq('id', exactId);
    else if (matchedIds) query = query.in('id', matchedIds);
    const { data, error, count } = await query;
    if (error) throw mapDbError(error, 'No se pudieron buscar instituciones.');
    const items = ((data ?? []) as Array<{ id: string; nombre: string }>).map((row) => ({
      id: row.id,
      label: row.nombre,
    }));
    return buildPaginatedResult(items, page, pageSize, typeof count === 'number' ? count : items.length);
  }

  let query = service
    .from('recursos')
    .select('id, titulo', { count: 'exact' })
    .eq('activo', true)
    .order('titulo', { ascending: true })
    .range(from, to);
  if (exactId) query = query.eq('id', exactId);
  else if (matchedIds) query = query.in('id', matchedIds);
  const { data, error, count } = await query;
  if (error) throw mapDbError(error, 'No se pudieron buscar recursos.');
  const items = ((data ?? []) as Array<{ id: string; titulo: string }>).map((row) => ({
    id: row.id,
    label: row.titulo,
  }));
  return buildPaginatedResult(items, page, pageSize, typeof count === 'number' ? count : items.length);
}

async function handleRecursos(
  req: Request,
  url: URL,
  service: AdminServiceClient,
  adminId: string,
): Promise<unknown> {
  const action = url.searchParams.get('action');

  if (req.method === 'POST' && action === 'cleanup-orphans') {
    const payload = await parseJsonBody(req, cleanupResourceOrphansSchema);
    let objects;
    try {
      objects = await listObjects(RESOURCES_BUCKET, 'recursos/');
    } catch (error) {
      console.error(
        '[admin-contents] R2 listObjects failed:',
        error instanceof Error ? error.message : error,
      );
      throw new AdminHttpError(500, 'INTERNAL_ERROR', 'No se pudo listar el almacenamiento de recursos.');
    }
    if (objects.length === 0) {
      return { removed: [], removedCount: 0, checked: 0 };
    }
    const { data: refs, error: refError } = await service
      .from('recursos')
      .select('storage_path')
      .not('storage_path', 'is', null);
    if (refError) throw mapDbError(refError, 'No se pudieron consultar las referencias de recursos.');
    const referenced = new Set(
      ((Array.isArray(refs) ? refs : []) as Array<{ storage_path: string | null }>)
        .map((row) => row.storage_path)
        .filter((path): path is string => Boolean(path)),
    );
    const orphans = objects.map((item) => item.key).filter((key) => !referenced.has(key));
    const removed: string[] = [];
    for (let i = 0; i < orphans.length; i += 100) {
      const chunk = orphans.slice(i, i + 100);
      try {
        await deleteObjects(RESOURCES_BUCKET, chunk);
      } catch (error) {
        console.error(
          '[admin-contents] remove resource orphans failed:',
          error instanceof Error ? error.message : error,
        );
        throw new AdminHttpError(500, 'INTERNAL_ERROR', 'No se pudieron limpiar todos los recursos huérfanos.');
      }
      removed.push(...chunk);
    }
    await registrarAuditoriaAdmin(service, {
      adminId,
      accion: 'LIMPIAR_HUERFANOS_RECURSOS',
      entidad: 'recursos',
      entidadId: null,
      resumenNuevo: { removedCount: removed.length, prefix: 'recursos/' },
      motivo: payload.motivo ?? null,
    });
    return { removed, removedCount: removed.length, checked: objects.length };
  }

  if (req.method === 'GET') {
    const id = url.searchParams.get('id');
    if (id) {
      if (!uuidSchema.safeParse(id).success) {
        throw new AdminHttpError(400, 'INVALID_ID', 'Identificador de recurso inválido.');
      }
      const existing = await loadRow<RecursoRow>(service, 'recursos', id, 'el recurso');
      if (!existing) throw new AdminHttpError(404, 'NOT_FOUND', 'El recurso no existe.');
      return { item: withRecursoPublicUrl(existing) };
    }

    const q = sanitizeSearchTerm(url.searchParams.get('q'));
    const tipo = url.searchParams.get('tipo_recurso');
    const activo = parseBooleanParam(url.searchParams.get('activo'));
    const { page, pageSize, from, to } = parsePaginationParams(url);

    let matchedIds: string[] | null = null;
    if (q) {
      matchedIds = await searchAccentInsensitiveIds(service, 'recursos', q);
      if (matchedIds && matchedIds.length === 0) {
        return buildPaginatedResult([], page, pageSize, 0);
      }
    }

    let query = service
      .from('recursos')
      .select(RECURSO_LIST_SELECT, { count: 'exact' })
      .order('orden', { ascending: true })
      .order('created_at', { ascending: false })
      .range(from, to);
    if (matchedIds) query = query.in('id', matchedIds);
    if (tipo && RECURSO_TIPOS.includes(tipo as (typeof RECURSO_TIPOS)[number])) {
      query = query.eq('tipo_recurso', tipo);
    }
    if (activo !== null) query = query.eq('activo', activo);
    const { data, error, count } = await query;
    if (error) throw mapDbError(error, 'No se pudieron listar los recursos.');
    const items = ((Array.isArray(data) ? data : []) as RecursoRow[]).map(withRecursoPublicUrl);
    const total = typeof count === 'number' ? count : items.length;
    return buildPaginatedResult(items, page, pageSize, total);
  }

  if (req.method === 'POST' && action === 'sign-upload') {
    const payload = await parseJsonBody(req, signResourceUploadSchema);
    const mime = payload.mime_type.trim().toLowerCase();
    const extension = RESOURCES_MIME_EXTENSIONS[mime];
    if (!extension) {
      throw new AdminHttpError(
        422,
        'INVALID_MIME',
        'Tipo MIME no permitido (PDF, WebP, PNG, JPEG, MP4 o texto plano).',
      );
    }
    if (payload.tamano_bytes > MAX_RESOURCES_BYTES) {
      throw new AdminHttpError(422, 'FILE_TOO_LARGE', 'El archivo supera el límite de 15 MiB.');
    }
    const path = `recursos/${crypto.randomUUID()}.${extension}`;
    let signed: { signedUrl: string; expiresInSeconds: number; cacheControl: string };
    try {
      signed = await presignPutObject(RESOURCES_BUCKET, path, 3600);
    } catch (error) {
      console.error(
        '[admin-contents] presignPutObject failed:',
        error instanceof Error ? error.message : error,
      );
      throw new AdminHttpError(500, 'INTERNAL_ERROR', 'No se pudo preparar la subida del recurso.');
    }
    return {
      bucket: RESOURCES_BUCKET,
      path,
      signedUrl: signed.signedUrl,
      expiresInSeconds: signed.expiresInSeconds,
      cacheControl: signed.cacheControl,
    };
  }

  if (req.method === 'POST') {
    const payload = await parseJsonBody(req, recursoCreateSchema);
    const esLocalBundle = payload.es_local_bundle ?? false;
    const storagePath = payload.storage_path ?? null;
    const urlExterna = payload.url_externa ?? null;
    const thumbnailPath = payload.thumbnail_path ?? null;
    validateRecursoFields({
      slug: payload.slug,
      tipo_recurso: payload.tipo_recurso,
      storage_path: storagePath,
      url_externa: urlExterna,
      es_local_bundle: esLocalBundle,
      thumbnail_path: thumbnailPath,
    });
    await assertUniqueSlug(service, 'recursos', payload.slug);
    await assertUniqueContentOrden(service, 'recursos', payload.orden);

    let tamanoBytes: number | null = null;
    let mimeType: string | null = null;
    if (storagePath && !esLocalBundle) {
      const verified = await verifyResourceObject(storagePath);
      tamanoBytes = verified.size;
      mimeType = verified.mimeType;
    }

    const { data, error } = await service
      .from('recursos')
      .insert({
        slug: payload.slug,
        titulo: payload.titulo,
        descripcion: payload.descripcion ?? null,
        tipo_recurso: payload.tipo_recurso,
        storage_path: storagePath,
        url_externa: urlExterna,
        es_local_bundle: esLocalBundle,
        tamano_bytes: tamanoBytes,
        mime_type: mimeType,
        thumbnail_path: thumbnailPath,
        orden: payload.orden,
        activo: payload.activo ?? true,
      })
      .select('*')
      .single();
    if (error) throw mapDbError(error, 'No se pudo crear el recurso.');
    const item = withRecursoPublicUrl(data as RecursoRow);
    await registrarAuditoriaAdmin(service, {
      adminId,
      accion: 'CREAR_RECURSO',
      entidad: 'recursos',
      entidadId: item.id,
      resumenNuevo: item,
    });
    return { item };
  }

  if (req.method === 'PATCH') {
    const payload = await parseJsonBody(req, recursoPatchSchema);
    const existing = await loadRow<RecursoRow>(service, 'recursos', payload.id, 'el recurso');
    if (!existing) throw new AdminHttpError(404, 'NOT_FOUND', 'El recurso no existe.');
    if (payload.slug !== undefined) {
      await assertUniqueSlug(service, 'recursos', payload.slug, payload.id);
    }
    if (payload.orden !== undefined && payload.orden !== existing.orden) {
      await assertUniqueContentOrden(service, 'recursos', payload.orden, payload.id);
    }
    const nextSlug = payload.slug ?? existing.slug;
    const nextTipo = payload.tipo_recurso ?? existing.tipo_recurso;
    const nextStorage =
      payload.storage_path !== undefined ? payload.storage_path : existing.storage_path;
    const nextUrl =
      payload.url_externa !== undefined ? payload.url_externa : existing.url_externa;
    const nextLocal =
      payload.es_local_bundle !== undefined ? payload.es_local_bundle : existing.es_local_bundle;
    const nextThumb =
      payload.thumbnail_path !== undefined ? payload.thumbnail_path : existing.thumbnail_path;
    validateRecursoFields({
      slug: nextSlug,
      tipo_recurso: nextTipo,
      storage_path: nextStorage,
      url_externa: nextUrl,
      es_local_bundle: nextLocal,
      thumbnail_path: nextThumb,
    });

    const patch: Record<string, unknown> = {};
    if (payload.slug !== undefined) patch.slug = payload.slug;
    if (payload.titulo !== undefined) patch.titulo = payload.titulo;
    if (payload.descripcion !== undefined) patch.descripcion = payload.descripcion;
    if (payload.tipo_recurso !== undefined) patch.tipo_recurso = payload.tipo_recurso;
    if (payload.storage_path !== undefined) patch.storage_path = payload.storage_path;
    if (payload.url_externa !== undefined) patch.url_externa = payload.url_externa;
    if (payload.es_local_bundle !== undefined) patch.es_local_bundle = payload.es_local_bundle;
    if (payload.thumbnail_path !== undefined) patch.thumbnail_path = payload.thumbnail_path;
    if (payload.orden !== undefined) patch.orden = payload.orden;
    if (payload.activo !== undefined) patch.activo = payload.activo;

    const storageChanged = payload.storage_path !== undefined && payload.storage_path !== existing.storage_path;
    if (nextStorage && !nextLocal) {
      if (storageChanged || !existing.storage_path || existing.es_local_bundle) {
        const verified = await verifyResourceObject(nextStorage);
        patch.tamano_bytes = verified.size;
        patch.mime_type = verified.mimeType;
      }
    } else if (storageChanged || payload.es_local_bundle !== undefined) {
      patch.tamano_bytes = null;
      patch.mime_type = null;
    }

    if (Object.keys(patch).length === 0) {
      throw new AdminHttpError(400, 'EMPTY_PATCH', 'No se enviaron cambios para el recurso.');
    }
    const { data, error } = await service
      .from('recursos')
      .update(patch)
      .eq('id', payload.id)
      .eq('updated_at', payload.expected_updated_at)
      .select('*')
      .maybeSingle();
    if (error) throw mapDbError(error, 'No se pudo actualizar el recurso.');
    if (!data) throw staleUpdateError();
    const item = withRecursoPublicUrl(data as RecursoRow);
    const activoCambio = payload.activo !== undefined && payload.activo !== existing.activo;
    const accion = activoCambio
      ? payload.activo
        ? 'REACTIVAR_RECURSO'
        : 'DESACTIVAR_RECURSO'
      : 'EDITAR_RECURSO';
    await registrarAuditoriaAdmin(service, {
      adminId,
      accion,
      entidad: 'recursos',
      entidadId: item.id,
      resumenAnterior: existing,
      resumenNuevo: item,
      motivo: payload.motivo ?? null,
    });
    return { item };
  }

  if (req.method === 'DELETE') {
    return deleteContentRecord(service, adminId, 'recursos', req);
  }

  throw new AdminHttpError(405, 'METHOD_NOT_ALLOWED', 'Método o acción no permitidos para recursos.');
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
    const requestedAction = new URL(req.url).searchParams.get('action');
    const minRole =
      req.method === 'DELETE' || (req.method === 'POST' && requestedAction === 'cleanup-orphans')
        ? 'SUPER_ADMIN'
        : 'EDITOR';
    const ctx = await requireAdminRequest(
      req,
      { minRole },
      createSupabaseGuardDeps(service),
    );
    if (
      !consumeRateLimit(`${ctx.userId}:admin-contents`, {
        limit: 120,
        windowMs: 60_000,
      })
    ) {
      throw new AdminHttpError(429, 'RATE_LIMITED', 'Demasiadas solicitudes. Espera un momento.');
    }

    const url = new URL(req.url);
    const resource = url.searchParams.get('resource');
    if (resource === 'articulos') {
      return jsonOk(await handleArticulos(req, url, service, ctx.userId), origin);
    }
    if (resource === 'directorio') {
      return jsonOk(await handleDirectorio(req, url, service, ctx.userId), origin);
    }
    if (resource === 'faq') {
      return jsonOk(await handleFaq(req, url, service, ctx.userId), origin);
    }
    if (resource === 'faq-targets') {
      if (req.method !== 'GET') {
        throw new AdminHttpError(405, 'METHOD_NOT_ALLOWED', 'faq-targets solo admite GET.');
      }
      return jsonOk(await handleFaqTargets(url, service), origin);
    }
    if (resource === 'recursos') {
      return jsonOk(await handleRecursos(req, url, service, ctx.userId), origin);
    }
    throw new AdminHttpError(
      400,
      'INVALID_RESOURCE',
      'Recurso no válido (usa articulos, directorio, faq, faq-targets o recursos).',
    );
  } catch (error) {
    return toErrorResponse(error, origin);
  }
});
