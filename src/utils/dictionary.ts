import type { Categoria, CategoriaGrupo, Sena } from '@/data/supabase/types';
import { normalizeSearchText } from '@/utils/text';

export type CategoryClassification = 'BASE' | 'COMPLEMENTARIAS';

export type DictionaryFilterGroup =
  | 'TODAS'
  | 'FAVORITAS'
  | CategoryClassification
  | 'CON_CAMARA'
  | CategoriaGrupo;

export interface DictionaryFilterOption {
  value: DictionaryFilterGroup;
  label: string;
}

export const DICTIONARY_FILTER_OPTIONS: readonly DictionaryFilterOption[] = [
  { value: 'TODAS', label: 'Todas' },
  { value: 'FAVORITAS', label: 'Favoritas' },
  { value: 'BASE', label: 'Base' },
  { value: 'COMPLEMENTARIAS', label: 'Complementarias' },
  { value: 'CON_CAMARA', label: 'Con cámara' },
];

const COMPLEMENTARY_CATEGORY_NAMES = new Set([
  'lugares',
  'lugares y orientacion',
  'colores',
  'transporte',
  'aula',
  'aula y clases',
]);

export function getCategoryClassification(category: Categoria): CategoryClassification {
  if (
    COMPLEMENTARY_CATEGORY_NAMES.has(normalizeSearchText(category.nombre)) ||
    category.grupo === 'ENTORNO'
  ) {
    return 'COMPLEMENTARIAS';
  }
  return 'BASE';
}

export function isValidDictionaryGroup(value: string): value is DictionaryFilterGroup {
  return (
    DICTIONARY_FILTER_OPTIONS.some((option) => option.value === value) ||
    value === 'BASICAS' ||
    value === 'INTERACCION' ||
    value === 'ENTORNO'
  );
}

export function buildCategoryMap(categorias: readonly Categoria[]): Map<string, Categoria> {
  const map = new Map<string, Categoria>();
  for (const cat of categorias) {
    map.set(cat.id, cat);
  }
  return map;
}

export function categorySupportsCamera(
  categoryId: string,
  senas: readonly Sena[],
): boolean {
  return senas.some(
    (sena) =>
      sena.activo === true &&
      sena.categoria_id === categoryId &&
      sena.soporta_camara === true,
  );
}

export function countSignsByCategory(
  categoryId: string,
  senas: readonly Sena[],
  favoritesSet?: ReadonlySet<string>,
): number {
  let count = 0;
  for (const sena of senas) {
    if (!sena.activo || sena.categoria_id !== categoryId) continue;
    if (favoritesSet && !favoritesSet.has(sena.id)) continue;
    count += 1;
  }
  return count;
}

export function countActiveFavorites(
  favorites: readonly string[],
  senas: readonly Sena[],
): number {
  if (favorites.length === 0 || senas.length === 0) return 0;
  const favSet = new Set(favorites);
  let count = 0;
  for (const sena of senas) {
    if (sena.activo && favSet.has(sena.id)) {
      count += 1;
    }
  }
  return count;
}

export function shouldShowRedundantSubtitle(
  glosa: string,
  nombreComun: string,
): boolean {
  const cleanGlosa = normalizeSearchText(glosa);
  const cleanNombre = normalizeSearchText(nombreComun);
  if (!cleanNombre) return false;
  return cleanGlosa !== cleanNombre;
}

export function buildSignSearchIndex(
  senas: readonly Sena[],
  categorias: readonly Categoria[],
): Map<string, string> {
  const categoryMap = buildCategoryMap(categorias);
  const index = new Map<string, string>();
  for (const sena of senas) {
    const catName = categoryMap.get(sena.categoria_id)?.nombre ?? '';
    index.set(
      sena.id,
      normalizeSearchText(
        `${sena.glosa} ${sena.nombre_comun} ${sena.definicion ?? ''} ${catName}`,
      ),
    );
  }
  return index;
}

export interface FilterSignsInput {
  senas: readonly Sena[];
  categorias: readonly Categoria[];
  favorites: readonly string[];
  categoryId?: string;
  group?: DictionaryFilterGroup;
  query?: string;
  searchIndex?: ReadonlyMap<string, string>;
  /** Predicado opcional para restringir qué categorías admiten cámara (p. ej. contrato de IA). */
  isCameraCategory?: (categoryName: string) => boolean;
}

/**
 * Filtra señas de forma determinista e insensible a tildes, mayúsculas y espacios extra
 * por glosa, nombre común, definición y nombre de categoría (< 100 ms en catálogo local).
 */
export function filterSigns({
  senas,
  categorias,
  favorites,
  categoryId,
  group = 'TODAS',
  query = '',
  searchIndex,
  isCameraCategory,
}: FilterSignsInput): Sena[] {
  const normQuery = normalizeSearchText(query);
  const favoritesSet = new Set(favorites);
  const categoryMap = buildCategoryMap(categorias);

  return senas
    .filter((sena) => {
      if (!sena.activo) return false;
      if (categoryId && sena.categoria_id !== categoryId) return false;

      const cat = categoryMap.get(sena.categoria_id);
      if (!cat || !cat.activo) return false;

      if (group === 'FAVORITAS') {
        if (!favoritesSet.has(sena.id)) return false;
      } else if (group === 'CON_CAMARA') {
        if (
          sena.soporta_camara !== true ||
          !cat ||
          (isCameraCategory ? !isCameraCategory(cat.nombre) : false)
        ) {
          return false;
        }
      } else if (group === 'BASE' || group === 'COMPLEMENTARIAS') {
        if (!cat || getCategoryClassification(cat) !== group) return false;
      } else if (group !== 'TODAS') {
        if (!cat || cat.grupo !== group) return false;
      }

      if (!normQuery) return true;

      const haystack =
        searchIndex?.get(sena.id) ??
        normalizeSearchText(
          `${sena.glosa} ${sena.nombre_comun} ${sena.definicion ?? ''} ${cat?.nombre ?? ''}`,
        );
      return haystack.includes(normQuery);
    })
    .slice()
    .sort((a, b) => {
      if (!categoryId) {
        const catOrderA = categoryMap.get(a.categoria_id)?.orden ?? 999;
        const catOrderB = categoryMap.get(b.categoria_id)?.orden ?? 999;
        if (catOrderA !== catOrderB) return catOrderA - catOrderB;
      }
      const orderCmp = a.orden_en_categoria - b.orden_en_categoria;
      if (orderCmp !== 0) return orderCmp;
      const glosaCmp = normalizeSearchText(a.glosa).localeCompare(
        normalizeSearchText(b.glosa),
      );
      return glosaCmp !== 0 ? glosaCmp : a.id.localeCompare(b.id);
    });
}

export interface FilterCategoriesInput {
  categorias: readonly Categoria[];
  senas: readonly Sena[];
  favorites: readonly string[];
  group?: DictionaryFilterGroup;
  query?: string;
  searchIndex?: ReadonlyMap<string, string>;
  /** Predicado opcional para restringir qué categorías admiten cámara (p. ej. contrato de IA). */
  isCameraCategory?: (categoryName: string) => boolean;
}

/**
 * Filtra las categorías activas por filtro (`Todas`, `Favoritas`, `Base`, `Complementarias` o `Con cámara`)
 * y búsqueda insensible a tildes sobre nombre de categoría o cualquiera de sus señas.
 */
export function filterCategories({
  categorias,
  senas,
  favorites,
  group = 'TODAS',
  query = '',
  searchIndex,
  isCameraCategory,
}: FilterCategoriesInput): Categoria[] {
  const normQuery = normalizeSearchText(query);
  const favoritesSet = new Set(favorites);

  return categorias
    .filter((cat) => {
      if (!cat.activo) return false;

      if (group === 'FAVORITAS') {
        const hasFavorite = senas.some(
          (s) => s.activo && s.categoria_id === cat.id && favoritesSet.has(s.id),
        );
        if (!hasFavorite) return false;
      } else if (group === 'CON_CAMARA') {
        if (
          (isCameraCategory ? !isCameraCategory(cat.nombre) : false) ||
          !categorySupportsCamera(cat.id, senas)
        ) {
          return false;
        }
      } else if (group === 'BASE' || group === 'COMPLEMENTARIAS') {
        if (getCategoryClassification(cat) !== group) return false;
      } else if (group !== 'TODAS' && cat.grupo !== group) {
        return false;
      }

      if (!normQuery) return true;
      if (normalizeSearchText(cat.nombre).includes(normQuery)) return true;

      return senas.some((s) => {
        if (!s.activo || s.categoria_id !== cat.id) return false;
        const haystack =
          searchIndex?.get(s.id) ??
          normalizeSearchText(`${s.glosa} ${s.nombre_comun} ${s.definicion ?? ''}`);
        return haystack.includes(normQuery);
      });
    })
    .slice()
    .sort((a, b) => {
      if (a.orden !== b.orden) return a.orden - b.orden;
      return a.id.localeCompare(b.id);
    });
}

/**
 * Conjunto de señas computables para métricas: la seña debe estar activa y,
 * cuando el catálogo de categorías está presente, su categoría también.
 */
export function buildActiveSenaIdSet(
  categorias: readonly Categoria[],
  senas: readonly Sena[],
): Set<string> {
  const activeCategoryIds = new Set(
    categorias.filter((cat) => cat.activo).map((cat) => cat.id),
  );
  const hasCategories = categorias.length > 0;
  const activeIds = new Set<string>();
  for (const sena of senas) {
    if (!sena.activo) continue;
    if (
      hasCategories &&
      sena.categoria_id &&
      !activeCategoryIds.has(sena.categoria_id)
    ) {
      continue;
    }
    activeIds.add(sena.id);
  }
  return activeIds;
}
