import { buildGameHref } from '@/features/practice';

export interface SignDetailLinkContext {
  group?: string | null;
  query?: string | null;
  categoryId?: string | null;
}

/**
 * Construye la ruta a la ficha de seña conservando el contexto de la lista
 * filtrada (búsqueda, favoritas, con cámara o categoría) para que las flechas
 * anterior/siguiente respeten exactamente el listado visible.
 */
export function buildSignDetailHref(
  signId: string,
  context: SignDetailLinkContext = {},
): string {
  const params = new URLSearchParams();
  const cleanGroup =
    typeof context.group === 'string' ? context.group.trim() : '';
  const cleanQuery =
    typeof context.query === 'string' ? context.query.trim() : '';
  const cleanCategoryId =
    typeof context.categoryId === 'string' ? context.categoryId.trim() : '';
  if (cleanGroup && cleanGroup !== 'TODAS') {
    params.set('group', cleanGroup);
  }
  if (cleanQuery) {
    params.set('q', cleanQuery);
  }
  if (cleanCategoryId) {
    params.set('categoryId', cleanCategoryId);
  }
  const queryString = params.toString();
  const base = `/dictionary/sign/${encodeURIComponent(signId)}`;
  return queryString ? `${base}?${queryString}` : base;
}

/**
 * CTA de Diccionario (1.2 / 1.3) hacia Minijuegos con la categoría actual ya
 * preseleccionada. Usa el modo más compatible y permite completar con el
 * catálogo si la categoría tiene pocas señas.
 */
export function buildCategoryMinigameHref(categoryId: string): string {
  return buildGameHref({
    gameMode: 'ADIVINA_SENA',
    filterScope: 'CATEGORY',
    categoryId,
    questionCount: 3,
    difficulty: 'MEDIO',
    withTimer: false,
    fillWithAll: true,
  });
}
