import type { DetectedHand, Landmark3D } from './normalizer';

/**
 * Preprocesamiento del flujo de manos entre MediaPipe nativo (Android) y el
 * motor `LsnRecognizer`, para que el teléfono produzca la MISMA geometría que
 * el corpus de entrenamiento y la prueba en laptop:
 *
 * 1. `canonicalizeHands`: corrige la anisotropía del encuadre. MediaPipe
 *    normaliza `x` por el ancho y `y` por el alto del frame. La webcam de
 *    laptop (`cv2.VideoCapture(0)`) trabaja en 4:3 (`640×480`) y el corpus
 *    mezcla 1:1 (`600×600`, `720×720`) y 16:9 (`1920×1080`, `1280×720`).
 *    Usar `4:3` como punto medio evita sobre-comprimir `x` en el teléfono
 *    vertical (`360×480`) y preserva la apertura de dedos (`U/V/W/M/N/4/5`).
 * 2. `HandStreamResampler`: los umbrales del motor se expresan en FRAMES
 *    (ventana de 30 frames, 7 frames de sostén, desplazamiento por frame) y el
 *    corpus es de 30 fps. En el teléfono la cadencia real varía (10–30 fps por
 *    compuerta anti-cola y throttling térmico). El remuestreo a 30 Hz fijo
 *    restituye la semántica temporal de entrenamiento.
 */

/** Relación de aspecto canónica: 4:3 (webcam laptop y centro entre corpus 1:1 y 16:9). */
export const CANONICAL_ASPECT = 4 / 3;

/**
 * Reescala `x` (alrededor de 0.5) y `z` como si el frame tuviera el aspecto
 * canónico. `y` no cambia. Si faltan dimensiones válidas devuelve la entrada.
 */
export function canonicalizeHands(
  hands: readonly DetectedHand[],
  frameWidth: number | undefined,
  frameHeight: number | undefined,
  canonicalAspect: number = CANONICAL_ASPECT,
): DetectedHand[] {
  if (
    !Number.isFinite(frameWidth) ||
    !Number.isFinite(frameHeight) ||
    (frameWidth as number) <= 0 ||
    (frameHeight as number) <= 0
  ) {
    return hands as DetectedHand[];
  }
  const k = (frameWidth as number) / (frameHeight as number) / canonicalAspect;
  if (Math.abs(k - 1) < 1e-6) return hands as DetectedHand[];
  return hands.map((hand) => ({
    handedness: hand.handedness,
    landmarks: hand.landmarks.map((lm) => ({
      x: 0.5 + (lm.x - 0.5) * k,
      y: lm.y,
      z: lm.z * k,
    })),
  }));
}

export interface TimedHands {
  hands: DetectedHand[];
  tsS: number;
}

function lerpLandmarks(
  a: readonly Landmark3D[],
  b: readonly Landmark3D[],
  t: number,
): Landmark3D[] {
  const n = Math.min(a.length, b.length);
  const out: Landmark3D[] = new Array(n);
  for (let i = 0; i < n; i += 1) {
    out[i] = {
      x: a[i].x + (b[i].x - a[i].x) * t,
      y: a[i].y + (b[i].y - a[i].y) * t,
      z: a[i].z + (b[i].z - a[i].z) * t,
    };
  }
  return out;
}

function wristDist(a: DetectedHand, b: DetectedHand): number {
  const wa = a.landmarks[0];
  const wb = b.landmarks[0];
  if (!wa || !wb) return Infinity;
  return Math.hypot(wa.x - wb.x, wa.y - wb.y);
}

/** Empareja manos entre frames por cercanía de muñeca (1 o 2 manos). */
function pairHands(
  prev: readonly DetectedHand[],
  cur: readonly DetectedHand[],
): Array<[DetectedHand, DetectedHand]> {
  if (cur.length === 1) return [[prev[0], cur[0]]];
  const straight = wristDist(prev[0], cur[0]) + wristDist(prev[1], cur[1]);
  const swapped = wristDist(prev[0], cur[1]) + wristDist(prev[1], cur[0]);
  return swapped < straight
    ? [
        [prev[0], cur[1]],
        [prev[1], cur[0]],
      ]
    : [
        [prev[0], cur[0]],
        [prev[1], cur[1]],
      ];
}

/**
 * Remuestrea detecciones irregulares a una rejilla fija (por defecto 30 Hz)
 * con interpolación lineal entre detecciones consecutivas.
 * - Cadencia menor que 30 Hz → interpola (latencia añadida ≤ 1 intervalo).
 * - Cadencia mayor que 30 Hz → decima (reduce CPU en JS).
 * - Huecos > `maxGapS`, cambios en el número de manos o frames vacíos pasan
 *   sin interpolar para no inventar movimiento.
 */
export class HandStreamResampler {
  private prev: TimedHands | null = null;
  private nextTick = 0;
  private readonly dt: number;

  constructor(
    targetHz = 30,
    private readonly maxGapS = 0.45,
    private readonly maxFramesPerPush = 3,
  ) {
    this.dt = 1 / targetHz;
  }

  reset(): void {
    this.prev = null;
    this.nextTick = 0;
  }

  push(hands: DetectedHand[], tsS: number): TimedHands[] {
    const prev = this.prev;
    if (prev && tsS <= prev.tsS) return [];

    const cur: TimedHands = { hands, tsS };
    this.prev = cur;

    const passthrough =
      !prev ||
      tsS - prev.tsS > this.maxGapS ||
      hands.length === 0 ||
      prev.hands.length !== hands.length;
    if (passthrough) {
      this.nextTick = tsS + this.dt;
      return [cur];
    }

    const pairs = pairHands(prev.hands, hands);
    const span = tsS - prev.tsS;
    const rawOut: TimedHands[] = [];
    while (this.nextTick <= tsS + 1e-9) {
      const alpha = Math.min(1, Math.max(0, (this.nextTick - prev.tsS) / span));
      rawOut.push({
        hands: pairs.map(([p, c]) => ({
          handedness: c.handedness,
          landmarks: lerpLandmarks(p.landmarks, c.landmarks, alpha),
        })),
        tsS: this.nextTick,
      });
      this.nextTick += this.dt;
    }

    if (rawOut.length <= this.maxFramesPerPush) {
      return rawOut;
    }

    // Evita ráfagas de >3 inferencias TFLite síncronas por turno en gama baja
    // conservando muestras equiespaciadas hasta el frame más reciente.
    const cap = Math.max(1, this.maxFramesPerPush);
    if (cap === 1) return [rawOut[rawOut.length - 1]];
    const sampled: TimedHands[] = [];
    for (let i = 0; i < cap; i += 1) {
      const idx = Math.round((i * (rawOut.length - 1)) / (cap - 1));
      sampled.push(rawOut[idx]);
    }
    return sampled;
  }
}
