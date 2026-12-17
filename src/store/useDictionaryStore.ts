import { create } from 'zustand';
import {
  dictionaryRepository,
  type LruCacheStats,
  MAX_LRU_CACHE_BYTES,
} from '@/data/repositories/dictionaryRepository';
import type {
  Categoria,
  MultimediaSena,
  Sena,
  TipoActividad,
} from '@/data/supabase/types';
import {
  filterCategories,
  filterSigns,
  type DictionaryFilterGroup,
} from '@/features/dictionary/utils/searchSigns';

export type { DictionaryFilterGroup };

interface DictionaryState {
  categorias: Categoria[];
  senas: Sena[];
  multimedia: MultimediaSena[];
  tiposActividad: TipoActividad[];
  favorites: string[];
  searchQuery: string;
  selectedGroup: DictionaryFilterGroup;
  cacheStats: LruCacheStats;
  hydrated: boolean;
  hydrateCatalog: () => Promise<void>;
  setSearchQuery: (query: string) => void;
  setSelectedGroup: (group: DictionaryFilterGroup) => void;
  getFilteredCategories: () => Categoria[];
  getFilteredSenas: (categoryId?: string) => Sena[];
  toggleFavorite: (senaId: string, userId: string | null, isAuth: boolean) => Promise<void>;
  refreshCacheStats: () => Promise<void>;
  clearVideoCache: () => Promise<void>;
}

export const useDictionaryStore = create<DictionaryState>((set, get) => ({
  categorias: [],
  senas: [],
  multimedia: [],
  tiposActividad: [],
  favorites: [],
  searchQuery: '',
  selectedGroup: 'TODAS',
  cacheStats: { usedBytes: 0, maxBytes: MAX_LRU_CACHE_BYTES, fileCount: 0 },
  hydrated: false,

  hydrateCatalog: async () => {
    const [catalog, favorites, cacheStats] = await Promise.all([
      dictionaryRepository.loadLocalCatalog(),
      dictionaryRepository.getFavorites(),
      dictionaryRepository.getCacheStats(),
    ]);
    set({
      categorias: catalog.categorias,
      senas: catalog.senas,
      multimedia: catalog.multimedia,
      tiposActividad: catalog.tiposActividad,
      favorites,
      cacheStats,
      hydrated: true,
    });
  },

  setSearchQuery: (searchQuery) => set({ searchQuery }),

  setSelectedGroup: (selectedGroup) => set({ selectedGroup }),

  getFilteredCategories: () => {
    const { categorias, senas, favorites, selectedGroup, searchQuery } = get();
    return filterCategories({
      categorias,
      senas,
      favorites,
      group: selectedGroup,
      query: searchQuery,
    });
  },

  getFilteredSenas: (categoryId) => {
    const { senas, categorias, favorites, selectedGroup, searchQuery } = get();
    return filterSigns({
      senas,
      categorias,
      favorites,
      categoryId,
      group: categoryId ? 'TODAS' : selectedGroup,
      query: searchQuery,
    });
  },

  toggleFavorite: async (senaId, userId, isAuth) => {
    const next = await dictionaryRepository.toggleFavorite(senaId, userId, isAuth);
    set({ favorites: next });
  },

  refreshCacheStats: async () => {
    const cacheStats = await dictionaryRepository.getCacheStats();
    set({ cacheStats });
  },

  clearVideoCache: async () => {
    await dictionaryRepository.clearVideoCache();
    const cacheStats = await dictionaryRepository.getCacheStats();
    set({ cacheStats });
  },
}));
