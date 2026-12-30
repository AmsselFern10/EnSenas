import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  isActiveCameraModelCategoryName,
  isCameraEnabledCategoryName,
} from '@/ai/contract';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { useSessionStore } from '@/store/useSessionStore';
import {
  buildCategoryMap,
  buildSignSearchIndex,
  categorySupportsCamera,
  countActiveFavorites,
  type DictionaryFilterGroup,
  filterCategories,
  filterSigns,
  isValidDictionaryGroup,
} from '../utils/searchSigns';

export const DICTIONARY_SEARCH_DEBOUNCE_MS = 150;

export interface UseDictionaryCatalogOptions {
  categoryId?: string;
  initialGroup?: string;
  initialQuery?: string;
}

export function useDictionaryCatalog({
  categoryId,
  initialGroup,
  initialQuery,
}: UseDictionaryCatalogOptions = {}) {
  const categorias = useDictionaryStore((s) => s.categorias);
  const senas = useDictionaryStore((s) => s.senas);
  const favorites = useDictionaryStore((s) => s.favorites);
  const hydrated = useDictionaryStore((s) => s.hydrated);
  const hydrateCatalog = useDictionaryStore((s) => s.hydrateCatalog);
  const toggleFavoriteInStore = useDictionaryStore((s) => s.toggleFavorite);
  const session = useSessionStore((s) => s.session);

  const [selectedGroup, setSelectedGroup] = useState<DictionaryFilterGroup>(() =>
    initialGroup && isValidDictionaryGroup(initialGroup) ? initialGroup : 'TODAS',
  );
  const [searchQuery, setSearchQuery] = useState<string>(() => initialQuery ?? '');
  const [debouncedQuery, setDebouncedQuery] = useState<string>(
    () => initialQuery ?? '',
  );

  useEffect(() => {
    if (initialGroup && isValidDictionaryGroup(initialGroup)) {
      setSelectedGroup(initialGroup);
    } else if (initialGroup === undefined) {
      setSelectedGroup('TODAS');
    }
  }, [initialGroup]);

  useEffect(() => {
    if (typeof initialQuery === 'string' && initialQuery.trim().length > 0) {
      setSearchQuery(initialQuery);
      setDebouncedQuery(initialQuery);
    } else if (initialQuery === undefined) {
      setSearchQuery('');
      setDebouncedQuery('');
    }
  }, [initialQuery]);

  useEffect(() => {
    if (searchQuery.trim().length === 0) {
      setDebouncedQuery('');
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, DICTIONARY_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (!hydrated) {
      void hydrateCatalog().catch(() => {});
    }
  }, [hydrateCatalog, hydrated]);

  const categoryMap = useMemo(() => buildCategoryMap(categorias), [categorias]);

  const searchIndex = useMemo(
    () => buildSignSearchIndex(senas, categorias),
    [categorias, senas],
  );

  const favoritesSet = useMemo(() => new Set(favorites), [favorites]);

  const favoritesCount = useMemo(
    () => countActiveFavorites(favorites, senas),
    [favorites, senas],
  );

  const activeCategory = useMemo(
    () => (categoryId ? categoryMap.get(categoryId) ?? null : null),
    [categoryId, categoryMap],
  );

  const cameraCategoryIds = useMemo(() => {
    const ids = new Set<string>();
    for (const cat of categorias) {
      if (
        cat.activo === true &&
        isCameraEnabledCategoryName(cat.nombre) &&
        categorySupportsCamera(cat.id, senas)
      ) {
        ids.add(cat.id);
      }
    }
    return ids;
  }, [categorias, senas]);

  // Categorías con modelo IA activo real (para habilitar u ocultar el acceso
  // directo a cámara en tarjetas y fichas sin abrir una práctica no soportada).
  const cameraModelCategoryIds = useMemo(() => {
    const ids = new Set<string>();
    for (const cat of categorias) {
      if (
        cat.activo === true &&
        isActiveCameraModelCategoryName(cat.nombre) &&
        categorySupportsCamera(cat.id, senas)
      ) {
        ids.add(cat.id);
      }
    }
    return ids;
  }, [categorias, senas]);

  const isSearching = debouncedQuery.trim().length > 0;
  const shouldComputeCategories =
    !categoryId &&
    !isSearching &&
    selectedGroup !== 'FAVORITAS' &&
    selectedGroup !== 'CON_CAMARA';

  const activeSignsCount = useMemo(
    () => senas.reduce((count, s) => (s.activo ? count + 1 : count), 0),
    [senas],
  );

  const filteredCategories = useMemo(
    () =>
      shouldComputeCategories
        ? filterCategories({
            categorias,
            senas,
            favorites,
            group: selectedGroup,
            query: debouncedQuery,
            searchIndex,
            isCameraCategory: isCameraEnabledCategoryName,
          })
        : [],
    [
      shouldComputeCategories,
      categorias,
      senas,
      favorites,
      selectedGroup,
      debouncedQuery,
      searchIndex,
    ],
  );

  const filteredSigns = useMemo(() => {
    // En la cuadrícula de categorías no se necesita el listado de señas:
    // se evita el cómputo completo y se usa `activeSignsCount` para el subtítulo.
    if (shouldComputeCategories) return [];
    return filterSigns({
      senas,
      categorias,
      favorites,
      categoryId,
      group: categoryId ? 'TODAS' : selectedGroup,
      query: debouncedQuery,
      searchIndex,
      isCameraCategory: isCameraEnabledCategoryName,
    });
  }, [
    shouldComputeCategories,
    senas,
    categorias,
    favorites,
    categoryId,
    selectedGroup,
    debouncedQuery,
    searchIndex,
  ]);

  const toggleFavorite = useCallback(
    async (senaId: string) => {
      const isAuth = session?.mode === 'auth' && !session.needsReauth;
      await toggleFavoriteInStore(senaId, session?.userId ?? null, isAuth);
    },
    [session?.mode, session?.needsReauth, session?.userId, toggleFavoriteInStore],
  );

  const clearFilters = useCallback(() => {
    setSearchQuery('');
    setDebouncedQuery('');
    setSelectedGroup('TODAS');
  }, []);

  return {
    hydrated,
    categorias,
    senas,
    favorites,
    favoritesSet,
    favoritesCount,
    categoryMap,
    activeCategory,
    cameraCategoryIds,
    cameraModelCategoryIds,
    activeSignsCount,
    filteredCategories,
    filteredSigns,
    selectedGroup,
    setSelectedGroup,
    searchQuery,
    setSearchQuery,
    isSearching,
    effectiveQuery: debouncedQuery,
    clearFilters,
    toggleFavorite,
  };
}
