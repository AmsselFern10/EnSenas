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
import { checkIsWifiConnection } from '@/data/local/networkAdapter';
import { ensureSeedHydrated } from '@/data/local/seedLoader';
import { supabase } from '@/data/supabase/client';
import { withQueryTimeout } from '@/data/supabase/queryTimeout';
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

export type FavoritePendingOperation = 'ADD' | 'REMOVE';

export interface FavoritePendingOp {
  senaId: string;
  op: FavoritePendingOperation;
  updatedAt: string;
}

export type MediaResourceStatus = 'ready' | 'offline' | 'wifi_blocked' | 'error';

export interface ResolveMediaOptions {
  allowNetwork?: boolean;
  wifiOnly?: boolean;
  allowCellularOverride?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface ResolveMediaResult {
  status: MediaResourceStatus;
  uri: string | null;
  error?: string;
  sizeBytes?: number;
}

const FAVORITES_CLOUD_LIMIT = 500;
const FAVORITES_TIMEOUT_MS = 8_000;
const MAX_PENDING_FAVORITE_OPS = 500;

function sanitizeFavoritesArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.length > 0 && !seen.has(trimmed)) {
        seen.add(trimmed);
        clean.push(trimmed);
      }
    }
  }
  return clean;
}

function sanitizePendingOpsArray(raw: unknown): FavoritePendingOp[] {
  if (!Array.isArray(raw)) return [];
  const map = new Map<string, FavoritePendingOp>();
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const candidate = item as Partial<FavoritePendingOp>;
    if (
      typeof candidate.senaId !== 'string' ||
      candidate.senaId.trim().length === 0 ||
      (candidate.op !== 'ADD' && candidate.op !== 'REMOVE') ||
      typeof candidate.updatedAt !== 'string'
    ) {
      continue;
    }
    const senaId = candidate.senaId.trim();
    const prev = map.get(senaId);
    if (!prev || Date.parse(candidate.updatedAt) >= Date.parse(prev.updatedAt)) {
      map.set(senaId, {
        senaId,
        op: candidate.op,
        updatedAt: candidate.updatedAt,
      });
    }
  }
  return Array.from(map.values()).slice(-MAX_PENDING_FAVORITE_OPS);
}

function buildVersionedPublicUrl(baseUrl: string, updatedAt?: string): string {
  if (!updatedAt || updatedAt.trim().length === 0) return baseUrl;
  const separator = baseUrl.includes('?') ? '&' : '?';
  return `${baseUrl}${separator}v=${encodeURIComponent(updatedAt.trim())}`;
}

function toFriendlyMediaError(err: unknown): string {
  if (err instanceof Error) {
    const msg = err.message.trim();
    if (
      msg.includes('no está disponible') ||
      msg.includes('no es compatible') ||
      msg.includes('vacío o incompleto') ||
      msg.includes('espacio') ||
      msg.includes('cancelada') ||
      msg.includes('tardó demasiado') ||
      msg.includes('no es válida') ||
      msg.includes('no es seguro') ||
      msg.includes('no se pudo guardar')
    ) {
      return msg;
    }
  }
  return 'No se pudo cargar esta demostración en este momento.';
}

async function readPendingFavoriteOps(): Promise<FavoritePendingOp[]> {
  const raw = await readJsonStorage<unknown>(STORAGE_KEYS.FAVORITES_PENDING_OPS, []);
  return sanitizePendingOpsArray(raw);
}

async function writePendingFavoriteOps(ops: FavoritePendingOp[]): Promise<void> {
  await writeJsonStorage(
    STORAGE_KEYS.FAVORITES_PENDING_OPS,
    ops.slice(-MAX_PENDING_FAVORITE_OPS),
  );
}

async function upsertPendingFavoriteOp(
  senaId: string,
  op: FavoritePendingOperation,
): Promise<void> {
  const ops = await readPendingFavoriteOps();
  const next = ops.filter((entry) => entry.senaId !== senaId);
  next.push({
    senaId,
    op,
    updatedAt: new Date().toISOString(),
  });
  await writePendingFavoriteOps(next);
}

async function removePendingFavoriteOp(senaId: string): Promise<void> {
  const ops = await readPendingFavoriteOps();
  const next = ops.filter((entry) => entry.senaId !== senaId);
  if (next.length !== ops.length) {
    await writePendingFavoriteOps(next);
  }
}

export const dictionaryRepository = {
  async loadLocalCatalog(): Promise<DictionaryDataSnapshot> {
    const bundle = await ensureSeedHydrated();
    return {
      categorias: bundle.categorias
        .filter((c) => c.activo)
        .sort((a, b) => a.orden - b.orden || a.id.localeCompare(b.id)),
      senas: bundle.senas
        .filter((s) => s.activo)
        .sort(
          (a, b) =>
            a.orden_en_categoria - b.orden_en_categoria || a.id.localeCompare(b.id),
        ),
      multimedia: bundle.multimedia_senas
        .filter((m) => m.activo)
        .sort((a, b) => a.orden - b.orden || a.id.localeCompare(b.id)),
      tiposActividad: bundle.tipos_actividad
        .filter((t) => t.activo)
        .sort((a, b) => a.orden - b.orden || a.codigo.localeCompare(b.codigo)),
    };
  },

  async getFavorites(): Promise<string[]> {
    const raw = await readJsonStorage<unknown>(STORAGE_KEYS.FAVORITES_CACHE, []);
    return sanitizeFavoritesArray(raw);
  },

  async getPendingFavoriteOps(): Promise<FavoritePendingOp[]> {
    return readPendingFavoriteOps();
  },

  async toggleFavorite(
    senaId: string,
    userId: string | null,
    isAuth: boolean,
  ): Promise<string[]> {
    const current = await this.getFavorites();
    const exists = current.includes(senaId);
    const op: FavoritePendingOperation = exists ? 'REMOVE' : 'ADD';
    const next = exists
      ? current.filter((id) => id !== senaId)
      : [...current, senaId];

    await writeJsonStorage(STORAGE_KEYS.FAVORITES_CACHE, next);

    if (isAuth && userId) {
      // Persistimos intención primero para que una baja sin conexión no resucite al sincronizar
      await upsertPendingFavoriteOp(senaId, op);

      if (supabase) {
        try {
          if (exists) {
            const { error } = await withQueryTimeout(
              supabase
                .from('favoritos')
                .delete()
                .eq('usuario_id', userId)
                .eq('sena_id', senaId),
              FAVORITES_TIMEOUT_MS,
            );
            if (!error) {
              await removePendingFavoriteOp(senaId);
            }
          } else {
            const { error } = await withQueryTimeout(
              supabase
                .from('favoritos')
                .upsert(
                  { usuario_id: userId, sena_id: senaId },
                  { onConflict: 'usuario_id,sena_id' },
                ),
              FAVORITES_TIMEOUT_MS,
            );
            if (!error) {
              await removePendingFavoriteOp(senaId);
            }
          }
        } catch {
          // En modo avión se conserva la operación pendiente para drenar en syncFavoritesFromCloud
        }
      }
    }

    return next;
  },

  async drainPendingFavorites(userId: string): Promise<FavoritePendingOp[]> {
    const pending = await readPendingFavoriteOps();
    if (pending.length === 0 || !supabase) return pending;

    const remaining: FavoritePendingOp[] = [];
    const adds = pending.filter((entry) => entry.op === 'ADD');
    const removes = pending.filter((entry) => entry.op === 'REMOVE');

    if (adds.length > 0) {
      try {
        const { error } = await withQueryTimeout(
          supabase.from('favoritos').upsert(
            adds
              .slice(0, FAVORITES_CLOUD_LIMIT)
              .map((entry) => ({ usuario_id: userId, sena_id: entry.senaId })),
            { onConflict: 'usuario_id,sena_id' },
          ),
          FAVORITES_TIMEOUT_MS,
        );
        if (error) {
          remaining.push(...adds);
        }
      } catch {
        remaining.push(...adds);
      }
    }

    if (removes.length > 0) {
      try {
        const idsToDelete = removes
          .slice(0, FAVORITES_CLOUD_LIMIT)
          .map((entry) => entry.senaId);
        const { error } = await withQueryTimeout(
          supabase
            .from('favoritos')
            .delete()
            .eq('usuario_id', userId)
            .in('sena_id', idsToDelete),
          FAVORITES_TIMEOUT_MS,
        );
        if (error) {
          remaining.push(...removes);
        }
      } catch {
        remaining.push(...removes);
      }
    }

    await writePendingFavoriteOps(remaining);
    return remaining;
  },

  async syncFavoritesFromCloud(userId: string): Promise<string[]> {
    const localFavs = await this.getFavorites();
    if (!supabase) return localFavs;

    try {
      const initialPending = await readPendingFavoriteOps();
      const allPendingRemoves = new Set(
        initialPending.filter((op) => op.op === 'REMOVE').map((op) => op.senaId),
      );
      const remainingPending = await this.drainPendingFavorites(userId);
      const pendingAdds = new Set(
        remainingPending.filter((op) => op.op === 'ADD').map((op) => op.senaId),
      );
      const pendingRemoves = new Set([
        ...Array.from(allPendingRemoves),
        ...remainingPending.filter((op) => op.op === 'REMOVE').map((op) => op.senaId),
      ]);

      // Si existen favoritos locales creados en modo invitado (sin cola previa), subirlos
      const unqueuedLocalAdds = localFavs.filter((id) => !pendingRemoves.has(id));
      if (unqueuedLocalAdds.length > 0 && remainingPending.length === 0) {
        await withQueryTimeout(
          supabase.from('favoritos').upsert(
            unqueuedLocalAdds
              .slice(0, FAVORITES_CLOUD_LIMIT)
              .map((sena_id) => ({ usuario_id: userId, sena_id })),
            { onConflict: 'usuario_id,sena_id' },
          ),
          FAVORITES_TIMEOUT_MS,
        );
      }

      const { data, error } = await withQueryTimeout(
        supabase
          .from('favoritos')
          .select('sena_id')
          .eq('usuario_id', userId)
          .limit(FAVORITES_CLOUD_LIMIT),
        FAVORITES_TIMEOUT_MS,
      );

      if (error || !data) {
        return localFavs;
      }

      const remoteSet = new Set(data.map((r) => r.sena_id));
      for (const id of pendingRemoves) {
        remoteSet.delete(id);
      }
      for (const id of pendingAdds) {
        remoteSet.add(id);
      }

      const merged = sanitizeFavoritesArray([
        ...localFavs.filter((id) => !pendingRemoves.has(id)),
        ...Array.from(remoteSet),
      ]);
      await writeJsonStorage(STORAGE_KEYS.FAVORITES_CACHE, merged);
      return merged;
    } catch {
      return localFavs;
    }
  },

  async syncFavoritesIfAuthenticated(): Promise<string[] | null> {
    if (!supabase) return null;
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) return null;
      const user = data?.session?.user;
      if (!user || user.is_anonymous) return null;
      return await this.syncFavoritesFromCloud(user.id);
    } catch {
      return null;
    }
  },

  async resolveMediaResource(
    media: MultimediaSena,
    options?: ResolveMediaOptions,
  ): Promise<ResolveMediaResult> {
    const cached = await lruVideoCache.getCachedMediaUri(
      media.storage_path,
      media.updated_at,
    );
    if (cached) {
      return { status: 'ready', uri: cached, sizeBytes: media.tamano_bytes };
    }

    if (options?.allowNetwork === false || !supabase) {
      return { status: 'offline', uri: null };
    }

    if (options?.wifiOnly && !options.allowCellularOverride) {
      const isWifi = await checkIsWifiConnection();
      if (isWifi === false) {
        return {
          status: 'wifi_blocked',
          uri: null,
          error: 'Solo con Wi-Fi está activo. Puedes descargar usando datos móviles si lo deseas.',
          sizeBytes: media.tamano_bytes,
        };
      }
    }

    const { data } = supabase.storage
      .from('senas-media')
      .getPublicUrl(media.storage_path);

    if (!data?.publicUrl) {
      return {
        status: 'error',
        uri: null,
        error: 'Este archivo multimedia no está disponible en este momento.',
      };
    }

    const versionedUrl = buildVersionedPublicUrl(data.publicUrl, media.updated_at);

    try {
      const uri = await lruVideoCache.cacheRemoteMedia({
        storagePath: media.storage_path,
        remoteUrl: versionedUrl,
        expectedSizeBytes: media.tamano_bytes,
        updatedAt: media.updated_at,
        mimeType: media.mime_type,
        signal: options?.signal,
        timeoutMs: options?.timeoutMs,
      });
      return { status: 'ready', uri, sizeBytes: media.tamano_bytes };
    } catch (err) {
      return {
        status: 'error',
        uri: null,
        error: toFriendlyMediaError(err),
      };
    }
  },

  async resolveMediaUri(
    media: MultimediaSena,
    options?: ResolveMediaOptions,
  ): Promise<string | null> {
    const result = await this.resolveMediaResource(media, options);
    return result.status === 'ready' ? result.uri : null;
  },

  async resolveStoragePathResource(
    storagePath: string,
    params?: {
      updatedAt?: string;
      expectedSizeBytes?: number;
      mimeType?: string | null;
    } & ResolveMediaOptions,
  ): Promise<ResolveMediaResult> {
    const cleanPath = typeof storagePath === 'string' ? storagePath.trim() : '';
    if (!cleanPath) {
      return { status: 'offline', uri: null };
    }

    const cached = await lruVideoCache.getCachedMediaUri(
      cleanPath,
      params?.updatedAt,
    );
    if (cached) {
      return {
        status: 'ready',
        uri: cached,
        sizeBytes: params?.expectedSizeBytes,
      };
    }

    if (params?.allowNetwork === false || !supabase) {
      return { status: 'offline', uri: null };
    }

    if (params?.wifiOnly && !params.allowCellularOverride) {
      const isWifi = await checkIsWifiConnection();
      if (isWifi === false) {
        return {
          status: 'wifi_blocked',
          uri: null,
          error:
            'Solo con Wi-Fi está activo. Puedes descargar usando datos móviles si lo deseas.',
          sizeBytes: params?.expectedSizeBytes,
        };
      }
    }

    const { data } = supabase.storage
      .from('senas-media')
      .getPublicUrl(cleanPath);

    if (!data?.publicUrl) {
      return {
        status: 'error',
        uri: null,
        error: 'Este archivo multimedia no está disponible en este momento.',
      };
    }

    const versionedUrl = buildVersionedPublicUrl(data.publicUrl, params?.updatedAt);

    try {
      const uri = await lruVideoCache.cacheRemoteMedia({
        storagePath: cleanPath,
        remoteUrl: versionedUrl,
        expectedSizeBytes: params?.expectedSizeBytes ?? 150_000,
        updatedAt: params?.updatedAt,
        mimeType: params?.mimeType ?? null,
        signal: params?.signal,
        timeoutMs: params?.timeoutMs,
      });
      return { status: 'ready', uri, sizeBytes: params?.expectedSizeBytes };
    } catch (err) {
      return {
        status: 'error',
        uri: null,
        error: toFriendlyMediaError(err),
      };
    }
  },

  async resolvePosterUri(
    senaId: string,
    allMedia: readonly MultimediaSena[],
    activeMedia: MultimediaSena | null,
  ): Promise<string | null> {
    if (activeMedia?.poster_path) {
      const cachedPoster = await lruVideoCache.getCachedMediaUri(
        activeMedia.poster_path,
        activeMedia.updated_at,
      );
      if (cachedPoster) return cachedPoster;
    }

    const imageCandidate = allMedia.find(
      (item) =>
        item.activo && item.sena_id === senaId && item.tipo_recurso === 'IMAGEN',
    );
    if (!imageCandidate) return null;

    return lruVideoCache.getCachedMediaUri(
      imageCandidate.storage_path,
      imageCandidate.updated_at,
    );
  },

  async reconcileVideoCache(): Promise<{ removedFiles: number; removedEntries: number }> {
    return lruVideoCache.reconcileCache();
  },

  async getCacheStats(): Promise<LruCacheStats> {
    return lruVideoCache.getCacheStats();
  },

  async clearVideoCache(): Promise<void> {
    await lruVideoCache.clearMediaCache();
  },
};
