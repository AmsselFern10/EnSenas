import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { useSessionStore } from '@/store/useSessionStore';
import {
  buildCategoryMap,
  categorySupportsCamera,
  type DictionaryFilterGroup,
  filterCategories,
  filterSigns,
  isValidDictionaryGroup,
} from '../utils/searchSigns';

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

  useEffect(() => {
    if (initialGroup && isValidDictionaryGroup(initialGroup)) {
      setSelectedGroup(initialGroup);
    }
  }, [initialGroup]);

  useEffect(() => {
    if (typeof initialQuery === 'string') {
      setSearchQuery(initialQuery);
    }
  }, [initialQuery]);

  useEffect(() => {
    if (!hydrated) {
      void hydrateCatalog().catch(() => {});
    }
  }, [hydrateCatalog, hydrated]);

  const categoryMap = useMemo(() => buildCategoryMap(categorias), [categorias]);

  const favoritesSet = useMemo(() => new Set(favorites), [favorites]);

  const activeCategory = useMemo(
    () => (categoryId ? categoryMap.get(categoryId) ?? null : null),
    [categoryId, categoryMap],
  );

  const cameraCategoryIds = useMemo(() => {
    const ids = new Set<string>();
    for (const cat of categorias) {
      if (categorySupportsCamera(cat.id, senas)) {
        ids.add(cat.id);
      }
    }
    return ids;
  }, [categorias, senas]);

  const filteredCategories = useMemo(
    () =>
      filterCategories({
        categorias,
        senas,
        favorites,
        group: selectedGroup,
        query: searchQuery,
      }),
    [categorias, senas, favorites, selectedGroup, searchQuery],
  );

  const filteredSigns = useMemo(
    () =>
      filterSigns({
        senas,
        categorias,
        favorites,
        categoryId,
        group: categoryId ? 'TODAS' : selectedGroup,
        query: searchQuery,
      }),
    [senas, categorias, favorites, categoryId, selectedGroup, searchQuery],
  );

  const toggleFavorite = useCallback(
    async (senaId: string) => {
      const isAuth = session?.mode === 'auth' && !session.needsReauth;
      await toggleFavoriteInStore(senaId, session?.userId ?? null, isAuth);
    },
    [session?.mode, session?.needsReauth, session?.userId, toggleFavoriteInStore],
  );

  const clearFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedGroup('TODAS');
  }, []);

  const isSearching = searchQuery.trim().length > 0;

  return {
    hydrated,
    categorias,
    senas,
    favorites,
    favoritesSet,
    favoritesCount: favorites.length,
    categoryMap,
    activeCategory,
    cameraCategoryIds,
    filteredCategories,
    filteredSigns,
    selectedGroup,
    setSelectedGroup,
    searchQuery,
    setSearchQuery,
    isSearching,
    clearFilters,
    toggleFavorite,
  };
}
