import { create } from 'zustand';
import { isCameraEnabledCategoryName } from '@/ai/contract';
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
import { getSessionEpoch } from '@/data/local/sessionContext';
import {
  filterSigns,
  type DictionaryFilterGroup,
} from '@/utils/dictionary';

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
  setSelectedGroup: (group: DictionaryFilterGroup) => void;
  getFilteredSenas: (categoryId?: string) => Sena[];
  toggleFavorite: (senaId: string, userId: string | null, isAuth: boolean) => Promise<void>;
  refreshCacheStats: () => Promise<void>;
  clearVideoCache: () => Promise<void>;
  resetPrivateState: () => void;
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
    const epoch = getSessionEpoch();
    const [catalog, favorites, cacheStats] = await Promise.all([
      dictionaryRepository.loadLocalCatalog(),
      dictionaryRepository.getFavorites(),
      dictionaryRepository.getCacheStats(),
    ]);
    if (epoch !== getSessionEpoch()) return;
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

  setSelectedGroup: (selectedGroup) => set({ selectedGroup }),

  getFilteredSenas: (categoryId) => {
    const { senas, categorias, favorites, selectedGroup, searchQuery } = get();
    return filterSigns({
      senas,
      categorias,
      favorites,
      categoryId,
      group: categoryId ? 'TODAS' : selectedGroup,
      query: searchQuery,
      isCameraCategory: isCameraEnabledCategoryName,
    });
  },

  toggleFavorite: async (senaId, userId, isAuth) => {
    const epoch = getSessionEpoch();
    const next = await dictionaryRepository.toggleFavorite(senaId, userId, isAuth);
    if (epoch !== getSessionEpoch()) return;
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

  resetPrivateState: () => {
    set({ favorites: [] });
  },
}));
