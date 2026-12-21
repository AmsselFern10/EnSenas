import { AI_FEATURE_CONTRACT } from './contract';

export type ModelKind = 'static' | 'dynamic';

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
 * Parsea `labels_estatico.txt` o `labels_dinamico.txt` (una glosa en MAYÚSCULAS
 * por línea, ignorando líneas vacías).
 */
export function parseLabelsText(raw: string): string[] {
  if (typeof raw !== 'string') return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim().toUpperCase())
    .filter((line) => line.length > 0);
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
 * Valida la longitud del tensor de entrada antes de invocar al intérprete nativo.
 */
export function isValidInputTensor(
  kind: ModelKind,
  inputTensor: Float32Array,
): boolean {
  const expectedLength =
    kind === 'static'
      ? AI_FEATURE_CONTRACT.static_input_dim
      : AI_FEATURE_CONTRACT.dynamic_window_frames *
        AI_FEATURE_CONTRACT.dynamic_input_dim;
  return inputTensor.length === expectedLength;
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
