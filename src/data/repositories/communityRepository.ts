import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  readJsonStorage,
  STORAGE_KEYS,
  writeJsonStorage,
} from '@/data/local/asyncStorageKeys';
import { ensureSeedHydrated } from '@/data/local/seedLoader';
import { supabase } from '@/data/supabase/client';
import { withQueryTimeout } from '@/data/supabase/queryTimeout';
import type {
  ArticuloCultural,
  ComentarioForo,
  DirectorioApoyo,
  EstadoContenidoForo,
  EtiquetaForo,
  HiloForoBuscado,
  HiloForoConConteo,
  MotivoReporte,
  PreguntaFrecuente,
  Recurso,
  TipoVoto,
} from '@/data/supabase/types';
import {
  computeVoteDelta,
  FORUM_BODY_MAX_LENGTH,
  FORUM_BODY_MIN_LENGTH,
  FORUM_COMMENT_LIMIT,
  FORUM_COMMENT_MAX_LENGTH,
  FORUM_COMMENT_MIN_LENGTH,
  FORUM_DEFAULT_AUTHOR_ALIAS,
  FORUM_EDIT_WINDOW_MS,
  FORUM_MAX_COMMENT_DEPTH,
  FORUM_REPORT_DETAIL_MAX_LENGTH,
  FORUM_REPORT_DETAIL_MIN_LENGTH,
  FORUM_REPORT_THRESHOLD,
  FORUM_TITLE_MAX_LENGTH,
  FORUM_TITLE_MIN_LENGTH,
  FORUM_UNSAFE_LINK_ERROR_MESSAGE,
  type ForumSortOrder,
  hasUnsafeForumLink,
  isValidForumStatus,
  isValidForumTag,
  sanitizeForumText,
  sanitizeSearchQueryInput,
} from '@/utils/forum';
import { normalizeSearchText } from '@/utils/text';
import { getSessionEpoch } from '@/data/local/sessionContext';

export interface ForumThreadView extends HiloForoConConteo {
  autor_alias?: string;
  extracto?: string;
  hasFullBody?: boolean;
}

export interface ForumThreadCursor {
  createdAt: string;
  votosCount: number;
  id: string;
}

export interface ForumCommentCursor {
  createdAt: string;
  id: string;
}

export interface ForumCommentView extends ComentarioForo {
  autor_alias?: string;
}

export type TutorAnswerOrigin =
  | 'saludo'
  | 'meta_ayuda'
  | 'catalogo_verificado'
  | 'orientacion_general'
  | 'limite_catalogo'
  | 'fuera_de_dominio';

export type TutorIntent =
  | 'greeting_or_smalltalk'
  | 'meta_help'
  | 'summary'
  | 'simplify'
  | 'compare'
  | 'examples'
  | 'follow_up'
  | 'catalog_or_general';

export interface TutorHistoryMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface TutorCardLink {
  type: 'sena' | 'articulo' | 'camara' | 'institucion' | 'recurso';
  id: string;
  label: string;
  subtitle?: string;
  soportaCamara?: boolean;
}

export interface TutorResponse {
  answer: string;
  cards: TutorCardLink[];
  meta?: {
    grounded: boolean;
    provider: string;
    usedFallback: boolean;
    usedJsonSchema: boolean;
    origen?: TutorAnswerOrigin;
    intent?: TutorIntent;
  };
}

export type TutorOnlineErrorCode =
  | 'UNAUTHORIZED'
  | 'RATE_LIMITED'
  | 'SERVICE_UNAVAILABLE'
  | 'OFFLINE'
  | 'TIMEOUT'
  | 'BAD_REQUEST'
  | 'ABORTED';

export class TutorOnlineError extends Error {
  readonly code: TutorOnlineErrorCode;

  constructor(code: TutorOnlineErrorCode, message: string) {
    super(message);
    this.name = 'TutorOnlineError';
    this.code = code;
  }
}

const TUTOR_INVOKE_TIMEOUT_MS = 12_000;

export interface ForumThreadDetailResult {
  thread: ForumThreadView | null;
  comments: ForumCommentView[];
  userVotes: Record<string, TipoVoto>;
  reportedTargets: Record<string, boolean>;
  fromCache: boolean;
}

export interface ForumInteractionsState {
  votesByUser: Record<string, Record<string, TipoVoto>>;
  reportersByTarget: Record<string, string[]>;
}

export interface ForumVoteMutationResult {
  nextVote: TipoVoto | null;
  nextCount: number;
}

export interface ForumReportMutationResult {
  reportCount: number;
  becamePreventivelyHidden: boolean;
  nextStatus: EstadoContenidoForo;
  message: string;
}

export const FORUM_PAGE_SIZE = 20;
export const FORUM_MAX_CACHED_THREADS = 100;
export const FORUM_THREAD_SELECT =
  'id, usuario_id, titulo, cuerpo, etiqueta, votos_count, respuestas_count, estado, created_at, updated_at';
export const FORUM_THREAD_INSERT_SELECT =
  'id, usuario_id, titulo, cuerpo, etiqueta, votos_count, estado, created_at, updated_at';
export const FORUM_COMMENT_BASE_SELECT =
  'id, hilo_id, comentario_padre_id, usuario_id, contenido, votos_count, estado, created_at, updated_at';
export const FORUM_COMMENT_SELECT =
  'id, hilo_id, comentario_padre_id, usuario_id, contenido, votos_count, estado, created_at, updated_at, autor:perfiles(alias)';
export const DIRECTORY_SELECT =
  'id, nombre, tipo, departamento, municipio, direccion, telefono, latitud, longitud, verificado_en, activo, created_at, updated_at';

const COMMUNITY_QUERY_TIMEOUT_MS = 10_000;
const DIRECTORY_LIMIT = 200;
let latestThreadsFeedSeq = 0;
export const FORUM_COMMENT_PAGE_SIZE = 40;
export { FORUM_COMMENT_LIMIT };
const USER_INTERACTIONS_LIMIT = 200;

export interface FetchForumThreadsOptions {
  offset?: number;
  limit?: number;
  tagFilter?: EtiquetaForo;
  beforeCreatedAt?: string;
  skipNetwork?: boolean;
  query?: string;
  onlyMyPosts?: boolean;
  onlyLiked?: boolean;
  onlyPositiveVotes?: boolean;
  dateFromIso?: string | null;
  dateToIso?: string | null;
  sortOrder?: ForumSortOrder;
  cursor?: ForumThreadCursor | null;
  viewerUserId?: string | null;
}

export interface FetchForumCommentsOptions {
  limit?: number;
  afterCursor?: ForumCommentCursor | null;
}

export interface ForumCommentsPageResult {
  comments: ForumCommentView[];
  hasMore: boolean;
  nextCursor: ForumCommentCursor | null;
}

export interface FetchUserInteractionsOptions {
  threadIds?: readonly string[];
  commentIds?: readonly string[];
  limit?: number;
}

interface EmbeddedAliasCommentRow extends ComentarioForo {
  autor?: { alias?: string | null } | { alias?: string | null }[] | null;
}

function extractEmbeddedAlias(autor: EmbeddedAliasCommentRow['autor']): string | null {
  if (!autor) return null;
  if (Array.isArray(autor)) {
    const first = autor[0]?.alias;
    return typeof first === 'string' && first.trim().length > 0 ? first.trim() : null;
  }
  return typeof autor.alias === 'string' && autor.alias.trim().length > 0
    ? autor.alias.trim()
    : null;
}

export interface ForumThreadsPageResult {
  threads: ForumThreadView[];
  fromCache: boolean;
  hasMore: boolean;
  nextCursor?: ForumThreadCursor | null;
  userVotes?: Record<string, TipoVoto>;
  reportedTargets?: Record<string, boolean>;
}

const EMPTY_INTERACTIONS: ForumInteractionsState = {
  votesByUser: {},
  reportersByTarget: {},
};

function targetKeyForThread(hiloId: string): string {
  return `thread:${hiloId}`;
}

function targetKeyForComment(comentarioId: string): string {
  return `comment:${comentarioId}`;
}

function sanitizeCachedThread(raw: unknown): ForumThreadView | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<ForumThreadView>;
  if (
    typeof candidate.id !== 'string' ||
    candidate.id.trim().length === 0 ||
    typeof candidate.usuario_id !== 'string' ||
    candidate.usuario_id.trim().length === 0 ||
    typeof candidate.titulo !== 'string' ||
    typeof candidate.cuerpo !== 'string' ||
    !isValidForumTag(candidate.etiqueta) ||
    !isValidForumStatus(candidate.estado)
  ) {
    return null;
  }
  const nowIso = new Date().toISOString();
  return {
    id: candidate.id,
    usuario_id: candidate.usuario_id,
    titulo: candidate.titulo,
    cuerpo: candidate.cuerpo,
    extracto: typeof candidate.extracto === 'string' ? candidate.extracto : undefined,
    hasFullBody:
      typeof candidate.hasFullBody === 'boolean' ? candidate.hasFullBody : undefined,
    etiqueta: candidate.etiqueta,
    votos_count:
      typeof candidate.votos_count === 'number' && Number.isFinite(candidate.votos_count)
        ? Math.trunc(candidate.votos_count)
        : 0,
    respuestas_count:
      typeof candidate.respuestas_count === 'number' &&
      Number.isFinite(candidate.respuestas_count)
        ? Math.max(0, Math.trunc(candidate.respuestas_count))
        : 0,
    estado: candidate.estado,
    created_at:
      typeof candidate.created_at === 'string' && candidate.created_at.trim().length > 0
        ? candidate.created_at
        : nowIso,
    updated_at:
      typeof candidate.updated_at === 'string' && candidate.updated_at.trim().length > 0
        ? candidate.updated_at
        : nowIso,
    autor_alias:
      typeof candidate.autor_alias === 'string' && candidate.autor_alias.trim().length > 0
        ? candidate.autor_alias.trim()
        : FORUM_DEFAULT_AUTHOR_ALIAS,
  };
}

function sanitizeCachedComment(raw: unknown): ForumCommentView | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<ForumCommentView>;
  if (
    typeof candidate.id !== 'string' ||
    candidate.id.trim().length === 0 ||
    typeof candidate.hilo_id !== 'string' ||
    candidate.hilo_id.trim().length === 0 ||
    typeof candidate.usuario_id !== 'string' ||
    candidate.usuario_id.trim().length === 0 ||
    typeof candidate.contenido !== 'string' ||
    !isValidForumStatus(candidate.estado)
  ) {
    return null;
  }
  const nowIso = new Date().toISOString();
  return {
    id: candidate.id,
    hilo_id: candidate.hilo_id,
    comentario_padre_id:
      typeof candidate.comentario_padre_id === 'string' &&
      candidate.comentario_padre_id.trim().length > 0
        ? candidate.comentario_padre_id
        : null,
    usuario_id: candidate.usuario_id,
    contenido: candidate.contenido,
    votos_count:
      typeof candidate.votos_count === 'number' && Number.isFinite(candidate.votos_count)
        ? Math.trunc(candidate.votos_count)
        : 0,
    estado: candidate.estado,
    created_at:
      typeof candidate.created_at === 'string' && candidate.created_at.trim().length > 0
        ? candidate.created_at
        : nowIso,
    updated_at:
      typeof candidate.updated_at === 'string' && candidate.updated_at.trim().length > 0
        ? candidate.updated_at
        : nowIso,
    autor_alias:
      typeof candidate.autor_alias === 'string' && candidate.autor_alias.trim().length > 0
        ? candidate.autor_alias.trim()
        : FORUM_DEFAULT_AUTHOR_ALIAS,
  };
}

async function readThreadsCacheSafe(): Promise<ForumThreadView[]> {
  const raw = await readJsonStorage<unknown>(STORAGE_KEYS.FORUM_RECENT_CACHE, []);
  if (!Array.isArray(raw)) return [];
  const valid: ForumThreadView[] = [];
  for (const item of raw) {
    const clean = sanitizeCachedThread(item);
    if (clean) valid.push(clean);
  }
  return valid.slice(0, FORUM_MAX_CACHED_THREADS);
}

async function writeThreadsCacheSafe(threads: readonly ForumThreadView[]): Promise<void> {
  await writeJsonStorage(
    STORAGE_KEYS.FORUM_RECENT_CACHE,
    threads.slice(0, FORUM_MAX_CACHED_THREADS),
  );
}

async function readCommentsMapSafe(): Promise<Record<string, ForumCommentView[]>> {
  const raw = await readJsonStorage<unknown>(STORAGE_KEYS.FORUM_COMMENTS_CACHE, {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const map: Record<string, ForumCommentView[]> = {};
  for (const [hiloId, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    const cleanList: ForumCommentView[] = [];
    for (const item of list) {
      const clean = sanitizeCachedComment(item);
      if (clean && clean.hilo_id === hiloId) cleanList.push(clean);
    }
    if (cleanList.length > 0) {
      map[hiloId] = cleanList;
    }
  }
  return map;
}

async function writeCommentsForThread(
  hiloId: string,
  comments: readonly ForumCommentView[],
): Promise<void> {
  const map = await readCommentsMapSafe();
  map[hiloId] = [...comments];
  const entries = Object.entries(map);
  const bounded =
    entries.length > FORUM_MAX_CACHED_THREADS
      ? Object.fromEntries(entries.slice(entries.length - FORUM_MAX_CACHED_THREADS))
      : map;
  await writeJsonStorage(STORAGE_KEYS.FORUM_COMMENTS_CACHE, bounded);
}

async function readInteractionsSafe(): Promise<ForumInteractionsState> {
  const raw = await readJsonStorage<unknown>(
    STORAGE_KEYS.FORUM_INTERACTIONS_CACHE,
    EMPTY_INTERACTIONS,
  );
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { votesByUser: {}, reportersByTarget: {} };
  }
  const obj = raw as Partial<ForumInteractionsState>;
  const votesByUser: Record<string, Record<string, TipoVoto>> = {};
  if (obj.votesByUser && typeof obj.votesByUser === 'object' && !Array.isArray(obj.votesByUser)) {
    for (const [userId, userVotes] of Object.entries(obj.votesByUser)) {
      if (!userVotes || typeof userVotes !== 'object' || Array.isArray(userVotes)) continue;
      const cleanUserVotes: Record<string, TipoVoto> = {};
      for (const [targetKey, vote] of Object.entries(userVotes)) {
        if (vote === 'UP' || vote === 'DOWN') {
          cleanUserVotes[targetKey] = vote;
        }
      }
      votesByUser[userId] = cleanUserVotes;
    }
  }

  const reportersByTarget: Record<string, string[]> = {};
  if (
    obj.reportersByTarget &&
    typeof obj.reportersByTarget === 'object' &&
    !Array.isArray(obj.reportersByTarget)
  ) {
    for (const [targetKey, list] of Object.entries(obj.reportersByTarget)) {
      if (!Array.isArray(list)) continue;
      reportersByTarget[targetKey] = Array.from(
        new Set(
          list.filter((id): id is string => typeof id === 'string' && id.trim().length > 0),
        ),
      );
    }
  }

  return { votesByUser, reportersByTarget };
}

const FORUM_MAX_INTERACTION_USERS = 20;
const FORUM_MAX_INTERACTION_TARGETS = 300;

function keepLastEntries<T>(
  source: Record<string, T>,
  maxEntries: number,
): Record<string, T> {
  const entries = Object.entries(source);
  if (entries.length <= maxEntries) return source;
  return Object.fromEntries(entries.slice(-maxEntries));
}

async function writeInteractionsSafe(state: ForumInteractionsState): Promise<void> {
  const boundedVotes: Record<string, Record<string, TipoVoto>> = {};
  for (const [userId, votes] of Object.entries(
    keepLastEntries(state.votesByUser, FORUM_MAX_INTERACTION_USERS),
  )) {
    boundedVotes[userId] = keepLastEntries(votes, FORUM_MAX_INTERACTION_TARGETS);
  }
  const boundedReports = keepLastEntries(
    state.reportersByTarget,
    FORUM_MAX_INTERACTION_TARGETS,
  );
  await writeJsonStorage(STORAGE_KEYS.FORUM_INTERACTIONS_CACHE, {
    votesByUser: boundedVotes,
    reportersByTarget: boundedReports,
  });
}

interface ForumServerErrorLike {
  message?: string | null;
  code?: string | null;
  status?: number | null;
}

function mapForumServerError(errorInput: string | ForumServerErrorLike): string {
  const message =
    typeof errorInput === 'string'
      ? errorInput
      : typeof errorInput?.message === 'string'
        ? errorInput.message
        : '';
  const code =
    typeof errorInput === 'object' && typeof errorInput?.code === 'string'
      ? errorInput.code.trim().toUpperCase()
      : '';
  const status =
    typeof errorInput === 'object' && typeof errorInput?.status === 'number'
      ? errorInput.status
      : null;
  const lower = message.toLowerCase();

  if (
    status === 401 ||
    lower.includes('jwt expired') ||
    lower.includes('not authenticated') ||
    lower.includes('inicia sesión')
  ) {
    return 'Tu sesión venció. Inicia sesión nuevamente para continuar.';
  }
  if (
    status === 403 ||
    code === '42501' ||
    lower.includes('permission denied') ||
    lower.includes('row-level security') ||
    lower.includes('solo puedes editar') ||
    lower.includes('solo puedes eliminar')
  ) {
    return 'No tienes permiso para realizar esta acción con tu cuenta actual.';
  }
  if (status === 429 || lower.includes('too many requests') || lower.includes('rate limit')) {
    return 'Hiciste varias acciones muy rápido. Espera un momento e intenta de nuevo.';
  }
  if (lower.includes('propio') || lower.includes('self')) {
    return 'No puedes reportar tu propia publicación o comentario.';
  }
  if (
    code === '23505' ||
    lower.includes('23505') ||
    lower.includes('duplicate') ||
    lower.includes('uq_reporte')
  ) {
    return 'Ya enviaste un reporte para este contenido. Gracias por ayudar a cuidar el espacio.';
  }
  if (lower.includes('15 minuto') || lower.includes('venció')) {
    return 'El tiempo límite de 15 minutos para editar ya venció.';
  }
  if (lower.includes('2 niveles') || lower.includes('profundidad')) {
    return 'Las respuestas tienen un máximo de 2 niveles para mantener la conversación ordenada.';
  }
  if (
    lower.includes('oculta') ||
    lower.includes('oculto') ||
    lower.includes('en revisión') ||
    lower.includes('no está disponible')
  ) {
    return 'Este contenido está en revisión o ya no se encuentra disponible.';
  }
  if (lower.includes('detalle') && lower.includes('5')) {
    return 'Describe brevemente el motivo (al menos 5 caracteres).';
  }
  if (code === 'P0002' || lower.includes('no encontrado')) {
    return 'La publicación o el comentario ya no está disponible.';
  }
  if (
    code === '23514' ||
    code === '22023' ||
    lower.includes('check constraint') ||
    lower.includes('entre 5 y 150') ||
    lower.includes('entre 1 y 2000') ||
    lower.includes('entre 1 y 5000')
  ) {
    return 'Revisa los datos escritos antes de enviar.';
  }
  if (
    (status !== null && status >= 500) ||
    lower.includes('internal server error') ||
    lower.includes('service unavailable')
  ) {
    return 'El servicio del foro está temporalmente ocupado. Intenta de nuevo en unos momentos.';
  }
  if (
    lower.includes('failed to fetch') ||
    lower.includes('network') ||
    lower.includes('timeout') ||
    lower.includes('offline')
  ) {
    return 'Sin conexión en este momento. Intenta de nuevo cuando tengas internet.';
  }
  return 'No pudimos completar esta acción en este momento. Intenta de nuevo.';
}

function buildOfflineThreadsPage(
  cached: readonly ForumThreadView[],
  options: FetchForumThreadsOptions,
  localVotes: Readonly<Record<string, TipoVoto>>,
): ForumThreadsPageResult {
  const offset =
    Number.isFinite(Number(options.offset)) && Number(options.offset) > 0
      ? Math.trunc(Number(options.offset))
      : 0;
  const limit =
    Number.isFinite(Number(options.limit)) && Number(options.limit) > 0
      ? Math.min(Math.trunc(Number(options.limit)), FORUM_MAX_CACHED_THREADS)
      : FORUM_PAGE_SIZE;
  const sortOrder: ForumSortOrder = options.sortOrder ?? 'RECIENTES';
  const cleanViewer = typeof options.viewerUserId === 'string' ? options.viewerUserId.trim() : '';
  const cleanQuery = normalizeSearchText(sanitizeSearchQueryInput(options.query));
  const fromMs = options.dateFromIso ? Date.parse(options.dateFromIso) : null;
  const toMs = options.dateToIso ? Date.parse(options.dateToIso) : null;

  const filtered = cached
    .filter((thread) => {
      if (thread.estado === 'ELIMINADO') return false;
      if (thread.estado === 'OCULTO_PREVENTIVO' && (!cleanViewer || thread.usuario_id !== cleanViewer)) {
        return false;
      }
      if (options.tagFilter && thread.etiqueta !== options.tagFilter) return false;
      if (options.onlyMyPosts && (!cleanViewer || thread.usuario_id !== cleanViewer)) return false;
      if (options.onlyLiked && (!cleanViewer || localVotes[targetKeyForThread(thread.id)] !== 'UP' && localVotes[thread.id] !== 'UP')) {
        return false;
      }
      if (options.onlyPositiveVotes && thread.votos_count <= 0) return false;
      if (fromMs !== null && Number.isFinite(fromMs) && Date.parse(thread.created_at) < fromMs) {
        return false;
      }
      if (toMs !== null && Number.isFinite(toMs) && Date.parse(thread.created_at) > toMs) {
        return false;
      }
      if (cleanQuery.length >= 2) {
        const haystack = normalizeSearchText(
          `${thread.titulo} ${thread.cuerpo} ${thread.extracto ?? ''} ${thread.autor_alias ?? ''}`,
        );
        if (!haystack.includes(cleanQuery)) return false;
      }
      return true;
    })
    .slice()
    .sort((a, b) => {
      if (sortOrder === 'ANTIGUOS') {
        const diff = Date.parse(a.created_at) - Date.parse(b.created_at);
        return diff !== 0 ? diff : a.id.localeCompare(b.id);
      }
      if (sortOrder === 'MAS_VOTADOS') {
        if (b.votos_count !== a.votos_count) return b.votos_count - a.votos_count;
      }
      const diff = Date.parse(b.created_at) - Date.parse(a.created_at);
      return diff !== 0 ? diff : b.id.localeCompare(a.id);
    });

  let slicedSource = filtered;
  if (options.cursor?.id) {
    const cursorIdx = filtered.findIndex((item) => item.id === options.cursor?.id);
    if (cursorIdx >= 0) {
      slicedSource = filtered.slice(cursorIdx + 1);
    }
  } else if (offset > 0) {
    slicedSource = filtered.slice(offset);
  }

  const page = slicedSource.slice(0, limit);
  const last = page[page.length - 1];
  return {
    threads: page,
    fromCache: true,
    hasMore: slicedSource.length > page.length,
    nextCursor: last
      ? {
          createdAt: last.created_at,
          votosCount: last.votos_count,
          id: last.id,
        }
      : null,
  };
}

function createLocalUuidFallback(): string {
  return `local-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const communityRepository = {
  async loadOfflineCommunityContent(): Promise<{
    articulos: ArticuloCultural[];
    directorio: DirectorioApoyo[];
    faq: PreguntaFrecuente[];
    recursos: Recurso[];
  }> {
    const bundle = await ensureSeedHydrated();
    return {
      articulos: bundle.articulos_culturales
        .filter((a) => a.activo)
        .sort((a, b) => a.orden - b.orden),
      directorio: bundle.directorio_apoyo.filter((d) => d.activo),
      faq: bundle.preguntas_frecuentes
        .filter((f) => f.activo)
        .sort((a, b) => a.orden - b.orden),
      recursos: bundle.recursos
        .filter((r) => r.activo)
        .sort((a, b) => a.orden - b.orden),
    };
  },

  async loadCachedDirectoryEntries(): Promise<DirectorioApoyo[]> {
    try {
      const cached = await readJsonStorage<unknown>(
        STORAGE_KEYS.DIRECTORY_CACHE,
        null,
      );
      if (Array.isArray(cached)) {
        return cached as DirectorioApoyo[];
      }
      const bundle = await ensureSeedHydrated();
      return Array.isArray(bundle.directorio_apoyo)
        ? bundle.directorio_apoyo
        : [];
    } catch {
      return [];
    }
  },

  async refreshDirectoryEntries(): Promise<{
    entries: DirectorioApoyo[];
    fromCache: boolean;
  }> {
    const cached = await this.loadCachedDirectoryEntries();
    if (!supabase) {
      return { entries: cached, fromCache: true };
    }

    try {
      const { data, error } = await withQueryTimeout(
        supabase
          .from('directorio_apoyo')
          .select(DIRECTORY_SELECT)
          .eq('activo', true)
          .order('departamento', { ascending: true })
          .order('nombre', { ascending: true })
          .order('id', { ascending: true })
          .limit(DIRECTORY_LIMIT),
        COMMUNITY_QUERY_TIMEOUT_MS,
      );

      if (error || !Array.isArray(data)) {
        return { entries: cached, fromCache: true };
      }

      await writeJsonStorage(STORAGE_KEYS.DIRECTORY_CACHE, data);
      return { entries: data, fromCache: false };
    } catch {
      return { entries: cached, fromCache: true };
    }
  },

  async clearPrivateForumCache(): Promise<void> {
    try {
      await AsyncStorage.removeItem(STORAGE_KEYS.FORUM_INTERACTIONS_CACHE);
    } catch {
      // No bloquear cierre de sesión si falla la limpieza local
    }
    try {
      const threads = await readThreadsCacheSafe();
      const publicThreads = threads.filter((t) => t.estado === 'ACTIVO');
      if (publicThreads.length !== threads.length) {
        await writeThreadsCacheSafe(publicThreads);
      }
    } catch {
      // No bloquear cierre de sesión
    }
    try {
      const commentsMap = await readCommentsMapSafe();
      const nextMap: Record<string, ForumCommentView[]> = {};
      let changed = false;
      for (const [hiloId, list] of Object.entries(commentsMap)) {
        const publicList = list.filter((c) => c.estado === 'ACTIVO');
        if (publicList.length !== list.length) {
          changed = true;
        }
        if (publicList.length > 0) {
          nextMap[hiloId] = publicList;
        }
      }
      if (changed) {
        await writeJsonStorage(STORAGE_KEYS.FORUM_COMMENTS_CACHE, nextMap);
      }
    } catch {
      // No bloquear cierre de sesión
    }
  },

  async loadCachedForumThreads(): Promise<ForumThreadView[]> {
    return readThreadsCacheSafe();
  },

  async fetchForumThreads(
    options: FetchForumThreadsOptions = {},
  ): Promise<ForumThreadsPageResult> {
    const requestEpoch = getSessionEpoch();
    const requestFeedSeq = ++latestThreadsFeedSeq;
    const rawLimit = Number(options.limit);
    const limit =
      Number.isFinite(rawLimit) && rawLimit > 0
        ? Math.min(Math.trunc(rawLimit), 50)
        : FORUM_PAGE_SIZE;
    const rawOffset = Number(options.offset);
    const offset =
      Number.isFinite(rawOffset) && rawOffset > 0 ? Math.trunc(rawOffset) : 0;

    const [cached, interactions] = await Promise.all([
      readThreadsCacheSafe(),
      readInteractionsSafe(),
    ]);
    const cleanViewerId =
      typeof options.viewerUserId === 'string' ? options.viewerUserId.trim() : '';
    const localVotes = cleanViewerId ? interactions.votesByUser[cleanViewerId] ?? {} : {};
    const offlineFallback = (): ForumThreadsPageResult =>
      buildOfflineThreadsPage(cached, options, localVotes);

    if (!supabase || options.skipNetwork) {
      return offlineFallback();
    }

    try {
      const sanitizedQuery = sanitizeSearchQueryInput(options.query);
      const cursorCreatedAt =
        options.cursor?.createdAt?.trim() || options.beforeCreatedAt?.trim() || null;
      const cursorId = options.cursor?.id?.trim() || null;
      const cursorVotos =
        typeof options.cursor?.votosCount === 'number' &&
        Number.isFinite(options.cursor.votosCount)
          ? Math.trunc(options.cursor.votosCount)
          : null;

      const { data, error } = await withQueryTimeout(
        supabase.rpc('buscar_hilos_foro', {
          p_query: sanitizedQuery.length >= 2 ? sanitizedQuery : null,
          p_etiqueta: options.tagFilter ?? null,
          p_solo_mis_hilos: Boolean(options.onlyMyPosts),
          p_solo_me_gusta: Boolean(options.onlyLiked),
          p_con_votos_positivos: Boolean(options.onlyPositiveVotes),
          p_fecha_desde: options.dateFromIso ?? null,
          p_fecha_hasta: options.dateToIso ?? null,
          p_orden: options.sortOrder ?? 'RECIENTES',
          p_cursor_created_at: cursorCreatedAt,
          p_cursor_votos: cursorVotos,
          p_cursor_id: cursorId,
          p_limit: limit,
        }),
        COMMUNITY_QUERY_TIMEOUT_MS,
      );

      if (error || !Array.isArray(data)) {
        return offlineFallback();
      }

      const rows = data as unknown as HiloForoBuscado[];
      const cachedById = new Map(cached.map((item) => [item.id, item]));
      const rpcUserVotes: Record<string, TipoVoto> = {};
      const rpcReportedTargets: Record<string, boolean> = {};

      const enriched: ForumThreadView[] = rows.map((h) => {
        const localEntry = cachedById.get(h.id);
        const excerpt = typeof h.extracto === 'string' ? h.extracto : '';
        const localHasCompleteBody = Boolean(
          localEntry &&
            localEntry.estado === 'ACTIVO' &&
            localEntry.hasFullBody !== false &&
            localEntry.cuerpo.length >= excerpt.length,
        );
        const remoteUpdatedMs = Date.parse(h.updated_at);
        const localUpdatedMs = localEntry ? Date.parse(localEntry.updated_at) : 0;
        const keepLocalRecentEdit =
          localEntry &&
          localEntry.estado === 'ACTIVO' &&
          Number.isFinite(localUpdatedMs) &&
          Number.isFinite(remoteUpdatedMs) &&
          localUpdatedMs > remoteUpdatedMs;

        if (h.mi_voto === 'UP' || h.mi_voto === 'DOWN') {
          rpcUserVotes[targetKeyForThread(h.id)] = h.mi_voto;
        }
        if (h.ya_reporte) {
          rpcReportedTargets[targetKeyForThread(h.id)] = true;
        }

        const useCachedBody = Boolean(keepLocalRecentEdit || localHasCompleteBody);
        const nextBody = useCachedBody && localEntry ? localEntry.cuerpo : excerpt;

        return {
          id: h.id,
          usuario_id: h.usuario_id,
          titulo: keepLocalRecentEdit && localEntry ? localEntry.titulo : h.titulo,
          cuerpo: nextBody,
          extracto: excerpt,
          hasFullBody: useCachedBody ? true : excerpt.length < 280,
          etiqueta: keepLocalRecentEdit && localEntry ? localEntry.etiqueta : h.etiqueta,
          votos_count: Number.isFinite(h.votos_count) ? Math.trunc(h.votos_count) : 0,
          respuestas_count: Math.max(0, Math.trunc(Number(h.respuestas_count) || 0)),
          estado: h.estado,
          created_at: h.created_at,
          updated_at: keepLocalRecentEdit && localEntry ? localEntry.updated_at : h.updated_at,
          autor_alias:
            typeof h.autor_alias === 'string' && h.autor_alias.trim().length > 0
              ? h.autor_alias.trim()
              : localEntry?.autor_alias ?? FORUM_DEFAULT_AUTHOR_ALIAS,
        };
      });

      const isUnfilteredDefault =
        !sanitizedQuery &&
        !options.tagFilter &&
        !options.onlyMyPosts &&
        !options.onlyLiked &&
        !options.onlyPositiveVotes &&
        !options.dateFromIso &&
        !options.dateToIso &&
        (options.sortOrder ?? 'RECIENTES') === 'RECIENTES';

      // Caché post-red segura: solo persiste búsquedas sin filtros destructivos
      // y únicamente si la sesión no cambió mientras la petición estaba en vuelo.
      try {
        if (requestEpoch !== getSessionEpoch()) {
          return {
            threads: enriched,
            fromCache: false,
            hasMore: rows.length >= limit,
            nextCursor: enriched.length
              ? {
                  createdAt: enriched[enriched.length - 1]!.created_at,
                  votosCount: enriched[enriched.length - 1]!.votos_count,
                  id: enriched[enriched.length - 1]!.id,
                }
              : null,
            userVotes: rpcUserVotes,
            reportedTargets: rpcReportedTargets,
          };
        }
        if (isUnfilteredDefault && requestFeedSeq === latestThreadsFeedSeq) {
          if (offset === 0 && !cursorId) {
            if (rows.length < limit) {
              // El servidor devolvió todo el conjunto activo (incluyendo []):
              // reemplazamos la caché completa para expulsar hilos eliminados u ocultos.
              await writeThreadsCacheSafe(enriched);
            } else {
              const pageIds = new Set(enriched.map((item) => item.id));
              const oldestPageMs = Date.parse(
                enriched[enriched.length - 1]?.created_at ?? '',
              );
              const keptOlder = Number.isFinite(oldestPageMs)
                ? cached.filter((item) => {
                    if (pageIds.has(item.id)) return false;
                    const itemMs = Date.parse(item.created_at);
                    return Number.isFinite(itemMs) && itemMs < oldestPageMs;
                  })
                : [];
              await writeThreadsCacheSafe([...enriched, ...keptOlder]);
            }
          } else {
            const pageById = new Map(enriched.map((item) => [item.id, item]));
            const cachedIds = new Set(cached.map((item) => item.id));
            await writeThreadsCacheSafe([
              ...cached.map((item) => pageById.get(item.id) ?? item),
              ...enriched.filter((item) => !cachedIds.has(item.id)),
            ]);
          }
        }

        if (cleanViewerId) {
          const nextVotesForUser: Record<string, TipoVoto> = {
            ...(interactions.votesByUser[cleanViewerId] ?? {}),
          };
          for (const row of rows) {
            const key = targetKeyForThread(row.id);
            if (row.mi_voto === 'UP' || row.mi_voto === 'DOWN') {
              nextVotesForUser[key] = row.mi_voto;
            } else {
              delete nextVotesForUser[key];
            }
            if (row.ya_reporte) {
              const existingRep = interactions.reportersByTarget[key] ?? [];
              if (!existingRep.includes(cleanViewerId)) {
                interactions.reportersByTarget[key] = [...existingRep, cleanViewerId];
              }
            }
          }
          interactions.votesByUser[cleanViewerId] = nextVotesForUser;
          await writeInteractionsSafe(interactions);
        }
      } catch {
        // La respuesta en memoria sigue siendo válida aunque falle la caché.
      }

      const last = enriched[enriched.length - 1];
      return {
        threads: enriched,
        fromCache: false,
        hasMore: rows.length >= limit,
        nextCursor: last
          ? {
              createdAt: last.created_at,
              votosCount: last.votos_count,
              id: last.id,
            }
          : null,
        userVotes: rpcUserVotes,
        reportedTargets: rpcReportedTargets,
      };
    } catch {
      return offlineFallback();
    }
  },

  async fetchThreadCommentsPage(
    hiloId: string,
    options: FetchForumCommentsOptions = {},
  ): Promise<ForumCommentsPageResult> {
    const cleanHiloId = typeof hiloId === 'string' ? hiloId.trim() : '';
    if (!cleanHiloId) {
      return { comments: [], hasMore: false, nextCursor: null };
    }

    const safeLimit =
      typeof options.limit === 'number' &&
      Number.isFinite(options.limit) &&
      options.limit > 0
        ? Math.min(Math.trunc(options.limit), FORUM_COMMENT_LIMIT)
        : FORUM_COMMENT_PAGE_SIZE;

    const commentsMap = await readCommentsMapSafe();
    const cached = commentsMap[cleanHiloId] ?? [];

    const buildCursor = (list: readonly ForumCommentView[]): ForumCommentCursor | null => {
      const last = list[list.length - 1];
      return last ? { createdAt: last.created_at, id: last.id } : null;
    };

    if (!supabase) {
      return { comments: cached, hasMore: false, nextCursor: buildCursor(cached) };
    }

    try {
      let query = supabase
        .from('comentarios_foro')
        .select(FORUM_COMMENT_SELECT)
        .eq('hilo_id', cleanHiloId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(safeLimit);

      if (options.afterCursor?.createdAt && options.afterCursor?.id) {
        const afterDate = options.afterCursor.createdAt.trim();
        const afterId = options.afterCursor.id.trim();
        query = query.or(
          `created_at.gt.${afterDate},and(created_at.eq.${afterDate},id.gt.${afterId})`,
        );
      }

      const { data, error } = await withQueryTimeout(query, COMMUNITY_QUERY_TIMEOUT_MS);

      if (error || !Array.isArray(data)) {
        return { comments: cached, hasMore: false, nextCursor: buildCursor(cached) };
      }

      const rows = data as unknown as EmbeddedAliasCommentRow[];
      const cachedById = new Map(cached.map((item) => [item.id, item]));
      const missingAliasUserIds = Array.from(
        new Set(
          rows
            .filter(
              (c) =>
                !extractEmbeddedAlias(c.autor) &&
                !cachedById.get(c.id)?.autor_alias,
            )
            .map((c) => c.usuario_id),
        ),
      );
      const fallbackAliases =
        missingAliasUserIds.length > 0
          ? await this.fetchAliasesMap(missingAliasUserIds)
          : {};

      const enriched: ForumCommentView[] = rows.map((c) => {
        const localEntry = cachedById.get(c.id);
        const remoteUpdatedMs = Date.parse(c.updated_at);
        const localUpdatedMs = localEntry ? Date.parse(localEntry.updated_at) : 0;
        const keepLocalRecentEdit =
          localEntry &&
          localEntry.estado === 'ACTIVO' &&
          Number.isFinite(localUpdatedMs) &&
          Number.isFinite(remoteUpdatedMs) &&
          localUpdatedMs > remoteUpdatedMs;

        return {
          id: c.id,
          hilo_id: c.hilo_id,
          comentario_padre_id: c.comentario_padre_id,
          usuario_id: c.usuario_id,
          contenido: keepLocalRecentEdit && localEntry ? localEntry.contenido : c.contenido,
          votos_count: c.votos_count,
          estado: c.estado,
          created_at: c.created_at,
          updated_at: keepLocalRecentEdit && localEntry ? localEntry.updated_at : c.updated_at,
          autor_alias:
            extractEmbeddedAlias(c.autor) ??
            fallbackAliases[c.usuario_id] ??
            localEntry?.autor_alias ??
            FORUM_DEFAULT_AUTHOR_ALIAS,
        };
      });

      if (options.afterCursor?.id) {
        const mergedById = new Map(cached.map((c) => [c.id, c]));
        for (const item of enriched) mergedById.set(item.id, item);
        await writeCommentsForThread(cleanHiloId, Array.from(mergedById.values()));
      } else {
        await writeCommentsForThread(cleanHiloId, enriched);
      }

      return {
        comments: enriched,
        hasMore: rows.length >= safeLimit,
        nextCursor: buildCursor(enriched),
      };
    } catch {
      return { comments: cached, hasMore: false, nextCursor: buildCursor(cached) };
    }
  },

  async fetchThreadComments(
    hiloId: string,
    options: FetchForumCommentsOptions = {},
  ): Promise<ForumCommentView[]> {
    const page = await this.fetchThreadCommentsPage(hiloId, {
      limit: options.limit ?? FORUM_COMMENT_LIMIT,
      afterCursor: options.afterCursor,
    });
    return page.comments;
  },

  async loadCachedUserInteractions(
    usuarioId?: string | null,
  ): Promise<{
    userVotes: Record<string, TipoVoto>;
    reportedTargets: Record<string, boolean>;
  }> {
    const cleanUserId = typeof usuarioId === 'string' ? usuarioId.trim() : '';
    if (!cleanUserId) {
      return { userVotes: {}, reportedTargets: {} };
    }

    const interactions = await readInteractionsSafe();
    const localVotes: Record<string, TipoVoto> = {
      ...(interactions.votesByUser[cleanUserId] ?? {}),
    };
    const localReports: Record<string, boolean> = {};
    for (const [key, reporters] of Object.entries(interactions.reportersByTarget)) {
      if (reporters.includes(cleanUserId)) {
        localReports[key] = true;
      }
    }
    return { userVotes: localVotes, reportedTargets: localReports };
  },

  async fetchUserInteractions(
    usuarioId?: string | null,
    options: FetchUserInteractionsOptions = {},
  ): Promise<{
    userVotes: Record<string, TipoVoto>;
    reportedTargets: Record<string, boolean>;
  }> {
    const cleanUserId = typeof usuarioId === 'string' ? usuarioId.trim() : '';
    if (!cleanUserId) {
      return { userVotes: {}, reportedTargets: {} };
    }

    const interactions = await readInteractionsSafe();
    const localVotes: Record<string, TipoVoto> = {
      ...(interactions.votesByUser[cleanUserId] ?? {}),
    };
    const localReports: Record<string, boolean> = {};
    for (const [key, reporters] of Object.entries(interactions.reportersByTarget)) {
      if (reporters.includes(cleanUserId)) {
        localReports[key] = true;
      }
    }

    if (!supabase) {
      return { userVotes: localVotes, reportedTargets: localReports };
    }

    const safeLimit =
      typeof options.limit === 'number' &&
      Number.isFinite(options.limit) &&
      options.limit > 0
        ? Math.min(Math.trunc(options.limit), USER_INTERACTIONS_LIMIT)
        : USER_INTERACTIONS_LIMIT;
    const threadIds = (options.threadIds ?? []).filter(
      (id) => typeof id === 'string' && id.trim().length > 0,
    );
    const commentIds = (options.commentIds ?? []).filter(
      (id) => typeof id === 'string' && id.trim().length > 0,
    );
    const hasScopedIds = threadIds.length > 0 || commentIds.length > 0;

    try {
      const queries: PromiseLike<{
        data:
          | {
              hilo_id: string | null;
              comentario_id: string | null;
              tipo_voto?: TipoVoto;
            }[]
          | null;
      }>[] = [];

      if (hasScopedIds) {
        if (threadIds.length > 0) {
          queries.push(
            supabase
              .from('votos_foro')
              .select('hilo_id, comentario_id, tipo_voto')
              .eq('usuario_id', cleanUserId)
              .in('hilo_id', threadIds)
              .limit(safeLimit),
            supabase
              .from('reportes_moderacion')
              .select('hilo_id, comentario_id')
              .eq('usuario_reporta_id', cleanUserId)
              .in('hilo_id', threadIds)
              .limit(safeLimit),
          );
        }
        if (commentIds.length > 0) {
          queries.push(
            supabase
              .from('votos_foro')
              .select('hilo_id, comentario_id, tipo_voto')
              .eq('usuario_id', cleanUserId)
              .in('comentario_id', commentIds)
              .limit(safeLimit),
            supabase
              .from('reportes_moderacion')
              .select('hilo_id, comentario_id')
              .eq('usuario_reporta_id', cleanUserId)
              .in('comentario_id', commentIds)
              .limit(safeLimit),
          );
        }
      } else {
        queries.push(
          supabase
            .from('votos_foro')
            .select('hilo_id, comentario_id, tipo_voto')
            .eq('usuario_id', cleanUserId)
            .limit(safeLimit),
          supabase
            .from('reportes_moderacion')
            .select('hilo_id, comentario_id')
            .eq('usuario_reporta_id', cleanUserId)
            .limit(safeLimit),
        );
      }

      const results = await withQueryTimeout(
        Promise.all(queries),
        COMMUNITY_QUERY_TIMEOUT_MS,
      );

      const mergedVotes: Record<string, TipoVoto> = { ...localVotes };
      const mergedReports: Record<string, boolean> = { ...localReports };

      for (const res of results) {
        for (const row of res.data ?? []) {
          if (row.tipo_voto === 'UP' || row.tipo_voto === 'DOWN') {
            if (row.hilo_id) {
              mergedVotes[targetKeyForThread(row.hilo_id)] = row.tipo_voto;
            } else if (row.comentario_id) {
              mergedVotes[targetKeyForComment(row.comentario_id)] = row.tipo_voto;
            }
          } else {
            const key = row.hilo_id
              ? targetKeyForThread(row.hilo_id)
              : row.comentario_id
                ? targetKeyForComment(row.comentario_id)
                : null;
            if (key) {
              mergedReports[key] = true;
              const existing = interactions.reportersByTarget[key] ?? [];
              if (!existing.includes(cleanUserId)) {
                interactions.reportersByTarget[key] = [...existing, cleanUserId];
              }
            }
          }
        }
      }

      interactions.votesByUser[cleanUserId] = mergedVotes;
      await writeInteractionsSafe(interactions);
      return { userVotes: mergedVotes, reportedTargets: mergedReports };
    } catch {
      return { userVotes: localVotes, reportedTargets: localReports };
    }
  },

  async fetchThreadDetail(
    hiloId: string,
    viewerUserId?: string | null,
  ): Promise<ForumThreadDetailResult> {
    const requestEpoch = getSessionEpoch();
    const requestFeedSeq = ++latestThreadsFeedSeq;
    const cleanHiloId = typeof hiloId === 'string' ? hiloId.trim() : '';
    if (!cleanHiloId) {
      return {
        thread: null,
        comments: [],
        userVotes: {},
        reportedTargets: {},
        fromCache: true,
      };
    }

    const [cachedThreads, commentsMap] = await Promise.all([
      readThreadsCacheSafe(),
      readCommentsMapSafe(),
    ]);
    const cachedThread = cachedThreads.find((t) => t.id === cleanHiloId) ?? null;
    const cachedComments = commentsMap[cleanHiloId] ?? [];

    if (!supabase) {
      const localInteractions = await this.loadCachedUserInteractions(viewerUserId);
      return {
        thread: cachedThread,
        comments: cachedComments,
        userVotes: localInteractions.userVotes,
        reportedTargets: localInteractions.reportedTargets,
        fromCache: true,
      };
    }

    try {
      const [threadRes, comments, threadInteractions] = await Promise.all([
        withQueryTimeout(
          supabase
            .from('v_hilos_foro')
            .select(FORUM_THREAD_SELECT)
            .eq('id', cleanHiloId)
            .maybeSingle(),
          COMMUNITY_QUERY_TIMEOUT_MS,
        ),
        this.fetchThreadComments(cleanHiloId),
        viewerUserId
          ? this.fetchUserInteractions(viewerUserId, {
              threadIds: [cleanHiloId],
              commentIds: cachedComments.map((c) => c.id),
            })
          : Promise.resolve({ userVotes: {}, reportedTargets: {} }),
      ]);

      const { data: threadRowRaw, error: threadError } = threadRes;
      let userVotes = threadInteractions.userVotes;
      let reportedTargets = threadInteractions.reportedTargets;

      // Si llegaron comentarios nuevos que no estaban en caché, obtener sus votos/reportes en una sola llamada
      if (viewerUserId && comments.length > 0) {
        const cachedCommentIds = new Set(cachedComments.map((c) => c.id));
        const newCommentIds = comments
          .filter((c) => !cachedCommentIds.has(c.id))
          .map((c) => c.id);
        if (newCommentIds.length > 0) {
          const commentInteractions = await this.fetchUserInteractions(
            viewerUserId,
            { commentIds: newCommentIds },
          );
          userVotes = { ...userVotes, ...commentInteractions.userVotes };
          reportedTargets = {
            ...reportedTargets,
            ...commentInteractions.reportedTargets,
          };
        }
      }

      if (threadError) {
        return {
          thread: cachedThread,
          comments: comments.length > 0 ? comments : cachedComments,
          userVotes,
          reportedTargets,
          fromCache: true,
        };
      }

      const threadRow = threadRowRaw as unknown as HiloForoConConteo | null;
      if (!threadRow) {
        // F-07: si el servidor respondió sin error y la fila no existe, fue eliminada u oculta a terceros; purgar caché local obsoleta.
        if (requestEpoch === getSessionEpoch()) {
          await writeThreadsCacheSafe(
            cachedThreads.filter((item) => item.id !== cleanHiloId),
          );
          if (commentsMap[cleanHiloId]) {
            delete commentsMap[cleanHiloId];
            await writeJsonStorage(STORAGE_KEYS.FORUM_COMMENTS_CACHE, commentsMap);
          }
        }
        return {
          thread: null,
          comments: [],
          userVotes,
          reportedTargets,
          fromCache: false,
        };
      }

      const cachedCommentAuthorAlias = comments.find(
        (c) => c.usuario_id === threadRow.usuario_id,
      )?.autor_alias;
      const knownAlias =
        cachedCommentAuthorAlias ??
        (cachedThread?.usuario_id === threadRow.usuario_id
          ? cachedThread.autor_alias
          : undefined);
      const aliasMap = knownAlias
        ? {}
        : await this.fetchAliasesMap([threadRow.usuario_id]);
      const remoteUpdatedMs = Date.parse(threadRow.updated_at);
      const localUpdatedMs = cachedThread ? Date.parse(cachedThread.updated_at) : 0;
      const keepLocalEdit =
        cachedThread &&
        cachedThread.estado === 'ACTIVO' &&
        Number.isFinite(localUpdatedMs) &&
        Number.isFinite(remoteUpdatedMs) &&
        localUpdatedMs > remoteUpdatedMs;

      const enrichedThread: ForumThreadView = {
        ...threadRow,
        respuestas_count: threadRow.respuestas_count ?? 0,
        titulo: keepLocalEdit ? cachedThread.titulo : threadRow.titulo,
        cuerpo: keepLocalEdit ? cachedThread.cuerpo : threadRow.cuerpo,
        hasFullBody: true,
        etiqueta: keepLocalEdit ? cachedThread.etiqueta : threadRow.etiqueta,
        updated_at: keepLocalEdit ? cachedThread.updated_at : threadRow.updated_at,
        autor_alias:
          knownAlias ??
          aliasMap[threadRow.usuario_id] ??
          FORUM_DEFAULT_AUTHOR_ALIAS,
      };

      if (requestEpoch === getSessionEpoch()) {
        const nextCachedThreads = [
          enrichedThread,
          ...cachedThreads.filter((item) => item.id !== enrichedThread.id),
        ];
        await writeThreadsCacheSafe(nextCachedThreads);
      }

      return {
        thread: enrichedThread,
        comments,
        userVotes,
        reportedTargets,
        fromCache: false,
      };
    } catch {
      const localInteractions = await this.loadCachedUserInteractions(viewerUserId);
      return {
        thread: cachedThread,
        comments: cachedComments,
        userVotes: localInteractions.userVotes,
        reportedTargets: localInteractions.reportedTargets,
        fromCache: true,
      };
    }
  },

  async createThread(
    usuarioId: string,
    titulo: string,
    cuerpo: string,
    etiqueta: EtiquetaForo,
    autorAlias: string = FORUM_DEFAULT_AUTHOR_ALIAS,
  ): Promise<ForumThreadView> {
    const cleanTitle = sanitizeForumText(titulo);
    const cleanBody = sanitizeForumText(cuerpo);
    if (cleanTitle.length < FORUM_TITLE_MIN_LENGTH || cleanTitle.length > FORUM_TITLE_MAX_LENGTH) {
      throw new Error(
        `Escribe un título de entre ${FORUM_TITLE_MIN_LENGTH} y ${FORUM_TITLE_MAX_LENGTH} caracteres.`,
      );
    }
    if (cleanBody.length < FORUM_BODY_MIN_LENGTH || cleanBody.length > FORUM_BODY_MAX_LENGTH) {
      throw new Error('Escribe el mensaje principal antes de publicar.');
    }
    if (hasUnsafeForumLink(cleanTitle) || hasUnsafeForumLink(cleanBody)) {
      throw new Error(FORUM_UNSAFE_LINK_ERROR_MESSAGE);
    }

    const nowIso = new Date().toISOString();

    if (!supabase) {
      const localThread: ForumThreadView = {
        id: createLocalUuidFallback(),
        usuario_id: usuarioId,
        titulo: cleanTitle,
        cuerpo: cleanBody,
        hasFullBody: true,
        etiqueta,
        votos_count: 0,
        respuestas_count: 0,
        estado: 'ACTIVO',
        created_at: nowIso,
        updated_at: nowIso,
        autor_alias: autorAlias.trim() || FORUM_DEFAULT_AUTHOR_ALIAS,
      };
      const existing = await readThreadsCacheSafe();
      await writeThreadsCacheSafe([localThread, ...existing]);
      return localThread;
    }

    const { data, error } = await withQueryTimeout(
      supabase
        .from('hilos_foro')
        .insert({
          usuario_id: usuarioId,
          titulo: cleanTitle,
          cuerpo: cleanBody,
          etiqueta,
        })
        .select(FORUM_THREAD_INSERT_SELECT)
        .single(),
      COMMUNITY_QUERY_TIMEOUT_MS,
    );

    if (error || !data) {
      throw new Error(
        error
          ? mapForumServerError(error)
          : 'No fue posible crear la publicación.',
      );
    }

    const created: ForumThreadView = {
      ...data,
      hasFullBody: true,
      respuestas_count: 0,
      autor_alias: autorAlias.trim() || FORUM_DEFAULT_AUTHOR_ALIAS,
    };
    const existing = await readThreadsCacheSafe();
    await writeThreadsCacheSafe([
      created,
      ...existing.filter((item) => item.id !== created.id),
    ]);
    return created;
  },

  async createComment(
    usuarioId: string,
    hiloId: string,
    contenido: string,
    comentarioPadreId: string | null = null,
    autorAlias: string = FORUM_DEFAULT_AUTHOR_ALIAS,
  ): Promise<ForumCommentView> {
    const cleanBody = sanitizeForumText(contenido);
    if (cleanBody.length < FORUM_COMMENT_MIN_LENGTH || cleanBody.length > FORUM_COMMENT_MAX_LENGTH) {
      throw new Error(
        `Escribe un comentario de entre ${FORUM_COMMENT_MIN_LENGTH} y ${FORUM_COMMENT_MAX_LENGTH} caracteres.`,
      );
    }
    if (hasUnsafeForumLink(cleanBody)) {
      throw new Error(FORUM_UNSAFE_LINK_ERROR_MESSAGE);
    }

    const commentsMap = await readCommentsMapSafe();
    const cachedComments = commentsMap[hiloId] ?? [];

    if (comentarioPadreId) {
      const parentCached = cachedComments.find((c) => c.id === comentarioPadreId);
      if (parentCached) {
        if (parentCached.estado !== 'ACTIVO') {
          throw new Error('No es posible responder a un comentario eliminado o en revisión.');
        }
        if (parentCached.comentario_padre_id) {
          throw new Error(
            `Las respuestas tienen un máximo de ${FORUM_MAX_COMMENT_DEPTH} niveles para mantener la conversación ordenada.`,
          );
        }
      }
    }

    const nowIso = new Date().toISOString();

    if (!supabase) {
      const localComment: ForumCommentView = {
        id: createLocalUuidFallback(),
        hilo_id: hiloId,
        comentario_padre_id: comentarioPadreId,
        usuario_id: usuarioId,
        contenido: cleanBody,
        votos_count: 0,
        estado: 'ACTIVO',
        created_at: nowIso,
        updated_at: nowIso,
        autor_alias: autorAlias.trim() || FORUM_DEFAULT_AUTHOR_ALIAS,
      };
      await writeCommentsForThread(hiloId, [...cachedComments, localComment]);

      const threads = await readThreadsCacheSafe();
      await writeThreadsCacheSafe(
        threads.map((t) =>
          t.id === hiloId
            ? { ...t, respuestas_count: (t.respuestas_count ?? 0) + 1 }
            : t,
        ),
      );
      return localComment;
    }

    const { data, error } = await withQueryTimeout(
      supabase
        .from('comentarios_foro')
        .insert({
          usuario_id: usuarioId,
          hilo_id: hiloId,
          comentario_padre_id: comentarioPadreId,
          contenido: cleanBody,
        })
        .select(FORUM_COMMENT_BASE_SELECT)
        .single(),
      COMMUNITY_QUERY_TIMEOUT_MS,
    );

    if (error || !data) {
      throw new Error(
        error
          ? mapForumServerError(error)
          : 'No fue posible publicar tu comentario.',
      );
    }

    const created: ForumCommentView = {
      ...data,
      autor_alias: autorAlias.trim() || FORUM_DEFAULT_AUTHOR_ALIAS,
    };
    await writeCommentsForThread(hiloId, [
      ...cachedComments.filter((c) => c.id !== created.id),
      created,
    ]);

    const threads = await readThreadsCacheSafe();
    await writeThreadsCacheSafe(
      threads.map((t) =>
        t.id === hiloId
          ? { ...t, respuestas_count: (t.respuestas_count ?? 0) + 1 }
          : t,
      ),
    );
    return created;
  },

  async editOwnThread(
    usuarioId: string,
    hiloId: string,
    updates: { titulo: string; cuerpo: string; etiqueta: EtiquetaForo },
    nowMs: number = Date.now(),
  ): Promise<ForumThreadView> {
    const cleanTitle = sanitizeForumText(updates.titulo);
    const cleanBody = sanitizeForumText(updates.cuerpo);
    if (cleanTitle.length < FORUM_TITLE_MIN_LENGTH || cleanTitle.length > FORUM_TITLE_MAX_LENGTH) {
      throw new Error(
        `Escribe un título claro de entre ${FORUM_TITLE_MIN_LENGTH} y ${FORUM_TITLE_MAX_LENGTH} caracteres.`,
      );
    }
    if (cleanBody.length < FORUM_BODY_MIN_LENGTH || cleanBody.length > FORUM_BODY_MAX_LENGTH) {
      throw new Error('Escribe el contenido antes de guardar los cambios.');
    }
    if (hasUnsafeForumLink(cleanTitle) || hasUnsafeForumLink(cleanBody)) {
      throw new Error(FORUM_UNSAFE_LINK_ERROR_MESSAGE);
    }

    const cachedThreads = await readThreadsCacheSafe();
    const target = cachedThreads.find((t) => t.id === hiloId);

    if (supabase) {
      const { data, error } = await withQueryTimeout(
        supabase.rpc('editar_propio_hilo', {
          p_id: hiloId,
          p_titulo: cleanTitle,
          p_cuerpo: cleanBody,
          p_etiqueta: updates.etiqueta,
        }),
        COMMUNITY_QUERY_TIMEOUT_MS,
      );
      if (error || !data) {
        throw new Error(
          error
            ? mapForumServerError(error)
            : 'No pudimos guardar los cambios de tu publicación.',
        );
      }

      const updatedThread: ForumThreadView = {
        ...data,
        hasFullBody: true,
        respuestas_count: target?.respuestas_count ?? 0,
        autor_alias: target?.autor_alias ?? FORUM_DEFAULT_AUTHOR_ALIAS,
      };
      await writeThreadsCacheSafe(
        cachedThreads.some((item) => item.id === hiloId)
          ? cachedThreads.map((item) => (item.id === hiloId ? updatedThread : item))
          : [updatedThread, ...cachedThreads],
      );
      return updatedThread;
    }

    if (!target) {
      throw new Error('No encontramos la publicación para editar.');
    }
    if (target.usuario_id !== usuarioId) {
      throw new Error('Solo puedes editar tus propias publicaciones.');
    }
    if (target.estado !== 'ACTIVO') {
      throw new Error('Esta publicación ya no está activa y no se puede editar.');
    }
    const createdMs = Date.parse(target.created_at);
    if (
      !Number.isFinite(createdMs) ||
      nowMs - createdMs < 0 ||
      nowMs - createdMs > FORUM_EDIT_WINDOW_MS
    ) {
      throw new Error('El tiempo límite de 15 minutos para editar ya venció.');
    }

    const updatedThread: ForumThreadView = {
      ...target,
      titulo: cleanTitle,
      cuerpo: cleanBody,
      hasFullBody: true,
      etiqueta: updates.etiqueta,
      updated_at: new Date(nowMs).toISOString(),
    };
    await writeThreadsCacheSafe(
      cachedThreads.map((item) => (item.id === hiloId ? updatedThread : item)),
    );
    return updatedThread;
  },

  async editOwnComment(
    usuarioId: string,
    hiloId: string,
    comentarioId: string,
    contenido: string,
    nowMs: number = Date.now(),
  ): Promise<ForumCommentView> {
    const cleanBody = sanitizeForumText(contenido);
    if (cleanBody.length < FORUM_COMMENT_MIN_LENGTH || cleanBody.length > FORUM_COMMENT_MAX_LENGTH) {
      throw new Error(
        `Escribe un comentario de entre ${FORUM_COMMENT_MIN_LENGTH} y ${FORUM_COMMENT_MAX_LENGTH} caracteres.`,
      );
    }
    if (hasUnsafeForumLink(cleanBody)) {
      throw new Error(FORUM_UNSAFE_LINK_ERROR_MESSAGE);
    }

    const commentsMap = await readCommentsMapSafe();
    const threadComments = commentsMap[hiloId] ?? [];
    const target = threadComments.find((c) => c.id === comentarioId);

    if (supabase) {
      const { data, error } = await withQueryTimeout(
        supabase.rpc('editar_propio_comentario', {
          p_id: comentarioId,
          p_contenido: cleanBody,
        }),
        COMMUNITY_QUERY_TIMEOUT_MS,
      );
      if (error || !data) {
        throw new Error(
          error
            ? mapForumServerError(error)
            : 'No pudimos guardar los cambios de tu comentario.',
        );
      }
      const updatedComment: ForumCommentView = {
        ...data,
        autor_alias: target?.autor_alias ?? FORUM_DEFAULT_AUTHOR_ALIAS,
      };
      await writeCommentsForThread(
        hiloId,
        threadComments.some((item) => item.id === comentarioId)
          ? threadComments.map((item) => (item.id === comentarioId ? updatedComment : item))
          : [...threadComments, updatedComment],
      );
      return updatedComment;
    }

    if (!target) {
      throw new Error('No encontramos el comentario para editar.');
    }
    if (target.usuario_id !== usuarioId) {
      throw new Error('Solo puedes editar tus propios comentarios.');
    }
    if (target.estado !== 'ACTIVO') {
      throw new Error('Este comentario ya no está activo y no se puede editar.');
    }
    const createdMs = Date.parse(target.created_at);
    if (
      !Number.isFinite(createdMs) ||
      nowMs - createdMs < 0 ||
      nowMs - createdMs > FORUM_EDIT_WINDOW_MS
    ) {
      throw new Error('El tiempo límite de 15 minutos para editar ya venció.');
    }

    const updatedComment: ForumCommentView = {
      ...target,
      contenido: cleanBody,
      updated_at: new Date(nowMs).toISOString(),
    };
    await writeCommentsForThread(
      hiloId,
      threadComments.map((item) => (item.id === comentarioId ? updatedComment : item)),
    );
    return updatedComment;
  },

  async castVote(
    usuarioId: string,
    target: { hiloId?: string; comentarioId?: string },
    tipoVoto: TipoVoto,
  ): Promise<ForumVoteMutationResult> {
    const targetKey = target.hiloId
      ? targetKeyForThread(target.hiloId)
      : target.comentarioId
        ? targetKeyForComment(target.comentarioId)
        : '';
    if (!targetKey) {
      throw new Error('No pudimos identificar el contenido para votar.');
    }

    const interactions = await readInteractionsSafe();
    const userVotes = interactions.votesByUser[usuarioId] ?? {};
    const previousVote = userVotes[targetKey] ?? null;

    if (!supabase) {
      const transition = computeVoteDelta(previousVote, tipoVoto);
      if (transition.nextVote) {
        userVotes[targetKey] = transition.nextVote;
      } else {
        delete userVotes[targetKey];
      }
      interactions.votesByUser[usuarioId] = userVotes;
      await writeInteractionsSafe(interactions);

      let nextCount = transition.delta;
      if (target.hiloId) {
        const threads = await readThreadsCacheSafe();
        const updatedThreads = threads.map((t) => {
          if (t.id !== target.hiloId) return t;
          nextCount = t.votos_count + transition.delta;
          return { ...t, votos_count: nextCount };
        });
        await writeThreadsCacheSafe(updatedThreads);
      } else if (target.comentarioId) {
        const commentsMap = await readCommentsMapSafe();
        for (const [hiloId, list] of Object.entries(commentsMap)) {
          const idx = list.findIndex((c) => c.id === target.comentarioId);
          if (idx >= 0) {
            nextCount = list[idx].votos_count + transition.delta;
            const nextList = list.slice();
            nextList[idx] = { ...nextList[idx], votos_count: nextCount };
            await writeCommentsForThread(hiloId, nextList);
            break;
          }
        }
      }

      return { nextVote: transition.nextVote, nextCount };
    }

    // F-04: voto atómico en servidor (1 round-trip) devolviendo el conteo real de la tabla.
    const { data, error } = await withQueryTimeout(
      supabase.rpc('votar_contenido_foro', {
        p_hilo_id: target.hiloId ?? null,
        p_comentario_id: target.comentarioId ?? null,
        p_tipo_voto: tipoVoto,
      }),
      COMMUNITY_QUERY_TIMEOUT_MS,
    );
    if (error) {
      throw new Error(mapForumServerError(error));
    }

    const row = Array.isArray(data) ? data[0] : data;
    const nextVote: TipoVoto | null =
      row && (row.next_vote === 'UP' || row.next_vote === 'DOWN') ? row.next_vote : null;
    const nextCount =
      row && typeof row.votos_count === 'number' && Number.isFinite(row.votos_count)
        ? Math.trunc(row.votos_count)
        : 0;

    if (nextVote) {
      userVotes[targetKey] = nextVote;
    } else {
      delete userVotes[targetKey];
    }
    interactions.votesByUser[usuarioId] = userVotes;
    await writeInteractionsSafe(interactions);

    if (target.hiloId) {
      const threads = await readThreadsCacheSafe();
      await writeThreadsCacheSafe(
        threads.map((t) =>
          t.id === target.hiloId ? { ...t, votos_count: nextCount } : t,
        ),
      );
    } else if (target.comentarioId) {
      const commentsMap = await readCommentsMapSafe();
      for (const [hiloId, list] of Object.entries(commentsMap)) {
        const idx = list.findIndex((c) => c.id === target.comentarioId);
        if (idx >= 0) {
          const nextList = list.slice();
          nextList[idx] = { ...nextList[idx], votos_count: nextCount };
          await writeCommentsForThread(hiloId, nextList);
          break;
        }
      }
    }

    return { nextVote, nextCount };
  },

  async reportContent(
    usuarioReportaId: string,
    target: { hiloId?: string; comentarioId?: string; autorId?: string },
    motivo: MotivoReporte,
    detalle?: string | null,
  ): Promise<ForumReportMutationResult> {
    if (target.autorId && target.autorId === usuarioReportaId) {
      throw new Error('No puedes reportar tu propia publicación o comentario.');
    }

    const cleanDetail = sanitizeForumText(detalle);
    if (motivo === 'OTRO' && cleanDetail.length < FORUM_REPORT_DETAIL_MIN_LENGTH) {
      throw new Error(
        `Describe brevemente el motivo (al menos ${FORUM_REPORT_DETAIL_MIN_LENGTH} caracteres).`,
      );
    }
    if (cleanDetail.length > 0 && cleanDetail.length < FORUM_REPORT_DETAIL_MIN_LENGTH) {
      throw new Error(
        `Si agregas un detalle, escribe al menos ${FORUM_REPORT_DETAIL_MIN_LENGTH} caracteres.`,
      );
    }
    if (cleanDetail.length > FORUM_REPORT_DETAIL_MAX_LENGTH) {
      throw new Error(
        `El detalle no puede superar los ${FORUM_REPORT_DETAIL_MAX_LENGTH} caracteres.`,
      );
    }
    if (cleanDetail.length > 0 && hasUnsafeForumLink(cleanDetail)) {
      throw new Error('Por seguridad, evita incluir enlaces no seguros en el reporte.');
    }

    const targetKey = target.hiloId
      ? targetKeyForThread(target.hiloId)
      : target.comentarioId
        ? targetKeyForComment(target.comentarioId)
        : '';
    if (!targetKey) {
      throw new Error('No pudimos identificar el contenido para reportar.');
    }

    const interactions = await readInteractionsSafe();
    const existingReporters = interactions.reportersByTarget[targetKey] ?? [];
    if (existingReporters.includes(usuarioReportaId)) {
      throw new Error(
        'Ya enviaste un reporte para este contenido. Gracias por ayudar a cuidar el espacio.',
      );
    }

    let becamePreventivelyHidden = false;
    let nextStatus: EstadoContenidoForo = 'ACTIVO';

    if (supabase) {
      const { data, error } = await withQueryTimeout(
        supabase.rpc('reportar_contenido_foro', {
          p_hilo_id: target.hiloId ?? null,
          p_comentario_id: target.comentarioId ?? null,
          p_motivo: motivo,
          p_detalle: cleanDetail.length > 0 ? cleanDetail : null,
        }),
        COMMUNITY_QUERY_TIMEOUT_MS,
      );
      if (error) {
        throw new Error(mapForumServerError(error));
      }
      const row = Array.isArray(data) ? data[0] : data;
      becamePreventivelyHidden = Boolean(row?.ocultado_preventivo);
      nextStatus = isValidForumStatus(row?.estado_actual)
        ? row.estado_actual
        : becamePreventivelyHidden
          ? 'OCULTO_PREVENTIVO'
          : 'ACTIVO';
    } else {
      becamePreventivelyHidden = existingReporters.length + 1 >= FORUM_REPORT_THRESHOLD;
      nextStatus = becamePreventivelyHidden ? 'OCULTO_PREVENTIVO' : 'ACTIVO';
    }

    const nextReporters = [...existingReporters, usuarioReportaId];
    interactions.reportersByTarget[targetKey] = nextReporters;
    await writeInteractionsSafe(interactions);

    if (becamePreventivelyHidden) {
      if (target.hiloId) {
        const threads = await readThreadsCacheSafe();
        await writeThreadsCacheSafe(
          threads.map((t) =>
            t.id === target.hiloId && t.estado === 'ACTIVO'
              ? { ...t, estado: 'OCULTO_PREVENTIVO' }
              : t,
          ),
        );
      } else if (target.comentarioId) {
        const commentsMap = await readCommentsMapSafe();
        for (const [hiloId, list] of Object.entries(commentsMap)) {
          const idx = list.findIndex((c) => c.id === target.comentarioId);
          if (idx >= 0) {
            const nextList = list.slice();
            if (nextList[idx].estado === 'ACTIVO') {
              nextList[idx] = { ...nextList[idx], estado: 'OCULTO_PREVENTIVO' };
              await writeCommentsForThread(hiloId, nextList);
            }
            break;
          }
        }
      }
    }

    return {
      reportCount: nextReporters.length,
      becamePreventivelyHidden,
      nextStatus,
      message: becamePreventivelyHidden
        ? 'Reporte enviado. Por acumulación de reportes, este contenido se ocultó preventivamente para revisión.'
        : 'Reporte enviado. Gracias por contribuir a una convivencia respetuosa.',
    };
  },

  async deleteOwnThread(hiloId: string, usuarioId?: string): Promise<void> {
    const cachedThreads = await readThreadsCacheSafe();
    const target = cachedThreads.find((t) => t.id === hiloId);

    if (supabase) {
      const { data, error } = await withQueryTimeout(
        supabase.rpc('eliminar_propio_hilo', { p_id: hiloId }),
        COMMUNITY_QUERY_TIMEOUT_MS,
      );
      if (error) throw new Error(mapForumServerError(error));
      if (data === false) {
        throw new Error('No pudimos eliminar esta publicación o ya fue eliminada.');
      }
    } else if (target && usuarioId && target.usuario_id !== usuarioId) {
      throw new Error('Solo puedes eliminar tus propias publicaciones.');
    }

    await writeThreadsCacheSafe(
      cachedThreads.filter((item) => item.id !== hiloId),
    );
    const commentsMap = await readCommentsMapSafe();
    if (commentsMap[hiloId]) {
      delete commentsMap[hiloId];
      await writeJsonStorage(STORAGE_KEYS.FORUM_COMMENTS_CACHE, commentsMap);
    }
  },

  async deleteOwnComment(
    comentarioId: string,
    hiloId?: string,
    usuarioId?: string,
  ): Promise<void> {
    const commentsMap = await readCommentsMapSafe();
    const resolvedHiloId =
      hiloId ??
      Object.entries(commentsMap).find(([, list]) =>
        list.some((c) => c.id === comentarioId),
      )?.[0];

    if (supabase) {
      const { data, error } = await withQueryTimeout(
        supabase.rpc('eliminar_propio_comentario', {
          p_id: comentarioId,
        }),
        COMMUNITY_QUERY_TIMEOUT_MS,
      );
      if (error) throw new Error(mapForumServerError(error));
      if (data === false) {
        throw new Error('No pudimos eliminar este comentario o ya fue eliminado.');
      }
    } else if (resolvedHiloId) {
      const target = commentsMap[resolvedHiloId]?.find((c) => c.id === comentarioId);
      if (target && usuarioId && target.usuario_id !== usuarioId) {
        throw new Error('Solo puedes eliminar tus propios comentarios.');
      }
    }

    if (resolvedHiloId && commentsMap[resolvedHiloId]) {
      const updatedComments = commentsMap[resolvedHiloId].map((c) =>
        c.id === comentarioId || c.comentario_padre_id === comentarioId
          ? { ...c, estado: 'ELIMINADO' as const }
          : c,
      );
      await writeCommentsForThread(resolvedHiloId, updatedComments);

      const visibleCount = updatedComments.filter((c) => c.estado === 'ACTIVO').length;
      const threads = await readThreadsCacheSafe();
      await writeThreadsCacheSafe(
        threads.map((t) =>
          t.id === resolvedHiloId ? { ...t, respuestas_count: visibleCount } : t,
        ),
      );
    }
  },

  /**
   * Consulta en línea al Tutor LSN (stateless en BD, historial efímero en RAM opcional).
   * Aplica timeout de 12 s y mapea 401/429/413/400/503/red a mensajes claros en español.
   */
  async askTutorOnline(
    question: string,
    history?: readonly TutorHistoryMessage[],
    options?: {
      signal?: AbortSignal;
      recentCardKeys?: readonly string[];
    },
  ): Promise<TutorResponse> {
    if (!supabase) {
      throw new TutorOnlineError(
        'OFFLINE',
        'El Tutor LSN requiere conexión a internet.',
      );
    }

    if (options?.signal?.aborted) {
      throw new TutorOnlineError('ABORTED', 'Consulta cancelada.');
    }

    const cleanQuestion = question.trim();
    if (!cleanQuestion) {
      throw new TutorOnlineError(
        'BAD_REQUEST',
        'Escribe una pregunta antes de enviarla.',
      );
    }

    const sanitizedHistory: TutorHistoryMessage[] = [];
    if (Array.isArray(history)) {
      for (const item of history.slice(-6)) {
        if (!item || (item.role !== 'user' && item.role !== 'assistant')) continue;
        const cleanText = typeof item.text === 'string' ? item.text.trim() : '';
        if (!cleanText) continue;
        sanitizedHistory.push({
          role: item.role,
          text:
            cleanText.length > 1200
              ? `${cleanText.slice(0, 1199).trimEnd()}…`
              : cleanText,
        });
      }
    }

    const sanitizedCardKeys: string[] = [];
    if (Array.isArray(options?.recentCardKeys)) {
      const seen = new Set<string>();
      for (const key of options.recentCardKeys) {
        if (typeof key !== 'string') continue;
        const cleanKey = key.trim();
        if (!cleanKey || seen.has(cleanKey)) continue;
        seen.add(cleanKey);
        sanitizedCardKeys.push(cleanKey);
        if (sanitizedCardKeys.length >= 12) break;
      }
    }

    const requestBody: {
      question: string;
      history?: TutorHistoryMessage[];
      recentCardKeys?: string[];
    } = {
      question: cleanQuestion,
      ...(sanitizedHistory.length > 0 ? { history: sanitizedHistory } : {}),
      ...(sanitizedCardKeys.length > 0 ? { recentCardKeys: sanitizedCardKeys } : {}),
    };

    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    let onAbort: (() => void) | null = null;
    try {
      const invokePromise = supabase.functions.invoke<TutorResponse>('tutor-lsn', {
        body: requestBody,
      });
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(() => {
          reject(
            new TutorOnlineError(
              'TIMEOUT',
              'La respuesta tardó demasiado. Intenta de nuevo en unos momentos.',
            ),
          );
        }, TUTOR_INVOKE_TIMEOUT_MS);
      });
      const racers: Promise<{ data: TutorResponse | null; error: unknown }>[] = [
        invokePromise,
        timeoutPromise,
      ];
      if (options?.signal) {
        const abortPromise = new Promise<never>((_, reject) => {
          onAbort = () => {
            reject(new TutorOnlineError('ABORTED', 'Consulta cancelada.'));
          };
          if (options.signal?.aborted) {
            onAbort();
          } else {
            options.signal?.addEventListener('abort', onAbort, { once: true });
          }
        });
        racers.push(abortPromise);
      }

      const { data, error } = await Promise.race(racers);

      if (error) {
        const errWithStatus = error as {
          message?: string;
          status?: number;
          context?: { status?: number };
        };
        const status = errWithStatus.context?.status ?? errWithStatus.status;
        if (status === 401) {
          throw new TutorOnlineError(
            'UNAUTHORIZED',
            'Inicia sesión con tu cuenta para consultar al Tutor LSN.',
          );
        }
        if (status === 429) {
          throw new TutorOnlineError(
            'RATE_LIMITED',
            'El Tutor LSN alcanzó el límite temporal de consultas. Intenta en unos minutos o revisa Preguntas frecuentes.',
          );
        }
        if (status === 413) {
          throw new TutorOnlineError(
            'BAD_REQUEST',
            'Tu mensaje junto al historial es demasiado grande. Inicia una nueva conversación o acorta tu pregunta.',
          );
        }
        if (status === 400) {
          throw new TutorOnlineError(
            'BAD_REQUEST',
            'Revisa tu pregunta e intenta enviarla con menos de 500 caracteres.',
          );
        }
        if (status === 503 || status === 500 || status === 502 || status === 504) {
          throw new TutorOnlineError(
            'SERVICE_UNAVAILABLE',
            'El Tutor LSN no está disponible en este momento. Intenta más tarde o revisa Preguntas frecuentes.',
          );
        }
        const msgLower = (errWithStatus.message ?? '').toLowerCase();
        if (
          msgLower.includes('network') ||
          msgLower.includes('fetch') ||
          msgLower.includes('offline')
        ) {
          throw new TutorOnlineError(
            'OFFLINE',
            'Necesitas conexión a internet para consultar al Tutor LSN.',
          );
        }
        throw new TutorOnlineError(
          'SERVICE_UNAVAILABLE',
          'No pudimos obtener respuesta del Tutor LSN en este momento.',
        );
      }

      if (!data || typeof data.answer !== 'string' || data.answer.trim().length === 0) {
        throw new TutorOnlineError(
          'SERVICE_UNAVAILABLE',
          'El Tutor LSN no devolvió una respuesta válida. Intenta de nuevo.',
        );
      }

      return {
        answer: data.answer.trim(),
        cards: Array.isArray(data.cards) ? data.cards : [],
        meta: data.meta,
      };
    } catch (err) {
      if (err instanceof TutorOnlineError) {
        throw err;
      }
      throw new TutorOnlineError(
        'SERVICE_UNAVAILABLE',
        'No pudimos conectar con el Tutor LSN en este momento.',
      );
    } finally {
      if (timeoutHandle !== null) {
        clearTimeout(timeoutHandle);
      }
      if (onAbort && options?.signal) {
        options.signal.removeEventListener('abort', onAbort);
      }
    }
  },

  async fetchAliasesMap(userIds: readonly string[]): Promise<Record<string, string>> {
    if (!supabase || userIds.length === 0) return {};
    const uniqueIds = Array.from(
      new Set(userIds.filter((id) => typeof id === 'string' && id.trim().length > 0)),
    ).slice(0, FORUM_MAX_CACHED_THREADS);
    if (uniqueIds.length === 0) return {};
    try {
      const { data } = await withQueryTimeout(
        supabase
          .from('perfiles')
          .select('id, alias')
          .in('id', uniqueIds)
          .limit(uniqueIds.length),
        COMMUNITY_QUERY_TIMEOUT_MS,
      );
      const map: Record<string, string> = {};
      for (const row of data ?? []) {
        map[row.id] = row.alias;
      }
      return map;
    } catch {
      return {};
    }
  },
};
