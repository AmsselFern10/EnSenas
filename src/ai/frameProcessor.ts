import { AI_FEATURE_CONTRACT } from './contract';
import {
  buildDynamicFeatureTensor,
  buildStaticFeatureVector,
  type DetectedHand,
  type DynamicSequenceFrame,
  selectActiveHand,
} from './normalizer';
import {
  PredictionStabilizer,
  type StabilityConfig,
  type StabilitySnapshot,
} from './stability';
import {
  isValidInputTensor,
  type ModelKind,
  type TfliteInferenceRunner,
} from './tfliteRunner';

export type FrameProcessingStatus =
  | 'no_hand'
  | 'invalid_frame'
  | 'buffering'
  | 'model_unavailable'
  | 'predicted';

export interface FrameProcessingOutput {
  status: FrameProcessingStatus;
  kind: ModelKind;
  snapshot: StabilitySnapshot | null;
  bufferedFrames: number;
  latencyMs: number;
}

export interface FramePipelineOptions {
  runner: TfliteInferenceRunner;
  stability?: Partial<StabilityConfig>;
  targetLabel?: string;
}

/**
 * Canal desacoplado de procesamiento de fotogramas (sin depender directamente
 * de plugins nativos de cámara): recibe manos detectadas por MediaPipe Hands,
 * normaliza según el contrato v1.0.0, ejecuta el runner `.tflite` si está
 * listo y estabiliza la predicción con EMA + histéresis + hold timer.
 */
export class SignFramePipeline {
  private readonly runner: TfliteInferenceRunner;
  private readonly stabilizer: PredictionStabilizer;
  private readonly windowBuffer: DynamicSequenceFrame[] = [];
  private targetLabel?: string;

  constructor(options: FramePipelineOptions) {
    this.runner = options.runner;
    this.stabilizer = new PredictionStabilizer(options.stability);
    this.targetLabel = options.targetLabel;
  }

  setTargetLabel(label: string | undefined): void {
    if (this.targetLabel !== label) {
      this.targetLabel = label;
      this.stabilizer.reset();
    }
  }

  reset(): void {
    this.windowBuffer.length = 0;
    this.stabilizer.reset();
  }

  processHands(
    hands: readonly DetectedHand[],
    timestampMs: number,
  ): FrameProcessingOutput {
    const activeHand = selectActiveHand(hands);
    const kind = this.runner.kind;

    if (kind === 'static') {
      if (!activeHand) {
        this.stabilizer.reset();
        return {
          status: 'no_hand',
          kind,
          snapshot: null,
          bufferedFrames: 0,
          latencyMs: 0,
        };
      }

      const features = buildStaticFeatureVector(
        activeHand.landmarks,
        activeHand.handedness,
      );
      if (!features || !isValidInputTensor('static', features)) {
        return {
          status: 'invalid_frame',
          kind,
          snapshot: null,
          bufferedFrames: 0,
          latencyMs: 0,
        };
      }

      if (!this.runner.isReady) {
        return {
          status: 'model_unavailable',
          kind,
          snapshot: null,
          bufferedFrames: 0,
          latencyMs: 0,
        };
      }

      const inference = this.runner.run(features);
      if (!inference) {
        return {
          status: 'model_unavailable',
          kind,
          snapshot: null,
          bufferedFrames: 0,
          latencyMs: 0,
        };
      }

      const snapshot = this.stabilizer.update({
        labels: this.runner.labels,
        probabilities: inference.probabilities,
        timestampMs,
        targetLabel: this.targetLabel,
      });

      return {
        status: 'predicted',
        kind,
        snapshot,
        bufferedFrames: 1,
        latencyMs: inference.latencyMs,
      };
    }

    // Modo dinámico con ventana deslizante de T = 30 fotogramas.
    this.windowBuffer.push({
      landmarks: activeHand ? activeHand.landmarks : null,
      handedness: activeHand ? activeHand.handedness : 'Right',
    });
    if (this.windowBuffer.length > AI_FEATURE_CONTRACT.dynamic_window_frames) {
      this.windowBuffer.shift();
    }

    if (!activeHand && this.windowBuffer.every((item) => item.landmarks === null)) {
      this.stabilizer.reset();
      return {
        status: 'no_hand',
        kind,
        snapshot: null,
        bufferedFrames: this.windowBuffer.length,
        latencyMs: 0,
      };
    }

    if (this.windowBuffer.length < AI_FEATURE_CONTRACT.dynamic_window_frames) {
      return {
        status: 'buffering',
        kind,
        snapshot: null,
        bufferedFrames: this.windowBuffer.length,
        latencyMs: 0,
      };
    }

    const tensor = buildDynamicFeatureTensor(this.windowBuffer);
    if (!tensor || !isValidInputTensor('dynamic', tensor)) {
      return {
        status: 'invalid_frame',
        kind,
        snapshot: null,
        bufferedFrames: this.windowBuffer.length,
        latencyMs: 0,
      };
    }

    if (!this.runner.isReady) {
      return {
        status: 'model_unavailable',
        kind,
        snapshot: null,
        bufferedFrames: this.windowBuffer.length,
        latencyMs: 0,
      };
    }

    const inference = this.runner.run(tensor);
    if (!inference) {
      return {
        status: 'model_unavailable',
        kind,
        snapshot: null,
        bufferedFrames: this.windowBuffer.length,
        latencyMs: 0,
      };
    }

    const snapshot = this.stabilizer.update({
      labels: this.runner.labels,
      probabilities: inference.probabilities,
      timestampMs,
      targetLabel: this.targetLabel,
    });

    return {
      status: 'predicted',
      kind,
      snapshot,
      bufferedFrames: this.windowBuffer.length,
      latencyMs: inference.latencyMs,
    };
  }
}
