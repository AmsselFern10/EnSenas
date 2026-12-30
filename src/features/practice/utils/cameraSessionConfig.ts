import type { CameraPracticeMode } from '@/ai/contract';
import {
  canonGlosa,
  CLASES_ALFABETO_DIN,
  CLASES_NEGATIVAS_DIN,
  type LsnDomain,
  type LsnMode,
  MAPA_DELETREO,
} from '@/ai/lsnGeometry';
import type { ModelKind } from '@/ai/tfliteRunner';
import { normalizeSearchText } from '@/utils/text';

export interface CameraModelPlan {
  domain: LsnDomain;
  staticKind: Extract<ModelKind, 'static_alphabet' | 'static_numbers'>;
  needsDynamic: boolean;
  activityCode: 'CAMARA' | 'CAMARA_DELETREO';
  numHands: 1 | 2;
}

const BIMANUAL_NUMBER_GLOSAS = new Set(['1000', '1000000']);
const STATIC_ONLY_NUMBER_GLOSAS = new Set(['0', '1', '2', '3', '4', '5']);

/**
 * Indica si existe un modelo `.tflite` real desplegado para la categoría dada.
 * Hoy los modelos entrenados cubren únicamente `Alfabeto` y `Números`.
 */
export function hasTrainedCameraModel(categoryName: string): boolean {
  const norm = normalizeSearchText(categoryName);
  if (!norm) return false;
  return norm.includes('alfabeto') || norm.includes('numero');
}

/**
 * Determina si una seña objetivo filtrada es estrictamente estática y unimanual
 * (permite omitir la carga del modelo dinámico en gama baja sin afectar clases
 * dinámicas ni ambiguas).
 */
function isPureStaticUnimanualTarget(
  isNumbers: boolean,
  targetGlosa?: string | null,
  targetSignType?: 'ESTATICA' | 'DINAMICA' | null,
): boolean {
  if (targetSignType !== 'ESTATICA' || !targetGlosa) return false;
  const g = canonGlosa(targetGlosa);
  if (!g) return false;
  if (isNumbers) {
    return STATIC_ONLY_NUMBER_GLOSAS.has(g) && !BIMANUAL_NUMBER_GLOSAS.has(g);
  }
  return !CLASES_ALFABETO_DIN.has(g);
}

/**
 * Selecciona qué cabeza estática, dominio LSN y cantidad de manos activar
 * según el modo, la categoría y (en modo `sign`) la seña objetivo elegida.
 */
export function resolveCameraModelPlan(
  mode: CameraPracticeMode,
  categoryName: string,
  target?: { glosa?: string | null; tipo?: 'ESTATICA' | 'DINAMICA' | null },
): CameraModelPlan {
  const norm = normalizeSearchText(categoryName);
  const isNumbers = norm.includes('numero');

  if (mode === 'spelling') {
    return {
      domain: 'DELETREO',
      staticKind: 'static_alphabet',
      needsDynamic: true,
      activityCode: 'CAMARA_DELETREO',
      numHands: 1,
    };
  }

  if (isNumbers) {
    const glosaCanon = target?.glosa ? canonGlosa(target.glosa) : '';
    const isFilteredUnimanual =
      mode === 'sign' &&
      glosaCanon.length > 0 &&
      !BIMANUAL_NUMBER_GLOSAS.has(glosaCanon);
    const pureStatic =
      mode === 'sign' &&
      isPureStaticUnimanualTarget(true, target?.glosa, target?.tipo);
    return {
      domain: 'NUMEROS',
      staticKind: 'static_numbers',
      needsDynamic: !pureStatic,
      activityCode: 'CAMARA',
      numHands: isFilteredUnimanual ? 1 : 2,
    };
  }

  const pureStaticAlpha =
    mode === 'sign' &&
    isPureStaticUnimanualTarget(false, target?.glosa, target?.tipo);

  return {
    domain: 'ALFABETO',
    staticKind: 'static_alphabet',
    needsDynamic: !pureStaticAlpha,
    activityCode: 'CAMARA',
    numHands: 1,
  };
}

export function formatCameraModeSubtitle(mode: CameraPracticeMode): string {
  switch (mode) {
    case 'category':
      return 'Por categoría';
    case 'spelling':
      return 'Deletreo LSN';
    case 'sign':
      return 'Verificación';
  }
}

/**
 * Glosa legible para el usuario: sustituye etiquetas internas del modelo
 * (`ENE → Ñ`) y oculta clases negativas (`_ESTATICA`, `_TRANSICION`).
 */
export function formatDisplayGlosa(raw: string | null | undefined): string {
  const g = (raw ?? '').trim();
  if (!g || CLASES_NEGATIVAS_DIN.has(g)) return '';
  return MAPA_DELETREO[g] ?? g;
}

export function formatModelSourceBadge(
  source: 'ota_cache' | 'bundled' | 'unavailable',
): string | null {
  if (source === 'ota_cache') return 'IA actualizada';
  if (source === 'bundled') return 'IA local';
  return null;
}

/**
 * Forma comparable de una glosa. Conserva la Ñ (a diferencia de
 * `normalizeSearchText`, que la degradaba a N y hacía que N y Ñ se
 * confundieran al validar la seña objetivo).
 */
export function normalizeGlosaForMatch(raw: string): string {
  return canonGlosa(raw);
}

export type TargetSignKind = 'static' | 'dynamic' | 'auto' | 'unsupported';

/**
 * Clasifica la seña objetivo según las etiquetas reales de los modelos
 * cargados: solo estático, solo dinámico, ambos (auto) o ninguno.
 */
export function resolveTargetKind(
  targetGlosa: string,
  staticLabels: readonly string[],
  dynamicLabels: readonly string[],
  extraAutoGlosas: readonly string[] = ['1000', '1000000'],
): TargetSignKind {
  const t = canonGlosa(targetGlosa);
  const inStatic = staticLabels.some((l) => canonGlosa(l) === t);
  const inDynamic = dynamicLabels.some((l) => canonGlosa(l) === t);
  if (inStatic && inDynamic) return 'auto';
  if (inStatic) return 'static';
  if (inDynamic) return 'dynamic';
  if (extraAutoGlosas.includes(t)) return 'auto';
  return 'unsupported';
}

/**
 * Modo del motor para una seña objetivo. Las estáticas se evalúan solo con
 * la cabeza estática (la rama dinámica no puede secuestrarlas: M/N→Ñ, I/Y→J).
 */
export function resolveEngineMode(kind: TargetSignKind): LsnMode {
  return kind === 'static' ? 'ESTATICO' : 'AUTO';
}
