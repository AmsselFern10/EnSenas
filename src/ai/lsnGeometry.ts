import {
  type DetectedHand,
  type Handedness,
  LANDMARK_COUNT,
  type Landmark3D,
} from './normalizer';

/**
 * Constantes y verificadores geométricos deterministas portados 1:1 desde
 * `Dataset_LSN/Scripts_y_Automatizacion/ia_modelos/motor_inferencia_lsn.py`.
 */

export const LSN_CONSTANTS = {
  MCP_INDICES: [5, 9, 13, 17] as const,
  SEQ_LEN: 30,
  BUFFER_RODANTE_MAX: 72,

  UMBRAL_CONFIANZA_EST: 0.78,
  MARGEN_TOP12_EST: 0.2,
  EMA_ALPHA_EST: 0.45,

  UMBRAL_CONFIANZA_DIN: 0.72,
  UMBRAL_PICO_DIN: 0.9,

  UMBRAL_INICIO_MOV: 0.09,
  UMBRAL_FIN_MOV: 0.048,
  ENERGIA_WRIST_MIN: 0.26,
  ENERGIA_FINGERS_MIN: 0.24,

  HOLD_ESTATICO_FRAMES: 7,
  HOLD_GRACIA_EXTRA: 3,
  ENTRY_GATE_FRAMES: 6,
  ZONA_REPOSO_Y: 0.9,
  EXIT_MIN_DY_ESCALADO: 0.45,
  EXIT_MIN_Y_FINAL: 0.7,

  COOLDOWN_DIN_S: 1.0,
  COOLDOWN_BIMANUAL_S: 1.25,
  REARME_EST_STREAK: 4,
  REARME_SALIDA_S: 0.45,
  REARME_NEUTRAL_FRAMES: 5,

  VENTANA_COMPOSICION_S: 4.0,
  MAX_SESGO_SALTO_WRIST: 0.22,

  UMBRAL_TOQUE_ENTRADA: 0.55,
  UMBRAL_TOQUE_SALIDA: 0.68,
  MIN_SEP_TOQUES_S: 0.12,
  OCLUSION_BIMANUAL_MAX_S: 0.22,
  VENTANA_SEGUNDO_TAP_S: 1.2,
  MIN_FRAMES_BIMANUAL_TAP: 4,
  ZONA_REPOSO_BIMANUAL_Y: 0.95,
  MIN_DIST_MUNECAS_BIMANUAL: 0.45,
} as const;

export const CLASES_CICLICAS_PICO = new Set([
  'S',
  'CH',
  '12',
  '13',
  '14',
  '15',
]);
export const CLASES_GRACIA_ALFABETO = new Set([
  'I',
  'N',
  'L',
  'R',
  'H',
  'A',
  'D',
]);
export const CLASES_GRACIA_NUMEROS = new Set(['1', '3', '4', '5']);
export const CLASES_NEGATIVAS_DIN = new Set(['_ESTATICA', '_TRANSICION']);

export const CLASES_NUMEROS_REALES = new Set<string>([
  ...Array.from({ length: 21 }, (_, i) => String(i)),
  '30',
  '40',
  '50',
  '60',
  '70',
  '80',
  '90',
  '100',
  '1000',
  '1000000',
]);

/** Clases de letras/dígrafos que puede emitir la cabeza dinámica. */
export const CLASES_ALFABETO_DIN = new Set([
  'CH',
  'ENE',
  'J',
  'LL',
  'RR',
  'S',
  'X',
  'Z',
]);

/** Letras simples válidas en las cabezas estáticas de alfabeto (incluye Ñ). */
const CLASES_ALFABETO_ESTATICAS = new Set([
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''),
  'Ñ',
]);

export const CLASES_ALFABETO_BASE_DIN: Readonly<Record<string, Set<string>>> = {
  ENE: new Set(['N']),
  LL: new Set(['L']),
  RR: new Set(['R', 'U']),
  CH: new Set(['H', 'G']),
  S: new Set(['A']),
};

export const MAPA_DELETREO: Readonly<Record<string, string>> = {
  ENE: 'Ñ',
};

export type Vec3 = [number, number, number];
export type Vec2 = [number, number];

export type LsnDomain =
  | 'ALFABETO'
  | 'DELETREO'
  | 'NUMEROS'
  | 'NUMEROS_COMPUESTOS';

export type LsnMode = 'AUTO' | 'ESTATICO' | 'DINAMICO';

/**
 * Máscara estricta de dominio para etiquetas emitidas por los modelos:
 * - Las clases negativas (`_ESTATICA`, `_TRANSICION`) se permiten siempre.
 * - En Alfabeto/Deletreo solo se aceptan letras simples o dígrafos de alfabeto.
 * - En Números/Números compuestos solo se aceptan clases numéricas reales.
 */
export function isLabelAllowedInDomain(
  label: string,
  domain: LsnDomain,
): boolean {
  const g = (label ?? '').trim().toUpperCase();
  if (!g) return false;
  if (CLASES_NEGATIVAS_DIN.has(g)) return true;
  if (domain === 'NUMEROS' || domain === 'NUMEROS_COMPUESTOS') {
    return CLASES_NUMEROS_REALES.has(g);
  }
  return CLASES_ALFABETO_DIN.has(g) || CLASES_ALFABETO_ESTATICAS.has(g);
}

export type LsnEngineState =
  | 'IDLE'
  | 'SIN_MANO'
  | 'REPOSO'
  | 'SALIDA'
  | 'STATIC_HOLD'
  | 'MOVING'
  | 'BIMANUAL'
  | 'BIMANUAL_WAIT'
  | 'COOLDOWN';

export interface HandFrame {
  vec63: Float32Array;
  wristRaw: Vec3;
  scale: number;
  handedness: Handedness;
  palmCenter: Vec3;
  indexTip: Vec3;
  middleTip: Vec3;
  rawLandmarks: Landmark3D[];
  palmPoints: Vec3[];
  contactTips: Vec3[];
}

export interface BufferedFrame {
  ts: number;
  vec63: Float32Array;
  wristRaw: Vec3;
  scale: number;
  handedness: Handedness;
}

export interface LsnEmittedEvent {
  glosa: string;
  confidence: number;
  branch: string;
}

export interface LsnStepResult {
  state: LsnEngineState;
  activeGlosa: string;
  confidence: number;
  branch: string;
  emittedEvent: LsnEmittedEvent | null;
  activity: number;
  dinTop: string;
  dinConf: number;
  palmTaps: number;
  progress: number;
}

export function norm3(x: number, y: number, z: number): number {
  return Math.sqrt(x * x + y * y + z * z);
}

export function norm2(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

function pointFromVec63(vec63: Float32Array, idx: number): Vec3 {
  const o = idx * 3;
  return [vec63[o], vec63[o + 1], vec63[o + 2]];
}

function meanPoints(pts: readonly Vec3[], indices: readonly number[]): Vec3 {
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (const idx of indices) {
    sx += pts[idx][0];
    sy += pts[idx][1];
    sz += pts[idx][2];
  }
  const n = indices.length || 1;
  return [sx / n, sy / n, sz / n];
}

export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function stdDev(values: readonly number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < values.length; i += 1) sum += values[i];
  const m = sum / values.length;
  let acc = 0;
  for (let i = 0; i < values.length; i += 1) {
    const d = values[i] - m;
    acc += d * d;
  }
  return Math.sqrt(acc / values.length);
}

export function meanStd63(seq63: readonly Float32Array[]): number {
  if (seq63.length === 0) return 0;
  let total = 0;
  for (let j = 0; j < 63; j += 1) {
    let sum = 0;
    for (let t = 0; t < seq63.length; t += 1) sum += seq63[t][j];
    const m = sum / seq63.length;
    let acc = 0;
    for (let t = 0; t < seq63.length; t += 1) {
      const d = seq63[t][j] - m;
      acc += d * d;
    }
    total += Math.sqrt(acc / seq63.length);
  }
  return total / 63;
}

export function unwrapAngles(angles: readonly number[]): number[] {
  if (angles.length === 0) return [];
  const out = [angles[0]];
  for (let i = 1; i < angles.length; i += 1) {
    let diff = angles[i] - angles[i - 1];
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    out.push(out[i - 1] + diff);
  }
  return out;
}

function conv3Valid(values: readonly number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i <= values.length - 3; i += 1) {
    out.push((values[i] + values[i + 1] + values[i + 2]) / 3);
  }
  return out;
}

function iouBboxXY(a: readonly Vec3[], b: readonly Vec3[]): number {
  let ax1 = Infinity;
  let ay1 = Infinity;
  let ax2 = -Infinity;
  let ay2 = -Infinity;
  let bx1 = Infinity;
  let by1 = Infinity;
  let bx2 = -Infinity;
  let by2 = -Infinity;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i][0] < ax1) ax1 = a[i][0];
    if (a[i][1] < ay1) ay1 = a[i][1];
    if (a[i][0] > ax2) ax2 = a[i][0];
    if (a[i][1] > ay2) ay2 = a[i][1];
  }
  for (let i = 0; i < b.length; i += 1) {
    if (b[i][0] < bx1) bx1 = b[i][0];
    if (b[i][1] < by1) by1 = b[i][1];
    if (b[i][0] > bx2) bx2 = b[i][0];
    if (b[i][1] > by2) by2 = b[i][1];
  }
  const ix1 = Math.max(ax1, bx1);
  const iy1 = Math.max(ay1, by1);
  const ix2 = Math.min(ax2, bx2);
  const iy2 = Math.min(ay2, by2);
  const inter = Math.max(0, ix2 - ix1) * Math.max(0, iy2 - iy1);
  if (inter <= 0) return 0;
  const areaA = Math.max((ax2 - ax1) * (ay2 - ay1), 1e-6);
  const areaB = Math.max((bx2 - bx1) * (by2 - by1), 1e-6);
  return inter / Math.max(areaA + areaB - inter, 1e-6);
}

/**
 * Extrae hasta 2 manos normalizadas con deduplicación agresiva de manos fantasma
 * (incluyendo auto-oclusión en Q donde MediaPipe duplica con lateralidad opuesta).
 */
export function extractHandsWithAntiGhost(
  hands: readonly DetectedHand[],
  prevDomWrist: Vec3 | null = null,
): [HandFrame | null, HandFrame | null] {
  if (!hands || hands.length === 0) return [null, null];

  const extracted: HandFrame[] = [];
  const rawPtsList: Vec3[][] = [];

  for (let idx = 0; idx < Math.min(hands.length, 2); idx += 1) {
    const hand = hands[idx];
    if (!hand.landmarks || hand.landmarks.length < LANDMARK_COUNT) continue;
    let valid = true;
    const pts: Vec3[] = [];
    for (let i = 0; i < LANDMARK_COUNT; i += 1) {
      const lm = hand.landmarks[i];
      if (!lm || !Number.isFinite(lm.x) || !Number.isFinite(lm.y) || !Number.isFinite(lm.z)) {
        valid = false;
        break;
      }
      pts.push([lm.x, lm.y, lm.z]);
    }
    if (!valid) continue;

    const wristRaw: Vec3 = [pts[0][0], pts[0][1], pts[0][2]];
    const signX = hand.handedness === 'Left' ? -1.0 : 1.0;
    const rel: Vec3[] = pts.map((p) => [
      (p[0] - wristRaw[0]) * signX,
      p[1] - wristRaw[1],
      p[2] - wristRaw[2],
    ]);

    let sumMcp = 0;
    for (const mi of LSN_CONSTANTS.MCP_INDICES) {
      sumMcp += norm3(rel[mi][0], rel[mi][1], rel[mi][2]);
    }
    const scale = sumMcp / LSN_CONSTANTS.MCP_INDICES.length;
    if (!Number.isFinite(scale) || scale < 1e-4) continue;

    const vec63 = new Float32Array(63);
    for (let i = 1; i < LANDMARK_COUNT; i += 1) {
      vec63[i * 3] = rel[i][0] / scale;
      vec63[i * 3 + 1] = rel[i][1] / scale;
      vec63[i * 3 + 2] = rel[i][2] / scale;
    }

    const palmBaseIdx = [0, 5, 9, 13, 17];
    const palmBase: Vec3[] = palmBaseIdx.map((i) => [...pts[i]] as Vec3);
    const palmCenter = meanPoints(pts, palmBaseIdx);
    const palmPoints: Vec3[] = [
      ...palmBase,
      meanPoints(pts, [0, 5, 9]),
      meanPoints(pts, [0, 9, 13]),
      meanPoints(pts, [0, 13, 17]),
      meanPoints(pts, [5, 9, 13]),
      meanPoints(pts, [9, 13, 17]),
      palmCenter,
    ];
    const contactTips: Vec3[] = [
      [...pts[8]] as Vec3,
      [...pts[7]] as Vec3,
      [...pts[12]] as Vec3,
    ];

    extracted.push({
      vec63,
      wristRaw,
      scale,
      handedness: hand.handedness,
      palmCenter,
      indexTip: [...pts[8]] as Vec3,
      middleTip: [...pts[12]] as Vec3,
      rawLandmarks: pts.map((p) => ({ x: p[0], y: p[1], z: p[2] })),
      palmPoints,
      contactTips,
    });
    rawPtsList.push(pts);
  }

  if (extracted.length === 0) return [null, null];
  if (extracted.length === 1) return [extracted[0], null];

  const order = [0, 1];
  if (prevDomWrist !== null) {
    order.sort((a, b) => {
      const da = norm2(
        extracted[a].wristRaw[0] - prevDomWrist[0],
        extracted[a].wristRaw[1] - prevDomWrist[1],
      );
      const db = norm2(
        extracted[b].wristRaw[0] - prevDomWrist[0],
        extracted[b].wristRaw[1] - prevDomWrist[1],
      );
      if (da !== db) return da - db;
      return extracted[a].wristRaw[1] - extracted[b].wristRaw[1];
    });
  } else {
    order.sort((a, b) => extracted[a].wristRaw[1] - extracted[b].wristRaw[1]);
  }

  const h0 = extracted[order[0]];
  const h1 = extracted[order[1]];
  const escMin = Math.max(Math.min(h0.scale, h1.scale), 1e-3);
  const wdist =
    norm2(h0.wristRaw[0] - h1.wristRaw[0], h0.wristRaw[1] - h1.wristRaw[1]) /
    escMin;
  const pdist =
    norm2(
      h0.palmCenter[0] - h1.palmCenter[0],
      h0.palmCenter[1] - h1.palmCenter[1],
    ) / escMin;
  const iou = iouBboxXY(rawPtsList[order[0]], rawPtsList[order[1]]);

  if ((wdist < 0.6 && pdist < 0.55) || iou > 0.42) return [h0, null];
  if (h0.handedness === h1.handedness && (wdist < 0.95 || pdist < 0.85)) {
    return [h0, null];
  }
  return [h0, h1];
}

export function fingerExtensions(
  vec63: Float32Array,
): [number, number, number, number] {
  return [
    norm3(vec63[24], vec63[25], vec63[26]),
    norm3(vec63[36], vec63[37], vec63[38]),
    norm3(vec63[48], vec63[49], vec63[50]),
    norm3(vec63[60], vec63[61], vec63[62]),
  ];
}

export function isOneCompatible(hand: HandFrame): boolean {
  const [d8, d12, d16, d20] = fingerExtensions(hand.vec63);
  if (d8 >= 1.35 && d12 < 1.25 && d16 < 1.25 && d20 < 1.25) return true;
  return d8 >= 1.45 && d8 > Math.max(d12, d16) * 1.28;
}

export function isPalmBaseCompatible(hand: HandFrame): boolean {
  const exts = fingerExtensions(hand.vec63);
  return exts.filter((d) => d >= 1.3).length >= 3;
}

export function worldPalmAxis2D(hand: HandFrame): Vec2 {
  const vx =
    hand.palmPoints.length >= 3
      ? hand.palmPoints[2][0] - hand.palmPoints[0][0]
      : hand.palmCenter[0] - hand.wristRaw[0];
  const vy =
    hand.palmPoints.length >= 3
      ? hand.palmPoints[2][1] - hand.palmPoints[0][1]
      : hand.palmCenter[1] - hand.wristRaw[1];
  const n = norm2(vx, vy);
  if (n < 1e-4) return [0, -1];
  return [vx / n, vy / n];
}

function isHorizontalForeshortened(hand: HandFrame): boolean {
  const exts = fingerExtensions(hand.vec63);
  return exts.filter((d) => d >= 1.12).length >= 2;
}

export function directedPalmDistance(
  dom: HandFrame,
  base: HandFrame,
): [number, Vec3, Vec3] {
  const cPts = dom.contactTips;
  const pPts = base.palmPoints;
  const dists: number[][] = cPts.map((c) =>
    pPts.map((p) => {
      const dx = c[0] - p[0];
      const dy = c[1] - p[1];
      const dz = (c[2] - p[2]) * 0.45;
      return norm3(dx, dy, dz);
    }),
  );

  if (pPts.length >= 5) {
    const v1: Vec3 = [
      pPts[1][0] - pPts[0][0],
      pPts[1][1] - pPts[0][1],
      pPts[1][2] - pPts[0][2],
    ];
    const v2: Vec3 = [
      pPts[4][0] - pPts[0][0],
      pPts[4][1] - pPts[0][1],
      pPts[4][2] - pPts[0][2],
    ];
    const nx = v1[1] * v2[2] - v1[2] * v2[1];
    const ny = v1[2] * v2[0] - v1[0] * v2[2];
    const nz = v1[0] * v2[1] - v1[1] * v2[0];
    const nNorm = norm3(nx, ny, nz);
    if (nNorm > 1e-4) {
      const nu: Vec3 = [nx / nNorm, ny / nNorm, nz / nNorm];
      const c0 = pPts.length > 5 ? pPts[5] : meanPoints(pPts, [0, 1, 2, 3, 4]);
      let maxR = 0;
      for (let i = 0; i < 5; i += 1) {
        const r = norm2(pPts[i][0] - c0[0], pPts[i][1] - c0[1]);
        if (r > maxR) maxR = r;
      }
      const radXY = maxR + 0.15 * Math.max(base.scale, 1e-3);
      for (let ci = 0; ci < cPts.length; ci += 1) {
        const rXY = norm2(cPts[ci][0] - c0[0], cPts[ci][1] - c0[1]);
        if (rXY <= radXY) {
          const dPl = Math.abs(
            (cPts[ci][0] - c0[0]) * nu[0] +
              (cPts[ci][1] - c0[1]) * nu[1] +
              (cPts[ci][2] - c0[2]) * nu[2],
          );
          const dComb = Math.hypot(rXY * 0.65, dPl * 0.5);
          const rowMin = Math.min(...dists[ci]);
          if (dComb < rowMin) {
            dists[ci][Math.min(5, pPts.length - 1)] = dComb;
          }
        }
      }
    }
  }

  let bestD = Infinity;
  let bestCi = 0;
  let bestPi = 0;
  for (let ci = 0; ci < dists.length; ci += 1) {
    for (let pi = 0; pi < dists[ci].length; pi += 1) {
      if (dists[ci][pi] < bestD) {
        bestD = dists[ci][pi];
        bestCi = ci;
        bestPi = pi;
      }
    }
  }
  const escBase = Math.max(base.scale, 1e-3);
  return [bestD / escBase, cPts[bestCi], pPts[bestPi]];
}

export function bimanualPalmDistance(
  h1: HandFrame,
  h2: HandFrame,
): [number, Vec3, Vec3] {
  const [d12, p1, pal2] = directedPalmDistance(h1, h2);
  const [d21, p2, pal1] = directedPalmDistance(h2, h1);
  const h1Uno = isOneCompatible(h1);
  const h2Uno = isOneCompatible(h2);
  if (h1Uno && !h2Uno) return [d12, p1, pal2];
  if (h2Uno && !h1Uno) return [d21, p2, pal1];
  const h1Palma = isPalmBaseCompatible(h1);
  const h2Palma = isPalmBaseCompatible(h2);
  if (h1Palma && h2Palma) {
    const v1 = Math.abs(worldPalmAxis2D(h1)[1]);
    const v2 = Math.abs(worldPalmAxis2D(h2)[1]);
    if (Math.abs(v1 - v2) >= 0.25) {
      return v1 > v2 ? [d21, p2, pal1] : [d12, p1, pal2];
    }
  }
  return d12 <= d21 ? [d12, p1, pal2] : [d21, p2, pal1];
}

export function isValidBimanualConfig(
  dom: HandFrame,
  base: HandFrame | null,
): boolean {
  if (!base) return false;
  if (
    dom.wristRaw[1] >= LSN_CONSTANTS.ZONA_REPOSO_BIMANUAL_Y ||
    base.wristRaw[1] >= LSN_CONSTANTS.ZONA_REPOSO_BIMANUAL_Y
  ) {
    return false;
  }
  const escRef = Math.max(dom.scale, base.scale, 1e-3);
  const wristDist =
    norm2(
      dom.wristRaw[0] - base.wristRaw[0],
      dom.wristRaw[1] - base.wristRaw[1],
    ) / escRef;
  if (wristDist < LSN_CONSTANTS.MIN_DIST_MUNECAS_BIMANUAL) return false;

  const domUno = isOneCompatible(dom);
  const baseUno = isOneCompatible(base);
  const domPalma = isPalmBaseCompatible(dom);
  const basePalma = isPalmBaseCompatible(base);
  if ((domUno && basePalma) || (baseUno && domPalma)) return true;

  const axD = worldPalmAxis2D(dom);
  const axB = worldPalmAxis2D(base);
  const cosAng = Math.abs(axD[0] * axB[0] + axD[1] * axB[1]);
  const edMax = Math.max(...fingerExtensions(dom.vec63));
  const ebMax = Math.max(...fingerExtensions(base.vec63));
  const ratioEscorzo = Math.max(
    edMax / Math.max(ebMax, 0.1),
    ebMax / Math.max(edMax, 0.1),
  );
  const dAprox = Math.min(
    directedPalmDistance(dom, base)[0],
    directedPalmDistance(base, dom)[0],
  );
  const perpendicularOk =
    cosAng <= 0.82 || (ratioEscorzo >= 1.25 && dAprox <= 0.65);

  if (domPalma && basePalma) {
    const hasVertical = Math.max(Math.abs(axD[1]), Math.abs(axB[1])) >= 0.52;
    return perpendicularOk && hasVertical;
  }
  if (domPalma && Math.abs(axD[1]) >= 0.52 && isHorizontalForeshortened(base)) {
    return perpendicularOk;
  }
  if (basePalma && Math.abs(axB[1]) >= 0.52 && isHorizontalForeshortened(dom)) {
    return perpendicularOk;
  }
  return false;
}

export function isZigzagZ(
  seq63: readonly Float32Array[],
  traj3: readonly Vec3[],
): boolean {
  const n = seq63.length;
  if (n < 10) return false;
  let soloIdxCount = 0;
  const y9Values: number[] = [];
  const tipX: number[] = [];
  const tipY: number[] = [];

  for (let t = 0; t < n; t += 1) {
    const [d8, d12, d16, d20] = fingerExtensions(seq63[t]);
    if (d8 > 1.45 && d12 < 1.35 && d16 < 1.35 && d20 < 1.35) soloIdxCount += 1;
    y9Values.push(seq63[t][28]);
    tipX.push(traj3[t][0] + seq63[t][24]);
    tipY.push(traj3[t][1] + seq63[t][25]);
  }
  if (soloIdxCount / n < 0.5) return false;
  if (median(y9Values) > 0.05) return false;

  const rangeX = Math.max(...tipX) - Math.min(...tipX);
  const rangeY = Math.max(...tipY) - Math.min(...tipY);
  if (rangeX < 0.34 || rangeY < 0.2) return false;
  const yIni = (tipY[0] + tipY[1] + tipY[2]) / 3;
  const yFin = (tipY[n - 3] + tipY[n - 2] + tipY[n - 1]) / 3;
  if (yFin <= yIni + 0.08) return false;

  const xs = conv3Valid(tipX);
  const signs: number[] = [];
  for (let i = 1; i < xs.length; i += 1) {
    const dx = xs[i] - xs[i - 1];
    if (Math.abs(dx) > 0.025) signs.push(Math.sign(dx));
  }
  if (signs.length < 3) return false;
  let changes = 0;
  for (let i = 1; i < signs.length; i += 1) {
    if (signs[i] !== signs[i - 1]) changes += 1;
  }
  return changes >= 2;
}

export function isHookJ(
  seq63: readonly Float32Array[],
  traj3: readonly Vec3[],
): boolean {
  const n = seq63.length;
  if (n < 10) return false;
  const half = Math.max(4, Math.floor(n / 2));
  let pinkyExt = 0;
  let d8Closed = 0;
  let d12Closed = 0;
  let d16Closed = 0;
  const tip20X: number[] = [];
  const tip20Y: number[] = [];
  const rawAngles: number[] = [];

  for (let t = 0; t < n; t += 1) {
    const [d8, d12, d16, d20] = fingerExtensions(seq63[t]);
    if (d20 > 1.3) pinkyExt += 1;
    if (t < half) {
      if (d8 < 1.35) d8Closed += 1;
      if (d12 < 1.35) d12Closed += 1;
      if (d16 < 1.35) d16Closed += 1;
    }
    tip20X.push(traj3[t][0] + seq63[t][60]);
    tip20Y.push(traj3[t][1] + seq63[t][61]);
    rawAngles.push(
      Math.atan2(seq63[t][52] - seq63[t][16], seq63[t][51] - seq63[t][15]),
    );
  }

  if (pinkyExt / n < 0.45) return false;
  if (d8Closed / half < 0.55 || d12Closed / half < 0.55 || d16Closed / half < 0.55) {
    return false;
  }

  const r20X = Math.max(...tip20X) - Math.min(...tip20X);
  const r20Y = Math.max(...tip20Y) - Math.min(...tip20Y);
  const angs = unwrapAngles(rawAngles);
  const rotRng = Math.max(...angs) - Math.min(...angs);
  return (
    (r20Y >= 0.65 && r20X >= 0.25 && Math.max(r20X, r20Y) >= 0.9) ||
    (rotRng >= 1.15 && r20Y >= 0.48)
  );
}

export function thumbChMetrics(
  seq63: readonly Float32Array[],
): [number, number, number, number] {
  if (seq63.length === 0) return [0, 0, 0, 0];
  const d45: number[] = [];
  const d49: number[] = [];
  const p4x: number[] = [];
  const p4y: number[] = [];
  const p4z: number[] = [];
  for (let t = 0; t < seq63.length; t += 1) {
    const f = seq63[t];
    d45.push(norm2(f[12] - f[15], f[13] - f[16]));
    d49.push(norm2(f[12] - f[27], f[13] - f[28]));
    p4x.push(f[12]);
    p4y.push(f[13]);
    p4z.push(f[14]);
  }
  const d45Rng = Math.max(...d45) - Math.min(...d45);
  const d49Rng = Math.max(...d49) - Math.min(...d49);
  const stdP = norm3(stdDev(p4x), stdDev(p4y), stdDev(p4z));
  let cxTh = 0;
  if (d45.length >= 6) {
    const ts = conv3Valid(d45);
    const signs: number[] = [];
    for (let i = 1; i < ts.length; i += 1) {
      const dt = ts[i] - ts[i - 1];
      if (Math.abs(dt) > 0.03) signs.push(Math.sign(dt));
    }
    for (let i = 1; i < signs.length; i += 1) {
      if (signs[i] !== signs[i - 1]) cxTh += 1;
    }
  }
  return [d45Rng, d49Rng, stdP, cxTh];
}

export function countDirChangesX(
  traj3: readonly Vec3[],
  threshold = 0.035,
): number {
  if (traj3.length < 6) return 0;
  const xs = conv3Valid(traj3.map((v) => v[0]));
  const signs: number[] = [];
  for (let i = 1; i < xs.length; i += 1) {
    const dx = xs[i] - xs[i - 1];
    if (Math.abs(dx) > threshold) signs.push(Math.sign(dx));
  }
  let changes = 0;
  for (let i = 1; i < signs.length; i += 1) {
    if (signs[i] !== signs[i - 1]) changes += 1;
  }
  return changes;
}

export function countDirChangesYTip(
  seq63: readonly Float32Array[],
  lmIdx = 8,
  threshold = 0.04,
): number {
  if (seq63.length < 6) return 0;
  const ys = conv3Valid(seq63.map((f) => f[lmIdx * 3 + 1]));
  const signs: number[] = [];
  for (let i = 1; i < ys.length; i += 1) {
    const dy = ys[i] - ys[i - 1];
    if (Math.abs(dy) > threshold) signs.push(Math.sign(dy));
  }
  let changes = 0;
  for (let i = 1; i < signs.length; i += 1) {
    if (signs[i] !== signs[i - 1]) changes += 1;
  }
  return changes;
}

export function computeWindowEnergies(
  seq63: readonly Float32Array[],
  traj3: readonly Vec3[],
): [number, number, number] {
  const xs = traj3.map((v) => v[0]);
  const ys = traj3.map((v) => v[1]);
  const eWrist = Math.max(
    Math.max(...xs) - Math.min(...xs),
    Math.max(...ys) - Math.min(...ys),
  );

  const tips = [4, 8, 12, 16, 20];
  let eFingers = 0;
  for (const tip of tips) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    const o = tip * 3;
    for (let t = 0; t < seq63.length; t += 1) {
      const f = seq63[t];
      if (f[o] < minX) minX = f[o];
      if (f[o] > maxX) maxX = f[o];
      if (f[o + 1] < minY) minY = f[o + 1];
      if (f[o + 1] > maxY) maxY = f[o + 1];
      if (f[o + 2] < minZ) minZ = f[o + 2];
      if (f[o + 2] > maxZ) maxZ = f[o + 2];
    }
    const rng = norm3(maxX - minX, maxY - minY, maxZ - minZ);
    if (rng > eFingers) eFingers = rng;
  }

  const angs = unwrapAngles(
    seq63.map((f) => Math.atan2(f[52] - f[16], f[51] - f[15])),
  );
  const rotRng = Math.max(...angs) - Math.min(...angs);
  return [eWrist, eFingers, rotRng];
}

/**
 * Verificador geométrico determinista ligero para pares estáticos críticos en LSN.
 * Réplica exacta de `desambiguar_estatica_lsn` en `motor_inferencia_lsn.py`.
 */
export function disambiguateStaticLsn(
  domain: LsnDomain,
  vec63: Float32Array,
  glosa: string,
  conf: number,
): [string, number] {
  if (conf < 0.45) return [glosa, conf];
  const [d8, d12, d16, d20] = fingerExtensions(vec63);
  const p0 = pointFromVec63(vec63, 0);
  const p4 = pointFromVec63(vec63, 4);
  const p5 = pointFromVec63(vec63, 5);
  const p8 = pointFromVec63(vec63, 8);
  const p9 = pointFromVec63(vec63, 9);
  const p12 = pointFromVec63(vec63, 12);
  const p17 = pointFromVec63(vec63, 17);

  const d8_12 = norm3(p8[0] - p12[0], p8[1] - p12[1], p8[2] - p12[2]);
  const d4_9 = norm3(p4[0] - p9[0], p4[1] - p9[1], p4[2] - p9[2]);
  const d4_17 = norm3(p4[0] - p17[0], p4[1] - p17[1], p4[2] - p17[2]);
  const y9 = p9[1];

  if (domain === 'ALFABETO' || domain === 'DELETREO') {
    // 1. U vs V vs T (vertical arriba)
    if ((glosa === 'U' || glosa === 'V' || glosa === 'T') && y9 < -0.2) {
      if (d8 > 1.5 && d12 < 1.2 && d16 < 1.15 && d20 < 1.15) {
        return ['T', Math.max(conf, 0.84)];
      }
      if (d8 > 1.5 && d12 > 1.55 && d16 < 1.35 && d20 < 1.25) {
        if (d8_12 < 0.36 && glosa !== 'U') {
          glosa = 'U';
          conf = Math.max(conf, 0.84);
        } else if (d8_12 >= 0.44) {
          return ['V', glosa !== 'V' ? Math.max(conf, 0.84) : conf];
        }
      }
    }

    // 1b. R vs U por proyección lateral palmar del cruce índice–medio
    if (
      (glosa === 'R' || glosa === 'U') &&
      d8 > 1.5 &&
      d12 > 1.55 &&
      d16 < 1.35 &&
      d20 < 1.25 &&
      d8_12 < 0.48
    ) {
      const axis: Vec3 = [p9[0] - p0[0], p9[1] - p0[1], p9[2] - p0[2]];
      const axisN = norm3(axis[0], axis[1], axis[2]);
      if (axisN > 1e-5) {
        const axisU: Vec3 = [axis[0] / axisN, axis[1] / axisN, axis[2] / axisN];
        const v517: Vec3 = [p5[0] - p17[0], p5[1] - p17[1], p5[2] - p17[2]];
        const proj = v517[0] * axisU[0] + v517[1] * axisU[1] + v517[2] * axisU[2];
        const lat: Vec3 = [
          v517[0] - proj * axisU[0],
          v517[1] - proj * axisU[1],
          v517[2] - proj * axisU[2],
        ];
        const latN = norm3(lat[0], lat[1], lat[2]);
        if (latN > 1e-4) {
          const latU: Vec3 = [lat[0] / latN, lat[1] / latN, lat[2] / latN];
          const sMcp =
            (p5[0] - p9[0]) * latU[0] +
            (p5[1] - p9[1]) * latU[1] +
            (p5[2] - p9[2]) * latU[2];
          if (sMcp > 0.05) {
            const sTip =
              (p8[0] - p12[0]) * latU[0] +
              (p8[1] - p12[1]) * latU[1] +
              (p8[2] - p12[2]) * latU[2];
            const rt = sTip / sMcp;
            if (glosa === 'R' && rt >= 0.62 && sTip >= 0.12) {
              return ['U', Math.max(conf, 0.85)];
            }
            if (glosa === 'U' && (rt <= 0.32 || sTip <= 0.06)) {
              return ['R', Math.max(conf, 0.85)];
            }
          }
        }
      }
    }

    // 2. M vs N vs P vs Q
    if (glosa === 'M' || glosa === 'N' || glosa === 'P' || glosa === 'Q') {
      if (d8 > 1.65 && d12 > 1.7 && y9 > 0.05) {
        if (d16 > 1.75 && d16 >= d12 * 0.72) {
          if (glosa === 'N') return ['M', Math.max(conf, 0.82)];
        } else if (d16 < 1.65 && d16 < d12 * 0.74) {
          if (glosa === 'M') return ['N', Math.max(conf, 0.82)];
        }
      }
      if (
        d8 > 1.55 &&
        d12 < 1.58 &&
        d8 - d12 > 0.4 &&
        d4_9 > 1.0 &&
        y9 > -0.35
      ) {
        if (glosa === 'P' || glosa === 'M' || glosa === 'N') {
          return ['Q', Math.max(conf, 0.82)];
        }
      }
      if (
        d8 > 1.5 &&
        d12 > 1.55 &&
        d16 < 1.45 &&
        y9 <= -0.15 &&
        glosa === 'Q'
      ) {
        return ['P', Math.max(conf, 0.82)];
      }
    }

    // 3. I vs Y
    if (
      (glosa === 'I' || glosa === 'Y') &&
      conf < 0.8 &&
      d20 > 1.3 &&
      d8 < 1.35 &&
      d12 < 1.35 &&
      d16 < 1.35
    ) {
      if (d4_17 >= 1.1 && d4_9 >= 0.75) {
        return ['Y', glosa !== 'Y' ? Math.max(conf, 0.82) : conf];
      }
      if (d4_17 <= 0.72 && d4_9 <= 0.48) {
        return ['I', glosa !== 'I' ? Math.max(conf, 0.82) : conf];
      }
    }
  } else {
    // 4. 3 vs 4 vs 5
    if (
      (glosa === '3' || glosa === '4' || glosa === '5') &&
      d8 > 1.45 &&
      d12 > 1.45 &&
      d16 > 1.45
    ) {
      if (d20 < 1.15) {
        return ['3', glosa !== '3' ? Math.max(conf, 0.85) : conf];
      }
      if (d20 >= 1.25 && conf < 0.82 && glosa === '5' && d4_9 <= 0.45) {
        return ['4', Math.max(conf, 0.82)];
      }
    }
  }

  return [glosa, conf];
}

export function computeWindowTrajectory(
  wrists: readonly Vec3[],
  scales: readonly number[],
  hands: readonly Handedness[],
): Vec3[] {
  const n = wrists.length;
  if (n < 2) return wrists.map(() => [0, 0, 0] as Vec3);

  const leftCount = hands.filter((h) => h === 'Left').length;
  const signX = leftCount > hands.length - leftCount ? -1.0 : 1.0;
  const validScales = scales.filter((s) => Number.isFinite(s) && s > 1e-3);
  let escMed = validScales.length > 0 ? median(validScales) : 0.12;
  if (escMed < 1e-3) escMed = 0.12;

  const out: Vec3[] = [[0, 0, 0]];
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (let i = 1; i < n; i += 1) {
    let dx = wrists[i][0] - wrists[i - 1][0];
    let dy = wrists[i][1] - wrists[i - 1][1];
    let dz = wrists[i][2] - wrists[i - 1][2];
    if (norm2(dx, dy) > LSN_CONSTANTS.MAX_SESGO_SALTO_WRIST) {
      dx = 0;
      dy = 0;
      dz = 0;
    }
    cx += dx;
    cy += dy;
    cz += dz;
    const rx = Math.max(-3, Math.min(3, (cx / escMed) * signX));
    const ry = Math.max(-3, Math.min(3, cy / escMed));
    const rz = Math.max(-3, Math.min(3, cz / escMed));
    out.push([rx, ry, rz]);
  }
  return out;
}

export function buildSequence66(
  frames: readonly BufferedFrame[],
  seqLen: number = LSN_CONSTANTS.SEQ_LEN,
): Float32Array[] {
  const n = frames.length;
  const wrists = frames.map((f) => f.wristRaw);
  const scales = frames.map((f) => f.scale);
  const hands = frames.map((f) => f.handedness);
  const traj3 = computeWindowTrajectory(wrists, scales, hands);

  const raw: Float32Array[] = frames.map((f, t) => {
    const row = new Float32Array(66);
    row.set(f.vec63, 0);
    row[63] = traj3[t][0];
    row[64] = traj3[t][1];
    row[65] = traj3[t][2];
    return row;
  });

  if (n === seqLen) return raw;
  const out: Float32Array[] = [];
  for (let t = 0; t < seqLen; t += 1) {
    const pos = n <= 1 ? 0 : (t / (seqLen - 1)) * (n - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(n - 1, Math.ceil(pos));
    const alpha = pos - lo;
    const row = new Float32Array(66);
    if (lo === hi || alpha === 0) {
      row.set(raw[lo]);
    } else {
      for (let j = 0; j < 66; j += 1) {
        row[j] = raw[lo][j] + (raw[hi][j] - raw[lo][j]) * alpha;
      }
    }
    out.push(row);
  }
  return out;
}

const SPANISH_NUMBER_GLOSAS: Readonly<Record<string, string>> = {
  CERO: '0',
  UNO: '1',
  DOS: '2',
  TRES: '3',
  CUATRO: '4',
  CINCO: '5',
  SEIS: '6',
  SIETE: '7',
  OCHO: '8',
  NUEVE: '9',
  DIEZ: '10',
  ONCE: '11',
  DOCE: '12',
  TRECE: '13',
  CATORCE: '14',
  QUINCE: '15',
  DIECISEIS: '16',
  DIECISIETE: '17',
  DIECIOCHO: '18',
  DIECINUEVE: '19',
  VEINTE: '20',
  TREINTA: '30',
  CUARENTA: '40',
  CINCUENTA: '50',
  SESENTA: '60',
  SETENTA: '70',
  OCHENTA: '80',
  NOVENTA: '90',
  CIEN: '100',
  CIENTO: '100',
  MIL: '1000',
  'UN MIL': '1000',
  MILLON: '1000000',
  'UN MILLON': '1000000',
};

function stripAccentsKeepEnye(value: string): string {
  // Preserva Ñ/ñ antes de remover diacríticos NFD.
  const sentinel = '\u0000ENYE\u0000';
  return value
    .replace(/Ñ/g, sentinel)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(new RegExp(sentinel, 'g'), 'Ñ');
}

/**
 * Forma canónica de una glosa para comparar etiquetas del catálogo de
 * `App_EnSenas` (ej. `"GLOSA: LETRA A"`, `"LETRA Ñ"`, `"UNO"`, `"UN MILLÓN"`)
 * con las etiquetas de los modelos `.tflite` (`"A"`, `"ENE"`, `"1"`, `"1000000"`).
 * Conserva la `Ñ` sin degradarla a `N`.
 */
export function canonGlosa(raw: string): string {
  let g = (raw ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').toUpperCase();
  if (!g) return '';

  // Quitar prefijos editoriales combinables ("GLOSA: LETRA A", "NÚMERO 1", etc.).
  let prev = '';
  while (g !== prev) {
    prev = g;
    g = g
      .replace(/^GLOSA:\s*/i, '')
      .replace(/^LETRA\s+/i, '')
      .replace(/^N[UÚ]MERO\s+/i, '')
      .trim();
  }

  if (g === 'ENE' || g === 'ENIE') return 'Ñ';

  const noAccents = stripAccentsKeepEnye(g);
  const num = SPANISH_NUMBER_GLOSAS[noAccents];
  if (num !== undefined) return num;

  // Para letras sueltas con tilde ("á" -> "A") conserva Ñ intacta.
  if (noAccents.length === 1) return noAccents;

  return g;
}
