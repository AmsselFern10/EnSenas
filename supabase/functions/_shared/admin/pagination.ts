import type { AdminServiceClient } from './guard.ts';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;
export const MAX_FAQ_TARGET_PAGE_SIZE = 20;

export interface PaginationParams {
  page: number;
  pageSize: number;
  from: number;
  to: number;
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function parsePositiveInt(raw: string | null, fallback: number): number {
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

export function parsePaginationParams(
  url: URL,
  defaultSize: number = DEFAULT_PAGE_SIZE,
  maxSize: number = MAX_PAGE_SIZE,
): PaginationParams {
  const page = parsePositiveInt(url.searchParams.get('page'), 1);
  const rawSize = parsePositiveInt(url.searchParams.get('pageSize'), defaultSize);
  const pageSize = Math.max(1, Math.min(rawSize, maxSize));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  return { page, pageSize, from, to };
}

export function buildPaginatedResult<T>(
  items: T[],
  page: number,
  pageSize: number,
  total: number,
): PaginatedResult<T> {
  const safeTotal = Math.max(0, Math.floor(total));
  return {
    items,
    page,
    pageSize,
    total: safeTotal,
    totalPages: Math.max(1, Math.ceil(safeTotal / pageSize)),
  };
}

export function parseBooleanParam(raw: string | null): boolean | null {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return null;
}

export function sanitizeSearchTerm(raw: string | null, maxLen = 60): string {
  return (raw ?? '')
    .replace(/[%,()\\*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Busca IDs coincidentes sin distinción de mayúsculas ni tildes usando la RPC
 * `public.admin_buscar_ids`. Devuelve:
 *  - `null` si el término está vacío (sin filtro).
 *  - `[]` si no hay coincidencias (el llamador debe devolver página vacía).
 *  - `string[]` con los IDs coincidentes para filtrar con `.in('id', ids)`.
 */
export async function searchAccentInsensitiveIds(
  service: AdminServiceClient,
  recurso:
    | 'categorias'
    | 'senas'
    | 'modelos'
    | 'articulos'
    | 'directorio'
    | 'faq'
    | 'recursos'
    | 'hilos'
    | 'comentarios'
    | 'usuarios',
  q: string,
  limit = 500,
): Promise<string[] | null> {
  const term = q.trim();
  if (!term) return null;
  const { data, error } = await service.rpc('admin_buscar_ids', {
    p_recurso: recurso,
    p_q: term,
    p_limit: limit,
  });
  if (error) {
    console.error(`[admin-search] rpc admin_buscar_ids(${recurso}) failed:`, error.code);
    throw error;
  }
  if (data === null) return null;
  return Array.isArray(data) ? (data as string[]) : [];
}
