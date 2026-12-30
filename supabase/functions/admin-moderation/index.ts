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
import {
  FORO_ESTADOS,
  MOTIVOS_REPORTE,
  isAllowedModerationTransition,
  type ForoEstado,
} from '../_shared/admin/contentRules.ts';

const uuidSchema = z.string().uuid();

const moderarSchema = z.object({
  tipo: z.enum(['HILO', 'COMENTARIO']),
  id: uuidSchema,
  estado: z.enum(FORO_ESTADOS),
  motivo: z.string().trim().min(3).max(300),
});

type HiloRow = {
  id: string;
  usuario_id: string;
  titulo: string;
  cuerpo: string;
  etiqueta: string;
  votos_count: number;
  estado: ForoEstado;
  created_at: string;
  updated_at: string;
};

type ComentarioRow = {
  id: string;
  hilo_id: string;
  comentario_padre_id: string | null;
  usuario_id: string;
  contenido: string;
  votos_count: number;
  estado: ForoEstado;
  created_at: string;
  updated_at: string;
};

type ReporteRow = {
  id: string;
  usuario_reporta_id: string;
  hilo_id: string | null;
  comentario_id: string | null;
  motivo: string;
  detalle: string | null;
  created_at: string;
};

function mapDbError(error: { code?: string; message?: string }, fallback: string): AdminHttpError {
  switch (error.code) {
    case 'P0001':
      return new AdminHttpError(
        409,
        'INVALID_STATE_TRANSITION',
        'La transición de estado no está permitida por las reglas del foro.',
      );
    case '23514':
      return new AdminHttpError(422, 'VALIDATION_ERROR', 'Los datos no cumplen las restricciones del foro.');
    case 'P0002':
      return new AdminHttpError(404, 'NOT_FOUND', 'El contenido solicitado no existe.');
    default:
      console.error('[admin-moderation] db error:', error.code);
      return new AdminHttpError(500, 'INTERNAL_ERROR', fallback);
  }
}

function chunkIds(ids: string[], size = 100): string[][] {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += size) {
    chunks.push(ids.slice(i, i + size));
  }
  return chunks;
}

async function fetchProfileAliases(
  service: AdminServiceClient,
  ids: Iterable<string>,
): Promise<Map<string, string>> {
  const unique = Array.from(new Set(Array.from(ids).filter(Boolean)));
  const map = new Map<string, string>();
  for (const chunk of chunkIds(unique)) {
    if (chunk.length === 0) continue;
    const { data, error } = await service
      .from('perfiles')
      .select('id, alias')
      .in('id', chunk);
    if (error) throw mapDbError(error, 'No se pudieron cargar los alias de los autores.');
    for (const row of (Array.isArray(data) ? data : []) as Array<{ id: string; alias: string }>) {
      map.set(row.id, row.alias);
    }
  }
  return map;
}

async function fetchHilosByIds(
  service: AdminServiceClient,
  ids: string[],
): Promise<Map<string, Pick<HiloRow, 'id' | 'titulo' | 'cuerpo' | 'estado' | 'usuario_id'>>> {
  const map = new Map<string, Pick<HiloRow, 'id' | 'titulo' | 'cuerpo' | 'estado' | 'usuario_id'>>();
  for (const chunk of chunkIds(Array.from(new Set(ids.filter(Boolean))))) {
    if (chunk.length === 0) continue;
    const { data, error } = await service
      .from('hilos_foro')
      .select('id, titulo, cuerpo, estado, usuario_id')
      .in('id', chunk);
    if (error) throw mapDbError(error, 'No se pudieron cargar los hilos reportados.');
    for (const row of (Array.isArray(data) ? data : []) as Array<
      Pick<HiloRow, 'id' | 'titulo' | 'cuerpo' | 'estado' | 'usuario_id'>
    >) {
      map.set(row.id, row);
    }
  }
  return map;
}

async function fetchComentariosByIds(
  service: AdminServiceClient,
  ids: string[],
): Promise<
  Map<string, Pick<ComentarioRow, 'id' | 'hilo_id' | 'contenido' | 'estado' | 'usuario_id'>>
> {
  const map = new Map<
    string,
    Pick<ComentarioRow, 'id' | 'hilo_id' | 'contenido' | 'estado' | 'usuario_id'>
  >();
  for (const chunk of chunkIds(Array.from(new Set(ids.filter(Boolean))))) {
    if (chunk.length === 0) continue;
    const { data, error } = await service
      .from('comentarios_foro')
      .select('id, hilo_id, contenido, estado, usuario_id')
      .in('id', chunk);
    if (error) throw mapDbError(error, 'No se pudieron cargar los comentarios reportados.');
    for (const row of (Array.isArray(data) ? data : []) as Array<
      Pick<ComentarioRow, 'id' | 'hilo_id' | 'contenido' | 'estado' | 'usuario_id'>
    >) {
      map.set(row.id, row);
    }
  }
  return map;
}

async function handleReportes(
  url: URL,
  service: AdminServiceClient,
): Promise<unknown> {
  const { page, pageSize, from, to } = parsePaginationParams(url);
  const motivo = url.searchParams.get('motivo');
  const estadoObjetivo = url.searchParams.get('estado_objetivo');
  const hasStateFilter =
    Boolean(estadoObjetivo) && FORO_ESTADOS.includes(estadoObjetivo as ForoEstado);

  let matchingHiloIds: string[] | null = null;
  let matchingComentarioIds: string[] | null = null;
  if (hasStateFilter) {
    const [hilosRes, comRes] = await Promise.all([
      service
        .from('hilos_foro')
        .select('id')
        .eq('estado', estadoObjetivo as ForoEstado)
        .limit(500),
      service
        .from('comentarios_foro')
        .select('id')
        .eq('estado', estadoObjetivo as ForoEstado)
        .limit(500),
    ]);
    if (hilosRes.error) throw mapDbError(hilosRes.error, 'No se pudieron filtrar los hilos reportados.');
    if (comRes.error) throw mapDbError(comRes.error, 'No se pudieron filtrar los comentarios reportados.');
    matchingHiloIds = ((hilosRes.data ?? []) as Array<{ id: string }>).map((r) => r.id);
    matchingComentarioIds = ((comRes.data ?? []) as Array<{ id: string }>).map((r) => r.id);
    if (matchingHiloIds.length === 0 && matchingComentarioIds.length === 0) {
      return buildPaginatedResult([], page, pageSize, 0);
    }
  }

  let query = service
    .from('reportes_moderacion')
    .select('id, usuario_reporta_id, hilo_id, comentario_id, motivo, detalle, created_at', {
      count: 'exact',
    })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (motivo && MOTIVOS_REPORTE.includes(motivo as (typeof MOTIVOS_REPORTE)[number])) {
    query = query.eq('motivo', motivo);
  }
  if (hasStateFilter) {
    const clauses: string[] = [];
    if (matchingHiloIds && matchingHiloIds.length > 0) {
      clauses.push(`hilo_id.in.(${matchingHiloIds.join(',')})`);
    }
    if (matchingComentarioIds && matchingComentarioIds.length > 0) {
      clauses.push(`comentario_id.in.(${matchingComentarioIds.join(',')})`);
    }
    query = query.or(clauses.join(','));
  }

  const { data, error, count } = await query;
  if (error) throw mapDbError(error, 'No se pudieron listar los reportes.');
  const rows = (Array.isArray(data) ? data : []) as ReporteRow[];
  const total = typeof count === 'number' ? count : rows.length;

  const pageHiloIds = rows.map((row) => row.hilo_id ?? '').filter(Boolean);
  const pageComentarioIds = rows.map((row) => row.comentario_id ?? '').filter(Boolean);

  const [hilosMap, comentariosMap, hiloCountsRes, comCountsRes] = await Promise.all([
    fetchHilosByIds(service, pageHiloIds),
    fetchComentariosByIds(service, pageComentarioIds),
    pageHiloIds.length > 0
      ? service.from('reportes_moderacion').select('hilo_id').in('hilo_id', pageHiloIds)
      : Promise.resolve({ data: [] }),
    pageComentarioIds.length > 0
      ? service.from('reportes_moderacion').select('comentario_id').in('comentario_id', pageComentarioIds)
      : Promise.resolve({ data: [] }),
  ]);

  const counts = new Map<string, number>();
  for (const r of (hiloCountsRes.data ?? []) as Array<{ hilo_id: string | null }>) {
    if (r.hilo_id) counts.set(`H:${r.hilo_id}`, (counts.get(`H:${r.hilo_id}`) ?? 0) + 1);
  }
  for (const r of (comCountsRes.data ?? []) as Array<{ comentario_id: string | null }>) {
    if (r.comentario_id) counts.set(`C:${r.comentario_id}`, (counts.get(`C:${r.comentario_id}`) ?? 0) + 1);
  }

  const aliasIds = new Set<string>();
  for (const row of rows) {
    aliasIds.add(row.usuario_reporta_id);
    const target = row.hilo_id
      ? hilosMap.get(row.hilo_id)
      : row.comentario_id
        ? comentariosMap.get(row.comentario_id)
        : undefined;
    if (target) aliasIds.add(target.usuario_id);
  }
  const aliases = await fetchProfileAliases(service, aliasIds);

  const items = rows.map((row) => {
    const targetHilo = row.hilo_id ? hilosMap.get(row.hilo_id) : undefined;
    const targetComentario = row.comentario_id
      ? comentariosMap.get(row.comentario_id)
      : undefined;
    const objetivo = targetHilo ?? targetComentario ?? null;
    const key = row.hilo_id ? `H:${row.hilo_id}` : `C:${row.comentario_id}`;
    return {
      id: row.id,
      motivo: row.motivo,
      detalle: row.detalle,
      created_at: row.created_at,
      usuario_reporta_id: row.usuario_reporta_id,
      reporter_alias: aliases.get(row.usuario_reporta_id) ?? 'Aprendiz EnSeñas',
      tipo_objetivo: row.hilo_id ? ('HILO' as const) : ('COMENTARIO' as const),
      objetivo_id: row.hilo_id ?? row.comentario_id ?? '',
      hilo_id: row.hilo_id,
      comentario_id: row.comentario_id,
      objetivo_estado: objetivo?.estado ?? null,
      objetivo_titulo:
        targetHilo?.titulo ??
        (targetComentario ? targetComentario.contenido.slice(0, 120) : null),
      objetivo_autor_id: objetivo?.usuario_id ?? null,
      objetivo_autor_alias: objetivo ? aliases.get(objetivo.usuario_id) ?? 'Aprendiz EnSeñas' : null,
      reportes_objetivo: counts.get(key) ?? 1,
    };
  });

  return buildPaginatedResult(items, page, pageSize, total);
}

async function handleHilos(
  req: Request,
  url: URL,
  service: AdminServiceClient,
): Promise<unknown> {
  if (req.method !== 'GET') {
    throw new AdminHttpError(405, 'METHOD_NOT_ALLOWED', 'Método no permitido para hilos.');
  }
  const q = sanitizeSearchTerm(url.searchParams.get('q'));
  const estado = url.searchParams.get('estado');
  const etiqueta = url.searchParams.get('etiqueta');
  const { page, pageSize, from, to } = parsePaginationParams(url);

  let matchedIds: string[] | null = null;
  if (q) {
    matchedIds = await searchAccentInsensitiveIds(service, 'hilos', q);
    if (matchedIds && matchedIds.length === 0) {
      return buildPaginatedResult([], page, pageSize, 0);
    }
  }

  let query = service
    .from('hilos_foro')
    .select('id, usuario_id, titulo, cuerpo, etiqueta, votos_count, estado, created_at, updated_at', {
      count: 'exact',
    })
    .order('created_at', { ascending: false })
    .range(from, to);
  if (matchedIds) query = query.in('id', matchedIds);
  if (estado && FORO_ESTADOS.includes(estado as ForoEstado)) query = query.eq('estado', estado);
  if (etiqueta) query = query.eq('etiqueta', etiqueta);
  const { data, error, count } = await query;
  if (error) throw mapDbError(error, 'No se pudieron listar los hilos.');
  const rows = (Array.isArray(data) ? data : []) as HiloRow[];
  const aliases = await fetchProfileAliases(service, rows.map((row) => row.usuario_id));
  const counts = new Map<string, number>();
  if (rows.length > 0) {
    const { data: reportData, error: reportError } = await service
      .from('reportes_moderacion')
      .select('hilo_id')
      .in('hilo_id', rows.map((row) => row.id));
    if (reportError) throw mapDbError(reportError, 'No se pudieron contar los reportes de los hilos.');
    for (const row of (Array.isArray(reportData) ? reportData : []) as Array<{ hilo_id: string | null }>) {
      if (row.hilo_id) counts.set(row.hilo_id, (counts.get(row.hilo_id) ?? 0) + 1);
    }
  }
  const items = rows.map((row) => ({
    ...row,
    cuerpo: row.cuerpo.slice(0, 220),
    autor_alias: aliases.get(row.usuario_id) ?? 'Aprendiz EnSeñas',
    reportes_count: counts.get(row.id) ?? 0,
  }));
  const total = typeof count === 'number' ? count : items.length;
  return buildPaginatedResult(items, page, pageSize, total);
}

async function handleComentarios(
  req: Request,
  url: URL,
  service: AdminServiceClient,
): Promise<unknown> {
  if (req.method !== 'GET') {
    throw new AdminHttpError(405, 'METHOD_NOT_ALLOWED', 'Método no permitido para comentarios.');
  }
  const q = sanitizeSearchTerm(url.searchParams.get('q'));
  const estado = url.searchParams.get('estado');
  const hiloId = url.searchParams.get('hilo_id');
  const { page, pageSize, from, to } = parsePaginationParams(url);

  let matchedIds: string[] | null = null;
  if (q) {
    matchedIds = await searchAccentInsensitiveIds(service, 'comentarios', q);
    if (matchedIds && matchedIds.length === 0) {
      return buildPaginatedResult([], page, pageSize, 0);
    }
  }

  let query = service
    .from('comentarios_foro')
    .select('id, hilo_id, comentario_padre_id, usuario_id, contenido, votos_count, estado, created_at, updated_at', {
      count: 'exact',
    })
    .order('created_at', { ascending: false })
    .range(from, to);
  if (matchedIds) query = query.in('id', matchedIds);
  if (estado && FORO_ESTADOS.includes(estado as ForoEstado)) query = query.eq('estado', estado);
  if (hiloId) {
    if (!uuidSchema.safeParse(hiloId).success) {
      throw new AdminHttpError(400, 'INVALID_HILO_ID', 'Identificador de hilo inválido.');
    }
    query = query.eq('hilo_id', hiloId);
  }
  const { data, error, count } = await query;
  if (error) throw mapDbError(error, 'No se pudieron listar los comentarios.');
  const rows = (Array.isArray(data) ? data : []) as ComentarioRow[];
  const aliases = await fetchProfileAliases(service, rows.map((row) => row.usuario_id));
  const hilosMap = await fetchHilosByIds(service, rows.map((row) => row.hilo_id));
  const counts = new Map<string, number>();
  if (rows.length > 0) {
    const { data: reportData, error: reportError } = await service
      .from('reportes_moderacion')
      .select('comentario_id')
      .in('comentario_id', rows.map((row) => row.id));
    if (reportError) throw mapDbError(reportError, 'No se pudieron contar los reportes de los comentarios.');
    for (const row of (Array.isArray(reportData) ? reportData : []) as Array<{
      comentario_id: string | null;
    }>) {
      if (row.comentario_id) {
        counts.set(row.comentario_id, (counts.get(row.comentario_id) ?? 0) + 1);
      }
    }
  }
  const items = rows.map((row) => ({
    ...row,
    contenido: row.contenido.slice(0, 260),
    autor_alias: aliases.get(row.usuario_id) ?? 'Aprendiz EnSeñas',
    hilo_titulo: hilosMap.get(row.hilo_id)?.titulo ?? null,
    reportes_count: counts.get(row.id) ?? 0,
  }));
  const total = typeof count === 'number' ? count : items.length;
  return buildPaginatedResult(items, page, pageSize, total);
}

async function handleModerar(
  req: Request,
  service: AdminServiceClient,
  adminId: string,
): Promise<unknown> {
  const payload = await parseJsonBody(req, moderarSchema);
  const table = payload.tipo === 'HILO' ? 'hilos_foro' : 'comentarios_foro';
  const label = payload.tipo === 'HILO' ? 'hilo' : 'comentario';
  const { data: existingData, error: findError } = await service
    .from(table)
    .select('*')
    .eq('id', payload.id)
    .maybeSingle();
  if (findError) throw mapDbError(findError, `No se pudo consultar el ${label}.`);
  if (!existingData) throw new AdminHttpError(404, 'NOT_FOUND', `El ${label} no existe.`);
  const existing = existingData as HiloRow | ComentarioRow;

  if (existing.estado === 'ELIMINADO') {
    throw new AdminHttpError(
      409,
      'CONTENT_ELIMINATED',
      'El contenido ya está ELIMINADO; ese estado es terminal y no admite cambios.',
    );
  }
  if (existing.estado === payload.estado) {
    throw new AdminHttpError(409, 'SAME_STATE', `El ${label} ya se encuentra en estado ${payload.estado}.`);
  }
  if (!isAllowedModerationTransition(existing.estado, payload.estado)) {
    throw new AdminHttpError(
      422,
      'INVALID_TRANSITION',
      `Transición no permitida: ${existing.estado} → ${payload.estado}.`,
    );
  }

  const { data, error } = await service
    .from(table)
    .update({ estado: payload.estado })
    .eq('id', payload.id)
    .select('*')
    .single();
  if (error) throw mapDbError(error, `No se pudo moderar el ${label}.`);
  const item = data as HiloRow | ComentarioRow;
  await registrarAuditoriaAdmin(service, {
    adminId,
    accion: payload.tipo === 'HILO' ? 'MODERAR_HILO' : 'MODERAR_COMENTARIO',
    entidad: table,
    entidadId: item.id,
    resumenAnterior: existing,
    resumenNuevo: item,
    motivo: payload.motivo,
  });
  return { item };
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
      { minRole: 'MODERADOR' },
      createSupabaseGuardDeps(service),
    );
    if (
      !consumeRateLimit(`${ctx.userId}:admin-moderation`, {
        limit: 120,
        windowMs: 60_000,
      })
    ) {
      throw new AdminHttpError(429, 'RATE_LIMITED', 'Demasiadas solicitudes. Espera un momento.');
    }

    const url = new URL(req.url);
    const resource = url.searchParams.get('resource') ?? 'reportes';
    if (req.method === 'GET' && resource === 'reportes') {
      return jsonOk(await handleReportes(url, service), origin);
    }
    if (resource === 'hilos') {
      return jsonOk(await handleHilos(req, url, service), origin);
    }
    if (resource === 'comentarios') {
      return jsonOk(await handleComentarios(req, url, service), origin);
    }
    if (req.method === 'PATCH' && resource === 'moderar') {
      return jsonOk(await handleModerar(req, service, ctx.userId), origin);
    }
    throw new AdminHttpError(
      400,
      'INVALID_RESOURCE',
      'Recurso no válido (usa reportes, hilos, comentarios o moderar).',
    );
  } catch (error) {
    return toErrorResponse(error, origin);
  }
});
