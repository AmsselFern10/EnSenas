import { create } from 'zustand';
import { lruVideoCache, type LruCacheStats, MAX_LRU_CACHE_BYTES } from '@/data/local/lruVideoCache';
import { dictionaryRepository } from '@/data/repositories/dictionaryRepository';
import type {
  Categoria,
  CategoriaGrupo,
  MultimediaSena,
  Sena,
  TipoActividad,
} from '@/data/supabase/types';
import { normalizeSearchText } from '@/utils/text';

export type DictionaryFilterGroup = 'TODAS' | 'FAVORITAS' | CategoriaGrupo;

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
      lruVideoCache.getCacheStats(),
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
    const normQuery = normalizeSearchText(searchQuery);

    return categorias.filter((cat) => {
      if (selectedGroup === 'FAVORITAS') {
        const hasFavInCat = senas.some(
          (s) => s.categoria_id === cat.id && favorites.includes(s.id),
        );
        if (!hasFavInCat) return false;
      } else if (selectedGroup !== 'TODAS' && cat.grupo !== selectedGroup) {
        return false;
      }

      if (!normQuery) return true;
      if (normalizeSearchText(cat.nombre).includes(normQuery)) return true;

      return senas.some(
        (s) =>
          s.categoria_id === cat.id &&
          (normalizeSearchText(s.glosa).includes(normQuery) ||
            normalizeSearchText(s.nombre_comun).includes(normQuery)),
      );
    });
  },

  getFilteredSenas: (categoryId) => {
    const { senas, favorites, selectedGroup, searchQuery } = get();
    const normQuery = normalizeSearchText(searchQuery);

    return senas.filter((s) => {
      if (categoryId && s.categoria_id !== categoryId) return false;
      if (selectedGroup === 'FAVORITAS' && !favorites.includes(s.id)) return false;
      if (!normQuery) return true;

      return (
        normalizeSearchText(s.glosa).includes(normQuery) ||
        normalizeSearchText(s.nombre_comun).includes(normQuery)
      );
    });
  },

  toggleFavorite: async (senaId, userId, isAuth) => {
    const next = await dictionaryRepository.toggleFavorite(senaId, userId, isAuth);
    set({ favorites: next });
  },

  refreshCacheStats: async () => {
    const cacheStats = await lruVideoCache.getCacheStats();
    set({ cacheStats });
  },

  clearVideoCache: async () => {
    await lruVideoCache.clearMediaCache();
    const cacheStats = await lruVideoCache.getCacheStats();
    set({ cacheStats });
  },
}));
