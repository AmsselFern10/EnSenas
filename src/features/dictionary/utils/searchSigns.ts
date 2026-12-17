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

const COMPLEMENTARY_CATEGORY_IDS = new Set([
  '10000000-0000-4000-8000-000000000005', // Colores
  '10000000-0000-4000-8000-000000000008', // Lugares
  '10000000-0000-4000-8000-000000000009', // Transporte
  '10000000-0000-4000-8000-000000000010', // Aula
]);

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
    COMPLEMENTARY_CATEGORY_IDS.has(category.id) ||
    COMPLEMENTARY_CATEGORY_NAMES.has(normalizeSearchText(category.nombre)) ||
    category.grupo === 'ENTORNO'
  ) {
    return 'COMPLEMENTARIAS';
  }
  return 'BASE';
}

export { normalizeSearchText };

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
    (sena) => sena.activo && sena.categoria_id === categoryId && sena.soporta_camara,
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

export function shouldShowRedundantSubtitle(
  glosa: string,
  nombreComun: string,
): boolean {
  const cleanGlosa = normalizeSearchText(glosa);
  const cleanNombre = normalizeSearchText(nombreComun);
  if (!cleanNombre) return false;
  return cleanGlosa !== cleanNombre;
}

export interface FilterSignsInput {
  senas: readonly Sena[];
  categorias: readonly Categoria[];
  favorites: readonly string[];
  categoryId?: string;
  group?: DictionaryFilterGroup;
  query?: string;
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
}: FilterSignsInput): Sena[] {
  const normQuery = normalizeSearchText(query);
  const favoritesSet = new Set(favorites);
  const categoryMap = buildCategoryMap(categorias);

  return senas
    .filter((sena) => {
      if (!sena.activo) return false;
      if (categoryId && sena.categoria_id !== categoryId) return false;

      const cat = categoryMap.get(sena.categoria_id);
      if (cat && !cat.activo) return false;

      if (group === 'FAVORITAS') {
        if (!favoritesSet.has(sena.id)) return false;
      } else if (group === 'CON_CAMARA') {
        if (!sena.soporta_camara) return false;
      } else if (group === 'BASE' || group === 'COMPLEMENTARIAS') {
        if (!cat || getCategoryClassification(cat) !== group) return false;
      } else if (group !== 'TODAS') {
        if (!cat || cat.grupo !== group) return false;
      }

      if (!normQuery) return true;

      const fields = [
        sena.glosa,
        sena.nombre_comun,
        sena.definicion ?? '',
        cat?.nombre ?? '',
      ];
      return fields.some((field) => normalizeSearchText(field).includes(normQuery));
    })
    .slice()
    .sort((a, b) => {
      if (categoryId) {
        const orderCmp = a.orden_en_categoria - b.orden_en_categoria;
        if (orderCmp !== 0) return orderCmp;
      } else {
        const catOrderA = categoryMap.get(a.categoria_id)?.orden ?? 999;
        const catOrderB = categoryMap.get(b.categoria_id)?.orden ?? 999;
        if (catOrderA !== catOrderB) return catOrderA - catOrderB;
        const orderCmp = a.orden_en_categoria - b.orden_en_categoria;
        if (orderCmp !== 0) return orderCmp;
      }
      return normalizeSearchText(a.glosa).localeCompare(normalizeSearchText(b.glosa));
    });
}

export interface FilterCategoriesInput {
  categorias: readonly Categoria[];
  senas: readonly Sena[];
  favorites: readonly string[];
  group?: DictionaryFilterGroup;
  query?: string;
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
        if (!categorySupportsCamera(cat.id, senas)) return false;
      } else if (group === 'BASE' || group === 'COMPLEMENTARIAS') {
        if (getCategoryClassification(cat) !== group) return false;
      } else if (group !== 'TODAS' && cat.grupo !== group) {
        return false;
      }

      if (!normQuery) return true;
      if (normalizeSearchText(cat.nombre).includes(normQuery)) return true;

      return senas.some(
        (s) =>
          s.activo &&
          s.categoria_id === cat.id &&
          (normalizeSearchText(s.glosa).includes(normQuery) ||
            normalizeSearchText(s.nombre_comun).includes(normQuery) ||
            normalizeSearchText(s.definicion ?? '').includes(normQuery)),
      );
    })
    .slice()
    .sort((a, b) => a.orden - b.orden);
}
