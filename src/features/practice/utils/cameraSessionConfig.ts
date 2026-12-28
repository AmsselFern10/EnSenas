import type { CameraPracticeMode } from '@/ai/contract';
import {
  canonGlosa,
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
}

/**
 * Selecciona qué cabeza estática y qué dominio LSN activar según el modo y la
 * categoría elegida (sin cargar modelos innecesarios en RAM).
 */
export function resolveCameraModelPlan(
  mode: CameraPracticeMode,
  categoryName: string,
): CameraModelPlan {
  const norm = normalizeSearchText(categoryName);
  const isNumbers = norm.includes('numero');

  if (mode === 'spelling') {
    return {
      domain: 'DELETREO',
      staticKind: 'static_alphabet',
      needsDynamic: true,
      activityCode: 'CAMARA_DELETREO',
    };
  }

  if (isNumbers) {
    return {
      domain: 'NUMEROS',
      staticKind: 'static_numbers',
      needsDynamic: true,
      activityCode: 'CAMARA',
    };
  }

  return {
    domain: 'ALFABETO',
    staticKind: 'static_alphabet',
    needsDynamic: true,
    activityCode: 'CAMARA',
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
