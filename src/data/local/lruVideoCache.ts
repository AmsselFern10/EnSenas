import { Directory, File, Paths } from 'expo-file-system';
import { readJsonStorage, STORAGE_KEYS, writeJsonStorage } from './asyncStorageKeys';

export const MAX_LRU_CACHE_BYTES = 80 * 1024 * 1024; // 80 MB estrictos
export const DEFAULT_MEDIA_DOWNLOAD_TIMEOUT_MS = 15_000;
export const MIN_FREE_DISK_RESERVE_BYTES = 10 * 1024 * 1024; // 10 MB de margen

export const ALLOWED_MEDIA_MIME_TYPES: readonly string[] = [
  'video/mp4',
  'image/webp',
  'image/png',
  'image/jpeg',
];

export const ALLOWED_MEDIA_EXTENSIONS: readonly string[] = [
  '.mp4',
  '.webp',
  '.png',
  '.jpg',
  '.jpeg',
];

export interface LruCacheEntry {
  storagePath: string;
  localUri: string;
  sizeBytes: number;
  lastAccessedAt: number;
  updatedAt?: string;
  mimeType?: string;
}

export type LruCacheIndex = Record<string, LruCacheEntry>;

export interface DownloadToCacheResult {
  uri: string;
  sizeBytes: number;
  mimeType?: string;
}

export interface DownloadToCacheOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  expectedMimeType?: string | null;
}

export interface LruFileSystemAdapter {
  ensureCacheDir(): Promise<void>;
  fileExists(uri: string): Promise<boolean>;
  getFileSize(uri: string): Promise<number>;
  deleteFile(uri: string): Promise<void>;
  getAvailableDiskBytes?(): Promise<number | null>;
  listCacheFiles?(): Promise<string[]>;
  downloadToCache(
    remoteUrl: string,
    storagePath: string,
    options?: DownloadToCacheOptions,
  ): Promise<DownloadToCacheResult>;
}

/**
 * Sanitiza rutas de almacenamiento evitando path traversal y colisiones de extensión.
 */
export function sanitizeMediaStoragePath(rawPath: string): string | null {
  if (typeof rawPath !== 'string') return null;
  const trimmed = rawPath.trim().replace(/^\/+/, '');
  if (!trimmed || trimmed.includes('..') || trimmed.includes('\\')) {
    return null;
  }
  const lower = trimmed.toLowerCase();
  const hasAllowedExt = ALLOWED_MEDIA_EXTENSIONS.some((ext) => lower.endsWith(ext));
  if (!hasAllowedExt) {
    return null;
  }
  return trimmed;
}

function sanitizeFileName(storagePath: string): string {
  const safe = storagePath.replace(/[^a-zA-Z0-9._-]/g, '_');
  return safe.length > 120 ? safe.slice(safe.length - 120) : safe;
}

function normalizeMimeType(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const base = raw.split(';')[0]?.trim().toLowerCase() ?? '';
  return base.length > 0 ? base : null;
}

function isAllowedMediaMime(mime: string | null): boolean {
  if (!mime) return true; // Algunos CDNs omiten el encabezado en respuestas válidas
  return ALLOWED_MEDIA_MIME_TYPES.includes(mime);
}

function isSafeRemoteUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false;
  return /^https:\/\//i.test(rawUrl.trim());
}

function sanitizeIndexEntry(rawKey: string, raw: unknown): LruCacheEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const item = raw as Partial<LruCacheEntry>;
  if (
    typeof item.storagePath !== 'string' ||
    item.storagePath.trim().length === 0 ||
    item.storagePath !== rawKey ||
    typeof item.localUri !== 'string' ||
    item.localUri.trim().length === 0 ||
    typeof item.sizeBytes !== 'number' ||
    !Number.isFinite(item.sizeBytes) ||
    item.sizeBytes <= 0 ||
    typeof item.lastAccessedAt !== 'number' ||
    !Number.isFinite(item.lastAccessedAt)
  ) {
    return null;
  }
  return {
    storagePath: item.storagePath,
    localUri: item.localUri,
    sizeBytes: Math.trunc(item.sizeBytes),
    lastAccessedAt: item.lastAccessedAt,
    updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : undefined,
    mimeType: typeof item.mimeType === 'string' ? item.mimeType : undefined,
  };
}

function createExpoFileSystemAdapter(): LruFileSystemAdapter {
  // Caché temporal automática separada en Paths.cache (nunca en Paths.document)
  const getCacheDir = () => new Directory(Paths.cache, 'ensenas-media-cache');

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
    async getAvailableDiskBytes() {
      try {
        const available = Paths.availableDiskSpace;
        return typeof available === 'number' && Number.isFinite(available)
          ? available
          : null;
      } catch {
        return null;
      }
    },
    async listCacheFiles() {
      try {
        const dir = getCacheDir();
        if (!dir.exists) return [];
        return dir
          .list()
          .filter((entry): entry is File => entry instanceof File)
          .map((file) => file.uri);
      } catch {
        return [];
      }
    },
    async downloadToCache(
      remoteUrl: string,
      storagePath: string,
      options?: DownloadToCacheOptions,
    ) {
      const dir = getCacheDir();
      if (!dir.exists) {
        dir.create({ intermediates: true, idempotent: true });
      }
      const finalName = sanitizeFileName(storagePath);
      const target = new File(dir, finalName);
      const tempFile = new File(dir, `${finalName}.${Date.now()}.tmp`);

      const timeoutMs =
        options?.timeoutMs && options.timeoutMs > 0
          ? options.timeoutMs
          : DEFAULT_MEDIA_DOWNLOAD_TIMEOUT_MS;

      // Preflight HEAD opcional cuando sea posible para validar estado y formato sin bajar basura
      let responseMime: string | null = normalizeMimeType(options?.expectedMimeType);
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);
      const onExternalAbort = () => controller.abort();
      options?.signal?.addEventListener('abort', onExternalAbort, { once: true });

      try {
        if (typeof fetch === 'function') {
          try {
            const headRes = await fetch(remoteUrl, {
              method: 'HEAD',
              signal: controller.signal,
            });
            if (!headRes.ok && headRes.status !== 405) {
              throw new Error('Este archivo multimedia no está disponible en este momento.');
            }
            if (headRes.ok) {
              const headerMime = normalizeMimeType(headRes.headers?.get('content-type'));
              if (headerMime && !isAllowedMediaMime(headerMime)) {
                throw new Error('El formato del archivo no es compatible.');
              }
              if (headerMime) {
                responseMime = headerMime;
              }
            }
          } catch (headErr) {
            if (controller.signal.aborted) {
              throw new Error('La descarga tardó demasiado o fue cancelada.');
            }
            if (
              headErr instanceof Error &&
              (headErr.message.includes('no está disponible') ||
                headErr.message.includes('no es compatible'))
            ) {
              throw headErr;
            }
          }
        }

        if (controller.signal.aborted) {
          throw new Error('La descarga fue cancelada.');
        }

        const downloaded = await File.downloadFileAsync(remoteUrl, tempFile, {
          idempotent: true,
        });

        if (controller.signal.aborted) {
          throw new Error('La descarga fue cancelada.');
        }

        if (!downloaded.exists || downloaded.size <= 0) {
          throw new Error('El archivo descargado está vacío o incompleto.');
        }

        // Validación defensiva de archivo HTML de error guardado por error
        const downloadedType = normalizeMimeType(downloaded.type);
        if (downloadedType && !isAllowedMediaMime(downloadedType)) {
          throw new Error('El formato del archivo no es compatible.');
        }

        // Reemplazo atómico: borrar destino previo solo después de validar el temporal
        if (target.exists) {
          target.delete();
        }
        await downloaded.move(target);

        const finalSize = target.exists ? target.size : 0;
        if (finalSize <= 0) {
          throw new Error('No se pudo guardar el archivo en el teléfono.');
        }

        return {
          uri: target.uri,
          sizeBytes: finalSize,
          mimeType: downloadedType ?? responseMime ?? undefined,
        };
      } catch (err) {
        try {
          if (tempFile.exists) {
            tempFile.delete();
          }
        } catch {
          // Ignorar error secundario al limpiar archivo temporal
        }
        throw err;
      } finally {
        clearTimeout(timeoutHandle);
        options?.signal?.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

export interface CacheRemoteMediaParams {
  storagePath: string;
  remoteUrl: string;
  expectedSizeBytes: number;
  updatedAt?: string;
  mimeType?: string | null;
  signal?: AbortSignal;
  timeoutMs?: number;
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
  // Mutex ligero para serializar lecturas/escrituras del índice LRU ante concurrencia
  let indexQueue: Promise<void> = Promise.resolve();
  // Marca en memoria para evitar reescribir todo el índice en AsyncStorage en cada lectura
  const pendingLastAccessed = new Map<string, number>();
  let flushTimer: ReturnType<typeof setTimeout> | null = null;

  function withIndexLock<T>(operation: () => Promise<T>): Promise<T> {
    const run = indexQueue.then(operation, operation);
    indexQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  function applyPendingAccessTimestamps(index: LruCacheIndex): boolean {
    let dirty = false;
    for (const [key, ts] of pendingLastAccessed.entries()) {
      const entry = index[key];
      if (entry && ts > entry.lastAccessedAt) {
        entry.lastAccessedAt = ts;
        dirty = true;
      }
    }
    return dirty;
  }

  function scheduleLastAccessedFlush(): void {
    if (flushTimer !== null) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      if (pendingLastAccessed.size === 0) return;
      void withIndexLock(async () => {
        if (pendingLastAccessed.size === 0) return;
        const index = await readIndex();
        if (applyPendingAccessTimestamps(index)) {
          await writeIndex(index);
        }
        pendingLastAccessed.clear();
      }).catch(() => {});
    }, 150);
    if (typeof (flushTimer as unknown as { unref?: () => void }).unref === 'function') {
      (flushTimer as unknown as { unref: () => void }).unref();
    }
  }

  async function readIndex(): Promise<LruCacheIndex> {
    const raw = await readJsonStorage<unknown>(STORAGE_KEYS.LRU_MEDIA_INDEX, {});
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return {};
    }
    const clean: LruCacheIndex = {};
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      const entry = sanitizeIndexEntry(key, value);
      if (entry) {
        clean[key] = entry;
      }
    }
    return clean;
  }

  async function writeIndex(index: LruCacheIndex): Promise<void> {
    applyPendingAccessTimestamps(index);
    await writeJsonStorage(STORAGE_KEYS.LRU_MEDIA_INDEX, index);
    pendingLastAccessed.clear();
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
  }

  function computeTotalBytes(index: LruCacheIndex): number {
    return Object.values(index).reduce((acc, item) => acc + item.sizeBytes, 0);
  }

  async function evictUntilFits(
    index: LruCacheIndex,
    requiredFreeBytes: number,
    preserveKey?: string,
  ): Promise<LruCacheIndex> {
    applyPendingAccessTimestamps(index);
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

  async function getCachedMediaUri(
    storagePath: string,
    expectedUpdatedAt?: string,
  ): Promise<string | null> {
    return withIndexLock(async () => {
      const index = await readIndex();
      const entry = index[storagePath];
      if (!entry) return null;

      // Invalidar si la fila en BD tiene un updated_at más reciente
      if (
        expectedUpdatedAt &&
        entry.updatedAt &&
        Date.parse(expectedUpdatedAt) > Date.parse(entry.updatedAt)
      ) {
        await fsAdapter.deleteFile(entry.localUri);
        delete index[storagePath];
        await writeIndex(index);
        return null;
      }

      const exists = await fsAdapter.fileExists(entry.localUri);
      const size = exists ? await fsAdapter.getFileSize(entry.localUri) : 0;
      if (!exists || size <= 0) {
        if (exists) {
          await fsAdapter.deleteFile(entry.localUri);
        }
        delete index[storagePath];
        await writeIndex(index);
        return null;
      }

      const sizeChanged = entry.sizeBytes !== size;
      entry.sizeBytes = size;
      const accessTs = nowFn();
      entry.lastAccessedAt = accessTs;
      pendingLastAccessed.set(storagePath, accessTs);
      if (sizeChanged) {
        await writeIndex(index);
      } else {
        scheduleLastAccessedFlush();
      }
      return entry.localUri;
    });
  }

  async function cacheRemoteMedia({
    storagePath,
    remoteUrl,
    expectedSizeBytes,
    updatedAt,
    mimeType,
    signal,
    timeoutMs,
  }: CacheRemoteMediaParams): Promise<string> {
    const safePath = sanitizeMediaStoragePath(storagePath);
    if (!safePath) {
      throw new Error('La ruta del archivo multimedia no es válida.');
    }
    if (!isSafeRemoteUrl(remoteUrl)) {
      throw new Error('El enlace multimedia no es seguro.');
    }
    if (
      !Number.isFinite(expectedSizeBytes) ||
      expectedSizeBytes <= 0 ||
      expectedSizeBytes > maxBytes
    ) {
      throw new Error('Este archivo supera el espacio disponible para guardarlo.');
    }

    const cached = await getCachedMediaUri(safePath, updatedAt);
    if (cached) {
      return cached;
    }

    const existingPromise = inFlightDownloads.get(safePath);
    if (existingPromise) {
      return existingPromise;
    }

    const task = (async () => {
      try {
        await fsAdapter.ensureCacheDir();

        if (fsAdapter.getAvailableDiskBytes) {
          let freeBytes = await fsAdapter.getAvailableDiskBytes();
          if (
            freeBytes !== null &&
            freeBytes < expectedSizeBytes + MIN_FREE_DISK_RESERVE_BYTES
          ) {
            // Reintenta liberar entradas antiguas LRU antes de abortar por poco espacio
            await withIndexLock(async () => {
              const currentIndex = await readIndex();
              const trimmed = await evictUntilFits(
                currentIndex,
                expectedSizeBytes + MIN_FREE_DISK_RESERVE_BYTES,
                safePath,
              );
              await writeIndex(trimmed);
            });
            freeBytes = await fsAdapter.getAvailableDiskBytes();
          }
          if (
            freeBytes !== null &&
            freeBytes < expectedSizeBytes + MIN_FREE_DISK_RESERVE_BYTES
          ) {
            throw new Error(
              'No hay suficiente espacio libre en tu teléfono para guardar este archivo.',
            );
          }
        }

        // La evicción se aplica solo después de descargar y validar el nuevo
        // archivo; así una descarga fallida no destruye entradas válidas.
        const downloaded = await fsAdapter.downloadToCache(remoteUrl, safePath, {
          signal,
          timeoutMs,
          expectedMimeType: mimeType,
        });

        if (!downloaded.uri || downloaded.sizeBytes <= 0) {
          if (downloaded.uri) {
            await fsAdapter.deleteFile(downloaded.uri);
          }
          throw new Error('El archivo descargado está vacío o incompleto.');
        }

        if (downloaded.sizeBytes > maxBytes) {
          await fsAdapter.deleteFile(downloaded.uri);
          throw new Error('Este archivo supera el espacio permitido en tu teléfono.');
        }

        await withIndexLock(async () => {
          let index = await readIndex();
          index = await evictUntilFits(index, downloaded.sizeBytes, safePath);
          index[safePath] = {
            storagePath: safePath,
            localUri: downloaded.uri,
            sizeBytes: downloaded.sizeBytes,
            lastAccessedAt: nowFn(),
            updatedAt,
            mimeType: downloaded.mimeType ?? mimeType ?? undefined,
          };
          await writeIndex(index);
        });

        return downloaded.uri;
      } finally {
        inFlightDownloads.delete(safePath);
      }
    })();

    inFlightDownloads.set(safePath, task);
    return task;
  }

  async function removeCachedMedia(storagePaths: readonly string[]): Promise<void> {
    if (storagePaths.length === 0) return;
    await withIndexLock(async () => {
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
    });
  }

  /**
   * Elimina archivos huérfanos en el directorio temporal y registros rotos o de 0 bytes.
   */
  async function reconcileCache(): Promise<{ removedFiles: number; removedEntries: number }> {
    return withIndexLock(async () => {
      const index = await readIndex();
      const validUris = new Set<string>();
      let removedEntries = 0;

      for (const [key, entry] of Object.entries(index)) {
        const exists = await fsAdapter.fileExists(entry.localUri);
        const size = exists ? await fsAdapter.getFileSize(entry.localUri) : 0;
        if (!exists || size <= 0) {
          if (exists) {
            await fsAdapter.deleteFile(entry.localUri);
          }
          delete index[key];
          removedEntries += 1;
        } else {
          entry.sizeBytes = size;
          validUris.add(entry.localUri);
        }
      }

      if (removedEntries > 0) {
        await writeIndex(index);
      }

      let removedFiles = 0;
      if (fsAdapter.listCacheFiles) {
        const filesOnDisk = await fsAdapter.listCacheFiles();
        for (const uri of filesOnDisk) {
          if (!validUris.has(uri)) {
            await fsAdapter.deleteFile(uri);
            removedFiles += 1;
          }
        }
      }

      return { removedFiles, removedEntries };
    });
  }

  async function clearMediaCache(): Promise<void> {
    await withIndexLock(async () => {
      const index = await readIndex();
      for (const entry of Object.values(index)) {
        await fsAdapter.deleteFile(entry.localUri);
      }
      if (fsAdapter.listCacheFiles) {
        const leftovers = await fsAdapter.listCacheFiles();
        for (const uri of leftovers) {
          await fsAdapter.deleteFile(uri);
        }
      }
      await writeIndex({});
    });
  }

  async function getCacheStats(): Promise<LruCacheStats> {
    const index = await readIndex();
    applyPendingAccessTimestamps(index);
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
    reconcileCache,
    clearMediaCache,
    getCacheStats,
  };
}

export const lruVideoCache = createLruVideoCache();
