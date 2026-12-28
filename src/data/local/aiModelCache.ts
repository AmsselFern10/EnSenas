import { Directory, File, Paths } from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import {
  isLabelsCompatible,
  type ModelKind,
  parseLabelsText,
} from '@/ai/tfliteRunner';
import {
  readJsonStorage,
  STORAGE_KEYS,
  writeJsonStorage,
} from './asyncStorageKeys';

export const DEFAULT_MODEL_DOWNLOAD_TIMEOUT_MS = 30_000;
export const SHA256_HEX_REGEX = /^[a-f0-9]{64}$/;
export const MODELS_DIR_NAME = 'ensenas-models';

const MAX_MODEL_BYTES = 15 * 1024 * 1024;
const MAX_LABELS_BYTES = 1 * 1024 * 1024;

export interface CachedAiModelEntry {
  kind: ModelKind;
  versionId: string;
  versionCodigo: string;
  sha256: string;
  numClasses: number;
  sizeBytes: number;
  modelUri: string;
  labelsUri: string;
  labels: string[];
  installedAt: string;
  updatedAt?: string;
}

export type AiModelsManifest = Partial<Record<ModelKind, CachedAiModelEntry>>;

export interface RemoteModelInstallDescriptor {
  kind: ModelKind;
  versionId: string;
  versionCodigo: string;
  expectedSha256: string;
  expectedNumClasses: number;
  modelUrl: string;
  labelsUrl: string;
  updatedAt?: string;
}

export interface ModelInstallOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface ModelFileSystemAdapter {
  ensureVersionDir(kind: ModelKind, versionCodigo: string): Promise<string>;
  fileExists(uri: string): Promise<boolean>;
  getFileSize(uri: string): Promise<number>;
  readBytes(uri: string): Promise<Uint8Array>;
  readText(uri: string): Promise<string>;
  deleteFile(uri: string): Promise<void>;
  deleteDirectory(uri: string): Promise<void>;
  listKindVersionDirs(kind: ModelKind): Promise<string[]>;
  downloadToTempAndMove(input: {
    remoteUrl: string;
    dirUri: string;
    targetFileName: string;
    signal?: AbortSignal;
    timeoutMs: number;
    maxBytes: number;
    validateTemp?: (tempUri: string) => Promise<void>;
  }): Promise<{ targetUri: string; sizeBytes: number }>;
}

export interface ModelHashAdapter {
  sha256Hex(bytes: Uint8Array): Promise<string>;
}

export function sanitizeVersionSegment(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return cleaned || 'unknown';
}

export function isValidTfliteMagic(bytes: Uint8Array): boolean {
  if (bytes.length < 8) return false;
  return (
    bytes[4] === 0x54 && // T
    bytes[5] === 0x46 && // F
    bytes[6] === 0x4c && // L
    bytes[7] === 0x33 // 3
  );
}

export function isValidSha256(value: string): boolean {
  return SHA256_HEX_REGEX.test(value.trim().toLowerCase());
}

function bytesToHex(buffer: ArrayBuffer): string {
  const view = new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < view.length; i += 1) {
    hex += view[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function isModelKind(value: string): value is ModelKind {
  return (
    value === 'static_alphabet' ||
    value === 'static_numbers' ||
    value === 'dynamic' ||
    value === 'courtesy_body'
  );
}

function sanitizeManifestEntry(
  key: string,
  raw: unknown,
): CachedAiModelEntry | null {
  if (!isModelKind(key) || !raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const item = raw as Partial<CachedAiModelEntry>;
  if (
    item.kind !== key ||
    typeof item.versionId !== 'string' ||
    !item.versionId.trim() ||
    typeof item.versionCodigo !== 'string' ||
    !item.versionCodigo.trim() ||
    typeof item.sha256 !== 'string' ||
    !isValidSha256(item.sha256) ||
    typeof item.numClasses !== 'number' ||
    !Number.isInteger(item.numClasses) ||
    item.numClasses <= 0 ||
    typeof item.sizeBytes !== 'number' ||
    !Number.isFinite(item.sizeBytes) ||
    item.sizeBytes <= 0 ||
    typeof item.modelUri !== 'string' ||
    !item.modelUri.trim() ||
    typeof item.labelsUri !== 'string' ||
    !item.labelsUri.trim() ||
    !Array.isArray(item.labels) ||
    !isLabelsCompatible(item.labels, item.numClasses) ||
    typeof item.installedAt !== 'string'
  ) {
    return null;
  }
  return {
    kind: item.kind,
    versionId: item.versionId,
    versionCodigo: item.versionCodigo,
    sha256: item.sha256.trim().toLowerCase(),
    numClasses: item.numClasses,
    sizeBytes: Math.trunc(item.sizeBytes),
    modelUri: item.modelUri,
    labelsUri: item.labelsUri,
    labels: item.labels.map((l) => String(l).trim().toUpperCase()),
    installedAt: item.installedAt,
    updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : undefined,
  };
}

function createExpoModelFsAdapter(): ModelFileSystemAdapter {
  const getModelsRoot = () => new Directory(Paths.document, MODELS_DIR_NAME);
  const getKindDir = (kind: ModelKind) => new Directory(getModelsRoot(), kind);

  return {
    async ensureVersionDir(kind, versionCodigo) {
      const dir = new Directory(getKindDir(kind), sanitizeVersionSegment(versionCodigo));
      if (!dir.exists) {
        dir.create({ intermediates: true, idempotent: true });
      }
      return dir.uri;
    },
    async fileExists(uri) {
      try {
        return new File(uri).exists;
      } catch {
        return false;
      }
    },
    async getFileSize(uri) {
      try {
        const file = new File(uri);
        return file.exists ? file.size : 0;
      } catch {
        return 0;
      }
    },
    async readBytes(uri) {
      return new File(uri).bytes();
    },
    async readText(uri) {
      return new File(uri).text();
    },
    async deleteFile(uri) {
      try {
        const file = new File(uri);
        if (file.exists) {
          file.delete();
        }
      } catch {
        // Ignorar si el SO ya eliminó el archivo
      }
    },
    async deleteDirectory(uri) {
      try {
        const dir = new Directory(uri);
        if (dir.exists) {
          dir.delete();
        }
      } catch {
        // Ignorar errores secundarios al limpiar versiones antiguas
      }
    },
    async listKindVersionDirs(kind) {
      try {
        const kindDir = getKindDir(kind);
        if (!kindDir.exists) return [];
        return kindDir
          .list()
          .filter((entry): entry is Directory => entry instanceof Directory)
          .map((dir) => dir.uri);
      } catch {
        return [];
      }
    },
    async downloadToTempAndMove({
      remoteUrl,
      dirUri,
      targetFileName,
      signal,
      timeoutMs,
      maxBytes,
      validateTemp,
    }) {
      const dir = new Directory(dirUri);
      if (!dir.exists) {
        dir.create({ intermediates: true, idempotent: true });
      }
      const target = new File(dir, targetFileName);
      const tempFile = new File(dir, `${targetFileName}.${Date.now()}.tmp`);

      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);
      const onExternalAbort = () => controller.abort();
      signal?.addEventListener('abort', onExternalAbort, { once: true });

      try {
        if (controller.signal.aborted) {
          throw new Error('La descarga del modelo fue cancelada.');
        }

        const downloaded = await File.downloadFileAsync(remoteUrl, tempFile, {
          idempotent: true,
        });

        if (controller.signal.aborted) {
          throw new Error('La descarga del modelo fue cancelada.');
        }
        if (!downloaded.exists || downloaded.size <= 0) {
          throw new Error('El archivo del modelo descargado está vacío.');
        }
        if (downloaded.size > maxBytes) {
          throw new Error('El archivo del modelo supera el tamaño permitido.');
        }

        if (validateTemp) {
          await validateTemp(downloaded.uri);
        }

        if (controller.signal.aborted) {
          throw new Error('La descarga del modelo fue cancelada.');
        }

        if (target.exists) {
          target.delete();
        }
        await downloaded.move(target);

        const finalSize = target.exists ? target.size : 0;
        if (finalSize <= 0) {
          throw new Error('No se pudo guardar el modelo en el dispositivo.');
        }
        return { targetUri: target.uri, sizeBytes: finalSize };
      } catch (err) {
        try {
          if (tempFile.exists) tempFile.delete();
        } catch {
          // Ignorar error secundario al limpiar temporal
        }
        throw err;
      } finally {
        clearTimeout(timeoutHandle);
        signal?.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

function createExpoHashAdapter(): ModelHashAdapter {
  return {
    async sha256Hex(bytes) {
      const digest = await Crypto.digest(
        Crypto.CryptoDigestAlgorithm.SHA256,
        bytes as unknown as BufferSource,
      );
      return bytesToHex(digest);
    },
  };
}

function extractDirFromFileUri(fileUri: string): string {
  const normalized = fileUri.replace(/\/+$/, '');
  const lastSlash = normalized.lastIndexOf('/');
  return lastSlash > 0 ? normalized.slice(0, lastSlash) : normalized;
}

export function createAiModelCacheManager(
  fsAdapter: ModelFileSystemAdapter = createExpoModelFsAdapter(),
  hashAdapter: ModelHashAdapter = createExpoHashAdapter(),
) {
  const inFlight = new Map<ModelKind, Promise<CachedAiModelEntry>>();
  let manifestQueue: Promise<void> = Promise.resolve();

  function withManifestLock<T>(operation: () => Promise<T>): Promise<T> {
    const run = manifestQueue.then(operation, operation);
    manifestQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async function readManifest(): Promise<AiModelsManifest> {
    const raw = await readJsonStorage<unknown>(
      STORAGE_KEYS.AI_MODELS_MANIFEST,
      {},
    );
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const clean: AiModelsManifest = {};
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      const entry = sanitizeManifestEntry(key, value);
      if (entry) {
        clean[entry.kind] = entry;
      }
    }
    return clean;
  }

  async function writeManifest(manifest: AiModelsManifest): Promise<void> {
    await writeJsonStorage(STORAGE_KEYS.AI_MODELS_MANIFEST, manifest);
  }

  async function getCachedModel(
    kind: ModelKind,
  ): Promise<CachedAiModelEntry | null> {
    return withManifestLock(async () => {
      const manifest = await readManifest();
      const entry = manifest[kind];
      if (!entry) return null;
      const modelOk =
        (await fsAdapter.fileExists(entry.modelUri)) &&
        (await fsAdapter.getFileSize(entry.modelUri)) > 0;
      const labelsOk =
        (await fsAdapter.fileExists(entry.labelsUri)) &&
        (await fsAdapter.getFileSize(entry.labelsUri)) > 0;
      if (!modelOk || !labelsOk) {
        await fsAdapter.deleteDirectory(extractDirFromFileUri(entry.modelUri));
        delete manifest[kind];
        await writeManifest(manifest);
        return null;
      }
      return entry;
    });
  }

  async function getTotalCachedBytes(): Promise<number> {
    const manifest = await withManifestLock(() => readManifest());
    let total = 0;
    for (const entry of Object.values(manifest)) {
      if (!entry) continue;
      if (await fsAdapter.fileExists(entry.modelUri)) {
        total += await fsAdapter.getFileSize(entry.modelUri);
      }
    }
    return total;
  }

  async function installOrUpdateModel(
    descriptor: RemoteModelInstallDescriptor,
    options?: ModelInstallOptions,
  ): Promise<CachedAiModelEntry> {
    const expectedSha = descriptor.expectedSha256.trim().toLowerCase();
    if (!isValidSha256(expectedSha)) {
      throw new Error('La huella SHA-256 del servidor no es válida.');
    }
    if (!/^https:\/\//i.test(descriptor.modelUrl) || !/^https:\/\//i.test(descriptor.labelsUrl)) {
      throw new Error('Las URLs del modelo deben usar HTTPS.');
    }

    const existingTask = inFlight.get(descriptor.kind);
    if (existingTask) return existingTask;

    const timeoutMs =
      options?.timeoutMs && options.timeoutMs > 0
        ? options.timeoutMs
        : DEFAULT_MODEL_DOWNLOAD_TIMEOUT_MS;

    let task!: Promise<CachedAiModelEntry>;
    task = (async () => {
      const dirUri = await fsAdapter.ensureVersionDir(
        descriptor.kind,
        descriptor.versionCodigo,
      );
      let validatedLabels: string[] = [];
      let promotedModelUri: string | null = null;
      let promotedLabelsUri: string | null = null;
      let promotedSize = 0;

      try {
        // 1. Descargar y validar etiquetas primero (archivo muy liviano)
        const labelsRes = await fsAdapter.downloadToTempAndMove({
          remoteUrl: descriptor.labelsUrl,
          dirUri,
          targetFileName: 'labels.txt',
          signal: options?.signal,
          timeoutMs,
          maxBytes: MAX_LABELS_BYTES,
          validateTemp: async (tempUri) => {
            const rawText = await fsAdapter.readText(tempUri);
            const parsed = parseLabelsText(rawText);
            if (!isLabelsCompatible(parsed, descriptor.expectedNumClasses)) {
              throw new Error(
                'Las etiquetas del modelo descargado no coinciden con las clases esperadas.',
              );
            }
            validatedLabels = parsed;
          },
        });
        promotedLabelsUri = labelsRes.targetUri;

        // 2. Descargar y validar artefacto .tflite (TFL3 + SHA-256) antes de mover atómicamente
        const modelRes = await fsAdapter.downloadToTempAndMove({
          remoteUrl: descriptor.modelUrl,
          dirUri,
          targetFileName: 'model.tflite',
          signal: options?.signal,
          timeoutMs,
          maxBytes: MAX_MODEL_BYTES,
          validateTemp: async (tempUri) => {
            const bytes = await fsAdapter.readBytes(tempUri);
            if (!isValidTfliteMagic(bytes)) {
              throw new Error('El artefacto descargado no es un modelo TensorFlow Lite válido.');
            }
            const realSha = (await hashAdapter.sha256Hex(bytes)).trim().toLowerCase();
            if (realSha !== expectedSha) {
              throw new Error(
                'La verificación SHA-256 del modelo falló; se conserva la versión anterior.',
              );
            }
          },
        });
        promotedModelUri = modelRes.targetUri;
        promotedSize = modelRes.sizeBytes;

        const nextEntry: CachedAiModelEntry = {
          kind: descriptor.kind,
          versionId: descriptor.versionId,
          versionCodigo: descriptor.versionCodigo,
          sha256: expectedSha,
          numClasses: validatedLabels.length,
          sizeBytes: promotedSize,
          modelUri: promotedModelUri,
          labelsUri: promotedLabelsUri,
          labels: validatedLabels,
          installedAt: new Date().toISOString(),
          updatedAt: descriptor.updatedAt,
        };

        // 3. Guardar manifiesto y recién entonces purgar versiones antiguas del mismo tipo
        await withManifestLock(async () => {
          const manifest = await readManifest();
          manifest[descriptor.kind] = nextEntry;
          await writeManifest(manifest);
        });

        const versionDirs = await fsAdapter.listKindVersionDirs(descriptor.kind);
        const keepDir = extractDirFromFileUri(promotedModelUri);
        for (const oldDir of versionDirs) {
          if (oldDir.replace(/\/+$/, '') !== keepDir.replace(/\/+$/, '')) {
            await fsAdapter.deleteDirectory(oldDir);
          }
        }

        return nextEntry;
      } catch (err) {
        // Si falló antes de escribir el manifiesto, no dejar restos de la versión incompleta
        const active = await withManifestLock(async () => {
          const manifest = await readManifest();
          return manifest[descriptor.kind];
        });
        if (!active || active.versionCodigo !== descriptor.versionCodigo || active.sha256 !== expectedSha) {
          if (promotedModelUri) await fsAdapter.deleteFile(promotedModelUri);
          if (promotedLabelsUri) await fsAdapter.deleteFile(promotedLabelsUri);
          await fsAdapter.deleteDirectory(dirUri);
        }
        throw err;
      } finally {
        if (inFlight.get(descriptor.kind) === task) {
          inFlight.delete(descriptor.kind);
        }
      }
    })();

    inFlight.set(descriptor.kind, task);
    return task;
  }

  async function removeCachedModel(kind: ModelKind): Promise<void> {
    await withManifestLock(async () => {
      const manifest = await readManifest();
      const entry = manifest[kind];
      if (entry) {
        await fsAdapter.deleteDirectory(extractDirFromFileUri(entry.modelUri));
        delete manifest[kind];
        await writeManifest(manifest);
      }
    });
  }

  async function clearAllModels(): Promise<void> {
    await withManifestLock(async () => {
      const manifest = await readManifest();
      for (const entry of Object.values(manifest)) {
        if (!entry) continue;
        await fsAdapter.deleteDirectory(extractDirFromFileUri(entry.modelUri));
      }
      await writeManifest({});
    });
  }

  return {
    readManifest: () => withManifestLock(() => readManifest()),
    getCachedModel,
    getTotalCachedBytes,
    installOrUpdateModel,
    removeCachedModel,
    clearAllModels,
  };
}

export const aiModelCache = createAiModelCacheManager();
