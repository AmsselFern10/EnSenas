import { Directory, File, Paths } from 'expo-file-system';
import { readJsonStorage, STORAGE_KEYS, writeJsonStorage } from './asyncStorageKeys';

export const MAX_LRU_CACHE_BYTES = 80 * 1024 * 1024; // 80 MB estrictos

export interface LruCacheEntry {
  storagePath: string;
  localUri: string;
  sizeBytes: number;
  lastAccessedAt: number;
}

export type LruCacheIndex = Record<string, LruCacheEntry>;

export interface LruFileSystemAdapter {
  ensureCacheDir(): Promise<void>;
  fileExists(uri: string): Promise<boolean>;
  getFileSize(uri: string): Promise<number>;
  deleteFile(uri: string): Promise<void>;
  downloadToCache(remoteUrl: string, storagePath: string): Promise<{ uri: string; sizeBytes: number }>;
}

function sanitizeFileName(storagePath: string): string {
  return storagePath.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function createExpoFileSystemAdapter(): LruFileSystemAdapter {
  const getCacheDir = () => new Directory(Paths.document, 'ensenas-media-cache');

  return {
    async ensureCacheDir() {
      const dir = getCacheDir();
      if (!dir.exists) {
        dir.create({ intermediates: true, idempotent: true });
      }
    },
    async fileExists(uri: string) {
      try {
        return new File(uri).exists;
      } catch {
        return false;
      }
    },
    async getFileSize(uri: string) {
      try {
        const f = new File(uri);
        return f.exists ? f.size : 0;
      } catch {
        return 0;
      }
    },
    async deleteFile(uri: string) {
      try {
        const f = new File(uri);
        if (f.exists) {
          f.delete();
        }
      } catch {
        // Ignorar si ya fue eliminado por el sistema operativo
      }
    },
    async downloadToCache(remoteUrl: string, storagePath: string) {
      const dir = getCacheDir();
      if (!dir.exists) {
        dir.create({ intermediates: true, idempotent: true });
      }
      const target = new File(dir, sanitizeFileName(storagePath));
      try {
        const downloaded = await File.downloadFileAsync(remoteUrl, target, {
          idempotent: true,
        });
        if (downloaded.size <= 0) {
          if (downloaded.exists) {
            downloaded.delete();
          }
          throw new Error(`Archivo vacío descargado para ${storagePath}.`);
        }
        return {
          uri: downloaded.uri,
          sizeBytes: downloaded.size,
        };
      } catch (err) {
        try {
          if (target.exists) {
            target.delete();
          }
        } catch {
          // Ignorar error secundario al limpiar archivo parcial en Android
        }
        throw err;
      }
    },
  };
}

export interface CacheRemoteMediaParams {
  storagePath: string;
  remoteUrl: string;
  expectedSizeBytes: number;
}

export interface LruCacheStats {
  usedBytes: number;
  maxBytes: number;
  fileCount: number;
}

export function createLruVideoCache(
  fsAdapter: LruFileSystemAdapter = createExpoFileSystemAdapter(),
  maxBytes: number = MAX_LRU_CACHE_BYTES,
  nowFn: () => number = () => Date.now(),
) {
  const inFlightDownloads = new Map<string, Promise<string>>();

  async function readIndex(): Promise<LruCacheIndex> {
    const raw = await readJsonStorage<unknown>(STORAGE_KEYS.LRU_MEDIA_INDEX, {});
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return {};
    }
    return raw as LruCacheIndex;
  }

  async function writeIndex(index: LruCacheIndex): Promise<void> {
    await writeJsonStorage(STORAGE_KEYS.LRU_MEDIA_INDEX, index);
  }

  function computeTotalBytes(index: LruCacheIndex): number {
    return Object.values(index).reduce((acc, item) => acc + item.sizeBytes, 0);
  }

  async function evictUntilFits(
    index: LruCacheIndex,
    requiredFreeBytes: number,
    preserveKey?: string,
  ): Promise<LruCacheIndex> {
    let total = computeTotalBytes(index);
    if (total + requiredFreeBytes <= maxBytes) {
      return index;
    }

    const candidates = Object.values(index)
      .filter((entry) => entry.storagePath !== preserveKey)
      .sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);

    for (const entry of candidates) {
      if (total + requiredFreeBytes <= maxBytes) {
        break;
      }
      await fsAdapter.deleteFile(entry.localUri);
      delete index[entry.storagePath];
      total -= entry.sizeBytes;
    }

    return index;
  }

  async function getCachedMediaUri(storagePath: string): Promise<string | null> {
    const index = await readIndex();
    const entry = index[storagePath];
    if (!entry) return null;

    const exists = await fsAdapter.fileExists(entry.localUri);
    if (!exists) {
      delete index[storagePath];
      await writeIndex(index);
      return null;
    }

    entry.lastAccessedAt = nowFn();
    await writeIndex(index);
    return entry.localUri;
  }

  async function cacheRemoteMedia({
    storagePath,
    remoteUrl,
    expectedSizeBytes,
  }: CacheRemoteMediaParams): Promise<string> {
    if (expectedSizeBytes <= 0 || expectedSizeBytes > maxBytes) {
      throw new Error(
        `El recurso ${storagePath} excede la cuota permitida de caché (${maxBytes} bytes).`,
      );
    }

    const cached = await getCachedMediaUri(storagePath);
    if (cached) {
      return cached;
    }

    const existingPromise = inFlightDownloads.get(storagePath);
    if (existingPromise) {
      return existingPromise;
    }

    const task = (async () => {
      try {
        await fsAdapter.ensureCacheDir();

        let index = await readIndex();
        index = await evictUntilFits(index, expectedSizeBytes);
        await writeIndex(index);

        const downloaded = await fsAdapter.downloadToCache(remoteUrl, storagePath);
        const actualSize =
          downloaded.sizeBytes > 0 ? downloaded.sizeBytes : expectedSizeBytes;

        if (actualSize > maxBytes) {
          await fsAdapter.deleteFile(downloaded.uri);
          throw new Error(
            `Archivo descargado (${actualSize} bytes) supera la cuota máxima de ${maxBytes} bytes.`,
          );
        }

        index = await readIndex();
        index = await evictUntilFits(index, actualSize, storagePath);
        index[storagePath] = {
          storagePath,
          localUri: downloaded.uri,
          sizeBytes: actualSize,
          lastAccessedAt: nowFn(),
        };
        await writeIndex(index);

        return downloaded.uri;
      } finally {
        inFlightDownloads.delete(storagePath);
      }
    })();

    inFlightDownloads.set(storagePath, task);
    return task;
  }

  async function removeCachedMedia(storagePaths: readonly string[]): Promise<void> {
    if (storagePaths.length === 0) return;
    const index = await readIndex();
    let changed = false;

    for (const path of storagePaths) {
      const entry = index[path];
      if (entry) {
        await fsAdapter.deleteFile(entry.localUri);
        delete index[path];
        changed = true;
      }
    }

    if (changed) {
      await writeIndex(index);
    }
  }

  async function clearMediaCache(): Promise<void> {
    const index = await readIndex();
    for (const entry of Object.values(index)) {
      await fsAdapter.deleteFile(entry.localUri);
    }
    await writeIndex({});
  }

  async function getCacheStats(): Promise<LruCacheStats> {
    const index = await readIndex();
    const entries = Object.values(index);
    return {
      usedBytes: computeTotalBytes(index),
      maxBytes,
      fileCount: entries.length,
    };
  }

  return {
    getCachedMediaUri,
    cacheRemoteMedia,
    removeCachedMedia,
    clearMediaCache,
    getCacheStats,
  };
}

export const lruVideoCache = createLruVideoCache();
