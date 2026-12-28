import { AI_FEATURE_CONTRACT } from './contract';

export type Handedness = 'Right' | 'Left';

export interface Landmark3D {
  x: number;
  y: number;
  z: number;
}

export interface DetectedHand {
  landmarks: readonly Landmark3D[];
  handedness: Handedness;
}

export interface NormalizedHandFrame {
  coordsNorm: number[];
  rawLandmarks: Landmark3D[];
  scale: number;
  palmNormal: [number, number, number];
  palmAxis: [number, number, number];
  handedness: Handedness;
}

export interface DynamicSequenceFrame {
  landmarks: readonly Landmark3D[] | null;
  handedness: Handedness;
}

export const LANDMARK_COUNT = 21;

const SCALE_EPSILON = AI_FEATURE_CONTRACT.epsilon;
const FEATURE_EPSILON = AI_FEATURE_CONTRACT.feature_epsilon;
const MCP_INDICES = AI_FEATURE_CONTRACT.mcp_indices;
const STATIC_DIM = AI_FEATURE_CONTRACT.static_input_dim;
const DYNAMIC_FRAMES = AI_FEATURE_CONTRACT.dynamic_window_frames;
const DYNAMIC_DIM = AI_FEATURE_CONTRACT.dynamic_input_dim;

/**
 * Tripletes `(a, b, c)` para coseno de flexión articular en `b`:
 * `cos(b - a, c - b)`. 1.0 = extendido recto, < 0 = doblado hacia atrás.
 * Réplica exacta de `FLEX_TRIPLETS` en `features_lsn.py`.
 */
const FLEX_TRIPLETS: readonly (readonly [number, number, number])[] = [
  // Pulgar
  [0, 1, 2],
  [1, 2, 3],
  [2, 3, 4],
  // Índice
  [0, 5, 6],
  [5, 6, 7],
  [6, 7, 8],
  // Medio
  [0, 9, 10],
  [9, 10, 11],
  [10, 11, 12],
  // Anular
  [0, 13, 14],
  [13, 14, 15],
  [14, 15, 16],
  // Meñique
  [0, 17, 18],
  [17, 18, 19],
  [18, 19, 20],
];

/** Puntas clave en `features_lsn.py` para desplazamiento acumulado y rapidez. */
const KEY_TIPS_DIN: readonly number[] = [4, 8, 12, 20];

const IDLE_ENERGY_RATIO = 0.08;
const IDLE_MARGIN_FRAMES = 3;
const MAX_INTERPOLATION_GAP = 5;

function clip(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function vecNorm(v: readonly [number, number, number]): number {
  return Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
}

function normalizeVec(
  v: readonly [number, number, number],
  eps: number = FEATURE_EPSILON,
): [number, number, number] {
  const denom = Math.max(vecNorm(v), eps);
  return [v[0] / denom, v[1] / denom, v[2] / denom];
}

function subVec(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): [number, number, number] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dotVec(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function crossVec(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function getPoint(
  coordsNorm: ArrayLike<number>,
  index: number,
): [number, number, number] {
  const offset = index * 3;
  return [coordsNorm[offset], coordsNorm[offset + 1], coordsNorm[offset + 2]];
}

function distance3D(
  coordsNorm: ArrayLike<number>,
  a: number,
  b: number,
): number {
  return vecNorm(subVec(getPoint(coordsNorm, a), getPoint(coordsNorm, b)));
}

/**
 * Coseno seguro entre vectores 3D acotado a `[-1, 1]` con `FEATURE_EPSILON = 1e-6`.
 * Paridad exacta con `_cos_angle` en `features_lsn.py`.
 */
function cosAngle(
  u: readonly [number, number, number],
  v: readonly [number, number, number],
): number {
  const dot = dotVec(u, v);
  const denom = Math.max(vecNorm(u) * vecNorm(v), FEATURE_EPSILON);
  return clip(dot / denom, -1.0, 1.0);
}

function isValidLandmarkList(
  landmarks: readonly Landmark3D[] | null | undefined,
): landmarks is readonly Landmark3D[] {
  if (!landmarks || landmarks.length !== LANDMARK_COUNT) return false;
  for (let i = 0; i < LANDMARK_COUNT; i += 1) {
    const p = landmarks[i];
    if (
      !p ||
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.y) ||
      !Number.isFinite(p.z)
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Selecciona la mano más activa entre múltiples detecciones para señas unimanuales:
 * prioriza la mano más alta en la imagen (menor Y promedio).
 */
export function selectActiveHand(
  hands: readonly DetectedHand[],
): DetectedHand | null {
  const valid = hands.filter((hand) => isValidLandmarkList(hand.landmarks));
  if (valid.length === 0) return null;
  if (valid.length === 1) return valid[0];

  let best = valid[0];
  let bestMeanY = Infinity;
  for (const hand of valid) {
    let sumY = 0;
    for (let i = 0; i < LANDMARK_COUNT; i += 1) {
      sumY += hand.landmarks[i].y;
    }
    const meanY = sumY / LANDMARK_COUNT;
    if (meanY < bestMeanY) {
      bestMeanY = meanY;
      best = hand;
    }
  }
  return best;
}

/**
 * Normaliza los 21 landmarks de un fotograma según `mcp_mean_3d` y canonización
 * opcional `Left -> Right`. Devuelve `null` si el fotograma es inválido o `scale < 1e-4`.
 */
export function normalizeHandFrame(
  landmarks: readonly Landmark3D[],
  handedness: Handedness,
  mirrorLeftToRight: boolean = AI_FEATURE_CONTRACT.canonize_left_to_right,
): NormalizedHandFrame | null {
  if (!isValidLandmarkList(landmarks)) return null;

  const wrist = landmarks[0];
  const mirrorSign = mirrorLeftToRight && handedness === 'Left' ? -1.0 : 1.0;

  const relative: number[] = new Array<number>(LANDMARK_COUNT * 3);
  for (let i = 0; i < LANDMARK_COUNT; i += 1) {
    const p = landmarks[i];
    relative[i * 3] = (p.x - wrist.x) * mirrorSign;
    relative[i * 3 + 1] = p.y - wrist.y;
    relative[i * 3 + 2] = p.z - wrist.z;
  }

  let mcpSum = 0;
  for (const idx of MCP_INDICES) {
    mcpSum += vecNorm(getPoint(relative, idx));
  }
  const scale = mcpSum / MCP_INDICES.length;
  if (!Number.isFinite(scale) || scale < SCALE_EPSILON) {
    return null;
  }

  const coordsNorm: number[] = new Array<number>(LANDMARK_COUNT * 3);
  coordsNorm[0] = 0;
  coordsNorm[1] = 0;
  coordsNorm[2] = 0;
  for (let i = 1; i < LANDMARK_COUNT; i += 1) {
    coordsNorm[i * 3] = relative[i * 3] / scale;
    coordsNorm[i * 3 + 1] = relative[i * 3 + 1] / scale;
    coordsNorm[i * 3 + 2] = relative[i * 3 + 2] / scale;
  }

  const p0 = getPoint(coordsNorm, 0);
  const p5 = getPoint(coordsNorm, 5);
  const p9 = getPoint(coordsNorm, 9);
  const p17 = getPoint(coordsNorm, 17);

  const palmNormal = normalizeVec(crossVec(subVec(p5, p0), subVec(p17, p0)));
  const palmAxis = normalizeVec(subVec(p9, p0));

  return {
    coordsNorm,
    rawLandmarks: landmarks.map((p) => ({ x: p.x, y: p.y, z: p.z })),
    scale,
    palmNormal,
    palmAxis,
    handedness,
  };
}

/**
 * Convierte un vector `63` ya normalizado a `float32[100]`.
 * Réplica exacta 1:1 de `extraer_features_estatica` en `features_lsn.py`:
 * - `[0..62]`  (63) Landmarks 3D normalizados
 * - `[63..77]` (15) Cosenos articulares `cos(b - a, c - b)`
 * - `[78..89]` (12) Distancias y ángulo interdigital clave (`clip [-4, 4]`)
 * - `[90..95]` ( 6) Orientación 3D palmar (`palm_normal` 3 + `palm_axis` 3)
 * - `[96..99]` ( 4) Cruce lateral palmar índice–medio `(s_tip, s_dip, ratio_tip, cross_im)`
 */
export function extractStaticFeatures100(vec63: ArrayLike<number>): Float32Array {
  const out = new Float32Array(STATIC_DIM);
  for (let i = 0; i < 63; i += 1) {
    out[i] = vec63[i];
  }

  // 1. Ángulos articulares de flexión (15): cos(b - a, c - b)
  for (let i = 0; i < FLEX_TRIPLETS.length; i += 1) {
    const [aIdx, bIdx, cIdx] = FLEX_TRIPLETS[i];
    const a = getPoint(out, aIdx);
    const b = getPoint(out, bIdx);
    const c = getPoint(out, cIdx);
    out[63 + i] = cosAngle(subVec(b, a), subVec(c, b));
  }

  // 2. Distancias y ángulo interdigitales (12), acotados a [-4, 4]
  const p0 = getPoint(out, 0);
  const p5 = getPoint(out, 5);
  const p7 = getPoint(out, 7);
  const p8 = getPoint(out, 8);
  const p9 = getPoint(out, 9);
  const p11 = getPoint(out, 11);
  const p12 = getPoint(out, 12);
  const p17 = getPoint(out, 17);

  out[78] = clip(distance3D(out, 8, 12), -4.0, 4.0);
  out[79] = clip(cosAngle(subVec(p8, p5), subVec(p12, p9)), -4.0, 4.0);
  out[80] = clip(distance3D(out, 4, 8), -4.0, 4.0);
  out[81] = clip(distance3D(out, 4, 12), -4.0, 4.0);
  out[82] = clip(distance3D(out, 4, 5), -4.0, 4.0);
  out[83] = clip(distance3D(out, 4, 6), -4.0, 4.0);
  out[84] = clip(distance3D(out, 4, 9), -4.0, 4.0);
  out[85] = clip(distance3D(out, 4, 10), -4.0, 4.0);
  out[86] = clip(distance3D(out, 4, 13), -4.0, 4.0);
  out[87] = clip(distance3D(out, 4, 17), -4.0, 4.0);
  out[88] = clip(distance3D(out, 12, 16), -4.0, 4.0);
  out[89] = clip(distance3D(out, 16, 20), -4.0, 4.0);

  // 3. Orientación 3D de palma y eje de dedos (6): palm_normal + palm_axis
  const palmNormal = normalizeVec(crossVec(subVec(p5, p0), subVec(p17, p0)));
  const palmAxis = normalizeVec(subVec(p9, p0));
  out[90] = palmNormal[0];
  out[91] = palmNormal[1];
  out[92] = palmNormal[2];
  out[93] = palmAxis[0];
  out[94] = palmAxis[1];
  out[95] = palmAxis[2];

  // 4. Cruce lateral palmar índice–medio (4): separa R vs U vs V en 3D
  const v5_17 = subVec(p5, p17);
  const projAx = dotVec(v5_17, palmAxis);
  const latAxis = normalizeVec([
    v5_17[0] - projAx * palmAxis[0],
    v5_17[1] - projAx * palmAxis[1],
    v5_17[2] - projAx * palmAxis[2],
  ]);

  const sTip = clip(dotVec(subVec(p8, p12), latAxis), -1.5, 1.5);
  const sDip = clip(dotVec(subVec(p7, p11), latAxis), -1.5, 1.5);
  const sMcp = Math.max(dotVec(subVec(p5, p9), latAxis), 0.18);
  const ratioTip = clip(sTip / sMcp, -1.5, 1.5);

  const vi = subVec(p8, p5);
  const vm = subVec(p12, p9);
  const niNm = Math.max(vecNorm(vi) * vecNorm(vm), FEATURE_EPSILON);
  const crossIm = clip(dotVec(crossVec(vi, vm), palmNormal) / niNm, -1.0, 1.0);

  out[96] = sTip;
  out[97] = sDip;
  out[98] = ratioTip;
  out[99] = crossIm;

  return out;
}

/**
 * Devuelve los 15 cosenos de flexión de un frame normalizado `(63,)` para los
 * verificadores geométricos deterministas del motor LSN.
 */
export function computeFlexionCosines(vec63: ArrayLike<number>): Float32Array {
  return extractStaticFeatures100(vec63).slice(63, 78);
}

/**
 * Convierte una secuencia `(T, 66)` (63 landmarks normalizados + 3 trayectoria
 * de muñeca `(dx_w, dy_w, dz_w)`) a `float32[T * 112]`.
 * Réplica exacta 1:1 de `extraer_features_dinamica` en `features_lsn.py`:
 * - `[0..62]`   (63) Landmarks 3D normalizados
 * - `[63..65]`  ( 3) Trayectoria relativa de muñeca en `[-3, 3]`
 * - `[66..68]`  ( 3) Velocidad frame-a-frame de muñeca en `[-1.5, 1.5]`
 * - `[69..80]`  (12) Desplazamiento acumulado de puntas `{4, 8, 12, 20}`
 * - `[81..95]`  (15) Cosenos articulares de flexión
 * - `[96..101]` ( 6) Distancias clave `d(8,12), d(4,8), d(4,12), d(4,5), d(4,9), d(12,16)`
 * - `[102..107]`( 6) Orientación 3D de palma (`palm_normal` 3 + `palm_axis` 3)
 * - `[108..111]`( 4) Rapidez frame-a-frame de puntas `{4, 8, 12, 20}` en `[0, 1.5]`
 */
export function extractDynamicFeatures112(
  seq66: readonly ArrayLike<number>[],
): Float32Array {
  const tCount = seq66.length;
  const out = new Float32Array(tCount * DYNAMIC_DIM);
  if (tCount === 0) return out;

  const tips0: [number, number, number][] = [];
  let prevTraj: [number, number, number] = [0, 0, 0];
  let prevTips: [number, number, number][] = [];

  for (let t = 0; t < tCount; t += 1) {
    const row = seq66[t];
    const base = t * DYNAMIC_DIM;

    const est = extractStaticFeatures100(row);

    // [0..62] raw63
    for (let i = 0; i < 63; i += 1) {
      out[base + i] = est[i];
    }

    // [63..65] traj3
    const traj: [number, number, number] = [
      Math.fround(clip(row[63], -3.0, 3.0)),
      Math.fround(clip(row[64], -3.0, 3.0)),
      Math.fround(clip(row[65], -3.0, 3.0)),
    ];
    out[base + 63] = traj[0];
    out[base + 64] = traj[1];
    out[base + 65] = traj[2];

    // [66..68] vel_w
    if (t === 0) {
      out[base + 66] = 0;
      out[base + 67] = 0;
      out[base + 68] = 0;
    } else {
      out[base + 66] = clip(traj[0] - prevTraj[0], -1.5, 1.5);
      out[base + 67] = clip(traj[1] - prevTraj[1], -1.5, 1.5);
      out[base + 68] = clip(traj[2] - prevTraj[2], -1.5, 1.5);
    }

    // [69..80] tips_disp y [108..111] tips_spd para {4, 8, 12, 20}
    const currTips: [number, number, number][] = [];
    for (let k = 0; k < KEY_TIPS_DIN.length; k += 1) {
      const tipIdx = KEY_TIPS_DIN[k];
      const pt = getPoint(est, tipIdx);
      const worldTip: [number, number, number] = [
        pt[0] + traj[0],
        pt[1] + traj[1],
        pt[2] + traj[2],
      ];
      currTips.push(worldTip);
      if (t === 0) {
        tips0.push(worldTip);
      }

      const refTip = tips0[k];
      const dispOffset = base + 69 + k * 3;
      out[dispOffset] = clip(worldTip[0] - refTip[0], -3.0, 3.0);
      out[dispOffset + 1] = clip(worldTip[1] - refTip[1], -3.0, 3.0);
      out[dispOffset + 2] = clip(worldTip[2] - refTip[2], -3.0, 3.0);

      if (t === 0) {
        out[base + 108 + k] = 0;
      } else {
        const dt = subVec(worldTip, prevTips[k]);
        out[base + 108 + k] = clip(vecNorm(dt), 0.0, 1.5);
      }
    }

    // [81..95] flex15
    for (let i = 0; i < 15; i += 1) {
      out[base + 81 + i] = est[63 + i];
    }

    // [96..101] inter6: d(8,12), d(4,8), d(4,12), d(4,5), d(4,9), d(12,16)
    out[base + 96] = est[78];
    out[base + 97] = est[80];
    out[base + 98] = est[81];
    out[base + 99] = est[82];
    out[base + 100] = est[84];
    out[base + 101] = est[88];

    // [102..107] orient6: palm_normal (3) + palm_axis (3)
    for (let i = 0; i < 6; i += 1) {
      out[base + 102 + i] = est[90 + i];
    }

    prevTraj = traj;
    prevTips = currTips;
  }

  return out;
}

/**
 * Construye el vector estático `float32[100]` desde landmarks crudos de MediaPipe.
 */
export function buildStaticFeatureVector(
  landmarks: readonly Landmark3D[],
  handedness: Handedness,
): Float32Array | null {
  const frame = normalizeHandFrame(landmarks, handedness);
  if (!frame) return null;
  return extractStaticFeatures100(frame.coordsNorm);
}

function interpolateMissingFrames(
  frames: readonly (readonly Landmark3D[] | null)[],
): (Landmark3D[] | null)[] {
  const result: (Landmark3D[] | null)[] = frames.map((frame) =>
    isValidLandmarkList(frame)
      ? frame.map((p) => ({ x: p.x, y: p.y, z: p.z }))
      : null,
  );

  let i = 0;
  while (i < result.length) {
    if (result[i] !== null) {
      i += 1;
      continue;
    }
    const start = i;
    while (i < result.length && result[i] === null) {
      i += 1;
    }
    const gapLength = i - start;
    const prevIdx = start - 1;
    const nextIdx = i;
    if (
      gapLength <= MAX_INTERPOLATION_GAP &&
      prevIdx >= 0 &&
      nextIdx < result.length &&
      result[prevIdx] &&
      result[nextIdx]
    ) {
      const prev = result[prevIdx]!;
      const next = result[nextIdx]!;
      for (let g = 0; g < gapLength; g += 1) {
        const alpha = (g + 1) / (gapLength + 1);
        result[start + g] = prev.map((p, idx) => ({
          x: p.x + (next[idx].x - p.x) * alpha,
          y: p.y + (next[idx].y - p.y) * alpha,
          z: p.z + (next[idx].z - p.z) * alpha,
        }));
      }
    }
  }
  return result;
}

function computeMedian(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function trimIdleFrames(
  frames: readonly NormalizedHandFrame[],
): NormalizedHandFrame[] {
  if (frames.length <= 2) return [...frames];

  const energies: number[] = new Array<number>(frames.length).fill(0);
  let maxEnergy = 0;
  for (let t = 1; t < frames.length; t += 1) {
    const prevWrist = frames[t - 1].rawLandmarks[0];
    const currWrist = frames[t].rawLandmarks[0];
    const e = vecNorm([
      currWrist.x - prevWrist.x,
      currWrist.y - prevWrist.y,
      currWrist.z - prevWrist.z,
    ]);
    energies[t] = e;
    if (e > maxEnergy) maxEnergy = e;
  }

  if (maxEnergy < SCALE_EPSILON) return [...frames];

  const threshold = IDLE_ENERGY_RATIO * maxEnergy;
  let firstActive = -1;
  let lastActive = -1;
  for (let t = 0; t < energies.length; t += 1) {
    if (energies[t] >= threshold) {
      if (firstActive === -1) firstActive = t;
      lastActive = t;
    }
  }

  if (firstActive === -1) return [...frames];
  const start = Math.max(0, firstActive - IDLE_MARGIN_FRAMES);
  const end = Math.min(frames.length - 1, lastActive + IDLE_MARGIN_FRAMES);
  return frames.slice(start, end + 1);
}

function resampleIndices(length: number, targetLength: number): number[] {
  if (length <= 1) return new Array<number>(targetLength).fill(0);
  const indices: number[] = new Array<number>(targetLength);
  for (let t = 0; t < targetLength; t += 1) {
    indices[t] = (t / (targetLength - 1)) * (length - 1);
  }
  return indices;
}

function interpolateNormalizedFrame(
  a: NormalizedHandFrame,
  b: NormalizedHandFrame,
  alpha: number,
): NormalizedHandFrame {
  const coordsNorm = a.coordsNorm.map(
    (val, i) => val + (b.coordsNorm[i] - val) * alpha,
  );
  const rawLandmarks = a.rawLandmarks.map((p, i) => ({
    x: p.x + (b.rawLandmarks[i].x - p.x) * alpha,
    y: p.y + (b.rawLandmarks[i].y - p.y) * alpha,
    z: p.z + (b.rawLandmarks[i].z - p.z) * alpha,
  }));
  const p0 = getPoint(coordsNorm, 0);
  const p5 = getPoint(coordsNorm, 5);
  const p9 = getPoint(coordsNorm, 9);
  const p17 = getPoint(coordsNorm, 17);
  return {
    coordsNorm,
    rawLandmarks,
    scale: a.scale + (b.scale - a.scale) * alpha,
    palmNormal: normalizeVec(crossVec(subVec(p5, p0), subVec(p17, p0))),
    palmAxis: normalizeVec(subVec(p9, p0)),
    handedness: a.handedness,
  };
}

/**
 * Construye el tensor dinámico aplanado `float32[30 * 112]` desde una secuencia
 * de fotogramas crudos de MediaPipe, garantizando paridad exacta con `features_lsn.py`.
 */
export function buildDynamicFeatureTensor(
  sequence: readonly DynamicSequenceFrame[],
): Float32Array | null {
  if (sequence.length === 0) return null;

  let leftVotes = 0;
  let rightVotes = 0;
  for (const item of sequence) {
    if (!isValidLandmarkList(item.landmarks)) continue;
    if (item.handedness === 'Left') leftVotes += 1;
    else rightVotes += 1;
  }
  const majorityHandedness: Handedness =
    leftVotes > rightVotes ? 'Left' : 'Right';
  const mirrorClip =
    AI_FEATURE_CONTRACT.canonize_left_to_right && majorityHandedness === 'Left';

  const interpolatedRaw = interpolateMissingFrames(
    sequence.map((s) => s.landmarks),
  );
  const normalizedFrames: NormalizedHandFrame[] = [];
  for (const raw of interpolatedRaw) {
    if (!raw) continue;
    const frame = normalizeHandFrame(raw, majorityHandedness, mirrorClip);
    if (frame) normalizedFrames.push(frame);
  }

  if (normalizedFrames.length === 0) return null;

  const active = trimIdleFrames(normalizedFrames);
  const samplePositions = resampleIndices(active.length, DYNAMIC_FRAMES);
  const resampled: NormalizedHandFrame[] = samplePositions.map((pos) => {
    const low = Math.floor(pos);
    const high = Math.min(active.length - 1, Math.ceil(pos));
    const alpha = pos - low;
    if (low === high || alpha === 0) return active[low];
    return interpolateNormalizedFrame(active[low], active[high], alpha);
  });

  const medianScale = computeMedian(active.map((f) => f.scale));
  if (medianScale < SCALE_EPSILON) return null;

  const wrist0 = resampled[0].rawLandmarks[0];
  const mirrorSign = mirrorClip ? -1.0 : 1.0;

  const seq66: Float32Array[] = resampled.map((frame, t) => {
    const row = new Float32Array(66);
    for (let i = 0; i < 63; i += 1) {
      row[i] = frame.coordsNorm[i];
    }
    if (t > 0) {
      const wrist = frame.rawLandmarks[0];
      row[63] = clip(
        ((wrist.x - wrist0.x) * mirrorSign) / medianScale,
        -3.0,
        3.0,
      );
      row[64] = clip((wrist.y - wrist0.y) / medianScale, -3.0, 3.0);
      row[65] = clip((wrist.z - wrist0.z) / medianScale, -3.0, 3.0);
    }
    return row;
  });

  return extractDynamicFeatures112(seq66);
}
