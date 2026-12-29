import { Image } from 'react-native';
import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import { loadTensorflowModel, type TfliteModel } from 'react-native-fast-tflite';
import {
  createUnavailableRunner,
  getExpectedInputLength,
  isLabelsCompatible,
  type ModelKind,
  type TfliteInferenceRunner,
} from './tfliteRunner';

export type FastTfliteSource = number | { url: string };

export const DEFAULT_MODEL_LOAD_TIMEOUT_MS = 10_000;
const DEV_MODEL_DOWNLOAD_TIMEOUT_MS = 8_000;
const DEV_MODELS_CACHE_DIR = 'ensenas-dev-models';

const BUNDLED_MODEL_REQUIRES: Readonly<
  Partial<Record<ModelKind, number>>
> = {
  static_alphabet: require('../../assets/models/modelo_estatico_alfabeto_fp16.tflite') as number,
  static_numbers: require('../../assets/models/modelo_estatico_numeros_fp16.tflite') as number,
  dynamic: require('../../assets/models/modelo_dinamico_fp16.tflite') as number,
};

const BUNDLED_ANDROID_ASSET_FILENAMES: Readonly<
  Partial<Record<ModelKind, string>>
> = {
  static_alphabet: 'modelo_estatico_alfabeto_fp16.tflite',
  static_numbers: 'modelo_estatico_numeros_fp16.tflite',
  dynamic: 'modelo_dinamico_fp16.tflite',
};

function hasValidTfliteMagic(bytes: Uint8Array): boolean {
  if (bytes.length < 8) return false;
  return (
    bytes[4] === 0x54 && // T
    bytes[5] === 0x46 && // F
    bytes[6] === 0x4c && // L
    bytes[7] === 0x33 // 3
  );
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Tiempo agotado al ${label} (${timeoutMs} ms).`));
    }, timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer !== null) clearTimeout(timer);
  });
}

function extractAssetCacheKey(kind: ModelKind, uri: string): string {
  const hashMatch = /[?&]hash=([a-zA-Z0-9_-]+)/.exec(uri);
  const rawKey = hashMatch ? hashMatch[1] : uri.slice(-32);
  const safeKey = rawKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'bundled';
  return `${kind}-${safeKey}.tflite`;
}

async function resolveBundledReleaseFileSource(
  kind: ModelKind,
  assetModuleId: number,
  cacheDir: Directory,
): Promise<FastTfliteSource> {
  // 1. Vía oficial Expo Asset: extrae el recurso raw de Android a file:// en caché.
  try {
    const expoAsset = Asset.fromModule(assetModuleId);
    if (!expoAsset.downloaded || !expoAsset.localUri) {
      await expoAsset.downloadAsync();
    }
    if (expoAsset.localUri && /^file:\/\//i.test(expoAsset.localUri)) {
      return { url: expoAsset.localUri };
    }
  } catch {
    // Continuar al respaldo directo desde assets/models/ nativo.
  }

  // 2. Respaldo directo desde android/app/src/main/assets/models/ vía Paths.bundle.
  const bundledFileName = BUNDLED_ANDROID_ASSET_FILENAMES[kind];
  if (bundledFileName) {
    const target = new File(cacheDir, `bundled-${bundledFileName}`);
    const tmpTarget = new File(cacheDir, `bundled-${bundledFileName}.tmp`);
    try {
      const bundleFile = new File(Paths.bundle, 'models', bundledFileName);
      const expectedBytes = await bundleFile.bytes();
      if (!hasValidTfliteMagic(expectedBytes) || expectedBytes.length < 16) {
        return assetModuleId;
      }

      if (target.exists && target.size === expectedBytes.length) {
        try {
          const existingBytes = await target.bytes();
          if (
            existingBytes.length === expectedBytes.length &&
            hasValidTfliteMagic(existingBytes)
          ) {
            return { url: target.uri };
          }
        } catch {
          // Reescribir si la lectura falla
        }
      }

      if (target.exists) {
        try {
          target.delete();
        } catch {
          // Ignorar
        }
      }

      // Verificar espacio libre mínimo (modelo + margen de 2 MB) antes de escribir
      const avail = Paths.availableDiskSpace;
      if (
        typeof avail === 'number' &&
        Number.isFinite(avail) &&
        avail < expectedBytes.length + 2 * 1024 * 1024
      ) {
        return assetModuleId;
      }

      if (tmpTarget.exists) {
        try {
          tmpTarget.delete();
        } catch {
          // Ignorar
        }
      }
      tmpTarget.write(expectedBytes);
      tmpTarget.move(target);
      return { url: target.uri };
    } catch {
      if (tmpTarget.exists) {
        try {
          tmpTarget.delete();
        } catch {
          // Ignorar
        }
      }
      // Último recurso: devolver assetModuleId
    }
  }

  return assetModuleId;
}

async function resolveCachedDevAssetSource(
  kind: ModelKind,
  assetModuleId: number,
  timeoutMs: number,
): Promise<FastTfliteSource> {
  let uri = '';
  try {
    const resolved = Image.resolveAssetSource(assetModuleId);
    uri = resolved?.uri ?? '';
  } catch {
    // Continuar con extracción local
  }

  if (/^file:\/\//i.test(uri)) {
    return { url: uri };
  }

  const cacheDir = new Directory(Paths.cache, DEV_MODELS_CACHE_DIR);
  if (!cacheDir.exists) {
    cacheDir.create({ intermediates: true, idempotent: true });
  }

  // En APK Release Android, Image.resolveAssetSource devuelve un nombre de recurso
  // sin protocolo ("assets_models_..."), lo cual falla en HybridAssetLoader (java.net.URL).
  // Lo extraemos a un URI file:// real en caché local.
  if (!/^https?:\/\//i.test(uri)) {
    return resolveBundledReleaseFileSource(kind, assetModuleId, cacheDir);
  }

  const fileName = extractAssetCacheKey(kind, uri);
  const target = new File(cacheDir, fileName);

  // Reutiliza el archivo local si ya fue validado (evita re-descargar desde Metro).
  if (target.exists && target.size > 0) {
    try {
      const existingBytes = await target.bytes();
      if (hasValidTfliteMagic(existingBytes)) {
        return { url: target.uri };
      }
      target.delete();
    } catch {
      try {
        target.delete();
      } catch {
        // Ignorar si ya no existe
      }
    }
  }

  const tempFile = new File(cacheDir, `${fileName}.${Date.now()}.tmp`);
  try {
    const downloaded = await withTimeout(
      File.downloadFileAsync(uri, tempFile, { idempotent: true }),
      Math.min(timeoutMs, DEV_MODEL_DOWNLOAD_TIMEOUT_MS),
      `descargar el modelo ${kind}`,
    );
    if (!downloaded.exists || downloaded.size <= 0) {
      throw new Error(`El modelo ${kind} descargado está vacío.`);
    }
    const bytes = await downloaded.bytes();
    if (!hasValidTfliteMagic(bytes)) {
      throw new Error(`El archivo descargado para ${kind} no es un .tflite válido.`);
    }
    if (target.exists) {
      target.delete();
    }
    await downloaded.move(target);
    return { url: target.uri };
  } catch (err) {
    try {
      if (tempFile.exists) tempFile.delete();
    } catch {
      // Ignorar error secundario al limpiar temporal
    }
    throw err;
  }
}

/**
 * Resuelve la fuente binaria del modelo `.tflite`:
 * - Si proviene de la caché OTA verificada (`file://...`), la carga por URL.
 * - Si es el fallback embebido (`bundled`), usa el `require(...)` de Metro.
 */
export function resolveFastTfliteSource(
  kind: ModelKind,
  resolved: { source: 'ota_cache' | 'bundled' | 'unavailable'; modelSource: string | null },
): FastTfliteSource | null {
  if (resolved.source === 'ota_cache' && resolved.modelSource) {
    return { url: resolved.modelSource };
  }
  if (resolved.source === 'bundled') {
    const req = BUNDLED_MODEL_REQUIRES[kind];
    return typeof req === 'number' ? req : null;
  }
  return null;
}

/**
 * Crea un `TfliteInferenceRunner` real sobre `react-native-fast-tflite` (Nitro v3)
 * usando delegación CPU estándar (100 % compatible con `TFLITE_BUILTINS` FP16).
 * En desarrollo cachea los assets servidos por Metro en disco con timeout estricto
 * para evitar bloqueos en `http://localhost:8081`.
 * Ante cualquier error de carga o incompatibilidad, degrada de forma segura a
 * `createUnavailableRunner` y reporta el motivo vía `onError`.
 */
export async function createFastTfliteRunner(options: {
  kind: ModelKind;
  source: FastTfliteSource | null;
  labels: readonly string[];
  timeoutMs?: number;
  onError?: (message: string) => void;
}): Promise<TfliteInferenceRunner> {
  const {
    kind,
    source,
    labels,
    timeoutMs = DEFAULT_MODEL_LOAD_TIMEOUT_MS,
    onError,
  } = options;
  if (source === null || !isLabelsCompatible(labels)) {
    return createUnavailableRunner(kind, labels);
  }

  let model: TfliteModel | null = null;
  try {
    const effectiveSource =
      typeof source === 'number'
        ? await resolveCachedDevAssetSource(kind, source, timeoutMs)
        : source;

    model = await withTimeout(
      loadTensorflowModel(effectiveSource, []),
      timeoutMs,
      `cargar el modelo ${kind}`,
    );
  } catch (err) {
    const detail =
      err instanceof Error && err.message
        ? err.message
        : `Error al cargar el modelo ${kind}.`;
    if (__DEV__) {
      // eslint-disable-next-line no-console
      console.warn('[FastTflite]', detail);
    }
    onError?.(detail);
    return createUnavailableRunner(kind, labels);
  }

  const expectedLength = getExpectedInputLength(kind);
  let disposed = false;

  return {
    get isReady() {
      return !disposed && model !== null;
    },
    kind,
    labels: [...labels],
    run(inputTensor: Float32Array) {
      if (disposed || !model) return null;
      if (inputTensor.length !== expectedLength) return null;

      const t0 = typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
      try {
        // Asegurar un ArrayBuffer exacto (evita vistas con byteOffset distinto de 0).
        const exactBuffer =
          inputTensor.byteOffset === 0 &&
          inputTensor.byteLength === inputTensor.buffer.byteLength
            ? inputTensor.buffer
            : inputTensor.slice().buffer;
        const outputs = model.runSync([exactBuffer as ArrayBuffer]);
        const rawOut = outputs[0];
        if (!rawOut) return null;
        const probabilities = new Float32Array(rawOut);
        const t1 = typeof performance !== 'undefined' && typeof performance.now === 'function'
          ? performance.now()
          : Date.now();
        return {
          probabilities,
          latencyMs: Math.max(0, t1 - t0),
        };
      } catch {
        return null;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      try {
        model?.dispose();
      } catch {
        // Ignorar errores al liberar intérprete nativo
      }
      model = null;
    },
  };
}
