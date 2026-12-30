import { MANAGUA_OFFSET_MS, MS_PER_DAY } from '@/core/constants';
import type {
  EstadoContenidoForo,
  EtiquetaForo,
  TipoVoto,
} from '@/data/supabase/types';
import { toManaguaDateKey } from '@/utils/dates';

export const FORUM_EDIT_WINDOW_MS = 15 * 60 * 1000;
export const FORUM_REPORT_THRESHOLD = 3;
export const FORUM_MAX_COMMENT_DEPTH = 2;

export const FORUM_TITLE_MIN_LENGTH = 5;
export const FORUM_TITLE_MAX_LENGTH = 150;
export const FORUM_BODY_MIN_LENGTH = 1;
export const FORUM_BODY_MAX_LENGTH = 5000;
export const FORUM_COMMENT_MIN_LENGTH = 1;
export const FORUM_COMMENT_MAX_LENGTH = 2000;
export const FORUM_COMMENT_LIMIT = 100;

export const FORUM_REPORT_DETAIL_MIN_LENGTH = 5;
export const FORUM_REPORT_DETAIL_MAX_LENGTH = 300;
export const FORUM_SEARCH_QUERY_MAX_LENGTH = 100;
export const FORUM_DEFAULT_AUTHOR_ALIAS = 'Aprendiz EnSeñas';
export const FORUM_UNSAFE_LINK_ERROR_MESSAGE =
  'Por seguridad, usa únicamente enlaces web normales (https://) o texto plano.';

export type ForumSortOrder = 'RECIENTES' | 'ANTIGUOS' | 'MAS_VOTADOS';
export type ForumDateRangeFilter = 'ALL' | 'TODAY' | 'DAYS_7' | 'DAYS_30';

export interface VoteTransitionResult {
  nextVote: TipoVoto | null;
  delta: number;
  nextCount: number;
}

const CONTROL_CHARS_EXCEPT_NEWLINE_TAB = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const ALL_CONTROL_CHARS = /[\u0000-\u001F\u007F]/g;
const ZERO_WIDTH_UNICODE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;
const UNSAFE_SCHEME_PATTERN = /(?:^|[\s(<"'])(?:javascript|data|file)\s*:/i;

export function isValidForumTag(value: unknown): value is EtiquetaForo {
  return (
    value === 'COMUNIDAD' ||
    value === 'DUDAS_SENAS' ||
    value === 'CONSEJOS' ||
    value === 'EXPERIENCIAS'
  );
}

export function isValidForumStatus(value: unknown): value is EstadoContenidoForo {
  return (
    value === 'ACTIVO' ||
    value === 'OCULTO_PREVENTIVO' ||
    value === 'ELIMINADO'
  );
}

export function isValidForumSortOrder(value: unknown): value is ForumSortOrder {
  return value === 'RECIENTES' || value === 'ANTIGUOS' || value === 'MAS_VOTADOS';
}

/**
 * Limpia caracteres de control, Unicode de ancho cero y saltos de línea excesivos
 * sin alterar la legibilidad natural del texto escrito por el usuario.
 */
export function sanitizeForumText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(ZERO_WIDTH_UNICODE, '')
    .replace(CONTROL_CHARS_EXCEPT_NEWLINE_TAB, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
}

/**
 * Limpia una consulta de búsqueda eliminando caracteres invisibles o de control
 * y limitando su longitud para proteger el rendimiento en móvil y servidor.
 */
export function sanitizeSearchQueryInput(
  raw: unknown,
  maxLength: number = FORUM_SEARCH_QUERY_MAX_LENGTH,
): string {
  if (typeof raw !== 'string') return '';
  const safeMax = Number.isFinite(maxLength) && maxLength > 0 ? Math.trunc(maxLength) : FORUM_SEARCH_QUERY_MAX_LENGTH;
  return raw
    .replace(ZERO_WIDTH_UNICODE, '')
    .replace(ALL_CONTROL_CHARS, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, safeMax);
}

/**
 * Detecta enlaces potencialmente inseguros (javascript:, data:, file:) en texto libre.
 */
export function hasUnsafeForumLink(raw: unknown): boolean {
  if (typeof raw !== 'string' || raw.length === 0) return false;
  const stripped = raw.replace(ZERO_WIDTH_UNICODE, '').replace(ALL_CONTROL_CHARS, '');
  return UNSAFE_SCHEME_PATTERN.test(stripped);
}

/**
 * Calcula la transición atómica de un voto según la regla de voto único (UP/DOWN)
 * del Foro comunitario.
 */
export function computeVoteDelta(
  currentVote: TipoVoto | null,
  requestedVote: TipoVoto,
): { nextVote: TipoVoto | null; delta: number } {
  if (!currentVote) {
    return {
      nextVote: requestedVote,
      delta: requestedVote === 'UP' ? 1 : -1,
    };
  }
  if (currentVote === requestedVote) {
    return {
      nextVote: null,
      delta: currentVote === 'UP' ? -1 : 1,
    };
  }
  return {
    nextVote: requestedVote,
    delta: requestedVote === 'UP' ? 2 : -2,
  };
}

/**
 * Replica exactamente las reglas de `public.sync_votos()` en PostgreSQL:
 * máximo un voto activo (`UP` o `DOWN`) por usuario y contenido.
 */
export function applyVoteTransition(
  currentVote: TipoVoto | null,
  requestedVote: TipoVoto,
  currentCount: number,
): VoteTransitionResult {
  const safeCount = Number.isFinite(currentCount) ? Math.trunc(currentCount) : 0;
  const { nextVote, delta } = computeVoteDelta(currentVote, requestedVote);
  return {
    nextVote,
    delta,
    nextCount: safeCount + delta,
  };
}

/**
 * Calcula los límites ISO UTC exactos para rangos de fecha calendario en
 * America/Managua (UTC-6 fijo, sin horario de verano).
 */
export function resolveManaguaDateRangeBounds(
  range: ForumDateRangeFilter,
  nowMs: number = Date.now(),
): { fromIso: string | null; toIso: string | null } {
  if (range === 'ALL' || !Number.isFinite(nowMs)) {
    return { fromIso: null, toIso: null };
  }
  const todayKey = toManaguaDateKey(nowMs);
  const [year, month, day] = todayKey.split('-').map(Number);
  const startOfTodayUtcMs = Date.UTC(year, month - 1, day) + MANAGUA_OFFSET_MS;
  const endOfTodayUtcMs = startOfTodayUtcMs + MS_PER_DAY - 1;

  const daysBack = range === 'TODAY' ? 0 : range === 'DAYS_7' ? 6 : 29;
  const startRangeUtcMs = startOfTodayUtcMs - daysBack * MS_PER_DAY;

  return {
    fromIso: new Date(startRangeUtcMs).toISOString(),
    toIso: new Date(endOfTodayUtcMs).toISOString(),
  };
}
