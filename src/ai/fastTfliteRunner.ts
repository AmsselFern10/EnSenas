import { loadTensorflowModel, type TfliteModel } from 'react-native-fast-tflite';
import {
  createUnavailableRunner,
  getExpectedInputLength,
  isLabelsCompatible,
  type ModelKind,
  type TfliteInferenceRunner,
} from './tfliteRunner';

export type FastTfliteSource = number | { url: string };

const BUNDLED_MODEL_REQUIRES: Readonly<
  Partial<Record<ModelKind, number>>
> = {
  static_alphabet: require('../../assets/models/modelo_estatico_alfabeto_fp16.tflite') as number,
  static_numbers: require('../../assets/models/modelo_estatico_numeros_fp16.tflite') as number,
  dynamic: require('../../assets/models/modelo_dinamico_fp16.tflite') as number,
};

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
 * Ante cualquier error de carga o incompatibilidad, degrada de forma segura a
 * `createUnavailableRunner`.
 */
export async function createFastTfliteRunner(options: {
  kind: ModelKind;
  source: FastTfliteSource | null;
  labels: readonly string[];
}): Promise<TfliteInferenceRunner> {
  const { kind, source, labels } = options;
  if (source === null || !isLabelsCompatible(labels)) {
    return createUnavailableRunner(kind, labels);
  }

  let model: TfliteModel | null = null;
  try {
    model = await loadTensorflowModel(source, []);
  } catch {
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
