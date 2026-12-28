import { AI_FEATURE_CONTRACT } from './contract';

/** Clases negativas del modelo dinámico que nunca deben emitirse al usuario. */
export const NEGATIVE_DYNAMIC_CLASSES = new Set<string>([
  '_ESTATICA',
  '_TRANSICION',
]);

export interface StabilityConfig {
  confidenceMin: number;
  emaAlpha: number;
  top1Top2Margin: number;
  holdTimeMs: number;
  /** Bloquea re-emisión de la misma seña hasta cambio sostenido o salida limpia (Deletreo). */
  antiDuplicate?: boolean;
  /** Frames consecutivos de otra seña estable requeridos para desbloquear. */
  unlockStreakFrames?: number;
  /** Frames consecutivos de baja confianza (< 0.50) requeridos para desbloquear. */
  neutralUnlockFrames?: number;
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
  /** True si la etiqueta coincide con una clase negativa (`_ESTATICA` / `_TRANSICION`). */
  isNegativeClass: boolean;
  /** True si está retenida por anti-duplicación tras haberse emitido previamente. */
  isLockedDuplicate: boolean;
  smoothedProbs: Float32Array;
}

export const DEFAULT_STABILITY_CONFIG: StabilityConfig = {
  confidenceMin: AI_FEATURE_CONTRACT.inference_thresholds.static_confidence_min,
  emaAlpha: AI_FEATURE_CONTRACT.inference_thresholds.ema_alpha,
  top1Top2Margin: AI_FEATURE_CONTRACT.inference_thresholds.top1_top2_margin,
  holdTimeMs: AI_FEATURE_CONTRACT.inference_thresholds.default_hold_time_ms,
  antiDuplicate: false,
  unlockStreakFrames: 4,
  neutralUnlockFrames: 5,
};

/**
 * Suavizador exponencial (EMA) + histéresis de margen top1-top2 + temporizador
 * de sostenimiento + bloqueo anti-duplicación opcional para Modo Deletreo.
 */
export class PredictionStabilizer {
  private readonly config: Required<StabilityConfig>;
  private smoothedProbs: Float32Array | null = null;
  private candidateLabel: string | null = null;
  private holdStartedAtMs: number | null = null;
  private lastTimestampMs: number | null = null;
  private lockedLabel: string | null = null;
  private unlockStreak = 0;
  private neutralStreak = 0;
  private dropStreak = 0;

  constructor(config: Partial<StabilityConfig> = {}) {
    this.config = {
      ...DEFAULT_STABILITY_CONFIG,
      ...config,
      antiDuplicate: config.antiDuplicate ?? false,
      unlockStreakFrames: config.unlockStreakFrames ?? 4,
      neutralUnlockFrames: config.neutralUnlockFrames ?? 5,
    };
  }

  reset(): void {
    this.smoothedProbs = null;
    this.candidateLabel = null;
    this.holdStartedAtMs = null;
    this.lastTimestampMs = null;
    this.lockedLabel = null;
    this.unlockStreak = 0;
    this.neutralStreak = 0;
    this.dropStreak = 0;
  }

  unlock(): void {
    this.lockedLabel = null;
    this.unlockStreak = 0;
    this.neutralStreak = 0;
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
        isNegativeClass: false,
        isLockedDuplicate: false,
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
    const normTop = topLabel ? topLabel.trim().toUpperCase() : null;
    const isNegativeClass =
      normTop !== null && NEGATIVE_DYNAMIC_CLASSES.has(normTop);
    const margin = Math.max(0, topConfidence - secondConfidence);
    const matchesTarget =
      !input.targetLabel ||
      (normTop !== null &&
        normTop === input.targetLabel.trim().toUpperCase());

    // Desbloqueo explícito anti-duplicación (ignora caídas fugaces de 1–3 frames).
    if (this.config.antiDuplicate && this.lockedLabel !== null) {
      if (
        normTop !== null &&
        !isNegativeClass &&
        normTop !== this.lockedLabel &&
        topConfidence >= this.config.confidenceMin &&
        margin >= this.config.top1Top2Margin
      ) {
        this.unlockStreak += 1;
        this.neutralStreak = 0;
        if (this.unlockStreak >= this.config.unlockStreakFrames) {
          this.lockedLabel = null;
          this.unlockStreak = 0;
        }
      } else if (topConfidence < 0.5 || isNegativeClass) {
        this.unlockStreak = 0;
        this.neutralStreak += 1;
        if (this.neutralStreak >= this.config.neutralUnlockFrames) {
          this.lockedLabel = null;
          this.neutralStreak = 0;
        }
      } else {
        this.unlockStreak = 0;
        this.neutralStreak = 0;
      }
    }

    const isLockedDuplicate =
      this.config.antiDuplicate &&
      normTop !== null &&
      this.lockedLabel !== null &&
      normTop === this.lockedLabel;

    const isStable =
      normTop !== null &&
      !isNegativeClass &&
      matchesTarget &&
      topConfidence >= this.config.confidenceMin &&
      margin >= this.config.top1Top2Margin;

    const safeNow =
      this.lastTimestampMs !== null
        ? Math.max(this.lastTimestampMs, input.timestampMs)
        : input.timestampMs;
    this.lastTimestampMs = safeNow;

    let holdElapsedMs = 0;
    if (isStable && !isLockedDuplicate) {
      this.dropStreak = 0;
      if (this.candidateLabel !== normTop || this.holdStartedAtMs === null) {
        this.candidateLabel = normTop;
        this.holdStartedAtMs = safeNow;
      } else {
        holdElapsedMs = Math.max(0, safeNow - this.holdStartedAtMs);
      }
    } else if (this.config.antiDuplicate && topConfidence >= 0.62 && this.candidateLabel !== null && !isLockedDuplicate && !isNegativeClass) {
      // Histéresis ante parpadeos de 1–3 frames en modo Deletreo.
      this.dropStreak += 1;
      if (this.dropStreak >= 4) {
        this.candidateLabel = null;
        this.holdStartedAtMs = null;
        this.dropStreak = 0;
      } else if (this.holdStartedAtMs !== null) {
        holdElapsedMs = Math.max(0, safeNow - this.holdStartedAtMs);
      }
    } else {
      this.candidateLabel = null;
      this.holdStartedAtMs = null;
      this.dropStreak = 0;
    }

    const holdProgress =
      this.config.holdTimeMs > 0
        ? Math.max(0, Math.min(1, holdElapsedMs / this.config.holdTimeMs))
        : isStable && !isLockedDuplicate
          ? 1
          : 0;

    const isConfirmed =
      isStable && !isLockedDuplicate && holdElapsedMs >= this.config.holdTimeMs;

    if (isConfirmed && this.config.antiDuplicate && normTop !== null) {
      this.lockedLabel = normTop;
      this.candidateLabel = null;
      this.holdStartedAtMs = null;
      this.unlockStreak = 0;
      this.neutralStreak = 0;
    }

    return {
      topLabel,
      topConfidence,
      secondConfidence,
      margin,
      holdElapsedMs,
      holdProgress,
      isStable,
      isConfirmed,
      isNegativeClass,
      isLockedDuplicate,
      smoothedProbs: new Float32Array(this.smoothedProbs),
    };
  }
}
