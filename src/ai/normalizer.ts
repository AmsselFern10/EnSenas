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
  v: [number, number, number];
  uPalm: [number, number, number];
  n: [number, number, number];
  handedness: Handedness;
}

export interface DynamicSequenceFrame {
  landmarks: readonly Landmark3D[] | null;
  handedness: Handedness;
}

export const LANDMARK_COUNT = 21;

const EPSILON = AI_FEATURE_CONTRACT.epsilon;
const MCP_INDICES = AI_FEATURE_CONTRACT.mcp_indices;
const STATIC_DIM = AI_FEATURE_CONTRACT.static_input_dim;
const DYNAMIC_FRAMES = AI_FEATURE_CONTRACT.dynamic_window_frames;
const DYNAMIC_DIM = AI_FEATURE_CONTRACT.dynamic_input_dim;

const FINGER_TRIPLETS: readonly (readonly [number, number, number])[] = [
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

const KEY_DISTANCE_PAIRS: readonly (readonly [number, number])[] = [
  // [78..81] pulgar a yemas
  [4, 8],
  [4, 12],
  [4, 16],
  [4, 20],
  // [82..88] pulgar a nudillos/falanges
  [4, 5],
  [4, 6],
  [4, 9],
  [4, 10],
  [4, 13],
  [4, 14],
  [4, 17],
  // [89..92] separación entre yemas
  [8, 12],
  [12, 16],
  [16, 20],
  [8, 20],
];

const IDLE_ENERGY_RATIO = 0.08;
const IDLE_MARGIN_FRAMES = 3;
const MAX_INTERPOLATION_GAP = 5;

function vecNorm(v: readonly [number, number, number]): number {
  return Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
}

function normalizeVec(v: readonly [number, number, number]): [number, number, number] {
  const len = vecNorm(v);
  if (len < EPSILON) return [0, 0, 0];
  return [v[0] / len, v[1] / len, v[2] / len];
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

function getPoint(coordsNorm: readonly number[], index: number): [number, number, number] {
  const offset = index * 3;
  return [coordsNorm[offset], coordsNorm[offset + 1], coordsNorm[offset + 2]];
}

function distance3D(coordsNorm: readonly number[], a: number, b: number): number {
  return vecNorm(subVec(getPoint(coordsNorm, a), getPoint(coordsNorm, b)));
}

function isValidLandmarkList(landmarks: readonly Landmark3D[] | null | undefined): landmarks is readonly Landmark3D[] {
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
export function selectActiveHand(hands: readonly DetectedHand[]): DetectedHand | null {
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
 * opcional `Left -> Right`. Devuelve `null` si el fotograma es inválido o `s < epsilon`.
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
  if (!Number.isFinite(scale) || scale < EPSILON) {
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

  const p5 = getPoint(coordsNorm, 5);
  const p9 = getPoint(coordsNorm, 9);
  const p17 = getPoint(coordsNorm, 17);

  const v = normalizeVec(p9);
  const uPalm = normalizeVec(subVec(p17, p5));
  const n = normalizeVec(crossVec(p5, p17));

  return {
    coordsNorm,
    rawLandmarks: landmarks.map((p) => ({ x: p.x, y: p.y, z: p.z })),
    scale,
    v,
    uPalm,
    n,
    handedness,
  };
}

function computeFingerAngleCosines(coordsNorm: readonly number[]): number[] {
  const out: number[] = new Array<number>(FINGER_TRIPLETS.length);
  for (let i = 0; i < FINGER_TRIPLETS.length; i += 1) {
    const [aIdx, bIdx, cIdx] = FINGER_TRIPLETS[i];
    const b = getPoint(coordsNorm, bIdx);
    const vecA = subVec(getPoint(coordsNorm, aIdx), b);
    const vecB = subVec(getPoint(coordsNorm, cIdx), b);
    const denom = vecNorm(vecA) * vecNorm(vecB) + EPSILON;
    out[i] = dotVec(vecA, vecB) / denom;
  }
  return out;
}

/**
 * Construye el vector estático exacto `float32[104]` según el contrato v1.0.0:
 * - `[0..62]`: coords_norm (63)
 * - `[63..77]`: cos_angulos_dedos (15)
 * - `[78..92]`: distancias_clave (15)
 * - `[93..98]`: orientacion_palma [vx, vy, vz, nx, ny, nz] (6)
 * - `[99..103]`: rasgos_finos (5)
 */
export function buildStaticFeatureVector(
  landmarks: readonly Landmark3D[],
  handedness: Handedness,
): Float32Array | null {
  const frame = normalizeHandFrame(landmarks, handedness);
  if (!frame) return null;

  const { coordsNorm, v, uPalm, n } = frame;
  const out = new Float32Array(STATIC_DIM);
  let cursor = 0;

  for (let i = 0; i < 63; i += 1) {
    out[cursor] = coordsNorm[i];
    cursor += 1;
  }

  const angles = computeFingerAngleCosines(coordsNorm);
  for (let i = 0; i < angles.length; i += 1) {
    out[cursor] = angles[i];
    cursor += 1;
  }

  for (let i = 0; i < KEY_DISTANCE_PAIRS.length; i += 1) {
    const [a, b] = KEY_DISTANCE_PAIRS[i];
    out[cursor] = distance3D(coordsNorm, a, b);
    cursor += 1;
  }

  out[cursor++] = v[0];
  out[cursor++] = v[1];
  out[cursor++] = v[2];
  out[cursor++] = n[0];
  out[cursor++] = n[1];
  out[cursor++] = n[2];

  const p4 = getPoint(coordsNorm, 4);
  const p5 = getPoint(coordsNorm, 5);
  const p6 = getPoint(coordsNorm, 6);
  const p8 = getPoint(coordsNorm, 8);
  const p12 = getPoint(coordsNorm, 12);

  // [99] cruce lateral R vs U
  out[cursor++] = dotVec(subVec(p12, p8), uPalm);
  // [100] profundidad relativa R vs U
  out[cursor++] = p12[2] - p8[2];
  // [101] posición lateral del pulgar A/E/T/M/N
  out[cursor++] = dotVec(subVec(p4, p5), uPalm);
  // [102] profundidad relativa del pulgar
  out[cursor++] = p4[2] - p6[2];
  // [103] razón de apertura C vs O
  out[cursor++] = distance3D(coordsNorm, 4, 8) / (distance3D(coordsNorm, 5, 8) + EPSILON);

  return out;
}

function interpolateMissingFrames(
  frames: readonly (readonly Landmark3D[] | null)[],
): (Landmark3D[] | null)[] {
  const result: (Landmark3D[] | null)[] = frames.map((frame) =>
    isValidLandmarkList(frame) ? frame.map((p) => ({ x: p.x, y: p.y, z: p.z })) : null,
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

function trimIdleFrames(frames: readonly NormalizedHandFrame[]): NormalizedHandFrame[] {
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

  if (maxEnergy < EPSILON) return [...frames];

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
  const coordsNorm = a.coordsNorm.map((val, i) => val + (b.coordsNorm[i] - val) * alpha);
  const rawLandmarks = a.rawLandmarks.map((p, i) => ({
    x: p.x + (b.rawLandmarks[i].x - p.x) * alpha,
    y: p.y + (b.rawLandmarks[i].y - p.y) * alpha,
    z: p.z + (b.rawLandmarks[i].z - p.z) * alpha,
  }));
  return {
    coordsNorm,
    rawLandmarks,
    scale: a.scale + (b.scale - a.scale) * alpha,
    v: normalizeVec([
      a.v[0] + (b.v[0] - a.v[0]) * alpha,
      a.v[1] + (b.v[1] - a.v[1]) * alpha,
      a.v[2] + (b.v[2] - a.v[2]) * alpha,
    ]),
    uPalm: normalizeVec([
      a.uPalm[0] + (b.uPalm[0] - a.uPalm[0]) * alpha,
      a.uPalm[1] + (b.uPalm[1] - a.uPalm[1]) * alpha,
      a.uPalm[2] + (b.uPalm[2] - a.uPalm[2]) * alpha,
    ]),
    n: normalizeVec([
      a.n[0] + (b.n[0] - a.n[0]) * alpha,
      a.n[1] + (b.n[1] - a.n[1]) * alpha,
      a.n[2] + (b.n[2] - a.n[2]) * alpha,
    ]),
    handedness: a.handedness,
  };
}

/**
 * Construye el tensor dinámico aplanado `float32[30 * 93]` según el contrato v1.0.0:
 * - `[0..62]`: coords_norm (63)
 * - `[63..77]`: cos_angulos_dedos (15)
 * - `[78..83]`: orientacion_palma [vx, vy, vz, nx, ny, nz] (6)
 * - `[84..86]`: trayectoria_muneca (3)
 * - `[87..89]`: velocidad_muneca (3)
 * - `[90..92]`: velocidad_yemas [8, 20, 4] (3)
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
  const majorityHandedness: Handedness = leftVotes > rightVotes ? 'Left' : 'Right';
  const mirrorClip =
    AI_FEATURE_CONTRACT.canonize_left_to_right && majorityHandedness === 'Left';

  const interpolatedRaw = interpolateMissingFrames(sequence.map((s) => s.landmarks));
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
  if (medianScale < EPSILON) return null;

  const wrist0 = resampled[0].rawLandmarks[0];
  const mirrorSign = mirrorClip ? -1.0 : 1.0;

  const tensor = new Float32Array(DYNAMIC_FRAMES * DYNAMIC_DIM);
  let prevTrajectory: [number, number, number] = [0, 0, 0];

  for (let t = 0; t < DYNAMIC_FRAMES; t += 1) {
    const frame = resampled[t];
    const base = t * DYNAMIC_DIM;
    let cursor = base;

    for (let i = 0; i < 63; i += 1) {
      tensor[cursor++] = frame.coordsNorm[i];
    }

    const angles = computeFingerAngleCosines(frame.coordsNorm);
    for (let i = 0; i < angles.length; i += 1) {
      tensor[cursor++] = angles[i];
    }

    tensor[cursor++] = frame.v[0];
    tensor[cursor++] = frame.v[1];
    tensor[cursor++] = frame.v[2];
    tensor[cursor++] = frame.n[0];
    tensor[cursor++] = frame.n[1];
    tensor[cursor++] = frame.n[2];

    const wrist = frame.rawLandmarks[0];
    const trajectory: [number, number, number] =
      t === 0
        ? [0, 0, 0]
        : [
            ((wrist.x - wrist0.x) * mirrorSign) / medianScale,
            (wrist.y - wrist0.y) / medianScale,
            (wrist.z - wrist0.z) / medianScale,
          ];

    tensor[cursor++] = trajectory[0];
    tensor[cursor++] = trajectory[1];
    tensor[cursor++] = trajectory[2];

    if (t === 0) {
      tensor[cursor++] = 0;
      tensor[cursor++] = 0;
      tensor[cursor++] = 0;
      tensor[cursor++] = 0;
      tensor[cursor++] = 0;
      tensor[cursor++] = 0;
    } else {
      tensor[cursor++] = trajectory[0] - prevTrajectory[0];
      tensor[cursor++] = trajectory[1] - prevTrajectory[1];
      tensor[cursor++] = trajectory[2] - prevTrajectory[2];

      const prevCoords = resampled[t - 1].coordsNorm;
      tensor[cursor++] = vecNorm(
        subVec(getPoint(frame.coordsNorm, 8), getPoint(prevCoords, 8)),
      );
      tensor[cursor++] = vecNorm(
        subVec(getPoint(frame.coordsNorm, 20), getPoint(prevCoords, 20)),
      );
      tensor[cursor++] = vecNorm(
        subVec(getPoint(frame.coordsNorm, 4), getPoint(prevCoords, 4)),
      );
    }

    prevTrajectory = trajectory;
  }

  return tensor;
}
