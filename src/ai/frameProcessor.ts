import { AI_FEATURE_CONTRACT } from './contract';
import {
  bimanualPalmDistance,
  type BufferedFrame,
  buildSequence66,
  canonGlosa,
  CLASES_ALFABETO_BASE_DIN,
  CLASES_CICLICAS_PICO,
  CLASES_GRACIA_ALFABETO,
  CLASES_GRACIA_NUMEROS,
  CLASES_NEGATIVAS_DIN,
  CLASES_NUMEROS_REALES,
  computeWindowEnergies,
  countDirChangesX,
  countDirChangesYTip,
  disambiguateStaticLsn,
  extractHandsWithAntiGhost,
  fingerExtensions,
  type HandFrame,
  isHookJ,
  isLabelAllowedInDomain,
  isOneCompatible,
  isPalmBaseCompatible,
  isValidBimanualConfig,
  isZigzagZ,
  LSN_CONSTANTS,
  type LsnDomain,
  type LsnEmittedEvent,
  type LsnEngineState,
  type LsnMode,
  type LsnStepResult,
  MAPA_DELETREO,
  meanStd63,
  median,
  norm2,
  norm3,
  thumbChMetrics,
  unwrapAngles,
  type Vec3,
  worldPalmAxis2D,
} from './lsnGeometry';
import {
  buildDynamicFeatureTensor,
  buildStaticFeatureVector,
  type DetectedHand,
  type DynamicSequenceFrame,
  extractDynamicFeatures112,
  extractStaticFeatures100,
  type Handedness,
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

export interface LsnPredictorAdapters {
  predictStatic: (domain: LsnDomain, vec63: Float32Array) => [string, number];
  predictDynamic: (
    domain: LsnDomain,
    seq66: readonly Float32Array[],
  ) => [string, number];
  predictStaticProbs?: (
    domain: LsnDomain,
    vec63: Float32Array,
  ) => [readonly string[], Float32Array];
}

function mostCommon(values: readonly string[]): [string, number] {
  const counts = new Map<string, number>();
  let bestKey = '';
  let bestCount = 0;
  for (const v of values) {
    const next = (counts.get(v) ?? 0) + 1;
    counts.set(v, next);
    if (next > bestCount) {
      bestKey = v;
      bestCount = next;
    }
  }
  return [bestKey, bestCount];
}

function argMaxAndMargin(
  labels: readonly string[],
  probs: Float32Array,
): [string, number, number] {
  const count = Math.min(labels.length, probs.length);
  if (count === 0) return ['', 0, 0];
  let i1 = 0;
  let p1 = -Infinity;
  let p2 = 0;
  for (let i = 0; i < count; i += 1) {
    const p = probs[i];
    if (p > p1) {
      p2 = p1 === -Infinity ? 0 : p1;
      p1 = p;
      i1 = i;
    } else if (p > p2) {
      p2 = p;
    }
  }
  if (p1 === -Infinity) p1 = 0;
  return [labels[i1] ?? '', p1, count > 1 ? p1 - p2 : p1];
}

/**
 * Enmascara a 0 las probabilidades de clases fuera del dominio antes del
 * argmax. Conserva la probabilidad original (no renormaliza) para no inflar
 * artificialmente la confianza mostrada.
 */
function maskProbabilitiesForDomain(
  labels: readonly string[],
  probs: Float32Array,
  domain: LsnDomain,
): Float32Array {
  const masked = new Float32Array(probs.length);
  const count = Math.min(labels.length, probs.length);
  for (let i = 0; i < count; i += 1) {
    masked[i] = isLabelAllowedInDomain(labels[i] ?? '', domain) ? probs[i] : 0;
  }
  return masked;
}

function meanTipDist4(
  seq63: readonly Float32Array[],
  startFrame: number,
  aIdx: number,
  bIdx: number,
): number {
  let sum = 0;
  let count = 0;
  const ao = aIdx * 3;
  const bo = bIdx * 3;
  for (let t = startFrame; t < seq63.length; t += 1) {
    const f = seq63[t];
    sum += norm3(f[ao] - f[bo], f[ao + 1] - f[bo + 1], f[ao + 2] - f[bo + 2]);
    count += 1;
  }
  return count > 0 ? sum / count : 0;
}

/**
 * Acumulador de letras/dígrafos para el Modo Deletreo en tiempo real.
 * Réplica de `ControladorDeletreo`.
 */
export class SpellingController {
  readonly tokens: string[] = [];
  wordHistory: string[] = [];

  add(glosa: string): string {
    const tok = MAPA_DELETREO[glosa] ?? glosa;
    if (tok && !CLASES_NEGATIVAS_DIN.has(tok)) {
      this.tokens.push(tok);
    }
    return this.currentText;
  }

  deleteLast(): string {
    this.tokens.pop();
    return this.currentText;
  }

  addSpace(): string {
    if (this.tokens.length > 0 && this.tokens[this.tokens.length - 1] !== ' ') {
      this.tokens.push(' ');
    }
    return this.currentText;
  }

  confirmWord(): string {
    const txt = this.currentText.trim();
    if (txt) {
      this.wordHistory = [...this.wordHistory, txt].slice(-6);
    }
    this.tokens.length = 0;
    return txt;
  }

  clear(): void {
    this.tokens.length = 0;
  }

  get currentText(): string {
    return this.tokens.join('');
  }
}

/**
 * Acumulador para cifras compuestas en LSN (decenas, centenas, millares y millones).
 * Réplica de `AcumuladorNumericoLSN`.
 */
export class LsnNumberAccumulator {
  currentText = '';
  detail = '';
  lastValue: number | null = null;
  lastTs = 0;
  lastOrigin = '';
  lastWx: number | null = null;
  lastHand = '';

  clear(): void {
    this.currentText = '';
    this.detail = '';
    this.lastValue = null;
    this.lastTs = 0;
    this.lastOrigin = '';
    this.lastWx = null;
    this.lastHand = '';
  }

  registerCompound(
    d1: string,
    d2: string,
    ts: number,
    wx: number | null = null,
    hand = '',
  ): string {
    const nextVal = Number(d1) * 10 + Number(d2);
    this.lastValue = nextVal;
    this.lastTs = ts;
    this.lastOrigin = 'COMPUESTO';
    this.lastWx = wx;
    this.lastHand = hand;
    this.currentText = String(nextVal);
    this.detail = `${d1} + [SHIFT] + ${d2} = ${nextVal}`;
    return this.currentText;
  }

  register(
    glosa: string,
    ts: number,
    origin = 'EST',
    wx: number | null = null,
    hand = '',
  ): string {
    if (!/^\d+$/.test(glosa)) return this.currentText;
    const val = Number(glosa);
    const inWindow =
      this.lastValue !== null && ts - this.lastTs <= LSN_CONSTANTS.VENTANA_COMPOSICION_S;
    const estWithoutShift =
      origin === 'EST' &&
      this.lastOrigin === 'EST' &&
      ((Boolean(hand) && Boolean(this.lastHand) && hand !== this.lastHand) ||
        (wx !== null &&
          this.lastWx !== null &&
          (Math.abs(wx - this.lastWx) < 0.06 || Math.abs(wx - this.lastWx) > 0.25)));

    let nextVal = val;
    let nextDet = String(val);
    if (inWindow && this.lastValue !== null) {
      const prev = this.lastValue;
      if (
        prev === 1000 &&
        val === 1000 &&
        origin.includes('TAP') &&
        this.lastOrigin.includes('TAP') &&
        ts - this.lastTs <= 2.5
      ) {
        nextVal = 1000000;
        nextDet = '1000000 (2 toques)';
      } else if (
        prev >= 20 &&
        prev <= 90 &&
        prev % 10 === 0 &&
        val >= 1 &&
        val <= 9
      ) {
        nextVal = prev + val;
        nextDet = `${prev}${origin === 'SHIFT_EST' ? ' + [SHIFT] + ' : ' + '}${val} = ${nextVal}`;
      } else if (prev === 1 && val === 0 && !estWithoutShift) {
        nextVal = 10;
        nextDet = origin === 'SHIFT_EST' ? '1 + [SHIFT] + 0 = 10' : '1 + 0 = 10';
      } else if (prev >= 10 && prev <= 90 && prev % 10 === 0 && val === 0) {
        nextVal = prev * 10;
        nextDet = `${prev / 10} -> 0 -> 0 = ${nextVal}`;
      } else if (prev >= 100 && prev <= 900 && prev % 100 === 0 && val === 0) {
        nextVal = prev;
        nextDet = `${prev / 100} -> [SHIFT]0 -> [SHIFT]0 = ${prev}`;
      } else if (prev >= 100 && prev <= 900 && prev % 100 === 0 && val >= 1 && val <= 99) {
        nextVal = prev + val;
        nextDet = `${prev} + ${val} = ${nextVal}`;
      } else if (prev >= 2 && prev <= 9 && val >= 0 && val <= 9 && !estWithoutShift) {
        nextVal = prev * 10 + val;
        nextDet = `${prev}${origin === 'SHIFT_EST' ? ' + [SHIFT] + ' : ' + '}${val} = ${nextVal}`;
      } else if ((val === 1000 || val === 1000000) && prev >= 1 && prev <= 999) {
        nextVal = prev * val;
        nextDet = `${prev} x ${val} = ${nextVal}`;
      }
    }

    if (origin.includes('2-TAP') && nextVal === val) {
      nextDet = `${val} (2 toques)`;
    } else if (origin.includes('1-TAP') && nextVal === val) {
      nextDet = `${val} (1 toque)`;
    }

    this.lastValue = nextVal;
    this.lastTs = ts;
    this.lastOrigin = origin;
    this.lastWx = wx;
    this.lastHand = hand;
    this.currentText = String(nextVal);
    this.detail = nextDet;
    return this.currentText;
  }
}

/**
 * Máquina de estados temporal robusta en TypeScript puro, portada 1:1 desde
 * `ReconocedorLSN` (`motor_inferencia_lsn.py`).
 */
export class LsnRecognizer {
  private readonly predictors: LsnPredictorAdapters;

  private buffer: BufferedFrame[] = [];
  private gestureBuf: BufferedFrame[] = [];
  private staticHist: string[] = [];
  private handedHist: Handedness[] = [];

  private emaProbs: Float32Array | null = null;
  private emaDomain: LsnDomain | '' = '';

  private state: LsnEngineState = 'IDLE';
  private lockedStatic: string | null = null;
  private cooldownUntil = 0;
  private lastHandTs = 0;
  private prevDomWrist: Vec3 | null = null;
  private prevBaseWrist: Vec3 | null = null;

  private continuousHandFrames = 0;
  private restFrames = 0;
  private staticInstabilityStreak = 0;
  private staticUnlockStreak = 0;
  private neutralRearmStreak = 0;
  private holdExtraGrace = 0;
  private suppressPostDin = new Set<string>();
  private rearmPostDinStreak = 0;

  private movStreak = 0;
  private quietStreak = 0;
  private peakStreak = 0;
  private peakGlosa = '';
  private evalCounter = 0;

  // Bimanual 1000 / 1000000 con compromiso diferido
  private contactActive = false;
  private contactStreak = 0;
  private bimanualFrames = 0;
  private palmTaps = 0;
  private minTouchDist = 999;
  private lastTapTs = 0;
  private lastBaseHand: HandFrame | null = null;
  private lastBaseTs = 0;
  private prevPalmDist = 999;
  private yRelTap1: number | null = null;
  private yRelLowStreak = 0;
  private bimanualCooldownUntil = 0;

  private lastActiveWx: number | null = null;
  private lastActiveHand: Handedness | '' = '';
  private gestureRecentlyEntered = false;

  /**
   * Duración de confirmación configurada por el usuario (1000 / 1500 / 2000 ms).
   * Cuando es `null`, se mantiene el comportamiento clásico por frames (`HOLD_ESTATICO_FRAMES`).
   */
  private holdTimeMs: number | null = null;
  private staticHoldCand = '';
  private staticHoldStartTs: number | null = null;
  private gestureStartTs: number | null = null;
  private pendingDynamicConfirm: {
    glosa: string;
    confidence: number;
    branch: string;
    domain: LsnDomain;
    startedAtS: number;
    targetDurationS: number;
  } | null = null;

  /** Seña objetivo única (modo «Probar cámara» desde el Diccionario). */
  private target: string | null = null;
  /** Último evento rechazado por no coincidir con la seña objetivo. */
  public lastRejected: { glosa: string; confidence: number; ts: number } | null =
    null;
  /** Probabilidad (EMA) de la cabeza estática para la seña objetivo. */
  public targetProb = 0;

  public lastGlosa = '';
  public lastConf = 0;
  public lastBranch = 'EST';
  public dinTop = '-';
  public dinConf = 0;
  public lastNumber = '';
  public numberHistory: string[] = [];

  public readonly spelling = new SpellingController();
  public readonly numbers = new LsnNumberAccumulator();

  constructor(predictors: LsnPredictorAdapters) {
    this.predictors = predictors;
  }

  /**
   * Activa/desactiva el filtro de seña única. Con objetivo, el motor solo
   * emite eventos de esa glosa; el resto se registra en `lastRejected`.
   */
  setTarget(glosa: string | null): void {
    this.target = glosa ? canonGlosa(glosa) : null;
    this.lastRejected = null;
    this.targetProb = 0;
    this.pendingDynamicConfirm = null;
    this.staticHoldCand = '';
    this.staticHoldStartTs = null;
  }

  /**
   * Configura el tiempo de confirmación temporal en milisegundos (`1000 | 1500 | 2000`).
   * Pasar `null` restaura el modo clásico de frames para compatibilidad de pruebas.
   */
  setHoldTimeMs(ms: number | null): void {
    const normalized =
      ms === 1000 || ms === 1500 || ms === 2000 ? ms : null;
    if (this.holdTimeMs === normalized) return;
    this.holdTimeMs = normalized;
    this.staticHoldCand = '';
    this.staticHoldStartTs = null;
    this.pendingDynamicConfirm = null;
    this.staticHist = [];
    this.holdExtraGrace = 0;
  }

  getHoldTimeMs(): number | null {
    return this.holdTimeMs;
  }

  reset(clearAccumulators = false): void {
    this.buffer = [];
    this.clearGestureState();
    this.clearBimanual();
    this.bimanualCooldownUntil = 0;
    this.staticHist = [];
    this.handedHist = [];
    this.emaProbs = null;
    this.emaDomain = '';
    this.state = 'IDLE';
    this.lockedStatic = null;
    this.cooldownUntil = 0;
    this.lastHandTs = 0;
    this.prevDomWrist = null;
    this.prevBaseWrist = null;
    this.continuousHandFrames = 0;
    this.restFrames = 0;
    this.staticInstabilityStreak = 0;
    this.staticUnlockStreak = 0;
    this.neutralRearmStreak = 0;
    this.holdExtraGrace = 0;
    this.suppressPostDin.clear();
    this.rearmPostDinStreak = 0;
    this.movStreak = 0;
    this.quietStreak = 0;
    this.evalCounter = 0;
    this.lastActiveWx = null;
    this.lastActiveHand = '';
    this.staticHoldCand = '';
    this.staticHoldStartTs = null;
    this.gestureStartTs = null;
    this.pendingDynamicConfirm = null;
    this.lastGlosa = '';
    this.lastConf = 0;
    this.dinTop = '-';
    this.dinConf = 0;
    if (clearAccumulators) {
      this.spelling.clear();
      this.numbers.clear();
      this.lastNumber = '';
      this.numberHistory = [];
    }
  }

  /** Procesa manos crudas de MediaPipe (`numHands = 2`) con filtro anti-fantasma. */
  processHands(
    hands: readonly DetectedHand[],
    domain: LsnDomain,
    mode: LsnMode,
    nowSeconds: number,
  ): LsnStepResult {
    const [dom, base] = extractHandsWithAntiGhost(hands, this.prevDomWrist);
    return this.process(dom, base, domain, mode, nowSeconds);
  }

  /** Procesa un par `(dom, base)` ya extraído (`nowSeconds` en segundos). */
  process(
    dom: HandFrame | null,
    base: HandFrame | null,
    domain: LsnDomain,
    mode: LsnMode,
    nowSeconds: number,
  ): LsnStepResult {
    const isNumDom = domain === 'NUMEROS' || domain === 'NUMEROS_COMPUESTOS';

    if (!dom) {
      this.pendingDynamicConfirm = null;
      this.staticHoldCand = '';
      this.staticHoldStartTs = null;
      if (isNumDom && this.palmTaps === 1) {
        if (nowSeconds - this.lastTapTs >= LSN_CONSTANTS.VENTANA_SEGUNDO_TAP_S) {
          const ev = this.registerEmission(
            '1000',
            0.99,
            'BIMANUAL 1-TAP',
            domain,
            nowSeconds,
          );
          this.clearBimanual();
          this.bimanualCooldownUntil =
            nowSeconds + LSN_CONSTANTS.COOLDOWN_BIMANUAL_S;
          this.cooldownUntil = nowSeconds + LSN_CONSTANTS.COOLDOWN_DIN_S;
          this.state = 'COOLDOWN';
          return this.result(
            'COOLDOWN',
            '1000',
            0.99,
            'BIMANUAL 1-TAP',
            ev,
            0,
            0,
            1,
          );
        }
        return this.result(
          'BIMANUAL_WAIT',
          '1000?',
          0.9,
          'BIMANUAL',
          null,
          0,
          1,
          Math.min(
            1,
            (nowSeconds - this.lastTapTs) / LSN_CONSTANTS.VENTANA_SEGUNDO_TAP_S,
          ),
        );
      }

      if (
        this.state === 'MOVING' &&
        this.gestureBuf.length >= 10 &&
        this.lastHandTs > 0 &&
        nowSeconds - this.lastHandTs >= 0.12
      ) {
        const evFin = this.finalizeGesture(domain, nowSeconds, false);
        this.clearGestureState();
        this.staticHist = [];
        if (evFin) {
          this.cooldownUntil = nowSeconds + LSN_CONSTANTS.COOLDOWN_DIN_S;
          this.state = 'COOLDOWN';
          return this.result(
            'COOLDOWN',
            evFin.glosa,
            evFin.confidence,
            evFin.branch,
            evFin,
            0,
            0,
            1,
          );
        }
        this.state = 'IDLE';
      }

      if (this.lastHandTs > 0 && nowSeconds - this.lastHandTs >= 0.15) {
        this.handedHist = [];
        this.continuousHandFrames = 0;
        if (!(isNumDom && this.state === 'MOVING')) {
          this.suppressPostDin.clear();
          this.rearmPostDinStreak = 0;
        }
      }
      if (
        this.lastHandTs > 0 &&
        nowSeconds - this.lastHandTs >= LSN_CONSTANTS.REARME_SALIDA_S
      ) {
        this.reset(false);
      }
      return this.result('SIN_MANO', 'Sin mano', 0, '-', null, 0, 0, 0);
    }

    // Estabilizador de lateralidad anti-flicker
    let vec63 = dom.vec63;
    let handStable: Handedness = dom.handedness;
    if (!base) {
      this.handedHist.push(dom.handedness);
      if (this.handedHist.length > 5) this.handedHist.shift();
      if (this.handedHist.length >= 4) {
        const nLeft = this.handedHist.filter((h) => h === 'Left').length;
        const maj: Handedness =
          nLeft > this.handedHist.length / 2 ? 'Left' : 'Right';
        if (dom.handedness !== maj) {
          const flipped = new Float32Array(dom.vec63);
          for (let i = 0; i < 63; i += 3) flipped[i] *= -1;
          vec63 = flipped;
          handStable = maj;
        }
      }
    } else {
      this.handedHist = [];
    }

    this.lastHandTs = nowSeconds;
    this.lastActiveWx = dom.wristRaw[0];
    this.lastActiveHand = handStable;
    this.prevDomWrist = dom.wristRaw;
    this.buffer.push({
      ts: nowSeconds,
      vec63,
      wristRaw: dom.wristRaw,
      scale: dom.scale,
      handedness: handStable,
    });
    if (this.buffer.length > LSN_CONSTANTS.BUFFER_RODANTE_MAX) {
      this.buffer.shift();
    }

    // Zona de exclusión inferior (reposo)
    if (dom.wristRaw[1] >= LSN_CONSTANTS.ZONA_REPOSO_Y) {
      this.restFrames += 1;
      this.staticHist = [];
      this.staticHoldCand = '';
      this.staticHoldStartTs = null;
      this.pendingDynamicConfirm = null;
      this.holdExtraGrace = 0;
      this.movStreak = 0;
      if (this.state === 'MOVING') {
        this.clearGestureState();
        this.state = 'IDLE';
      }
      if (this.restFrames >= 7) {
        this.lockedStatic = null;
        this.continuousHandFrames = 0;
        this.emaProbs = null;
      }
      return {
        state: 'REPOSO',
        activeGlosa: 'Zona reposo',
        confidence: 0,
        branch: '-',
        emittedEvent: null,
        activity: 0,
        dinTop: '-',
        dinConf: 0,
        palmTaps: 0,
        progress: 0,
      };
    }
    this.restFrames = 0;
    this.continuousHandFrames += 1;

    let activity = this.computeActivity();
    if (base) {
      if (this.prevBaseWrist) {
        const dwB = norm2(
          base.wristRaw[0] - this.prevBaseWrist[0],
          base.wristRaw[1] - this.prevBaseWrist[1],
        );
        if (dwB <= LSN_CONSTANTS.MAX_SESGO_SALTO_WRIST) {
          activity = Math.max(activity, (dwB / Math.max(base.scale, 1e-3)) * 0.85);
        }
      }
      this.prevBaseWrist = base.wristRaw;
    } else {
      this.prevBaseWrist = null;
    }

    // Rama bimanual con prioridad absoluta e inhibición unimanual
    if (isNumDom && mode !== 'ESTATICO') {
      const [inhibitUni, evBim] = this.processBimanual(
        dom,
        base,
        domain,
        nowSeconds,
      );
      if (evBim) {
        this.clearGestureState();
        this.staticHist = [];
        this.state = 'COOLDOWN';
        return {
          state: 'COOLDOWN',
          activeGlosa: evBim.glosa,
          confidence: evBim.confidence,
          branch: evBim.branch,
          emittedEvent: evBim,
          activity,
          dinTop: evBim.glosa,
          dinConf: 0.99,
          palmTaps: 0,
          progress: 1,
        };
      }
      if (inhibitUni) {
        this.staticHist = [];
        this.holdExtraGrace = 0;
        if (this.state === 'MOVING') {
          this.clearGestureState();
          this.state = 'IDLE';
        }
        return {
          state: this.palmTaps === 1 ? 'BIMANUAL_WAIT' : 'BIMANUAL',
          activeGlosa: this.palmTaps === 1 ? '1000?' : 'Bimanual',
          confidence: this.palmTaps === 1 ? 0.9 : 0,
          branch: 'BIMANUAL',
          emittedEvent: null,
          activity,
          dinTop: '-',
          dinConf: 0,
          palmTaps: this.palmTaps,
          progress:
            this.palmTaps === 1
              ? Math.min(
                  1,
                  (nowSeconds - this.lastTapTs) /
                    LSN_CONSTANTS.VENTANA_SEGUNDO_TAP_S,
                )
              : 0,
        };
      }
    }

    // Evaluar cabeza estática con EMA + margen + verificador geométrico
    const [gEst, cEst, marginEst] = this.evalStaticFrame(domain, vec63, true);

    // Si hay una confirmación dinámica en curso respetando `holdTimeMs`,
    // mantener el progreso continuo hasta completar la duración configurada.
    if (this.pendingDynamicConfirm !== null) {
      const pending = this.pendingDynamicConfirm;
      if (pending.domain !== domain || this.holdTimeMs === null) {
        this.pendingDynamicConfirm = null;
      } else {
        const elapsedS = Math.max(0, nowSeconds - pending.startedAtS);
        const progress = Math.max(0, Math.min(1, elapsedS / pending.targetDurationS));
        if (progress >= 1) {
          this.pendingDynamicConfirm = null;
          const emittedPending = this.registerEmission(
            pending.glosa,
            pending.confidence,
            pending.branch,
            pending.domain,
            nowSeconds,
          );
          if (emittedPending) {
            this.cooldownUntil = nowSeconds + LSN_CONSTANTS.COOLDOWN_DIN_S;
            this.state = 'COOLDOWN';
            return this.result(
              'COOLDOWN',
              emittedPending.glosa,
              emittedPending.confidence,
              emittedPending.branch,
              emittedPending,
              activity,
              0,
              1,
            );
          }
          this.state = 'IDLE';
        } else {
          return this.result(
            'MOVING',
            pending.glosa,
            pending.confidence,
            pending.branch,
            null,
            activity,
            0,
            progress,
          );
        }
      }
    }

    if (nowSeconds < this.cooldownUntil) {
      this.state = 'COOLDOWN';
      const rest = this.cooldownUntil - nowSeconds;
      return this.result(
        'COOLDOWN',
        this.lastGlosa,
        this.lastConf,
        this.lastBranch,
        null,
        activity,
        0,
        Math.max(0, Math.min(1, rest / LSN_CONSTANTS.COOLDOWN_DIN_S)),
      );
    }

    // Re-armado de supresión post-dinámica ('I' tras 'J')
    if (this.suppressPostDin.has('I')) {
      const extPinky = norm3(vec63[60], vec63[61], vec63[62]);
      const movedAway =
        (gEst !== 'I' && gEst !== 'J' && gEst !== 'Y' && cEst >= 0.78) ||
        extPinky < 1.25;
      if (movedAway) {
        this.rearmPostDinStreak += 1;
        if (this.rearmPostDinStreak >= 4) {
          this.suppressPostDin.delete('I');
          if (this.lockedStatic === 'I') this.lockedStatic = null;
          this.rearmPostDinStreak = 0;
        }
      } else {
        this.rearmPostDinStreak = 0;
      }
    }

    // Filtro balístico de salida vertical
    if (this.isExitingDownward()) {
      this.staticHist = [];
      this.holdExtraGrace = 0;
      this.movStreak = 0;
      if (this.state === 'MOVING') {
        this.clearGestureState();
        this.state = 'IDLE';
      }
      return {
        state: 'SALIDA',
        activeGlosa: 'Bajando mano',
        confidence: 0,
        branch: '-',
        emittedEvent: null,
        activity,
        dinTop: '-',
        dinConf: 0,
        palmTaps: 0,
        progress: 0,
      };
    }

    let emitted: LsnEmittedEvent | null = null;
    let fingerVelActive = false;
    if (this.buffer.length >= 3) {
      const prev = this.buffer[this.buffer.length - 2].vec63;
      const curr = this.buffer[this.buffer.length - 1].vec63;
      const disp: number[] = [];
      for (let i = 0; i < 21; i += 1) {
        const o = i * 3;
        disp.push(
          norm3(curr[o] - prev[o], curr[o + 1] - prev[o + 1], curr[o + 2] - prev[o + 2]),
        );
      }
      disp.sort((a, b) => a - b);
      fingerVelActive = (disp[19] + disp[20]) / 2 >= 0.11;
    }

    if (
      (this.continuousHandFrames > LSN_CONSTANTS.ENTRY_GATE_FRAMES &&
        activity >= LSN_CONSTANTS.UMBRAL_INICIO_MOV) ||
      (this.continuousHandFrames >= 4 && fingerVelActive)
    ) {
      this.movStreak += 1;
    } else {
      this.movStreak = 0;
    }

    const startDynamic =
      (mode === 'DINAMICO' &&
        this.state !== 'MOVING' &&
        this.buffer.length >= 4) ||
      (mode === 'AUTO' && this.state !== 'MOVING' && this.movStreak >= 2);
    if (mode !== 'ESTATICO' && startDynamic) {
      this.state = 'MOVING';
      this.clearGestureState();
      this.gestureStartTs = nowSeconds;
      this.gestureRecentlyEntered = this.continuousHandFrames <= 12;
      const nHist = this.gestureRecentlyEntered ? 4 : 5;
      this.gestureBuf = this.buffer.slice(-nHist);
      this.quietStreak = 0;
      this.evalCounter = 0;
      this.staticHist = [];
      this.staticHoldCand = '';
      this.staticHoldStartTs = null;
    }

    let abortToStatic = false;
    if (this.state === 'MOVING' && mode !== 'ESTATICO') {
      this.gestureBuf.push(this.buffer[this.buffer.length - 1]);
      if (this.gestureBuf.length >= 12) {
        this.evalCounter += 1;
        if (this.evalCounter % 2 === 0) {
          const seq66P = buildSequence66(this.gestureBuf, LSN_CONSTANTS.SEQ_LEN);
          let [gD, cD] = this.predictors.predictDynamic(domain, seq66P);
          if (isNumDom && (gD === '1000' || gD === '1000000')) {
            gD = '_ESTATICA';
            cD = 0;
          }
          this.dinTop = gD;
          this.dinConf = cD;
          const seq63P = seq66P.map((r) => r.subarray(0, 63));
          const traj3P: Vec3[] = seq66P.map((r) => [r[63], r[64], r[65]]);
          const [eWP, eFP, rotP] = computeWindowEnergies(seq63P, traj3P);

          if (
            this.gestureBuf.length >= 15 &&
            CLASES_NEGATIVAS_DIN.has(gD) &&
            cD >= 0.65 &&
            eWP < 0.25 &&
            mode === 'AUTO'
          ) {
            abortToStatic = true;
          } else if (
            this.gestureBuf.length >= 14 &&
            eWP < LSN_CONSTANTS.ENERGIA_WRIST_MIN &&
            eFP < LSN_CONSTANTS.ENERGIA_FINGERS_MIN &&
            rotP < 0.55 &&
            mode === 'AUTO' &&
            cEst >= 0.85
          ) {
            abortToStatic = true;
          }

          let peakValid =
            CLASES_CICLICAS_PICO.has(gD) &&
            cD >= LSN_CONSTANTS.UMBRAL_PICO_DIN &&
            (eWP >= LSN_CONSTANTS.ENERGIA_WRIST_MIN ||
              eFP >= LSN_CONSTANTS.ENERGIA_FINGERS_MIN);
          if (peakValid && gD === 'CH') {
            const [d45P, d49P, stdPP, cxThP] = thumbChMetrics(seq63P);
            peakValid =
              Math.max(d45P, d49P) >= 0.28 && (stdPP >= 0.085 || cxThP >= 1);
          } else if (
            peakValid &&
            (gD === '12' || gD === '13' || gD === '14' || gD === '15')
          ) {
            const osc8 = this.sumAbsDiffY(seq63P, 8);
            const osc12 = this.sumAbsDiffY(seq63P, 12);
            peakValid = Math.max(osc8, osc12) >= 0.25 || meanStd63(seq63P) >= 0.03;
          }

          if (!abortToStatic && this.gestureBuf.length >= 22 && peakValid) {
            if (gD === this.peakGlosa) {
              this.peakStreak += 1;
            } else {
              this.peakGlosa = gD;
              this.peakStreak = 1;
            }
          } else {
            this.peakStreak = 0;
            this.peakGlosa = '';
          }
        }
      }

      if (abortToStatic) {
        this.seedStaticTail(domain, gEst);
        this.clearGestureState();
        this.movStreak = 0;
        this.state = 'STATIC_HOLD';
      } else {
        if (activity < LSN_CONSTANTS.UMBRAL_FIN_MOV) {
          this.quietStreak += 1;
        } else {
          this.quietStreak = 0;
        }

        const endByPause = this.quietStreak >= 3 && this.gestureBuf.length >= 8;
        const endByCap = this.gestureBuf.length >= 68;
        const endByPeak = this.peakStreak >= 3;

        const gestureElapsedS =
          this.gestureStartTs !== null ? Math.max(0, nowSeconds - this.gestureStartTs) : 0;
        const holdTargetS = this.holdTimeMs !== null ? this.holdTimeMs / 1000 : null;

        if (endByPeak) {
          if (
            holdTargetS !== null &&
            gestureElapsedS < holdTargetS &&
            !CLASES_NEGATIVAS_DIN.has(this.peakGlosa) &&
            !this.suppressPostDin.has(this.peakGlosa) &&
            isLabelAllowedInDomain(this.peakGlosa, domain)
          ) {
            if (this.target !== null && canonGlosa(this.peakGlosa) !== this.target) {
              this.lastRejected = {
                glosa: canonGlosa(this.peakGlosa),
                confidence: this.dinConf,
                ts: nowSeconds,
              };
            } else {
              this.pendingDynamicConfirm = {
                glosa: this.peakGlosa,
                confidence: this.dinConf,
                branch: 'DIN',
                domain,
                startedAtS: this.gestureStartTs ?? nowSeconds,
                targetDurationS: holdTargetS,
              };
              this.lockedStatic = gEst;
            }
          } else {
            emitted = this.registerEmission(
              this.peakGlosa,
              this.dinConf,
              'DIN',
              domain,
              nowSeconds,
            );
            this.lockedStatic = gEst;
          }
        } else if (endByPause || endByCap) {
          const prevGlosa = this.lastGlosa;
          const finalized = this.finalizeGesture(domain, nowSeconds, base !== null);
          if (finalized && holdTargetS !== null && gestureElapsedS < holdTargetS) {
            this.lastGlosa = prevGlosa;
            this.pendingDynamicConfirm = {
              glosa: finalized.glosa,
              confidence: finalized.confidence,
              branch: finalized.branch,
              domain,
              startedAtS: this.gestureStartTs ?? nowSeconds,
              targetDurationS: holdTargetS,
            };
          } else {
            emitted = finalized;
          }
        }

        if (endByPeak || endByPause || endByCap) {
          const pendingNow = this.pendingDynamicConfirm;
          if (emitted || pendingNow) this.staticHist = [];
          this.clearGestureState();
          if (pendingNow) {
            const pProg = Math.max(
              0,
              Math.min(1, (nowSeconds - pendingNow.startedAtS) / pendingNow.targetDurationS),
            );
            this.state = 'MOVING';
            return this.result(
              'MOVING',
              pendingNow.glosa,
              pendingNow.confidence,
              pendingNow.branch,
              null,
              activity,
              0,
              pProg,
            );
          }
          if (emitted) {
            this.cooldownUntil = nowSeconds + LSN_CONSTANTS.COOLDOWN_DIN_S;
            this.state = 'COOLDOWN';
            return this.result(
              'COOLDOWN',
              emitted.glosa,
              emitted.confidence,
              emitted.branch,
              emitted,
              activity,
              0,
              1,
            );
          }
          this.state = 'STATIC_HOLD';
          return this.result(
            'STATIC_HOLD',
            gEst,
            cEst,
            'EST',
            null,
            activity,
            0,
            this.holdTimeMs !== null && this.staticHoldStartTs !== null
              ? Math.max(0, Math.min(1, (nowSeconds - this.staticHoldStartTs) / (this.holdTimeMs / 1000)))
              : this.staticHist.length / LSN_CONSTANTS.HOLD_ESTATICO_FRAMES,
          );
        }

        const showDin =
          this.dinTop !== '-' && !CLASES_NEGATIVAS_DIN.has(this.dinTop);
        return this.result(
          'MOVING',
          showDin ? this.dinTop : gEst,
          showDin ? this.dinConf : cEst,
          showDin ? 'DIN' : 'EST',
          null,
          activity,
          0,
          holdTargetS !== null
            ? Math.max(0, Math.min(1, gestureElapsedS / holdTargetS))
            : Math.min(1, this.gestureBuf.length / 30),
        );
      }
    }

    // Rama estática con re-armado estricto anti-duplicación
    const staticStableBranch =
      mode === 'ESTATICO' ||
      activity < LSN_CONSTANTS.UMBRAL_INICIO_MOV ||
      (cEst >= 0.9 &&
        activity < 0.11 &&
        (gEst === 'Q' || gEst === 'P' || gEst === 'M' || gEst === 'N'));

    if (this.lockedStatic !== null) {
      if (
        gEst !== this.lockedStatic &&
        cEst >= LSN_CONSTANTS.UMBRAL_CONFIANZA_EST &&
        marginEst >= LSN_CONSTANTS.MARGEN_TOP12_EST
      ) {
        this.staticUnlockStreak += 1;
        this.neutralRearmStreak = 0;
        if (this.staticUnlockStreak >= LSN_CONSTANTS.REARME_EST_STREAK) {
          this.lockedStatic = null;
          this.staticUnlockStreak = 0;
        }
      } else if (cEst < 0.5) {
        this.staticUnlockStreak = 0;
        this.neutralRearmStreak += 1;
        if (this.neutralRearmStreak >= LSN_CONSTANTS.REARME_NEUTRAL_FRAMES) {
          this.lockedStatic = null;
          this.neutralRearmStreak = 0;
        }
      } else {
        this.staticUnlockStreak = 0;
        this.neutralRearmStreak = 0;
      }
    }

    let staticProgress =
      this.staticHist.length / LSN_CONSTANTS.HOLD_ESTATICO_FRAMES;

    if (
      cEst >= LSN_CONSTANTS.UMBRAL_CONFIANZA_EST &&
      marginEst >= LSN_CONSTANTS.MARGEN_TOP12_EST &&
      staticStableBranch
    ) {
      this.state = 'STATIC_HOLD';
      this.staticInstabilityStreak = 0;

      if (this.holdTimeMs !== null) {
        if (gEst !== this.lockedStatic && !this.suppressPostDin.has(gEst)) {
          if (gEst !== this.staticHoldCand || this.staticHoldStartTs === null) {
            this.staticHoldCand = gEst;
            this.staticHoldStartTs = nowSeconds;
            this.holdExtraGrace = 0;
          }
          const targetS = this.holdTimeMs / 1000;
          const elapsedS = Math.max(0, nowSeconds - this.staticHoldStartTs);
          staticProgress = Math.max(0, Math.min(1, elapsedS / targetS));

          if (elapsedS >= targetS) {
            const needsGrace =
              mode === 'AUTO' &&
              (((domain === 'ALFABETO' || domain === 'DELETREO') &&
                CLASES_GRACIA_ALFABETO.has(gEst)) ||
                (isNumDom && CLASES_GRACIA_NUMEROS.has(gEst)));
            if (!needsGrace || activity < 0.048 || elapsedS >= targetS + 0.15) {
              this.lockedStatic = gEst;
              this.staticHoldCand = '';
              this.staticHoldStartTs = null;
              this.holdExtraGrace = 0;
              emitted = this.registerEmission(
                gEst,
                cEst,
                'EST',
                domain,
                nowSeconds,
              );
              staticProgress = emitted ? 1 : 0;
            }
          }
        } else {
          this.staticHoldCand = '';
          this.staticHoldStartTs = null;
          staticProgress = 0;
        }
      } else {
        if (!this.suppressPostDin.has(gEst)) {
          this.staticHist.push(gEst);
          if (this.staticHist.length > LSN_CONSTANTS.HOLD_ESTATICO_FRAMES) {
            this.staticHist.shift();
          }
        }
        staticProgress =
          this.staticHist.length / LSN_CONSTANTS.HOLD_ESTATICO_FRAMES;
        if (this.staticHist.length === LSN_CONSTANTS.HOLD_ESTATICO_FRAMES) {
          const [cand, votes] = mostCommon(this.staticHist);
          if (
            votes >= LSN_CONSTANTS.HOLD_ESTATICO_FRAMES - 1 &&
            cand !== this.lockedStatic &&
            !this.suppressPostDin.has(cand)
          ) {
            const needsGrace =
              mode === 'AUTO' &&
              (((domain === 'ALFABETO' || domain === 'DELETREO') &&
                CLASES_GRACIA_ALFABETO.has(cand)) ||
                (isNumDom && CLASES_GRACIA_NUMEROS.has(cand)));
            if (needsGrace) {
              if (activity < 0.048) {
                this.holdExtraGrace += 1;
              } else {
                this.holdExtraGrace = 0;
              }
              if (this.holdExtraGrace >= LSN_CONSTANTS.HOLD_GRACIA_EXTRA) {
                this.lockedStatic = cand;
                this.holdExtraGrace = 0;
                emitted = this.registerEmission(
                  cand,
                  cEst,
                  'EST',
                  domain,
                  nowSeconds,
                );
              }
            } else {
              this.holdExtraGrace = 0;
              this.lockedStatic = cand;
              emitted = this.registerEmission(
                cand,
                cEst,
                'EST',
                domain,
                nowSeconds,
              );
            }
          }
        }
      }
    } else if (
      cEst >= 0.62 &&
      staticStableBranch &&
      (this.staticHist.length > 0 || this.staticHoldStartTs !== null)
    ) {
      // Ignora caídas fugaces de 1–3 frames para evitar parpadeo y duplicación.
      this.staticInstabilityStreak += 1;
      if (this.holdTimeMs !== null && this.staticHoldStartTs !== null) {
        staticProgress = Math.max(
          0,
          Math.min(1, (nowSeconds - this.staticHoldStartTs) / (this.holdTimeMs / 1000)),
        );
      }
      if (this.staticInstabilityStreak >= 4) {
        this.state = 'IDLE';
        this.staticHist = [];
        this.staticHoldCand = '';
        this.staticHoldStartTs = null;
        this.holdExtraGrace = 0;
        staticProgress = 0;
      }
    } else {
      this.staticInstabilityStreak += 1;
      if (this.holdTimeMs !== null && this.staticHoldStartTs !== null && this.staticInstabilityStreak < 4) {
        staticProgress = Math.max(
          0,
          Math.min(1, (nowSeconds - this.staticHoldStartTs) / (this.holdTimeMs / 1000)),
        );
      }
      if (this.staticInstabilityStreak >= 4) {
        this.state = 'IDLE';
        this.staticHist = [];
        this.staticHoldCand = '';
        this.staticHoldStartTs = null;
        this.holdExtraGrace = 0;
        staticProgress = 0;
      }
    }

    return this.result(
      this.state,
      gEst,
      cEst,
      'EST',
      emitted,
      activity,
      this.palmTaps,
      staticProgress,
    );
  }

  private result(
    state: LsnEngineState,
    activeGlosa: string,
    confidence: number,
    branch: string,
    emittedEvent: LsnEmittedEvent | null,
    activity: number,
    palmTaps: number,
    progress: number,
  ): LsnStepResult {
    return {
      state,
      activeGlosa,
      confidence,
      branch,
      emittedEvent,
      activity,
      dinTop: this.dinTop,
      dinConf: this.dinConf,
      palmTaps,
      progress,
    };
  }

  private evalStaticFrame(
    domain: LsnDomain,
    vec63: Float32Array,
    useEma: boolean,
  ): [string, number, number] {
    let g: string;
    let c: number;
    let margin: number;

    if (this.predictors.predictStaticProbs) {
      const [labels, probs] = this.predictors.predictStaticProbs(domain, vec63);
      let pUse: Float32Array;
      if (useEma) {
        if (
          !this.emaProbs ||
          this.emaDomain !== domain ||
          this.emaProbs.length !== probs.length
        ) {
          this.emaProbs = new Float32Array(probs);
          this.emaDomain = domain;
        } else {
          const alpha = LSN_CONSTANTS.EMA_ALPHA_EST;
          for (let i = 0; i < probs.length; i += 1) {
            this.emaProbs[i] = alpha * probs[i] + (1 - alpha) * this.emaProbs[i];
          }
        }
        pUse = this.emaProbs;
      } else {
        pUse = probs;
      }
      [g, c, margin] = argMaxAndMargin(labels, pUse);
      if (useEma && this.target !== null) {
        const idx = labels.findIndex((l) => canonGlosa(l) === this.target);
        this.targetProb = idx >= 0 && idx < pUse.length ? pUse[idx] : 0;
      }
    } else {
      [g, c] = this.predictors.predictStatic(domain, vec63);
      margin = c;
    }

    const [gAdj, cAdj] = disambiguateStaticLsn(domain, vec63, g, c);
    if (gAdj !== g) margin = Math.max(margin, 0.25);
    if (useEma && this.target !== null && canonGlosa(gAdj) === this.target) {
      this.targetProb = Math.max(this.targetProb, cAdj);
    }
    return [gAdj, cAdj, margin];
  }

  private evalStaticRaw(domain: LsnDomain, vec63: Float32Array): [string, number] {
    const [g, c] = this.evalStaticFrame(domain, vec63, false);
    return [g, c];
  }

  private clearGestureState(): void {
    this.gestureBuf = [];
    this.gestureStartTs = null;
    this.gestureRecentlyEntered = false;
    this.peakStreak = 0;
    this.peakGlosa = '';
  }

  private clearBimanual(): void {
    this.palmTaps = 0;
    this.minTouchDist = 999;
    this.contactActive = false;
    this.contactStreak = 0;
    this.bimanualFrames = 0;
    this.lastTapTs = 0;
    this.lastBaseHand = null;
    this.lastBaseTs = 0;
    this.prevPalmDist = 999;
    this.yRelTap1 = null;
    this.yRelLowStreak = 0;
  }

  private isExitingDownward(): boolean {
    if (this.buffer.length < 5) return false;
    const rec = this.buffer.slice(-5);
    const ys = rec.map((r) => r.wristRaw[1]);
    const escM = Math.max(median(rec.map((r) => r.scale)), 1e-3);
    const dyTotal = (ys[ys.length - 1] - ys[0]) / escM;
    let downCount = 0;
    for (let i = 1; i < ys.length; i += 1) {
      if (ys[i] - ys[i - 1] > 0.008) downCount += 1;
    }
    return (
      downCount >= 3 &&
      dyTotal >= LSN_CONSTANTS.EXIT_MIN_DY_ESCALADO &&
      ys[ys.length - 1] >= LSN_CONSTANTS.EXIT_MIN_Y_FINAL
    );
  }

  private computeActivity(): number {
    if (this.buffer.length < 4) return 0;
    const rec = this.buffer.slice(-6);
    const escM = Math.max(median(rec.map((r) => r.scale)), 1e-3);

    const pts = rec.slice(-4).map((r) => r.vec63);
    const rmsVals: number[] = [];
    const top3Vals: number[] = [];
    for (let t = 1; t < pts.length; t += 1) {
      const ds: number[] = [];
      let sum = 0;
      for (let i = 0; i < 21; i += 1) {
        const o = i * 3;
        const d = norm3(
          pts[t][o] - pts[t - 1][o],
          pts[t][o + 1] - pts[t - 1][o + 1],
          (pts[t][o + 2] - pts[t - 1][o + 2]) * 0.35,
        );
        ds.push(d);
        sum += d;
      }
      const mean = sum / 21;
      if (mean < 0.35) rmsVals.push(mean);
      ds.sort((a, b) => a - b);
      const top3 = (ds[18] + ds[19] + ds[20]) / 3;
      if (top3 < 0.5) top3Vals.push(top3);
    }
    const velDedosProm =
      rmsVals.length > 0 ? rmsVals.reduce((a, b) => a + b, 0) / rmsVals.length : 0;
    const velDedoUnico =
      top3Vals.length > 0
        ? (top3Vals.reduce((a, b) => a + b, 0) / top3Vals.length) * 0.55
        : 0;
    const velDedos = Math.max(velDedosProm, velDedoUnico);

    const w4 = rec.slice(-4).map((r) => r.wristRaw);
    let sumDw = 0;
    for (let i = 1; i < w4.length; i += 1) {
      const d = norm2(w4[i][0] - w4[i - 1][0], w4[i][1] - w4[i - 1][1]);
      if (d <= LSN_CONSTANTS.MAX_SESGO_SALTO_WRIST) sumDw += d;
    }
    const velMuneca = (sumDw / (w4.length - 1)) / escM;

    let sx = 0;
    let sy = 0;
    for (let i = 1; i < rec.length; i += 1) {
      const dx = rec[i].wristRaw[0] - rec[i - 1].wristRaw[0];
      const dy = rec[i].wristRaw[1] - rec[i - 1].wristRaw[1];
      if (norm2(dx, dy) <= LSN_CONSTANTS.MAX_SESGO_SALTO_WRIST) {
        sx += dx;
        sy += dy;
      }
    }
    const dispSpan = norm2(sx, sy) / escM;
    return Math.max(velDedos, velMuneca * 0.85, dispSpan * 0.38);
  }

  private processBimanual(
    dom: HandFrame,
    base: HandFrame | null,
    domain: LsnDomain,
    nowSeconds: number,
  ): [boolean, LsnEmittedEvent | null] {
    if (nowSeconds < this.bimanualCooldownUntil) {
      if (base && isValidBimanualConfig(dom, base)) return [true, null];
      return [false, null];
    }

    const bimanualOk = isValidBimanualConfig(dom, base);
    let dPalma = 999;
    let yRelContact: number | null = null;

    if (bimanualOk && base) {
      this.bimanualFrames += 1;
      const edM = Math.max(...fingerExtensions(dom.vec63));
      const ebM = Math.max(...fingerExtensions(base.vec63));
      if (isOneCompatible(dom) && !isOneCompatible(base)) {
        this.lastBaseHand = base;
      } else if (isOneCompatible(base) && !isOneCompatible(dom)) {
        this.lastBaseHand = dom;
      } else if (edM > ebM * 1.15) {
        this.lastBaseHand = dom;
      } else if (ebM > edM * 1.15) {
        this.lastBaseHand = base;
      } else if (isPalmBaseCompatible(dom) && isPalmBaseCompatible(base)) {
        const vD = Math.abs(worldPalmAxis2D(dom)[1]);
        const vB = Math.abs(worldPalmAxis2D(base)[1]);
        this.lastBaseHand = vD > vB + 0.2 ? dom : base;
      } else {
        this.lastBaseHand = base;
      }
      this.lastBaseTs = nowSeconds;
      const [dist, pC] = bimanualPalmDistance(dom, base);
      dPalma = dist;
      const baseRef = this.lastBaseHand;
      yRelContact = (pC[1] - baseRef.wristRaw[1]) / Math.max(baseRef.scale, 1e-3);
    } else if (
      this.lastBaseHand &&
      this.bimanualFrames >= 1 &&
      nowSeconds - this.lastBaseTs <= LSN_CONSTANTS.OCLUSION_BIMANUAL_MAX_S &&
      dom.wristRaw[1] < LSN_CONSTANTS.ZONA_REPOSO_Y
    ) {
      const distPrev =
        norm2(
          dom.wristRaw[0] - this.lastBaseHand.wristRaw[0],
          dom.wristRaw[1] - this.lastBaseHand.wristRaw[1],
        ) / Math.max(this.lastBaseHand.scale, 1e-3);
      if (distPrev < 0.35 && !isOneCompatible(dom)) {
        dPalma = this.prevPalmDist;
      } else {
        [dPalma] = bimanualPalmDistance(dom, this.lastBaseHand);
      }
    } else {
      if (this.palmTaps === 1) {
        if (nowSeconds - this.lastTapTs >= LSN_CONSTANTS.VENTANA_SEGUNDO_TAP_S) {
          const ev = this.registerEmission(
            '1000',
            0.99,
            'BIMANUAL 1-TAP',
            domain,
            nowSeconds,
          );
          this.clearBimanual();
          this.bimanualCooldownUntil =
            nowSeconds + LSN_CONSTANTS.COOLDOWN_BIMANUAL_S;
          this.cooldownUntil = nowSeconds + LSN_CONSTANTS.COOLDOWN_DIN_S;
          this.lockedStatic = null;
          return [true, ev];
        }
        return [true, null];
      }
      if (
        this.bimanualFrames > 0 &&
        nowSeconds - this.lastBaseTs > LSN_CONSTANTS.OCLUSION_BIMANUAL_MAX_S
      ) {
        this.clearBimanual();
      }
      return [false, null];
    }

    const confirmed = this.bimanualFrames >= LSN_CONSTANTS.MIN_FRAMES_BIMANUAL_TAP;
    const canNewTap =
      confirmed && nowSeconds - this.lastTapTs >= LSN_CONSTANTS.MIN_SEP_TOQUES_S;

    if (dPalma <= LSN_CONSTANTS.UMBRAL_TOQUE_ENTRADA) {
      this.contactStreak += 1;
      if (!this.contactActive && this.contactStreak >= 2 && canNewTap) {
        this.contactActive = true;
        this.palmTaps += 1;
        this.minTouchDist = dPalma;
        this.lastTapTs = nowSeconds;
        if (this.palmTaps === 1) {
          this.yRelTap1 = yRelContact;
          this.yRelLowStreak = 0;
        }
      } else if (this.contactActive) {
        this.minTouchDist = Math.min(this.minTouchDist, dPalma);
      }
    } else if (
      !base &&
      confirmed &&
      !this.contactActive &&
      dPalma < 0.85 &&
      this.prevPalmDist < 1.05 &&
      canNewTap
    ) {
      this.contactActive = true;
      this.palmTaps += 1;
      this.minTouchDist = dPalma;
      this.lastTapTs = nowSeconds;
      if (this.palmTaps === 1) {
        this.yRelTap1 = yRelContact;
        this.yRelLowStreak = 0;
      }
    } else if (
      base &&
      dPalma >= Math.max(LSN_CONSTANTS.UMBRAL_TOQUE_SALIDA, this.minTouchDist + 0.22)
    ) {
      this.contactStreak = 0;
      if (this.contactActive) {
        this.contactActive = false;
        this.minTouchDist = 999;
      }
    } else {
      this.contactStreak = 0;
    }

    // 2.º toque vertical para 1000000
    if (this.palmTaps === 1 && yRelContact !== null && dPalma <= 0.6) {
      if (this.yRelTap1 === null) {
        this.yRelTap1 = yRelContact;
      } else if (
        nowSeconds - this.lastTapTs <= 0.25 &&
        yRelContact < this.yRelTap1
      ) {
        this.yRelTap1 = yRelContact;
      } else if (this.yRelTap1 <= -0.55 && yRelContact - this.yRelTap1 >= 0.45) {
        this.yRelLowStreak += 1;
        if (
          this.yRelLowStreak >= 2 &&
          nowSeconds - this.lastTapTs >= LSN_CONSTANTS.MIN_SEP_TOQUES_S
        ) {
          this.palmTaps = 2;
          this.lastTapTs = nowSeconds;
        }
      } else {
        this.yRelLowStreak = 0;
      }
    }

    this.prevPalmDist = dPalma;

    if (this.palmTaps >= 2) {
      const ev = this.registerEmission(
        '1000000',
        0.99,
        'BIMANUAL 2-TAP',
        domain,
        nowSeconds,
      );
      this.clearBimanual();
      this.bimanualCooldownUntil =
        nowSeconds + LSN_CONSTANTS.COOLDOWN_BIMANUAL_S;
      this.cooldownUntil = nowSeconds + LSN_CONSTANTS.COOLDOWN_DIN_S;
      this.lockedStatic = null;
      return [true, ev];
    }

    if (
      this.palmTaps === 1 &&
      nowSeconds - this.lastTapTs >= LSN_CONSTANTS.VENTANA_SEGUNDO_TAP_S
    ) {
      const ev = this.registerEmission(
        '1000',
        0.99,
        'BIMANUAL 1-TAP',
        domain,
        nowSeconds,
      );
      this.clearBimanual();
      this.bimanualCooldownUntil =
        nowSeconds + LSN_CONSTANTS.COOLDOWN_BIMANUAL_S;
      this.cooldownUntil = nowSeconds + LSN_CONSTANTS.COOLDOWN_DIN_S;
      this.lockedStatic = null;
      return [true, ev];
    }

    const inhibit =
      this.palmTaps >= 1 ||
      (bimanualOk && dPalma <= 1.8) ||
      this.bimanualFrames >= 2;
    return [inhibit, null];
  }

  private registerEmission(
    glosa: string,
    confidence: number,
    branch: string,
    domain: LsnDomain,
    nowSeconds: number,
    wx: number | null = null,
  ): LsnEmittedEvent | null {
    if (CLASES_NEGATIVAS_DIN.has(glosa) || this.suppressPostDin.has(glosa)) {
      return null;
    }
    // Doble guard de dominio: ninguna glosa fuera del dominio puede emitirse.
    if (!isLabelAllowedInDomain(glosa, domain)) {
      return null;
    }
    if (this.target !== null && canonGlosa(glosa) !== this.target) {
      this.lastRejected = { glosa: canonGlosa(glosa), confidence, ts: nowSeconds };
      return null;
    }
    this.lastGlosa = glosa;
    this.lastConf = confidence;
    this.lastBranch = branch;
    const useWx = wx ?? this.lastActiveWx;
    if (domain === 'DELETREO') {
      this.spelling.add(glosa);
    } else if (domain === 'NUMEROS_COMPUESTOS') {
      this.numbers.register(glosa, nowSeconds, branch, useWx, this.lastActiveHand);
    } else if (domain === 'NUMEROS' && CLASES_NUMEROS_REALES.has(glosa)) {
      this.lastNumber = glosa;
      this.numberHistory = [...this.numberHistory, glosa].slice(-6);
    }
    return { glosa, confidence, branch };
  }

  private seedStaticTail(domain: LsnDomain, gEstFin: string): void {
    if (this.gestureBuf.length < 4) return;
    const tail = this.gestureBuf.slice(-(LSN_CONSTANTS.HOLD_ESTATICO_FRAMES - 1));
    const seeded: string[] = [];
    for (const frame of tail) {
      const [fg, fc] = this.evalStaticRaw(domain, frame.vec63);
      if (fc >= LSN_CONSTANTS.UMBRAL_CONFIANZA_EST && fg === gEstFin) {
        seeded.push(fg);
      }
    }
    if (seeded.length >= 2) {
      this.staticHist = seeded;
    }
  }

  private sumAbsDiffY(seq63: readonly Float32Array[], lmIdx: number): number {
    let total = 0;
    const yOff = lmIdx * 3 + 1;
    for (let t = 1; t < seq63.length; t += 1) {
      total += Math.abs(seq63[t][yOff] - seq63[t - 1][yOff]);
    }
    return total;
  }

  private palmRotationRange(seq63: readonly Float32Array[]): number {
    const angs = unwrapAngles(
      seq63.map((f) => Math.atan2(f[52] - f[16], f[51] - f[15])),
    );
    return Math.max(...angs) - Math.min(...angs);
  }

  private validateAlphabetIntraposture(
    candDin: string,
    seq63: readonly Float32Array[],
    traj3: readonly Vec3[],
    estSamples: readonly [string, number][],
    gEstFin: string,
    cEstFin: number,
  ): boolean {
    const baseSet = CLASES_ALFABETO_BASE_DIN[candDin];
    if (!baseSet) return true;

    const sampleIndices = [0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 29];
    let tFormed = 0;
    let found = false;
    for (let pos = 0; pos < estSamples.length; pos += 1) {
      const [eg, ec] = estSamples[pos];
      if (eg && baseSet.has(eg) && ec >= 0.52) {
        if (
          pos + 1 >= estSamples.length ||
          baseSet.has(estSamples[pos + 1][0]) ||
          estSamples[pos + 1][1] < 0.7
        ) {
          tFormed = sampleIndices[pos];
          found = true;
          break;
        }
      }
    }
    if (!found && baseSet.has(gEstFin) && cEstFin >= 0.7) tFormed = 18;
    if (this.gestureRecentlyEntered && tFormed < 5) tFormed = 5;
    tFormed = Math.min(tFormed, LSN_CONSTANTS.SEQ_LEN - 6);

    const trajSub = traj3.slice(tFormed);
    const seqSub = seq63.slice(tFormed);
    const xs = trajSub.map((v) => v[0]);
    const ys = trajSub.map((v) => v[1]);
    const rxIntra = Math.max(...xs) - Math.min(...xs);
    const ryIntra = Math.max(...ys) - Math.min(...ys);
    let oscXIntra = 0;
    for (let i = 1; i < xs.length; i += 1) {
      oscXIntra += Math.abs(xs[i] - xs[i - 1]);
    }
    const changesXIntra = countDirChangesX(trajSub, 0.025);
    const rotIntra = this.palmRotationRange(seqSub);

    const tailX = traj3.slice(20).map((v) => v[0]);
    const tailY = traj3.slice(20).map((v) => v[1]);
    const dispTail = Math.max(
      Math.max(...tailX) - Math.min(...tailX),
      Math.max(...tailY) - Math.min(...tailY),
    );
    const varTail = meanStd63(seq63.slice(20));
    const tailQuiet =
      dispTail < 0.13 &&
      varTail < 0.032 &&
      baseSet.has(gEstFin) &&
      cEstFin >= 0.78;

    if (candDin === 'CH') {
      const [d45R, d49R, stdP, cxTh] = thumbChMetrics(seqSub);
      const cntHG = estSamples.filter(([g]) => g === 'H' || g === 'G').length;
      if (cntHG === 0 && gEstFin !== 'H' && gEstFin !== 'G') return false;
      if (Math.max(d45R, d49R) < 0.28 || (stdP < 0.085 && cxTh < 1)) return false;
      if (tailQuiet) {
        const [, , stdPTail] = thumbChMetrics(seq63.slice(18));
        if (stdPTail < 0.06 && stdP < 0.12) return false;
      }
      return true;
    }

    if (candDin === 'ENE') {
      const d8Sub = seqSub.map((f) => fingerExtensions(f)[0]);
      const d12Sub = seqSub.map((f) => fingerExtensions(f)[1]);
      const d16Sub = seqSub.map((f) => fingerExtensions(f)[2]);
      const diff812 = d8Sub.map((v, i) => v - d12Sub[i]);
      if (
        median(diff812) >= 0.38 ||
        median(d12Sub) < 1.45 ||
        median(d16Sub) > 1.9
      ) {
        return false;
      }
      let oscTip8 = 0;
      for (let i = 1; i < seqSub.length; i += 1) {
        oscTip8 += norm2(
          seqSub[i][24] - seqSub[i - 1][24],
          seqSub[i][25] - seqSub[i - 1][25],
        );
      }
      const hasSwayX =
        rxIntra >= 0.24 &&
        ryIntra <= rxIntra * 1.45 &&
        (changesXIntra >= 2 || oscXIntra >= 0.55);
      const hasRotWave =
        rotIntra >= 0.65 &&
        ryIntra <= Math.max(rxIntra * 1.8, 0.7) &&
        (oscTip8 >= 0.65 || oscXIntra >= 0.48);
      if (!hasSwayX && !hasRotWave) return false;
      if (
        this.gestureRecentlyEntered &&
        tailQuiet &&
        changesXIntra < 2 &&
        oscXIntra < 0.7 &&
        rotIntra < 0.7
      ) {
        return false;
      }
      if (tailQuiet && changesXIntra === 0 && oscXIntra < 0.55 && rotIntra < 0.6) {
        return false;
      }
      return true;
    }

    if (candDin === 'LL') {
      if (rxIntra < 0.38 || ryIntra > rxIntra * 1.05) return false;
      if (this.gestureRecentlyEntered && tailQuiet && rxIntra < 0.5) return false;
      return true;
    }

    if (candDin === 'RR') {
      if (rxIntra < 0.34 || ryIntra > rxIntra * 1.05) return false;
      if (this.gestureRecentlyEntered && tailQuiet && rxIntra < 0.46) return false;
      return true;
    }

    if (candDin === 'S' && gEstFin === 'A' && cEstFin >= 0.8) {
      const hasShake =
        rotIntra >= 0.38 ||
        oscXIntra >= 0.3 ||
        (rxIntra >= 0.2 && changesXIntra >= 1);
      if (!hasShake) return false;
      if (tailQuiet && dispTail < 0.1 && rotIntra < 0.45) return false;
    }

    return true;
  }

  private adjustNumericClass(
    gDin: string,
    cDin: number,
    seq63: readonly Float32Array[],
    traj3: readonly Vec3[],
    gEstFin: string,
    cEstFin: number,
    domain: LsnDomain,
    hasBase: boolean,
  ): [string, number] {
    if (!hasBase && (gDin === '1000' || gDin === '1000000')) {
      return ['_ESTATICA', 0];
    }
    const xs = traj3.map((v) => v[0]);
    const dxNet = Math.abs(traj3[traj3.length - 1][0] - traj3[0][0]);
    const rangeX = Math.max(...xs) - Math.min(...xs);
    const dxTotal = Math.max(
      Math.abs(traj3[traj3.length - 1][0]),
      Math.max(...xs.map((v) => Math.abs(v))),
    );
    const tip8Osc = this.sumAbsDiffY(seq63, 8);
    const rotRng = this.palmRotationRange(seq63);
    const tail = seq63.slice(-4);
    const tip8X =
      tail.reduce((s, f) => s + Math.abs(f[24]), 0) / Math.max(tail.length, 1);
    const tip8Y =
      tail.reduce((s, f) => s + f[25], 0) / Math.max(tail.length, 1);
    const endVertical = tip8X < 0.9 && tip8Y < -1.55;

    const d48End = meanTipDist4(seq63, 25, 4, 8);
    const d412End = meanTipDist4(seq63, 25, 4, 12);
    const endTips = seq63.slice(25);
    const d8E =
      endTips.reduce((s, f) => s + fingerExtensions(f)[0], 0) / endTips.length;
    const d12E =
      endTips.reduce((s, f) => s + fingerExtensions(f)[1], 0) / endTips.length;
    const d16E =
      endTips.reduce((s, f) => s + fingerExtensions(f)[2], 0) / endTips.length;
    const d20E =
      endTips.reduce((s, f) => s + fingerExtensions(f)[3], 0) / endTips.length;
    const maxTipEnd = Math.max(d8E, d12E, d16E, d20E);
    const closed0End =
      (d48End < 0.48 && d412End < 0.55 && gEstFin === '0' && cEstFin >= 0.72) ||
      (d48End < 0.34 && d412End < 0.42 && maxTipEnd < 1.5);

    // Mayoría real (>= 2 de 4 muestras) para evitar que un único frame
    // transitorio con forma de '1' al elevar la mano prefije 16–19.
    const startOneVotes = [0, 2, 4, 6].filter((i) => {
      const [pg, pc] = this.evalStaticRaw(domain, seq63[i]);
      return pg === '1' && pc >= 0.72;
    }).length;
    const startIsOne = startOneVotes >= 2;

    if (gDin === '60' || gDin === '70' || gDin === '80' || gDin === '90') {
      if (!closed0End && maxTipEnd >= 1.15 && rotRng >= 0.65) {
        const baseU = gDin[0];
        gDin = startIsOne && dxNet >= 0.45 ? `1${baseU}` : baseU;
      }
    } else if (
      ['6', '7', '8', '9', '16', '17', '18', '19'].includes(gDin)
    ) {
      if (closed0End && dxNet >= 0.35 && !startIsOne) {
        gDin = `${gDin[gDin.length - 1]}0`;
      }
    }

    if (gDin === '16' || gDin === '17' || gDin === '18' || gDin === '19') {
      if (
        !startIsOne &&
        ((dxNet < 0.32 && rangeX < 0.5) ||
          (dxTotal < 0.55 && tip8Osc < 1.8) ||
          (dxNet < 0.5 &&
            ['1', '2', '3', '4', '5'].includes(gEstFin) &&
            cEstFin >= 0.85 &&
            endVertical))
      ) {
        gDin = String(Number(gDin) - 10);
      }
    } else if (
      ['6', '7', '8', '9'].includes(gDin) &&
      (startIsOne || dxNet >= 0.75) &&
      dxNet >= 0.62 &&
      rangeX >= 0.55
    ) {
      gDin = `1${gDin}`;
    }

    if (['8', '9', '18', '19'].includes(gDin) && !closed0End) {
      const pref = gDin.length === 2 ? '1' : '';
      if (d8E > 1.65 && d12E > 1.6 && d16E < 1.38 && d20E < 1.25) {
        gDin = `${pref}8`;
      } else if (d8E > 1.65 && d12E > 1.65 && d16E > 1.5 && d20E < 1.35) {
        gDin = `${pref}9`;
      }
    }

    if (gDin === '19' && d12E < 1.3 && d16E < 1.25 && d8E > 1.45) {
      gDin = '11';
    } else if (gDin === '11' && d8E > 1.55 && d12E > 1.55 && d16E > 1.45) {
      gDin = '19';
    }

    if (
      gDin === '18' &&
      d8E > 1.6 &&
      d12E > 1.65 &&
      d16E < 1.2 &&
      rotRng < 0.45 &&
      rangeX < 0.42
    ) {
      gDin = '12';
    }

    if (gDin === '100') {
      const xs0: number[] = [];
      for (let t = 0; t < seq63.length; t += 1) {
        const f = seq63[t];
        const d48 = norm3(f[12] - f[24], f[13] - f[25], f[14] - f[26]);
        if (d48 < 0.55) xs0.push(traj3[t][0]);
      }
      const span0X = xs0.length >= 4 ? Math.max(...xs0) - Math.min(...xs0) : 0;
      const is1ToC = startIsOne && d48End >= 0.55 && d48End <= 1.25 && d12E < 1.6;
      const travel100 =
        (rangeX >= 0.55 && (span0X >= 0.35 || dxNet >= 0.48)) ||
        (cDin >= 0.92 && rangeX >= 0.45);
      if (!is1ToC && !travel100) gDin = '10';
    }

    if (['11', '12', '13', '14', '15'].includes(gDin)) {
      const osc12 = this.sumAbsDiffY(seq63, 12);
      if (Math.max(tip8Osc, osc12) < 0.25 && meanStd63(seq63) < 0.03) {
        return ['_ESTATICA', 0];
      }
    }

    return [gDin, cDin];
  }

  private finalizeGesture(
    domain: LsnDomain,
    nowSeconds: number,
    hasBase: boolean,
  ): LsnEmittedEvent | null {
    if (this.gestureBuf.length < 6) return null;

    const seq66 = buildSequence66(this.gestureBuf, LSN_CONSTANTS.SEQ_LEN);
    const seq63 = seq66.map((r) => r.subarray(0, 63));
    const traj3: Vec3[] = seq66.map((r) => [r[63], r[64], r[65]]);

    const [eWrist, eFingers, rotRngG] = computeWindowEnergies(seq63, traj3);
    const [gEstFin, cEstFin] = this.evalStaticRaw(domain, seq63[seq63.length - 1]);
    if (
      eWrist < LSN_CONSTANTS.ENERGIA_WRIST_MIN &&
      eFingers < LSN_CONSTANTS.ENERGIA_FINGERS_MIN &&
      rotRngG < 0.65
    ) {
      this.seedStaticTail(domain, gEstFin);
      return null;
    }

    let [gDin, cDin] = this.predictors.predictDynamic(domain, seq66);
    this.dinTop = gDin;
    this.dinConf = cDin;

    if (CLASES_NEGATIVAS_DIN.has(gDin)) {
      this.seedStaticTail(domain, gEstFin);
      return null;
    }

    const isNumDom = domain === 'NUMEROS' || domain === 'NUMEROS_COMPUESTOS';
    const isCompoundDom = domain === 'NUMEROS_COMPUESTOS';
    const xs = traj3.map((v) => v[0]);
    const ys = traj3.map((v) => v[1]);
    const rangeX = Math.max(...xs) - Math.min(...xs);
    const rangeY = Math.max(...ys) - Math.min(...ys);
    const dispW = Math.max(rangeX, rangeY);
    const dxTotal = Math.max(
      Math.abs(traj3[traj3.length - 1][0]),
      Math.max(...xs.map((v) => Math.abs(v))),
    );
    let gIni: string | null = null;

    // 1. Números dinámicos
    if (isNumDom) {
      if (gDin === '1000' || gDin === '1000000') return null;
      const tip8Osc = this.sumAbsDiffY(seq63, 8);
      const dxNet = Math.abs(traj3[traj3.length - 1][0] - traj3[0][0]);
      const rotRng = this.palmRotationRange(seq63);
      const tail = seq63.slice(-4);
      const tip8X = tail.reduce((s, f) => s + Math.abs(f[24]), 0) / tail.length;
      const tip8Y = tail.reduce((s, f) => s + f[25], 0) / tail.length;
      const endVertical = tip8X < 0.9 && tip8Y < -1.55;

      const majorityStatic = (indices: readonly number[]): [string | null, number] => {
        const preds = indices.map((i) => this.evalStaticRaw(domain, seq63[i]));
        const [topG, votes] = mostCommon(preds.map((p) => p[0]));
        const confs = preds.filter((p) => p[0] === topG).map((p) => p[1]);
        const cMean =
          confs.length > 0 ? confs.reduce((a, b) => a + b, 0) / confs.length : 0;
        return votes >= 2 && cMean >= 0.85 ? [topG, cMean] : [null, 0];
      };

      const [iniG, cIni] = majorityStatic([0, 2, 4]);
      const [gFin, cFin] = majorityStatic([25, 27, 29]);
      gIni = iniG;

      if (
        isCompoundDom &&
        dxNet >= 0.45 &&
        dxNet >= rangeY * 1.1 &&
        gIni &&
        ['1', '2', '3', '4', '5'].includes(gIni) &&
        gFin &&
        ['0', '1', '2', '3', '4', '5'].includes(gFin) &&
        gIni !== gFin &&
        !(gIni === '1' && gFin !== '0') &&
        !(['100', '1000', '1000000'].includes(gDin) && cDin >= 0.72) &&
        !(
          ['6', '7', '8', '9', '16', '17', '18', '19'].includes(gDin) &&
          cDin >= 0.78 &&
          rotRng >= 0.9
        ) &&
        (gFin === '0' || endVertical)
      ) {
        if (gIni === '1' && gFin === '0') {
          this.lockedStatic = '0';
          if (
            this.numbers.lastValue === 1 &&
            nowSeconds - this.numbers.lastTs <= 2.5
          ) {
            return this.registerEmission('0', cFin, 'SHIFT_EST', domain, nowSeconds);
          }
          return this.registerEmission(
            '10',
            Math.min(cIni, cFin),
            'DIN',
            domain,
            nowSeconds,
          );
        }
        if (['2', '3', '4', '5'].includes(gIni)) {
          this.lockedStatic = gFin;
          if (
            this.numbers.lastValue === Number(gIni) &&
            nowSeconds - this.numbers.lastTs <= 2.5
          ) {
            return this.registerEmission(
              gFin,
              cFin,
              'SHIFT_EST',
              domain,
              nowSeconds,
            );
          }
          this.numbers.registerCompound(
            gIni,
            gFin,
            nowSeconds,
            this.lastActiveWx,
            this.lastActiveHand,
          );
          const evComp: LsnEmittedEvent = {
            glosa: `${gIni}${gFin}`,
            confidence: Math.min(cIni, cFin),
            branch: 'COMPUESTO',
          };
          this.lastGlosa = evComp.glosa;
          this.lastConf = evComp.confidence;
          this.lastBranch = evComp.branch;
          return evComp;
        }
      }

      if (
        !isCompoundDom &&
        gIni === '1' &&
        gFin === '0' &&
        dxNet >= 0.4 &&
        gDin !== '100'
      ) {
        this.lockedStatic = '0';
        return this.registerEmission(
          '10',
          Math.max(Math.min(cIni, cFin), cDin),
          'DIN',
          domain,
          nowSeconds,
        );
      }

      const changesY8 = countDirChangesYTip(seq63, 8, 0.04);
      if (gDin === '11') {
        if (hasBase) return null;
        if (
          (gEstFin === '1' &&
            cEstFin >= 0.85 &&
            (tip8Osc < 0.78 || changesY8 === 0)) ||
          (this.gestureBuf.length <= 14 && changesY8 === 0)
        ) {
          // Al abortar '11' no sembrar la cola estática de '1' (disparaba un
          // '1' inmediato): se bloquea la estática '1' hasta nueva quietud.
          if (gEstFin === '1') {
            this.lockedStatic = '1';
          } else {
            this.seedStaticTail(domain, gEstFin);
          }
          return null;
        }
      }

      [gDin, cDin] = this.adjustNumericClass(
        gDin,
        cDin,
        seq63,
        traj3,
        gEstFin,
        cEstFin,
        domain,
        hasBase,
      );
      if (CLASES_NEGATIVAS_DIN.has(gDin)) {
        this.seedStaticTail(domain, gEstFin);
        return null;
      }

      if (
        ['6', '7', '8', '9'].includes(gDin) &&
        rotRng < 0.65 &&
        ['1', '2', '3', '4', '5'].includes(gEstFin) &&
        cEstFin >= 0.85 &&
        endVertical
      ) {
        this.seedStaticTail(domain, gEstFin);
        return null;
      }

      if (
        ['10', '20', '30', '40', '50', '60', '70', '80', '90', '100'].includes(gDin) &&
        cDin >= LSN_CONSTANTS.UMBRAL_CONFIANZA_DIN
      ) {
        if (
          rangeX < 0.35 &&
          !(gDin === '10' && cDin >= 0.82 && gEstFin === '0' && cEstFin >= 0.9)
        ) {
          return null;
        }
        if (
          isCompoundDom &&
          ['20', '30', '40', '50', '60', '70', '80', '90'].includes(gDin) &&
          ['1', '2', '3', '4', '5'].includes(gEstFin) &&
          cEstFin >= 0.9 &&
          tip8Y < -1.7 &&
          tip8X < 0.75
        ) {
          this.numbers.registerCompound(
            gDin[0],
            gEstFin,
            nowSeconds,
            this.lastActiveWx,
            this.lastActiveHand,
          );
          const evComp: LsnEmittedEvent = {
            glosa: `${gDin[0]}${gEstFin}`,
            confidence: Math.min(cDin, cEstFin),
            branch: 'COMPUESTO',
          };
          this.lastGlosa = evComp.glosa;
          this.lastConf = evComp.confidence;
          this.lastBranch = evComp.branch;
          this.lockedStatic = gEstFin;
          return evComp;
        }
      }
    }

    // 2. Detectores geométricos complementarios en Alfabeto/Deletreo (Z y J)
    if (domain === 'ALFABETO' || domain === 'DELETREO') {
      if (isZigzagZ(seq63, traj3)) {
        const otherDin =
          gDin !== 'Z' &&
          gDin !== 'X' &&
          gDin !== 'LL' &&
          !CLASES_NEGATIVAS_DIN.has(gDin) &&
          cDin >= 0.85;
        const beatsXLl = (gDin !== 'X' && gDin !== 'LL') || rangeY >= 0.42;
        if (!otherDin && beatsXLl) {
          this.lockedStatic = gEstFin;
          return this.registerEmission(
            'Z',
            Math.max(cDin, 0.85),
            'DIN',
            domain,
            nowSeconds,
          );
        }
      }
      if (
        isHookJ(seq63, traj3) &&
        (gDin === 'J' ||
          cDin < 0.82 ||
          CLASES_NEGATIVAS_DIN.has(gDin) ||
          gDin === 'ENE' ||
          gDin === 'S')
      ) {
        this.suppressPostDin.add('I');
        this.rearmPostDinStreak = 0;
        this.lockedStatic = 'I';
        return this.registerEmission(
          'J',
          Math.max(cDin, 0.85),
          'DIN',
          domain,
          nowSeconds,
        );
      }
    }

    const sampleIdx = [0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 29];
    const estSamples =
      domain === 'ALFABETO' || domain === 'DELETREO'
        ? sampleIdx.map((i) => this.evalStaticRaw(domain, seq63[i]))
        : [];
    const estPtsChk = estSamples.filter((_, k) => k % 2 === 0).map((s) => s[0]);

    // 3. Filtros anti-falsos e intrapostura en Alfabeto
    const y9Med = median(seq63.map((f) => f[28]));
    if (gDin === 'Z' && !isZigzagZ(seq63, traj3)) {
      const midY = seq63.reduce((s, f) => s + f[37], 0) / seq63.length;
      if (
        dispW < 0.4 ||
        cDin < 0.78 ||
        ((gEstFin === 'P' || gEstFin === 'Q') && cEstFin >= 0.5) ||
        estPtsChk.filter((g) => g === 'Q').length >= 2 ||
        y9Med > 0.05 ||
        midY > 0.28
      ) {
        this.seedStaticTail(domain, gEstFin);
        return null;
      }
    } else if (gDin === 'J' && !isHookJ(seq63, traj3)) {
      const noJTrace =
        (rangeY < 0.35 && dispW < 0.48 && rotRngG < 0.75) || cDin < 0.85;
      if (
        noJTrace &&
        (gEstFin === 'I' || gEstFin === 'Y' || gEstFin === 'B') &&
        cEstFin >= 0.7
      ) {
        this.seedStaticTail(domain, gEstFin);
        return null;
      }
    } else if (
      (domain === 'ALFABETO' || domain === 'DELETREO') &&
      gDin in CLASES_ALFABETO_BASE_DIN
    ) {
      if (
        !this.validateAlphabetIntraposture(
          gDin,
          seq63,
          traj3,
          estSamples,
          gEstFin,
          cEstFin,
        )
      ) {
        this.seedStaticTail(domain, gEstFin);
        return null;
      }
      if (gDin === 'ENE') {
        const cntQ = estPtsChk.filter((g) => g === 'Q').length;
        const cntN = estPtsChk.filter((g) => g === 'N').length;
        if (cntQ >= 1 && cntN < 3) {
          this.seedStaticTail(domain, gEstFin);
          return null;
        }
        if (gEstFin === 'Q' && cEstFin >= 0.55) {
          this.seedStaticTail(domain, gEstFin);
          return null;
        }
        if (
          ['Q', 'B', 'P', 'M', 'G', 'K', 'H'].includes(gEstFin) &&
          cEstFin >= 0.8 &&
          cntN === 0
        ) {
          this.seedStaticTail(domain, gEstFin);
          return null;
        }
      }
    }

    // 4. Refuerzo geométrico LSN (Ñ, LL, RR, CH)
    if (domain === 'ALFABETO' || domain === 'DELETREO') {
      const cntN = estPtsChk.filter((g) => g === 'N').length;
      const cntL = estPtsChk.filter((g) => g === 'L').length;
      const cntR = estPtsChk.filter((g) => g === 'R').length;
      const cntH = estPtsChk.filter((g) => g === 'H').length;
      const otherStrong =
        !['ENE', 'LL', 'RR', 'CH'].includes(gDin) &&
        !CLASES_NEGATIVAS_DIN.has(gDin) &&
        cDin >= 0.85;
      if (!otherStrong) {
        let candRef: string | null = null;
        if (cntN >= 3 && (gDin === 'ENE' || cDin < 0.75)) candRef = 'ENE';
        else if (cntL >= 4 && (gDin === 'LL' || rangeX >= 0.75)) candRef = 'LL';
        else if (cntR >= 4 && (gDin === 'RR' || rangeX >= 0.75)) candRef = 'RR';
        else if (cntH >= 3 && (gDin === 'CH' || cDin >= 0.45)) candRef = 'CH';
        if (
          candRef &&
          this.validateAlphabetIntraposture(
            candRef,
            seq63,
            traj3,
            estSamples,
            gEstFin,
            cEstFin,
          )
        ) {
          this.lockedStatic = gEstFin;
          return this.registerEmission(
            candRef,
            Math.max(cDin, 0.85),
            'DIN',
            domain,
            nowSeconds,
          );
        }
      }
    }

    // 5. Desplazamiento lateral en NUMEROS_COMPUESTOS (desactivado en DELETREO)
    if (
      isCompoundDom &&
      dxTotal >= 0.45 &&
      meanStd63(seq63) < 0.085 &&
      cEstFin >= 0.8 &&
      ['0', '1', '2', '3', '4', '5'].includes(gEstFin)
    ) {
      const strongDin =
        !CLASES_NEGATIVAS_DIN.has(gDin) &&
        cDin >= 0.78 &&
        !(gIni !== null && gIni === gEstFin);
      if (!strongDin) {
        this.lockedStatic = gEstFin;
        return this.registerEmission(
          gEstFin,
          cEstFin,
          'SHIFT_EST',
          domain,
          nowSeconds,
        );
      }
    }

    // 6. Clasificación dinámica normal
    if (!CLASES_NEGATIVAS_DIN.has(gDin) && cDin >= LSN_CONSTANTS.UMBRAL_CONFIANZA_DIN) {
      if (gDin === 'J') {
        this.suppressPostDin.add('I');
        this.rearmPostDinStreak = 0;
        this.lockedStatic = 'I';
      } else {
        this.lockedStatic = gEstFin;
      }
      return this.registerEmission(gDin, cDin, 'DIN', domain, nowSeconds);
    }

    // 7. Emisión estática tras acomodo suave
    if (
      (domain === 'ALFABETO' || domain === 'DELETREO') &&
      cEstFin >= 0.88 &&
      gEstFin !== this.lockedStatic &&
      !this.suppressPostDin.has(gEstFin)
    ) {
      const L = LSN_CONSTANTS.SEQ_LEN;
      const tailEst = [L - 1, L - 3, L - 5, L - 7, L - 9].map((i) =>
        this.evalStaticRaw(domain, seq63[i]),
      );
      if (tailEst.filter(([ug, uc]) => ug === gEstFin && uc >= 0.84).length >= 4) {
        this.lockedStatic = gEstFin;
        return this.registerEmission(gEstFin, cEstFin, 'EST', domain, nowSeconds);
      }
    }

    this.seedStaticTail(domain, gEstFin);
    return null;
  }
}

/**
 * Conecta `LsnRecognizer` a runners `TfliteInferenceRunner` reales usando los
 * extractores exactos `extractStaticFeatures100` y `extractDynamicFeatures112`.
 */
export function createLsnRecognizerFromRunners(options: {
  staticAlphabetRunner?: TfliteInferenceRunner;
  staticNumbersRunner?: TfliteInferenceRunner;
  dynamicRunner?: TfliteInferenceRunner;
  /** Callback opcional de latencia por inferencia (métricas p50/p95). */
  onInference?: (kind: ModelKind, latencyMs: number) => void;
}): LsnRecognizer {
  const getStaticRunner = (domain: LsnDomain) =>
    domain === 'NUMEROS' || domain === 'NUMEROS_COMPUESTOS'
      ? options.staticNumbersRunner
      : options.staticAlphabetRunner;

  return new LsnRecognizer({
    predictStaticProbs: (domain, vec63) => {
      const runner = getStaticRunner(domain);
      if (!runner || !runner.isReady) return [[], new Float32Array(0)];
      const input = extractStaticFeatures100(vec63);
      if (!isValidInputTensor(runner.kind, input)) {
        return [[], new Float32Array(0)];
      }
      const res = runner.run(input);
      if (!res) return [[], new Float32Array(0)];
      options.onInference?.(runner.kind, res.latencyMs);
      return [
        runner.labels,
        maskProbabilitiesForDomain(runner.labels, res.probabilities, domain),
      ];
    },
    predictStatic: (domain, vec63) => {
      const runner = getStaticRunner(domain);
      if (!runner || !runner.isReady) return ['', 0];
      const input = extractStaticFeatures100(vec63);
      if (!isValidInputTensor(runner.kind, input)) return ['', 0];
      const res = runner.run(input);
      if (!res) return ['', 0];
      options.onInference?.(runner.kind, res.latencyMs);
      const masked = maskProbabilitiesForDomain(
        runner.labels,
        res.probabilities,
        domain,
      );
      const [g, c] = argMaxAndMargin(runner.labels, masked);
      return [g, c];
    },
    predictDynamic: (domain, seq66) => {
      const runner = options.dynamicRunner;
      if (!runner || !runner.isReady) return ['_ESTATICA', 0];
      const input = extractDynamicFeatures112(seq66);
      if (!isValidInputTensor('dynamic', input)) return ['_ESTATICA', 0];
      const res = runner.run(input);
      if (!res) return ['_ESTATICA', 0];
      options.onInference?.('dynamic', res.latencyMs);
      const masked = maskProbabilitiesForDomain(
        runner.labels,
        res.probabilities,
        domain,
      );
      const [g, c] = argMaxAndMargin(runner.labels, masked);
      return [g || '_ESTATICA', c];
    },
  });
}

/**
 * Canal desacoplado ligero para pruebas de un solo runner `.tflite` (sin la
 * máquina de estados multi-modelo completa `LsnRecognizer`).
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

    if (kind === 'static_alphabet' || kind === 'static_numbers') {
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
      if (!features || !isValidInputTensor(kind, features)) {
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

    if (kind === 'courtesy_body') {
      return {
        status: 'model_unavailable',
        kind,
        snapshot: null,
        bufferedFrames: 0,
        latencyMs: 0,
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

    if (
      !activeHand &&
      this.windowBuffer.every((item) => item.landmarks === null)
    ) {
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
