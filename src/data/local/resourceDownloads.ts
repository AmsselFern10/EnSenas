import { Linking, Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { readJsonStorage, STORAGE_KEYS, writeJsonStorage } from './asyncStorageKeys';
import { MIN_FREE_DISK_RESERVE_BYTES } from './lruVideoCache';
import { buildR2PublicUrl } from './r2PublicUrl';
import {
  ALLOWED_RESOURCE_EXTENSIONS,
  ALLOWED_RESOURCE_MIME_TYPES,
  buildExportResourceFileName,
  buildSafeResourceFileName,
  canDownloadResource,
  formatResourceSizeLabel,
  inferResourceExtension,
  inferResourceMimeType,
  isAllowedResourceMime,
  isSafeResourceHttpsUrl,
  normalizeResourceMimeType,
} from '@/utils/resources';
import type { Recurso } from '@/data/supabase/types';

export {
  ALLOWED_RESOURCE_EXTENSIONS,
  ALLOWED_RESOURCE_MIME_TYPES,
  buildExportResourceFileName,
  buildSafeResourceFileName,
  canDownloadResource,
  formatResourceSizeLabel,
  inferResourceExtension,
  inferResourceMimeType,
  isSafeResourceHttpsUrl,
  normalizeResourceMimeType,
};

export const DEFAULT_RESOURCE_DOWNLOAD_TIMEOUT_MS = 25_000;
export const LARGE_RESOURCE_CELLULAR_WARNING_BYTES = 5 * 1024 * 1024; // 5 MB

export interface DownloadedResourceEntry {
  resourceId: string;
  localUri: string;
  sizeBytes: number;
  mimeType: string;
  downloadedAt: string;
  updatedAt?: string;
}

export type DownloadedResourcesIndex = Record<string, DownloadedResourceEntry>;

export interface ResourceDownloadResult {
  uri: string;
  sizeBytes: number;
  mimeType: string;
}

export interface ResourceDownloadOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  expectedMimeType?: string | null;
}

export interface ResourceFileSystemAdapter {
  ensureDownloadsDir(): Promise<void>;
  fileExists(uri: string): Promise<boolean>;
  getFileSize(uri: string): Promise<number>;
  deleteFile(uri: string): Promise<void>;
  getAvailableDiskBytes?(): Promise<number | null>;
  listDownloadedFiles?(): Promise<string[]>;
  downloadToFile(
    remoteUrl: string,
    fileName: string,
    options?: ResourceDownloadOptions,
  ): Promise<ResourceDownloadResult>;
}

export interface ResourceOpenerAdapter {
  openLocalFile(uri: string, mimeType: string, dialogTitle: string): Promise<boolean>;
  openExternalUrl(url: string): Promise<boolean>;
  openInAppBrowser?(url: string): Promise<boolean>;
  exportLocalFile?(
    uri: string,
    fileName: string,
    mimeType: string,
    dialogTitle: string,
  ): Promise<'saved' | 'cancelled' | 'unsupported'>;
}

export function sanitizeDownloadedResourceEntry(
  key: string,
  raw: unknown,
): DownloadedResourceEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const item = raw as Partial<DownloadedResourceEntry>;
  if (
    typeof item.resourceId !== 'string' ||
    item.resourceId.trim().length === 0 ||
    item.resourceId !== key ||
    typeof item.localUri !== 'string' ||
    item.localUri.trim().length === 0 ||
    typeof item.sizeBytes !== 'number' ||
    !Number.isFinite(item.sizeBytes) ||
    item.sizeBytes <= 0 ||
    typeof item.mimeType !== 'string' ||
    item.mimeType.trim().length === 0 ||
    typeof item.downloadedAt !== 'string'
  ) {
    return null;
  }
  return {
    resourceId: item.resourceId,
    localUri: item.localUri,
    sizeBytes: Math.trunc(item.sizeBytes),
    mimeType: item.mimeType,
    downloadedAt: item.downloadedAt,
    updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : undefined,
  };
}

export function resolveResourceRemoteUrl(resource: Recurso): string | null {
  const r2Url = buildR2PublicUrl('recursos', resource.storage_path, resource.updated_at);
  if (r2Url && isSafeResourceHttpsUrl(r2Url)) {
    return r2Url;
  }

  if (isSafeResourceHttpsUrl(resource.url_externa)) {
    return resource.url_externa!.trim();
  }

  return null;
}

function createExpoResourceFsAdapter(): ResourceFileSystemAdapter {
  // Descargas manuales en Paths.document: separadas e intactas ante limpieza de videos temporales
  const getDownloadsDir = () => new Directory(Paths.document, 'ensenas-downloads');

  return {
    async ensureDownloadsDir() {
      const dir = getDownloadsDir();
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
        const file = new File(uri);
        return file.exists ? file.size : 0;
      } catch {
        return 0;
      }
    },
    async deleteFile(uri: string) {
      try {
        const file = new File(uri);
        if (file.exists) {
          file.delete();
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
    async listDownloadedFiles() {
      try {
        const dir = getDownloadsDir();
        if (!dir.exists) return [];
        return dir
          .list()
          .filter((entry): entry is File => entry instanceof File)
          .map((file) => file.uri);
      } catch {
        return [];
      }
    },
    async downloadToFile(remoteUrl, fileName, options) {
      const dir = getDownloadsDir();
      if (!dir.exists) {
        dir.create({ intermediates: true, idempotent: true });
      }

      const target = new File(dir, fileName);
      const tempFile = new File(dir, `${fileName}.${Date.now()}.tmp`);
      const timeoutMs =
        options?.timeoutMs && options.timeoutMs > 0
          ? options.timeoutMs
          : DEFAULT_RESOURCE_DOWNLOAD_TIMEOUT_MS;

      let resolvedMime = normalizeResourceMimeType(options?.expectedMimeType) ?? 'application/pdf';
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
              throw new Error('Este recurso no está disponible en este momento.');
            }
            if (headRes.ok) {
              const headerMime = normalizeResourceMimeType(headRes.headers?.get('content-type'));
              if (headerMime && !isAllowedResourceMime(headerMime)) {
                throw new Error('El formato de este recurso no es compatible.');
              }
              if (headerMime) {
                resolvedMime = headerMime;
              }
            }
          } catch (headErr) {
            if (controller.signal.aborted) {
              throw new Error('La descarga fue cancelada o tardó demasiado.');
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

        const downloadedMime = normalizeResourceMimeType(downloaded.type);
        if (downloadedMime && !isAllowedResourceMime(downloadedMime)) {
          throw new Error('El formato de este recurso no es compatible.');
        }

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
          mimeType: downloadedMime ?? resolvedMime,
        };
      } catch (err) {
        try {
          if (tempFile.exists) {
            tempFile.delete();
          }
        } catch {
          // Ignorar error secundario al limpiar temporal
        }
        throw err;
      } finally {
        clearTimeout(timeoutHandle);
        options?.signal?.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

function createDefaultOpenerAdapter(): ResourceOpenerAdapter {
  return {
    async openLocalFile(uri, mimeType, dialogTitle) {
      // En Android intenta abrir primero con la app PDF/visor predeterminada vía content://
      if (Platform.OS === 'android') {
        try {
          const file = new File(uri);
          const contentUri =
            typeof (file as { contentUri?: unknown }).contentUri === 'string'
              ? (file as { contentUri: string }).contentUri
              : '';
          if (contentUri.startsWith('content://')) {
            await Linking.openURL(contentUri);
            return true;
          }
        } catch {
          // Respaldo limpio al selector de compartir/abrir del sistema
        }
      }
      try {
        if (
          typeof Sharing.isAvailableAsync !== 'function' ||
          typeof Sharing.shareAsync !== 'function'
        ) {
          return false;
        }
        const available = await Sharing.isAvailableAsync();
        if (!available) return false;
        await Sharing.shareAsync(uri, { mimeType, dialogTitle });
        return true;
      } catch {
        return false;
      }
    },
    async openExternalUrl(url) {
      if (!isSafeResourceHttpsUrl(url)) return false;
      try {
        const canOpen = await Linking.canOpenURL(url);
        if (!canOpen) return false;
        await Linking.openURL(url);
        return true;
      } catch {
        return false;
      }
    },
    async openInAppBrowser(url) {
      if (!isSafeResourceHttpsUrl(url)) return false;
      try {
        const WebBrowser = await import('expo-web-browser');
        if (typeof WebBrowser.openBrowserAsync === 'function') {
          await WebBrowser.openBrowserAsync(url, {
            presentationStyle:
              WebBrowser.WebBrowserPresentationStyle?.FULL_SCREEN,
          });
          return true;
        }
      } catch {
        // Fallback al navegador externo si Custom Tabs no está disponible
      }
      try {
        const canOpen = await Linking.canOpenURL(url);
        if (!canOpen) return false;
        await Linking.openURL(url);
        return true;
      } catch {
        return false;
      }
    },
    async exportLocalFile(uri, fileName, mimeType, dialogTitle) {
      if (Platform.OS === 'android' && typeof Directory.pickDirectoryAsync === 'function') {
        let pickedDir: Directory;
        try {
          pickedDir = await Directory.pickDirectoryAsync();
        } catch {
          return 'cancelled';
        }
        const sourceFile = new File(uri);
        if (!sourceFile.exists) {
          return 'unsupported';
        }
        const bytes = await sourceFile.bytes();
        const destFile = pickedDir.createFile(fileName, mimeType);
        await destFile.write(bytes);
        return 'saved';
      }
      if (
        typeof Sharing.isAvailableAsync !== 'function' ||
        typeof Sharing.shareAsync !== 'function'
      ) {
        return 'unsupported';
      }
      const available = await Sharing.isAvailableAsync();
      if (!available) return 'unsupported';
      await Sharing.shareAsync(uri, { mimeType, dialogTitle });
      return 'saved';
    },
  };
}

export function createResourceDownloadsManager(
  fsAdapter: ResourceFileSystemAdapter = createExpoResourceFsAdapter(),
  openerAdapter: ResourceOpenerAdapter = createDefaultOpenerAdapter(),
  urlResolver: (resource: Recurso) => string | null = resolveResourceRemoteUrl,
) {
  const inFlight = new Map<string, Promise<DownloadedResourceEntry>>();
  let indexQueue: Promise<void> = Promise.resolve();

  function withIndexLock<T>(operation: () => Promise<T>): Promise<T> {
    const run = indexQueue.then(operation, operation);
    indexQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async function readIndex(): Promise<DownloadedResourcesIndex> {
    const raw = await readJsonStorage<unknown>(
      STORAGE_KEYS.DOWNLOADED_RESOURCES_INDEX,
      {},
    );
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return {};
    }
    const clean: DownloadedResourcesIndex = {};
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      const entry = sanitizeDownloadedResourceEntry(key, value);
      if (entry) {
        clean[key] = entry;
      }
    }
    return clean;
  }

  async function writeIndex(index: DownloadedResourcesIndex): Promise<void> {
    await writeJsonStorage(STORAGE_KEYS.DOWNLOADED_RESOURCES_INDEX, index);
  }

  async function listDownloadedResources(): Promise<DownloadedResourcesIndex> {
    return withIndexLock(async () => {
      const index = await readIndex();
      let changed = false;

      for (const [key, entry] of Object.entries(index)) {
        const exists = await fsAdapter.fileExists(entry.localUri);
        const size = exists ? await fsAdapter.getFileSize(entry.localUri) : 0;
        if (!exists || size <= 0) {
          if (exists) {
            await fsAdapter.deleteFile(entry.localUri);
          }
          delete index[key];
          changed = true;
        } else if (entry.sizeBytes !== size) {
          entry.sizeBytes = size;
          changed = true;
        }
      }

      if (changed) {
        await writeIndex(index);
      }
      return index;
    });
  }

  async function getDownloadedResource(
    resourceId: string,
  ): Promise<DownloadedResourceEntry | null> {
    const all = await listDownloadedResources();
    return all[resourceId] ?? null;
  }

  async function downloadResource(
    resource: Recurso,
    options?: ResourceDownloadOptions,
  ): Promise<DownloadedResourceEntry> {
    if (!canDownloadResource(resource)) {
      throw new Error('Este recurso estará disponible próximamente.');
    }

    if (options?.signal?.aborted) {
      throw new Error('La descarga fue cancelada.');
    }

    const existingPromise = inFlight.get(resource.id);
    if (existingPromise) {
      return existingPromise;
    }

    const remoteUrl = urlResolver(resource);
    if (!remoteUrl || !isSafeResourceHttpsUrl(remoteUrl)) {
      throw new Error('Este recurso no está disponible para descarga en este momento.');
    }

    const signal = options?.signal;
    let task!: Promise<DownloadedResourceEntry>;
    const onAbortDetach = () => {
      if (inFlight.get(resource.id) === task) {
        inFlight.delete(resource.id);
      }
    };

    task = (async () => {
      try {
        await fsAdapter.ensureDownloadsDir();

        const expectedBytes =
          typeof resource.tamano_bytes === 'number' && resource.tamano_bytes > 0
            ? resource.tamano_bytes
            : 0;

        if (fsAdapter.getAvailableDiskBytes && expectedBytes > 0) {
          const freeBytes = await fsAdapter.getAvailableDiskBytes();
          if (freeBytes !== null && freeBytes < expectedBytes + MIN_FREE_DISK_RESERVE_BYTES) {
            throw new Error(
              'No hay suficiente espacio libre en tu teléfono para guardar este recurso.',
            );
          }
        }

        const fileName = buildSafeResourceFileName(resource);
        const expectedMimeType = inferResourceMimeType(resource);

        const downloaded = await fsAdapter.downloadToFile(remoteUrl, fileName, {
          signal,
          timeoutMs: options?.timeoutMs,
          expectedMimeType,
        });

        if (signal?.aborted) {
          await fsAdapter.deleteFile(downloaded.uri);
          throw new Error('La descarga fue cancelada.');
        }

        const entry: DownloadedResourceEntry = {
          resourceId: resource.id,
          localUri: downloaded.uri,
          sizeBytes: downloaded.sizeBytes,
          mimeType: downloaded.mimeType,
          downloadedAt: new Date().toISOString(),
          updatedAt: resource.updated_at,
        };

        await withIndexLock(async () => {
          const index = await readIndex();
          index[resource.id] = entry;
          await writeIndex(index);
        });

        return entry;
      } finally {
        signal?.removeEventListener('abort', onAbortDetach);
        if (inFlight.get(resource.id) === task) {
          inFlight.delete(resource.id);
        }
      }
    })();

    signal?.addEventListener('abort', onAbortDetach, { once: true });
    inFlight.set(resource.id, task);
    return task;
  }

  async function getDownloadedResourcesTotalBytes(): Promise<number> {
    const index = await listDownloadedResources();
    return Object.values(index).reduce((total, entry) => total + entry.sizeBytes, 0);
  }

  async function deleteDownloadedResource(resourceId: string): Promise<void> {
    await withIndexLock(async () => {
      const index = await readIndex();
      const entry = index[resourceId];
      if (entry) {
        await fsAdapter.deleteFile(entry.localUri);
        delete index[resourceId];
        await writeIndex(index);
      }
    });
  }

  async function clearAllDownloadedResources(): Promise<number> {
    return withIndexLock(async () => {
      const index = await readIndex();
      let removed = 0;
      for (const entry of Object.values(index)) {
        await fsAdapter.deleteFile(entry.localUri);
        removed += 1;
      }
      if (removed > 0) {
        await writeIndex({});
      }
      return removed;
    });
  }

  async function openDownloadedResource(
    entry: DownloadedResourceEntry,
    title: string,
  ): Promise<boolean> {
    return openerAdapter.openLocalFile(entry.localUri, entry.mimeType, title);
  }

  async function exportDownloadedResource(
    resource: Recurso,
    entry: DownloadedResourceEntry,
  ): Promise<'saved' | 'cancelled' | 'unsupported'> {
    const exists = await fsAdapter.fileExists(entry.localUri);
    if (!exists) return 'unsupported';
    const fileName = buildExportResourceFileName(resource);
    if (typeof openerAdapter.exportLocalFile === 'function') {
      return openerAdapter.exportLocalFile(
        entry.localUri,
        fileName,
        entry.mimeType,
        resource.titulo,
      );
    }
    const opened = await openerAdapter.openLocalFile(
      entry.localUri,
      entry.mimeType,
      resource.titulo,
    );
    return opened ? 'saved' : 'unsupported';
  }

  async function openExternalResource(resource: Recurso): Promise<boolean> {
    if (!isSafeResourceHttpsUrl(resource.url_externa)) {
      return false;
    }
    return openerAdapter.openExternalUrl(resource.url_externa!.trim());
  }

  async function openResourceInApp(resource: Recurso): Promise<boolean> {
    const remoteUrl = urlResolver(resource);
    if (!remoteUrl || !isSafeResourceHttpsUrl(remoteUrl)) {
      return false;
    }
    if (typeof openerAdapter.openInAppBrowser === 'function') {
      return openerAdapter.openInAppBrowser(remoteUrl);
    }
    return openerAdapter.openExternalUrl(remoteUrl);
  }

  async function openResourceInBrowser(resource: Recurso): Promise<boolean> {
    const remoteUrl = urlResolver(resource);
    if (!remoteUrl || !isSafeResourceHttpsUrl(remoteUrl)) {
      return false;
    }
    return openerAdapter.openExternalUrl(remoteUrl);
  }

  async function reconcileDownloadedResources(
    activeResources?: readonly Recurso[],
  ): Promise<{
    removedFiles: number;
    removedEntries: number;
  }> {
    return withIndexLock(async () => {
      const index = await readIndex();
      const validUris = new Set<string>();
      const activeById = Array.isArray(activeResources)
        ? new Map(
            activeResources
              .filter((r) => r && r.activo !== false)
              .map((r) => [r.id, r]),
          )
        : null;
      let removedEntries = 0;

      for (const [key, entry] of Object.entries(index)) {
        const exists = await fsAdapter.fileExists(entry.localUri);
        const size = exists ? await fsAdapter.getFileSize(entry.localUri) : 0;
        const activeMeta = activeById ? activeById.get(key) : undefined;
        const isRemovedBySync = activeById !== null && !activeMeta;
        const isStaleVersion =
          Boolean(activeMeta && entry.updatedAt && activeMeta.updated_at) &&
          activeMeta!.updated_at > entry.updatedAt!;

        if (!exists || size <= 0 || isRemovedBySync || isStaleVersion) {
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
      if (fsAdapter.listDownloadedFiles) {
        const files = await fsAdapter.listDownloadedFiles();
        for (const uri of files) {
          if (!validUris.has(uri)) {
            await fsAdapter.deleteFile(uri);
            removedFiles += 1;
          }
        }
      }

      return { removedFiles, removedEntries };
    });
  }

  return {
    listDownloadedResources,
    getDownloadedResourcesTotalBytes,
    getDownloadedResource,
    downloadResource,
    deleteDownloadedResource,
    clearAllDownloadedResources,
    openDownloadedResource,
    exportDownloadedResource,
    openExternalResource,
    openResourceInApp,
    openResourceInBrowser,
    reconcileDownloadedResources,
  };
}

export const resourceDownloads = createResourceDownloadsManager();
