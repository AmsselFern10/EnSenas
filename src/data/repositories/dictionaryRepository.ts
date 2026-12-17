import {
  readJsonStorage,
  STORAGE_KEYS,
  writeJsonStorage,
} from '@/data/local/asyncStorageKeys';
import {
  lruVideoCache,
  type LruCacheStats,
  MAX_LRU_CACHE_BYTES,
} from '@/data/local/lruVideoCache';
import { ensureSeedHydrated } from '@/data/local/seedLoader';
import { supabase } from '@/data/supabase/client';
import type {
  Categoria,
  MultimediaSena,
  Sena,
  TipoActividad,
} from '@/data/supabase/types';

export { MAX_LRU_CACHE_BYTES, type LruCacheStats };

export interface DictionaryDataSnapshot {
  categorias: Categoria[];
  senas: Sena[];
  multimedia: MultimediaSena[];
  tiposActividad: TipoActividad[];
}

export const dictionaryRepository = {
  async loadLocalCatalog(): Promise<DictionaryDataSnapshot> {
    const bundle = await ensureSeedHydrated();
    return {
      categorias: bundle.categorias
        .filter((c) => c.activo)
        .sort((a, b) => a.orden - b.orden),
      senas: bundle.senas
        .filter((s) => s.activo)
        .sort((a, b) => a.orden_en_categoria - b.orden_en_categoria),
      multimedia: bundle.multimedia_senas
        .filter((m) => m.activo)
        .sort((a, b) => a.orden - b.orden),
      tiposActividad: bundle.tipos_actividad
        .filter((t) => t.activo)
        .sort((a, b) => a.orden - b.orden),
    };
  },

  async getFavorites(): Promise<string[]> {
    const raw = await readJsonStorage<unknown>(STORAGE_KEYS.FAVORITES_CACHE, []);
    return Array.isArray(raw) ? (raw as string[]) : [];
  },

  async toggleFavorite(senaId: string, userId: string | null, isAuth: boolean): Promise<string[]> {
    const current = await this.getFavorites();
    const exists = current.includes(senaId);
    const next = exists
      ? current.filter((id) => id !== senaId)
      : [...current, senaId];

    await writeJsonStorage(STORAGE_KEYS.FAVORITES_CACHE, next);

    if (isAuth && userId && supabase) {
      try {
        if (exists) {
          await supabase
            .from('favoritos')
            .delete()
            .eq('usuario_id', userId)
            .eq('sena_id', senaId);
        } else {
          await supabase
            .from('favoritos')
            .upsert({ usuario_id: userId, sena_id: senaId }, { onConflict: 'usuario_id,sena_id' });
        }
      } catch {
        // En modo avión se conserva el favorito local; syncFavoritesFromCloud lo concilia al reconectar
      }
    }

    return next;
  },

  async syncFavoritesFromCloud(userId: string): Promise<string[]> {
    const localFavs = await this.getFavorites();
    if (!supabase) return localFavs;

    // Subir favoritos locales pendientes antes de consolidar
    if (localFavs.length > 0) {
      await supabase.from('favoritos').upsert(
        localFavs.map((sena_id) => ({ usuario_id: userId, sena_id })),
        { onConflict: 'usuario_id,sena_id' },
      );
    }

    const { data, error } = await supabase
      .from('favoritos')
      .select('sena_id')
      .eq('usuario_id', userId);

    if (error || !data) {
      return localFavs;
    }

    const merged = Array.from(new Set([...localFavs, ...data.map((r) => r.sena_id)]));
    await writeJsonStorage(STORAGE_KEYS.FAVORITES_CACHE, merged);
    return merged;
  },

  async resolveMediaUri(
    media: MultimediaSena,
    options?: { allowNetwork?: boolean },
  ): Promise<string | null> {
    const cached = await lruVideoCache.getCachedMediaUri(media.storage_path);
    if (cached) return cached;

    if (options?.allowNetwork === false || !supabase) return null;
    const { data } = supabase.storage
      .from('senas-media')
      .getPublicUrl(media.storage_path);

    if (!data?.publicUrl) return null;

    return lruVideoCache.cacheRemoteMedia({
      storagePath: media.storage_path,
      remoteUrl: data.publicUrl,
      expectedSizeBytes: media.tamano_bytes,
    });
  },

  async getCacheStats(): Promise<LruCacheStats> {
    return lruVideoCache.getCacheStats();
  },

  async clearVideoCache(): Promise<void> {
    await lruVideoCache.clearMediaCache();
  },
};
