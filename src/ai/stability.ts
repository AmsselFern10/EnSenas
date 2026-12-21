import { AI_FEATURE_CONTRACT } from './contract';

export interface StabilityConfig {
  confidenceMin: number;
  emaAlpha: number;
  top1Top2Margin: number;
  holdTimeMs: number;
}

export interface StabilityUpdateInput {
  labels: readonly string[];
  probabilities: Float32Array | readonly number[];
  timestampMs: number;
  targetLabel?: string;
}

export interface StabilitySnapshot {
  topLabel: string | null;
  topConfidence: number;
  secondConfidence: number;
  margin: number;
  holdElapsedMs: number;
  holdProgress: number;
  isStable: boolean;
  isConfirmed: boolean;
  smoothedProbs: Float32Array;
}

export const DEFAULT_STABILITY_CONFIG: StabilityConfig = {
  confidenceMin: AI_FEATURE_CONTRACT.inference_thresholds.confidence_min,
  emaAlpha: AI_FEATURE_CONTRACT.inference_thresholds.ema_alpha,
  top1Top2Margin: AI_FEATURE_CONTRACT.inference_thresholds.top1_top2_margin,
  holdTimeMs: AI_FEATURE_CONTRACT.inference_thresholds.default_hold_time_ms,
};

/**
 * Suavizador exponencial (EMA) + histéresis de margen top1-top2 + temporizador
 * de sostenimiento para evitar parpadeos en la cámara guiada.
 */
export class PredictionStabilizer {
  private readonly config: StabilityConfig;
  private smoothedProbs: Float32Array | null = null;
  private candidateLabel: string | null = null;
  private holdStartedAtMs: number | null = null;
  private lastTimestampMs: number | null = null;

  constructor(config: Partial<StabilityConfig> = {}) {
    this.config = { ...DEFAULT_STABILITY_CONFIG, ...config };
  }

  reset(): void {
    this.smoothedProbs = null;
    this.candidateLabel = null;
    this.holdStartedAtMs = null;
    this.lastTimestampMs = null;
  }

  update(input: StabilityUpdateInput): StabilitySnapshot {
    const count = Math.min(input.labels.length, input.probabilities.length);
    if (count === 0) {
      this.reset();
      return {
        topLabel: null,
        topConfidence: 0,
        secondConfidence: 0,
        margin: 0,
        holdElapsedMs: 0,
        holdProgress: 0,
        isStable: false,
        isConfirmed: false,
        smoothedProbs: new Float32Array(0),
      };
    }

    const alpha = Math.max(0.01, Math.min(1, this.config.emaAlpha));
    if (!this.smoothedProbs || this.smoothedProbs.length !== count) {
      this.smoothedProbs = new Float32Array(count);
      for (let i = 0; i < count; i += 1) {
        this.smoothedProbs[i] = input.probabilities[i];
      }
    } else {
      for (let i = 0; i < count; i += 1) {
        this.smoothedProbs[i] =
          alpha * input.probabilities[i] + (1 - alpha) * this.smoothedProbs[i];
      }
    }

    let topIdx = 0;
    let topConfidence = -Infinity;
    let secondConfidence = 0;

    for (let i = 0; i < count; i += 1) {
      const p = this.smoothedProbs[i];
      if (p > topConfidence) {
        secondConfidence = topConfidence === -Infinity ? 0 : topConfidence;
        topConfidence = p;
        topIdx = i;
      } else if (p > secondConfidence) {
        secondConfidence = p;
      }
    }

    if (topConfidence === -Infinity) topConfidence = 0;

    const topLabel = input.labels[topIdx] ?? null;
    const margin = Math.max(0, topConfidence - secondConfidence);
    const matchesTarget =
      !input.targetLabel ||
      (topLabel !== null &&
        topLabel.trim().toUpperCase() === input.targetLabel.trim().toUpperCase());
    const isStable =
      topLabel !== null &&
      matchesTarget &&
      topConfidence >= this.config.confidenceMin &&
      margin >= this.config.top1Top2Margin;

    const safeNow =
      this.lastTimestampMs !== null
        ? Math.max(this.lastTimestampMs, input.timestampMs)
        : input.timestampMs;
    this.lastTimestampMs = safeNow;

    let holdElapsedMs = 0;
    if (isStable) {
      if (this.candidateLabel !== topLabel || this.holdStartedAtMs === null) {
        this.candidateLabel = topLabel;
        this.holdStartedAtMs = safeNow;
      } else {
        holdElapsedMs = Math.max(0, safeNow - this.holdStartedAtMs);
      }
    } else {
      this.candidateLabel = null;
      this.holdStartedAtMs = null;
    }

    const holdProgress =
      this.config.holdTimeMs > 0
        ? Math.max(0, Math.min(1, holdElapsedMs / this.config.holdTimeMs))
        : isStable
          ? 1
          : 0;

    return {
      topLabel,
      topConfidence,
      secondConfidence,
      margin,
      holdElapsedMs,
      holdProgress,
      isStable,
      isConfirmed: isStable && holdElapsedMs >= this.config.holdTimeMs,
      smoothedProbs: new Float32Array(this.smoothedProbs),
    };
  }
}
