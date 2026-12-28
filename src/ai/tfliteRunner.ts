import { AI_FEATURE_CONTRACT } from './contract';

export type ModelKind =
  | 'static_alphabet'
  | 'static_numbers'
  | 'dynamic'
  | 'courtesy_body';

export const COURTESY_BODY_WINDOW_FRAMES = 40;
export const COURTESY_BODY_INPUT_DIM = 186;

export interface FeatureContractDescriptor {
  contract_version: string;
  min_app_version: string;
  mediapipe_version: string;
  scale_method: string;
  static_input_dim: number;
  dynamic_window_frames: number;
  dynamic_input_dim: number;
}

export interface ModelPackageMetadata {
  version: string;
  kind: ModelKind;
  labels: readonly string[];
  contract: FeatureContractDescriptor;
}

export interface InferenceResult {
  probabilities: Float32Array;
  latencyMs: number;
}

export interface TfliteInferenceRunner {
  readonly isReady: boolean;
  readonly kind: ModelKind;
  readonly labels: readonly string[];
  run(inputTensor: Float32Array): InferenceResult | null;
  dispose(): void;
}

/**
 * Parsea un archivo `labels_*.txt` (una glosa por línea, sin vacías, en
 * MAYÚSCULAS). Conserva etiquetas de control como `_ESTATICA` y `_TRANSICION`.
 */
export function parseLabelsText(raw: string): string[] {
  if (typeof raw !== 'string') return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim().toUpperCase())
    .filter((line) => line.length > 0);
}

/**
 * Valida que el arreglo de etiquetas sea compatible antes de habilitar inferencia:
 * no vacío, sin duplicados y (si se especifica) con la cantidad de clases exacta.
 */
export function isLabelsCompatible(
  labels: readonly string[],
  expectedCount?: number,
): boolean {
  if (!Array.isArray(labels) || labels.length === 0) return false;
  if (expectedCount !== undefined && labels.length !== expectedCount) {
    return false;
  }
  const seen = new Set<string>();
  for (const label of labels) {
    const norm = label.trim().toUpperCase();
    if (!norm || seen.has(norm)) return false;
    seen.add(norm);
  }
  return true;
}

/**
 * Comprueba que el `feature_contract.json` del paquete `.tflite` coincida con
 * las dimensiones y método de escala congelados en la app.
 */
export function isContractCompatible(
  descriptor: Partial<FeatureContractDescriptor> | null | undefined,
): boolean {
  if (!descriptor) return false;
  return (
    descriptor.contract_version === AI_FEATURE_CONTRACT.contract_version &&
    descriptor.scale_method === AI_FEATURE_CONTRACT.scale_method &&
    descriptor.static_input_dim === AI_FEATURE_CONTRACT.static_input_dim &&
    descriptor.dynamic_window_frames ===
      AI_FEATURE_CONTRACT.dynamic_window_frames &&
    descriptor.dynamic_input_dim === AI_FEATURE_CONTRACT.dynamic_input_dim
  );
}

/**
 * Devuelve la longitud plana esperada del tensor de entrada para cada modelo.
 */
export function getExpectedInputLength(kind: ModelKind): number {
  switch (kind) {
    case 'static_alphabet':
    case 'static_numbers':
      return AI_FEATURE_CONTRACT.static_input_dim;
    case 'dynamic':
      return (
        AI_FEATURE_CONTRACT.dynamic_window_frames *
        AI_FEATURE_CONTRACT.dynamic_input_dim
      );
    case 'courtesy_body':
      return COURTESY_BODY_WINDOW_FRAMES * COURTESY_BODY_INPUT_DIM;
  }
}

/**
 * Valida la longitud del tensor de entrada antes de invocar al intérprete nativo.
 */
export function isValidInputTensor(
  kind: ModelKind,
  inputTensor: Float32Array,
): boolean {
  return inputTensor.length === getExpectedInputLength(kind);
}

/**
 * Runner de respaldo seguro mientras no exista un modelo `.tflite` cargado
 * ni runtime nativo montado en el dispositivo.
 */
export function createUnavailableRunner(
  kind: ModelKind,
  labels: readonly string[] = [],
): TfliteInferenceRunner {
  return {
    isReady: false,
    kind,
    labels: [...labels],
    run: () => null,
    dispose: () => {},
  };
}
