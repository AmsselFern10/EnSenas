import { MANAGUA_OFFSET_MS } from '@/core/constants';
import type {
  EstadoContenidoForo,
  EtiquetaForo,
  MotivoReporte,
  TipoVoto,
} from '@/data/supabase/types';
import {
  applyVoteTransition,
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
  FORUM_SEARCH_QUERY_MAX_LENGTH,
  FORUM_TITLE_MAX_LENGTH,
  FORUM_TITLE_MIN_LENGTH,
  FORUM_UNSAFE_LINK_ERROR_MESSAGE,
  type ForumDateRangeFilter,
  type ForumSortOrder,
  hasUnsafeForumLink,
  isValidForumStatus,
  isValidForumTag,
  resolveManaguaDateRangeBounds,
  sanitizeForumText,
  sanitizeSearchQueryInput,
  type VoteTransitionResult,
} from '@/utils/forum';
import { normalizeSearchText } from '@/utils/text';

export {
  applyVoteTransition,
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
  FORUM_SEARCH_QUERY_MAX_LENGTH,
  FORUM_TITLE_MAX_LENGTH,
  FORUM_TITLE_MIN_LENGTH,
  FORUM_UNSAFE_LINK_ERROR_MESSAGE,
  type ForumDateRangeFilter,
  type ForumSortOrder,
  hasUnsafeForumLink,
  isValidForumStatus,
  isValidForumTag,
  resolveManaguaDateRangeBounds,
  sanitizeForumText,
  sanitizeSearchQueryInput,
  type VoteTransitionResult,
};

export type ForumTagFilter =
  | 'ALL'
  | 'LIKED'
  | 'MY_POSTS'
  | EtiquetaForo;

export const FORUM_SEARCH_DEBOUNCE_MS = 350;

export const FORUM_SORT_OPTIONS: readonly { value: ForumSortOrder; label: string }[] = [
  { value: 'RECIENTES', label: 'Recientes' },
  { value: 'ANTIGUOS', label: 'Antiguos' },
  { value: 'MAS_VOTADOS', label: 'Más votados' },
];

export const FORUM_DATE_RANGE_OPTIONS: readonly { value: ForumDateRangeFilter; label: string }[] = [
  { value: 'ALL', label: 'Todas las fechas' },
  { value: 'TODAY', label: 'Hoy' },
  { value: 'DAYS_7', label: '7 días' },
  { value: 'DAYS_30', label: '30 días' },
];

export interface ForumTagDefinition {
  value: EtiquetaForo;
  label: string;
  description: string;
}

export const FORUM_TAG_DEFINITIONS: readonly ForumTagDefinition[] = [
  {
    value: 'COMUNIDAD',
    label: 'Comunidad',
    description: 'Avisos, actividades y conversación general',
  },
  {
    value: 'DUDAS_SENAS',
    label: 'Dudas de señas',
    description: 'Consultas sobre cómo hacer o entender una seña',
  },
  {
    value: 'CONSEJOS',
    label: 'Consejos',
    description: 'Recomendaciones prácticas para estudiar mejor',
  },
  {
    value: 'EXPERIENCIAS',
    label: 'Experiencias',
    description: 'Vivencias estudiando o practicando LSN',
  },
];

/**
 * Chips de tema visibles en la fila horizontal del Foro:
 * Todos | Comunidad | Dudas de señas | Consejos | Experiencias.
 * Los filtros adicionales viven en la hoja inferior de filtros.
 */
export const FORUM_FILTER_CHIPS: readonly { value: ForumTagFilter; label: string }[] = [
  { value: 'ALL', label: 'Todos' },
  { value: 'COMUNIDAD', label: 'Comunidad' },
  { value: 'DUDAS_SENAS', label: 'Dudas de señas' },
  { value: 'CONSEJOS', label: 'Consejos' },
  { value: 'EXPERIENCIAS', label: 'Experiencias' },
];

export interface DebouncedScheduler<T> {
  schedule: (value: T) => void;
  cancel: () => void;
}

/**
 * Programador de debounce reutilizable y cancelable: retrasa la devolución del
 * último valor recibido y limpia cualquier temporizador pendiente al cancelar.
 */
export function createDebouncedScheduler<T>(
  delayMs: number,
  callback: (value: T) => void,
): DebouncedScheduler<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const safeDelay = Number.isFinite(delayMs) && delayMs >= 0 ? delayMs : 0;
  return {
    schedule(value: T) {
      if (timer !== null) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => {
        timer = null;
        callback(value);
      }, safeDelay);
    },
    cancel() {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    },
  };
}

export interface ForumReportReasonDefinition {
  value: MotivoReporte;
  label: string;
  helper: string;
}

export const FORUM_REPORT_REASONS: readonly ForumReportReasonDefinition[] = [
  {
    value: 'LENGUAJE_OFENSIVO',
    label: 'Lenguaje ofensivo o irrespetuoso',
    helper: 'Insultos, burlas o trato agresivo hacia otras personas.',
  },
  {
    value: 'DESINFORMACION_LSN',
    label: 'Información incorrecta sobre el LSN',
    helper: 'Datos erróneos sobre señas, leyes o la comunidad Sorda.',
  },
  {
    value: 'SPAM',
    label: 'Publicidad o mensajes repetidos',
    helper: 'Contenido comercial o repetición sin aporte al tema.',
  },
  {
    value: 'OTRO',
    label: 'Otro motivo',
    helper: 'Cualquier otra situación que afecte la convivencia.',
  },
];

export function getForumTagLabel(tag: unknown): string {
  const found = FORUM_TAG_DEFINITIONS.find((item) => item.value === tag);
  return found?.label ?? 'Comunidad';
}

export function normalizeForumSearchText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return normalizeSearchText(sanitizeSearchQueryInput(raw, FORUM_BODY_MAX_LENGTH));
}

export interface ForumModerationItem {
  id: string;
  usuario_id: string;
  estado: EstadoContenidoForo | string;
}

export function isContentVisibleToViewer(
  item: { estado?: unknown; usuario_id?: unknown } | null | undefined,
  viewerUserId?: string | null,
): boolean {
  if (!item || !isValidForumStatus(item.estado)) {
    return false;
  }
  if (item.estado === 'ELIMINADO') {
    return false;
  }
  if (item.estado === 'ACTIVO') {
    return true;
  }
  const cleanViewerId =
    typeof viewerUserId === 'string' ? viewerUserId.trim() : '';
  const cleanAuthorId =
    typeof item.usuario_id === 'string' ? item.usuario_id.trim() : '';
  return cleanViewerId.length > 0 && cleanViewerId === cleanAuthorId;
}

export interface ForumFilterableThread {
  id: string;
  usuario_id: string;
  titulo: string;
  cuerpo: string;
  extracto?: string;
  etiqueta: EtiquetaForo | string;
  estado: EstadoContenidoForo | string;
  votos_count?: number;
  created_at: string;
  autor_alias?: string;
}

export interface FilterForumThreadsInput<T extends ForumFilterableThread> {
  threads: readonly T[];
  tagFilter: ForumTagFilter;
  query: string;
  viewerUserId?: string | null;
  userVotes?: Readonly<Record<string, TipoVoto>>;
  searchIndex?: ReadonlyMap<string, string>;
  sortOrder?: ForumSortOrder;
  dateRange?: ForumDateRangeFilter;
  onlyPositiveVotes?: boolean;
  nowMs?: number;
}

function parseTimestampSafe(raw: unknown): number {
  if (typeof raw !== 'string' || raw.trim().length === 0) return 0;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

export function buildForumSearchText(thread: ForumFilterableThread): string {
  return normalizeForumSearchText(
    `${thread.titulo ?? ''} ${thread.cuerpo ?? ''} ${thread.extracto ?? ''} ${thread.autor_alias ?? ''} ${getForumTagLabel(thread.etiqueta)}`,
  );
}

export function buildForumSearchIndex<T extends ForumFilterableThread>(
  threads: readonly T[],
): Map<string, string> {
  const index = new Map<string, string>();
  for (const thread of threads) {
    if (thread && typeof thread.id === 'string' && thread.id.trim().length > 0) {
      index.set(thread.id, buildForumSearchText(thread));
    }
  }
  return index;
}

export function filterForumThreads<T extends ForumFilterableThread>({
  threads,
  tagFilter,
  query,
  viewerUserId,
  userVotes,
  searchIndex,
  sortOrder = 'RECIENTES',
  dateRange = 'ALL',
  onlyPositiveVotes = false,
  nowMs = Date.now(),
}: FilterForumThreadsInput<T>): T[] {
  const normalizedQuery = normalizeForumSearchText(
    sanitizeSearchQueryInput(query, FORUM_SEARCH_QUERY_MAX_LENGTH),
  );
  const cleanViewerId =
    typeof viewerUserId === 'string' ? viewerUserId.trim() : '';
  const bounds = resolveManaguaDateRangeBounds(dateRange, nowMs);
  const fromMs = bounds.fromIso ? Date.parse(bounds.fromIso) : null;
  const toMs = bounds.toIso ? Date.parse(bounds.toIso) : null;

  return threads
    .filter((thread): thread is T => {
      if (!thread || typeof thread.id !== 'string' || thread.id.trim().length === 0) {
        return false;
      }
      if (!isContentVisibleToViewer(thread, viewerUserId)) {
        return false;
      }

      if (tagFilter === 'LIKED') {
        if (
          !cleanViewerId ||
          !userVotes ||
          userVotes[thread.id] !== 'UP'
        ) {
          return false;
        }
      } else if (tagFilter === 'MY_POSTS') {
        if (!cleanViewerId || thread.usuario_id !== cleanViewerId) {
          return false;
        }
      } else if (tagFilter !== 'ALL' && thread.etiqueta !== tagFilter) {
        return false;
      }

      if (onlyPositiveVotes && (typeof thread.votos_count !== 'number' || thread.votos_count <= 0)) {
        return false;
      }

      if (fromMs !== null || toMs !== null) {
        const createdMs = parseTimestampSafe(thread.created_at);
        if (fromMs !== null && createdMs < fromMs) return false;
        if (toMs !== null && createdMs > toMs) return false;
      }

      if (!normalizedQuery) {
        return true;
      }

      const haystack = searchIndex?.get(thread.id) ?? buildForumSearchText(thread);
      return haystack.includes(normalizedQuery);
    })
    .slice()
    .sort((a, b) => {
      if (sortOrder === 'ANTIGUOS') {
        const diff = parseTimestampSafe(a.created_at) - parseTimestampSafe(b.created_at);
        return diff !== 0 ? diff : a.id.localeCompare(b.id);
      }
      if (sortOrder === 'MAS_VOTADOS') {
        const votesA = typeof a.votos_count === 'number' && Number.isFinite(a.votos_count) ? a.votos_count : 0;
        const votesB = typeof b.votos_count === 'number' && Number.isFinite(b.votos_count) ? b.votos_count : 0;
        if (votesB !== votesA) return votesB - votesA;
      }
      const diff = parseTimestampSafe(b.created_at) - parseTimestampSafe(a.created_at);
      return diff !== 0 ? diff : b.id.localeCompare(a.id);
    });
}

export interface ForumCommentNode<T> {
  comment: T;
  replies: T[];
}

export interface ForumHierarchicalComment {
  id: string;
  hilo_id: string;
  comentario_padre_id: string | null;
  usuario_id: string;
  estado: EstadoContenidoForo | string;
  created_at: string;
}

export function resolveCommentDepth(
  comment: Pick<ForumHierarchicalComment, 'id' | 'comentario_padre_id'>,
  commentsById: ReadonlyMap<string, Pick<ForumHierarchicalComment, 'id' | 'comentario_padre_id'>>,
): number {
  if (!comment.comentario_padre_id) {
    return 1;
  }
  const parent = commentsById.get(comment.comentario_padre_id);
  if (!parent) {
    return 3;
  }
  return parent.comentario_padre_id ? 3 : 2;
}

export function buildCommentTree<T extends ForumHierarchicalComment>(
  comments: readonly T[],
  viewerUserId?: string | null,
): ForumCommentNode<T>[] {
  const validComments = comments.filter(
    (item): item is T =>
      Boolean(item) &&
      typeof item.id === 'string' &&
      item.id.trim().length > 0 &&
      isContentVisibleToViewer(item, viewerUserId),
  );

  const visibleById = new Map<string, T>();
  for (const item of validComments) {
    visibleById.set(item.id, item);
  }

  const roots = validComments
    .filter((item) => !item.comentario_padre_id)
    .sort((a, b) => parseTimestampSafe(a.created_at) - parseTimestampSafe(b.created_at));

  const repliesByParent = new Map<string, T[]>();
  for (const item of validComments) {
    const parentId = item.comentario_padre_id;
    if (!parentId) continue;
    const parent = visibleById.get(parentId);
    // Evita respuestas huérfanas o de nivel 3 si el padre fue eliminado/oculto o ya es nivel 2
    if (!parent || parent.comentario_padre_id) continue;
    const bucket = repliesByParent.get(parentId);
    if (bucket) {
      bucket.push(item);
    } else {
      repliesByParent.set(parentId, [item]);
    }
  }

  return roots.map((root) => {
    const replies = (repliesByParent.get(root.id) ?? [])
      .slice()
      .sort((a, b) => parseTimestampSafe(a.created_at) - parseTimestampSafe(b.created_at));
    return {
      comment: root,
      replies,
    };
  });
}

export function canReplyToComment(params: {
  thread: { id: string; estado: EstadoContenidoForo | string } | null | undefined;
  parentComment?: Pick<
    ForumHierarchicalComment,
    'id' | 'hilo_id' | 'comentario_padre_id' | 'estado'
  > | null;
}): { allowed: true } | { allowed: false; reason: string; message: string } {
  const { thread, parentComment } = params;
  if (!thread || thread.estado !== 'ACTIVO') {
    return {
      allowed: false,
      reason: 'THREAD_NOT_ACTIVE',
      message: 'Esta publicación no acepta nuevas respuestas en este momento.',
    };
  }

  if (!parentComment) {
    return { allowed: true };
  }

  if (parentComment.hilo_id !== thread.id) {
    return {
      allowed: false,
      reason: 'THREAD_MISMATCH',
      message: 'El comentario seleccionado no pertenece a esta publicación.',
    };
  }

  if (parentComment.estado !== 'ACTIVO') {
    return {
      allowed: false,
      reason: 'PARENT_NOT_ACTIVE',
      message: 'No es posible responder a un comentario que fue eliminado o está en revisión.',
    };
  }

  if (parentComment.comentario_padre_id) {
    return {
      allowed: false,
      reason: 'MAX_DEPTH',
      message:
        'Las respuestas tienen un máximo de 2 niveles para mantener la conversación ordenada.',
    };
  }

  return { allowed: true };
}

export type EditEligibilityReason =
  | 'UNAUTHENTICATED'
  | 'NOT_AUTHOR'
  | 'NOT_ACTIVE'
  | 'INVALID_DATE'
  | 'WINDOW_EXPIRED';

export type EditEligibilityResult =
  | {
      allowed: true;
      remainingMs: number;
      remainingMinutes: number;
    }
  | {
      allowed: false;
      reason: EditEligibilityReason;
      message: string;
    };

export function canEditForumContent(
  params: {
    authorId?: string | null;
    currentUserId?: string | null;
    isAuthenticated: boolean;
    estado?: EstadoContenidoForo | string | null;
    createdAt?: string | null;
  },
  nowMs: number = Date.now(),
  windowMs: number = FORUM_EDIT_WINDOW_MS,
): EditEligibilityResult {
  if (!params.isAuthenticated || !params.currentUserId?.trim()) {
    return {
      allowed: false,
      reason: 'UNAUTHENTICATED',
      message: 'Inicia sesión con tu cuenta para poder editar tus publicaciones.',
    };
  }

  if (params.authorId?.trim() !== params.currentUserId.trim()) {
    return {
      allowed: false,
      reason: 'NOT_AUTHOR',
      message: 'Solo puedes editar publicaciones o comentarios creados por ti.',
    };
  }

  if (params.estado !== 'ACTIVO') {
    return {
      allowed: false,
      reason: 'NOT_ACTIVE',
      message: 'Este contenido ya no está activo y no se puede editar.',
    };
  }

  if (typeof params.createdAt !== 'string' || params.createdAt.trim().length === 0) {
    return {
      allowed: false,
      reason: 'INVALID_DATE',
      message: 'No pudimos verificar la fecha de creación para habilitar la edición.',
    };
  }

  const createdMs = Date.parse(params.createdAt);
  if (!Number.isFinite(createdMs) || !Number.isFinite(nowMs)) {
    return {
      allowed: false,
      reason: 'INVALID_DATE',
      message: 'No pudimos verificar la fecha de creación para habilitar la edición.',
    };
  }

  const CLOCK_SKEW_TOLERANCE_MS = 5 * 60 * 1000;
  const rawElapsedMs = nowMs - createdMs;
  if (rawElapsedMs < -CLOCK_SKEW_TOLERANCE_MS || rawElapsedMs > windowMs) {
    return {
      allowed: false,
      reason: 'WINDOW_EXPIRED',
      message:
        'El tiempo límite de 15 minutos para editar ya venció.',
    };
  }

  const elapsedMs = Math.max(0, rawElapsedMs);
  const remainingMs = Math.max(0, windowMs - elapsedMs);
  return {
    allowed: true,
    remainingMs,
    remainingMinutes: Math.max(1, Math.ceil(remainingMs / 60000)),
  };
}

export function canDeleteForumContent(params: {
  authorId?: string | null;
  currentUserId?: string | null;
  isAuthenticated: boolean;
  estado?: EstadoContenidoForo | string | null;
}): { allowed: true } | { allowed: false; message: string } {
  if (!params.isAuthenticated || !params.currentUserId?.trim()) {
    return {
      allowed: false,
      message: 'Inicia sesión con tu cuenta para eliminar tus publicaciones.',
    };
  }
  if (params.authorId?.trim() !== params.currentUserId.trim()) {
    return {
      allowed: false,
      message: 'Solo puedes eliminar publicaciones o comentarios creados por ti.',
    };
  }
  if (params.estado === 'ELIMINADO') {
    return {
      allowed: false,
      message: 'Esta publicación ya fue eliminada.',
    };
  }
  return { allowed: true };
}

export type ReportEligibilityResult =
  | { allowed: true }
  | {
      allowed: false;
      reason: 'UNAUTHENTICATED' | 'SELF_REPORT' | 'DUPLICATE_REPORT' | 'NOT_ACTIVE';
      message: string;
    };

export function canReportForumContent(params: {
  authorId?: string | null;
  reporterUserId?: string | null;
  isAuthenticated: boolean;
  estado?: EstadoContenidoForo | string | null;
  existingReporterIds?: readonly string[];
}): ReportEligibilityResult {
  if (!params.isAuthenticated || !params.reporterUserId?.trim()) {
    return {
      allowed: false,
      reason: 'UNAUTHENTICATED',
      message: 'Inicia sesión con tu cuenta para reportar contenido.',
    };
  }

  const cleanReporter = params.reporterUserId.trim();
  const cleanAuthor = params.authorId?.trim() ?? '';

  if (cleanAuthor && cleanAuthor === cleanReporter) {
    return {
      allowed: false,
      reason: 'SELF_REPORT',
      message: 'No puedes reportar tu propia publicación o comentario.',
    };
  }

  if (params.estado !== 'ACTIVO') {
    return {
      allowed: false,
      reason: 'NOT_ACTIVE',
      message: 'Este contenido ya no está disponible para reportes.',
    };
  }

  const alreadyReported = (params.existingReporterIds ?? []).some(
    (id) => typeof id === 'string' && id.trim() === cleanReporter,
  );
  if (alreadyReported) {
    return {
      allowed: false,
      reason: 'DUPLICATE_REPORT',
      message: 'Ya enviaste un reporte para este contenido. Gracias por ayudar a cuidar el espacio.',
    };
  }

  return { allowed: true };
}

export interface ReportEvaluationResult {
  accepted: boolean;
  reason?: 'UNAUTHENTICATED' | 'SELF_REPORT' | 'DUPLICATE_REPORT' | 'NOT_ACTIVE';
  message: string;
  reporters: string[];
  reportCount: number;
  nextStatus: EstadoContenidoForo;
  becamePreventivelyHidden: boolean;
}

export function evaluateForumReport(params: {
  authorId?: string | null;
  reporterUserId?: string | null;
  isAuthenticated: boolean;
  estado?: EstadoContenidoForo | string | null;
  existingReporterIds?: readonly string[];
}): ReportEvaluationResult {
  const cleanExisting = Array.from(
    new Set(
      (params.existingReporterIds ?? [])
        .filter((id): id is string => typeof id === 'string')
        .map((id) => id.trim())
        .filter((id) => id.length > 0),
    ),
  );
  const currentStatus: EstadoContenidoForo = isValidForumStatus(params.estado)
    ? params.estado
    : 'ACTIVO';

  const check = canReportForumContent({
    authorId: params.authorId,
    reporterUserId: params.reporterUserId,
    isAuthenticated: params.isAuthenticated,
    estado: currentStatus,
    existingReporterIds: cleanExisting,
  });

  if (!check.allowed) {
    return {
      accepted: false,
      reason: check.reason,
      message: check.message,
      reporters: cleanExisting,
      reportCount: cleanExisting.length,
      nextStatus: currentStatus,
      becamePreventivelyHidden: false,
    };
  }

  const reporterId = params.reporterUserId!.trim();
  const nextReporters = [...cleanExisting, reporterId];
  const reachedThreshold =
    nextReporters.length >= FORUM_REPORT_THRESHOLD && currentStatus === 'ACTIVO';

  return {
    accepted: true,
    message: reachedThreshold
      ? 'Reporte enviado. Por acumulación de reportes, este contenido se ocultó preventivamente para revisión.'
      : 'Reporte enviado. Gracias por contribuir a una convivencia respetuosa.',
    reporters: nextReporters,
    reportCount: nextReporters.length,
    nextStatus: reachedThreshold ? 'OCULTO_PREVENTIVO' : currentStatus,
    becamePreventivelyHidden: reachedThreshold,
  };
}

/**
 * Orientación léxica pedagógica no punitiva (Diseño §8.5):
 * orienta con amabilidad sin bloquear al usuario salvo que deje campos inválidos.
 */
export function checkPedagogicalLexicon(text: string): string | null {
  const normalized = normalizeForumSearchText(text);
  if (!normalized) return null;

  if (/\bsordomud[oa]s?\b/.test(normalized) || /\bmud[oa]s?\b/.test(normalized)) {
    return 'Sugerencia respetuosa: en lugar de «sordomudo», en LSN se prefiere «persona Sorda» o «comunidad Sorda».';
  }
  if (/\bdiscapacitado\s+auditiv[oa]\b/.test(normalized)) {
    return 'Sugerencia respetuosa: se recomienda decir «persona Sorda» para reconocer su identidad lingüística y cultural.';
  }
  if (/\blengua\s+de\s+senas\b/.test(normalized)) {
    return 'Sugerencia de identidad: en Nicaragua se denomina oficialmente Lenguaje de Señas Nicaragüense (LSN).';
  }
  if (/\b(?:persona|personas|comunidad)\s+sord[oa]s?\b/.test(text)) {
    return 'Sugerencia de identidad: escribe «Sorda» o «Sordo» con «S» mayúscula para reconocer la identidad cultural de la comunidad Sorda.';
  }
  return null;
}

export interface ThreadDraftValidationResult {
  valid: boolean;
  errors: {
    titulo?: string;
    cuerpo?: string;
    etiqueta?: string;
  };
  pedagogicalNotice: string | null;
  sanitizedTitle: string;
  sanitizedBody: string;
}

export function validateThreadDraft(input: {
  titulo: string;
  cuerpo: string;
  etiqueta: unknown;
}): ThreadDraftValidationResult {
  const titulo = sanitizeForumText(input.titulo);
  const cuerpo = sanitizeForumText(input.cuerpo);
  const errors: ThreadDraftValidationResult['errors'] = {};

  if (titulo.length < FORUM_TITLE_MIN_LENGTH) {
    errors.titulo = `Escribe un título claro de al menos ${FORUM_TITLE_MIN_LENGTH} caracteres.`;
  } else if (titulo.length > FORUM_TITLE_MAX_LENGTH) {
    errors.titulo = `El título no puede superar los ${FORUM_TITLE_MAX_LENGTH} caracteres.`;
  } else if (hasUnsafeForumLink(titulo)) {
    errors.titulo = 'Elimina enlaces no seguros del título antes de publicar.';
  }

  if (cuerpo.length < FORUM_BODY_MIN_LENGTH) {
    errors.cuerpo = 'Escribe el mensaje o duda que deseas compartir.';
  } else if (cuerpo.length > FORUM_BODY_MAX_LENGTH) {
    errors.cuerpo = `El mensaje no puede superar los ${FORUM_BODY_MAX_LENGTH} caracteres.`;
  } else if (hasUnsafeForumLink(cuerpo)) {
    errors.cuerpo = 'Por seguridad, usa únicamente enlaces web normales (https://) o texto plano.';
  }

  if (!isValidForumTag(input.etiqueta)) {
    errors.etiqueta = 'Elige una temática para tu publicación.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    pedagogicalNotice: checkPedagogicalLexicon(`${titulo} ${cuerpo}`),
    sanitizedTitle: titulo,
    sanitizedBody: cuerpo,
  };
}

export interface CommentDraftValidationResult {
  valid: boolean;
  error?: string;
  pedagogicalNotice: string | null;
  sanitizedContent: string;
}

export function validateCommentDraft(contenido: string): CommentDraftValidationResult {
  const clean = sanitizeForumText(contenido);
  let error: string | undefined;

  if (clean.length < FORUM_COMMENT_MIN_LENGTH) {
    error = 'Escribe un comentario antes de enviar.';
  } else if (clean.length > FORUM_COMMENT_MAX_LENGTH) {
    error = `El comentario no puede superar los ${FORUM_COMMENT_MAX_LENGTH} caracteres.`;
  } else if (hasUnsafeForumLink(clean)) {
    error = 'Por seguridad, usa únicamente enlaces web normales (https://) o texto plano.';
  }

  return {
    valid: !error,
    error,
    pedagogicalNotice: checkPedagogicalLexicon(clean),
    sanitizedContent: clean,
  };
}

export interface ReportDetailValidationResult {
  valid: boolean;
  error?: string;
  sanitizedDetail: string | null;
}

export function validateReportDetail(
  motivo: MotivoReporte,
  rawDetail?: string | null,
): ReportDetailValidationResult {
  const clean = sanitizeForumText(rawDetail);
  if (motivo === 'OTRO') {
    if (clean.length < FORUM_REPORT_DETAIL_MIN_LENGTH) {
      return {
        valid: false,
        error: `Describe brevemente el motivo (al menos ${FORUM_REPORT_DETAIL_MIN_LENGTH} caracteres).`,
        sanitizedDetail: null,
      };
    }
  } else if (clean.length > 0 && clean.length < FORUM_REPORT_DETAIL_MIN_LENGTH) {
    return {
      valid: false,
      error: `Si agregas un detalle, escribe al menos ${FORUM_REPORT_DETAIL_MIN_LENGTH} caracteres.`,
      sanitizedDetail: null,
    };
  }
  if (clean.length > FORUM_REPORT_DETAIL_MAX_LENGTH) {
    return {
      valid: false,
      error: `El detalle no puede superar los ${FORUM_REPORT_DETAIL_MAX_LENGTH} caracteres.`,
      sanitizedDetail: null,
    };
  }
  if (clean.length > 0 && hasUnsafeForumLink(clean)) {
    return {
      valid: false,
      error: 'Por seguridad, evita incluir enlaces no seguros en el reporte.',
      sanitizedDetail: null,
    };
  }
  return {
    valid: true,
    sanitizedDetail: clean.length > 0 ? clean : null,
  };
}

export function formatForumRelativeTime(
  isoDate: unknown,
  nowMs: number = Date.now(),
): string {
  if (typeof isoDate !== 'string' || isoDate.trim().length === 0) {
    return 'Reciente';
  }
  const createdMs = Date.parse(isoDate);
  if (!Number.isFinite(createdMs) || !Number.isFinite(nowMs)) {
    return 'Reciente';
  }
  const diffMs = Math.max(0, nowMs - createdMs);
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Hace un momento';
  if (minutes < 60) {
    return minutes === 1 ? 'Hace 1 min' : `Hace ${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return hours === 1 ? 'Hace 1 hora' : `Hace ${hours} horas`;
  }
  const days = Math.floor(hours / 24);
  if (days < 30) {
    return days === 1 ? 'Hace 1 día' : `Hace ${days} días`;
  }
  const shifted = new Date(createdMs - MANAGUA_OFFSET_MS);
  const monthNames = [
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];
  return `${shifted.getUTCDate()} ${monthNames[shifted.getUTCMonth()] ?? ''} ${shifted.getUTCFullYear()}`.trim();
}

export function wasForumContentEdited(
  createdAt?: string | null,
  updatedAt?: string | null,
): boolean {
  if (typeof createdAt !== 'string' || typeof updatedAt !== 'string') {
    return false;
  }
  const createdMs = Date.parse(createdAt);
  const updatedMs = Date.parse(updatedAt);
  if (!Number.isFinite(createdMs) || !Number.isFinite(updatedMs)) {
    return false;
  }
  return updatedMs - createdMs >= 2000;
}
