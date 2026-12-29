import { canonGlosa, type LsnStepResult } from './lsnGeometry';

/**
 * Máquina de estados de «seña objetivo única» con meta de repeticiones.
 * Solo cuenta eventos del motor cuya glosa coincide con la seña objetivo;
 * cualquier otra emisión se trata como confusión (nunca como acierto).
 * Lógica pura y determinista: sin React, sin red, sin almacenamiento.
 */

export const TARGET_REPS_GOAL = 3;

export type TargetTone = 'neutral' | 'good' | 'adjust' | 'bad';

export type TargetFeedbackKind =
  | 'unsupported'
  | 'waiting_hand'
  | 'hand_out_of_frame'
  | 'raise_hand'
  | 'unstable_tracking'
  | 'need_motion'
  | 'confused_with'
  | 'close_adjust'
  | 'holding'
  | 'hold_steady'
  | 'rep_done'
  | 'complete'
  | 'reset_lost';

export interface TargetFeedback {
  kind: TargetFeedbackKind;
  tone: TargetTone;
  message: string;
  tip: string | null;
}

export interface TargetSessionSnapshot {
  reps: number;
  goal: number;
  completed: boolean;
  feedback: TargetFeedback;
  confusedWith: string | null;
}

export interface TargetGuidance {
  /** Consejo general de ejecución mostrado mientras no hay problema detectado. */
  generalTip: string;
  /** Consejo específico para distinguir la seña objetivo de otra cercana. */
  confusionTip: (otherGlosa: string) => string;
  /** `true` si la seña requiere movimiento (modelo dinámico). */
  isDynamic: boolean;
}

export interface TargetSessionConfig {
  targetGlosa: string;
  guidance: TargetGuidance;
  goal?: number;
  /** Segundos sin mano antes de reiniciar el conteo parcial. */
  lostResetS?: number;
  /** Separación mínima entre repeticiones contadas. */
  minRepGapS?: number;
  /** Segundos sosteniendo otra seña antes de avisar la confusión. */
  confusionHoldS?: number;
  /** Segundos sin movimiento (en dinámicas) antes de pedir movimiento. */
  noMotionS?: number;
  unsupported?: boolean;
}

export interface TargetSessionInput {
  nowS: number;
  result: LsnStepResult;
  handsCount: number;
  /** Probabilidad actual del modelo para la seña objetivo (0..1). */
  targetProb: number;
  /** Último rechazo del motor por no coincidir con el objetivo. */
  rejected: { glosa: string; confidence: number; ts: number } | null;
  /** `true` si la seña estática ya se emitió y espera relajación/cambio para re-armar. */
  lockedForTarget?: boolean;
}

const STICKY_REP_S = 1.8;
const STICKY_CONFUSION_S = 2.5;
const STICKY_RESET_S = 3;
const FLICKER_WINDOW_S = 2;
const FLICKER_TRANSITIONS = 4;

export class TargetSignSession {
  private readonly target: string;
  private readonly guidance: TargetGuidance;
  private readonly goal: number;
  private readonly lostResetS: number;
  private readonly minRepGapS: number;
  private readonly confusionHoldS: number;
  private readonly noMotionS: number;
  private readonly unsupported: boolean;

  private reps = 0;
  private lastRepTs = -Infinity;
  private lastHandTs = -Infinity;
  private prevHasHand = false;
  private transitions: number[] = [];
  private stickyUntil = 0;
  private stickyFeedback: TargetFeedback | null = null;
  private confusedWith: string | null = null;
  private confusedUntil = 0;
  private lastRejectedSeen = -Infinity;
  private wrongHoldStart: number | null = null;
  private wrongHoldGlosa: string | null = null;
  private quietStart: number | null = null;

  constructor(config: TargetSessionConfig) {
    this.target = canonGlosa(config.targetGlosa);
    this.guidance = config.guidance;
    this.goal = Math.max(1, Math.floor(config.goal ?? TARGET_REPS_GOAL));
    this.lostResetS = config.lostResetS ?? 4;
    this.minRepGapS = config.minRepGapS ?? 0.9;
    this.confusionHoldS = config.confusionHoldS ?? 0.8;
    this.noMotionS = config.noMotionS ?? 1.6;
    this.unsupported = config.unsupported ?? false;
  }

  get targetGlosa(): string {
    return this.target;
  }

  reset(): void {
    this.reps = 0;
    this.lastRepTs = -Infinity;
    this.stickyUntil = 0;
    this.stickyFeedback = null;
    this.confusedWith = null;
    this.confusedUntil = 0;
    this.wrongHoldStart = null;
    this.wrongHoldGlosa = null;
    this.quietStart = null;
    this.transitions = [];
  }

  update(input: TargetSessionInput): TargetSessionSnapshot {
    const { nowS: t, result, handsCount } = input;
    const hasHand = handsCount > 0;

    if (this.unsupported) {
      return this.snapshot({
        kind: 'unsupported',
        tone: 'neutral',
        message:
          'Esta seña todavía no está en el modelo de cámara (disponible: Alfabeto y Números).',
        tip: 'Puedes verla en el Diccionario y practicarla en los minijuegos.',
      });
    }

    if (hasHand !== this.prevHasHand) {
      this.transitions.push(t);
      this.prevHasHand = hasHand;
    }
    this.transitions = this.transitions.filter((x) => t - x <= FLICKER_WINDOW_S);
    if (hasHand) this.lastHandTs = t;

    // Reinicio limpio ante pérdida prolongada de mano (solo si hay avance parcial).
    if (
      !hasHand &&
      this.reps > 0 &&
      this.reps < this.goal &&
      t - this.lastHandTs >= this.lostResetS
    ) {
      this.reps = 0;
      this.setSticky(
        {
          kind: 'reset_lost',
          tone: 'adjust',
          message: 'Se reinició el conteo: la mano salió del encuadre.',
          tip: `Vuelve a empezar: necesitas ${this.goal} repeticiones seguidas.`,
        },
        t,
        STICKY_RESET_S,
      );
    }

    // Eventos confirmados por el motor.
    const ev = result.emittedEvent;
    if (ev) {
      const glosa = canonGlosa(ev.glosa);
      if (glosa === this.target) {
        if (this.reps < this.goal && t - this.lastRepTs >= this.minRepGapS) {
          this.reps += 1;
          this.lastRepTs = t;
          this.confusedWith = null;
          this.wrongHoldStart = null;
          const done = this.reps >= this.goal;
          this.setSticky(
            {
              kind: done ? 'complete' : 'rep_done',
              tone: 'good',
              message: done
                ? `¡Listo! ${this.goal} de ${this.goal}`
                : `¡Bien! Llevas ${this.reps} de ${this.goal}`,
              tip: done ? null : 'Baja la mano un momento y repite la seña.',
            },
            t,
            done ? Infinity : STICKY_REP_S,
          );
        }
      } else {
        this.markConfusion(glosa, t);
      }
    }

    // Rechazos del filtro de objetivo único (otra seña confirmada por el motor).
    if (input.rejected && input.rejected.ts > this.lastRejectedSeen) {
      this.lastRejectedSeen = input.rejected.ts;
      this.markConfusion(canonGlosa(input.rejected.glosa), t);
    }

    // Detección de «sostiene otra seña» antes de que se confirme.
    const active = canonGlosa(result.activeGlosa);
    const holdingOther =
      hasHand &&
      active !== '' &&
      active !== this.target &&
      result.confidence >= 0.7 &&
      (result.state === 'STATIC_HOLD' || result.state === 'MOVING') &&
      /^[A-ZÑ0-9]+$/.test(active);
    if (holdingOther) {
      if (this.wrongHoldGlosa !== active) {
        this.wrongHoldGlosa = active;
        this.wrongHoldStart = t;
      } else if (
        this.wrongHoldStart !== null &&
        t - this.wrongHoldStart >= this.confusionHoldS
      ) {
        this.markConfusion(active, t);
      }
    } else {
      this.wrongHoldGlosa = null;
      this.wrongHoldStart = null;
    }

    // Falta de movimiento en señas dinámicas.
    if (hasHand && this.guidance.isDynamic && result.activity < 0.05) {
      if (this.quietStart === null) this.quietStart = t;
    } else {
      this.quietStart = null;
    }

    return this.snapshot(this.pickFeedback(input, hasHand));
  }

  private setSticky(fb: TargetFeedback, t: number, seconds: number): void {
    this.stickyFeedback = fb;
    this.stickyUntil = t + seconds;
  }

  private markConfusion(other: string, t: number): void {
    if (other === this.target || other === '') return;
    this.confusedWith = other;
    this.confusedUntil = t + STICKY_CONFUSION_S;
  }

  private pickFeedback(input: TargetSessionInput, hasHand: boolean): TargetFeedback {
    const { nowS: t, result } = input;

    if (this.reps >= this.goal && this.stickyFeedback?.kind === 'complete') {
      return this.stickyFeedback;
    }
    if (this.stickyFeedback && t < this.stickyUntil) return this.stickyFeedback;

    if (this.transitions.length >= FLICKER_TRANSITIONS) {
      return {
        kind: 'unstable_tracking',
        tone: 'adjust',
        message: 'La cámara pierde y recupera tu mano.',
        tip: 'Busca luz de frente (evita contraluz), fondo simple y mano completa en cuadro.',
      };
    }

    if (!hasHand) {
      if (t - this.lastHandTs <= this.lostResetS && this.lastHandTs > -Infinity) {
        return {
          kind: 'hand_out_of_frame',
          tone: 'adjust',
          message: 'Tu mano salió del encuadre.',
          tip: 'Colócala centrada, a unos 30–50 cm de la cámara.',
        };
      }
      return {
        kind: 'waiting_hand',
        tone: 'neutral',
        message: `Muestra tu mano para hacer «${this.target}».`,
        tip: this.guidance.generalTip,
      };
    }

    if (result.state === 'REPOSO') {
      return {
        kind: 'raise_hand',
        tone: 'adjust',
        message: 'Sube un poco la mano para empezar.',
        tip: 'La zona baja del encuadre se ignora a propósito.',
      };
    }

    if (this.confusedWith && t < this.confusedUntil) {
      return {
        kind: 'confused_with',
        tone: 'bad',
        message: `Se parece a «${this.confusedWith}», no a «${this.target}».`,
        tip: this.guidance.confusionTip(this.confusedWith),
      };
    }

    if (
      this.guidance.isDynamic &&
      this.quietStart !== null &&
      t - this.quietStart >= this.noMotionS
    ) {
      return {
        kind: 'need_motion',
        tone: 'adjust',
        message: 'Falta movimiento: «' + this.target + '» es una seña con trazo.',
        tip: this.guidance.generalTip,
      };
    }

    if (input.lockedForTarget && this.reps > 0 && this.reps < this.goal) {
      return {
        kind: 'hold_steady',
        tone: 'adjust',
        message: 'Baja o relaja la mano un instante para la siguiente repetición.',
        tip: `Después repite la seña «${this.target}» para completar ${this.goal} de ${this.goal}.`,
      };
    }

    if (input.targetProb >= 0.45) {
      if (result.progress > 0 && result.progress < 1) {
        return {
          kind: 'holding',
          tone: 'good',
          message: '¡Muy bien! Mantén la seña un instante.',
          tip: null,
        };
      }
      return {
        kind: 'close_adjust',
        tone: 'adjust',
        message: 'Vas cerca: ajusta un poco y mantén firme.',
        tip: this.guidance.generalTip,
      };
    }

    return {
      kind: 'hold_steady',
      tone: 'neutral',
      message: `Haz «${this.target}» y mantén la mano firme.`,
      tip: this.guidance.generalTip,
    };
  }

  private snapshot(feedback: TargetFeedback): TargetSessionSnapshot {
    return {
      reps: this.reps,
      goal: this.goal,
      completed: this.reps >= this.goal,
      feedback,
      confusedWith: this.confusedWith,
    };
  }
}
