import { normalizeSearchText } from '@/utils/text';

/**
 * Contrato técnico congelado para Edge AI (MediaPipe Hands + TensorFlow Lite).
 * Paridad matemática estricta (< 1e-5) con Dataset_LSN/ y Contrato_Landmarks_y_Datos_IA.md.
 */

export const AI_FEATURE_CONTRACT = {
  contract_version: '2.0.0',
  min_app_version: '1.0.0',
  mediapipe_version: '0.10.35',
  scale_method: 'mcp_mean_3d',
  mcp_indices: [5, 9, 13, 17] as const,
  canonize_left_to_right: true,
  /** Umbral mínimo de escala palmar (`mcp_mean_3d`) para aceptar un fotograma válido. */
  epsilon: 1e-4,
  /** Épsilon numérico usado en `features_lsn.py` para divisiones seguras (cosenos y L2). */
  feature_epsilon: 1e-6,
  static_input_dim: 100,
  dynamic_window_frames: 30,
  dynamic_input_dim: 112,
  inference_thresholds: {
    static_confidence_min: 0.78,
    dynamic_confidence_min: 0.72,
    /** Alias de compatibilidad para `stability.ts` hasta migrarlo en Fase 3. */
    confidence_min: 0.78,
    ema_alpha: 0.45,
    top1_top2_margin: 0.2,
    default_hold_time_ms: 1500,
  },
} as const;

export type CameraPracticeMode = 'category' | 'sign' | 'spelling';

export interface CameraRouteParams {
  mode: CameraPracticeMode;
  categoryId?: string;
  senaId?: string;
  glosa?: string;
}

export const CAMERA_ENABLED_CATEGORY_NAMES = [
  'Alfabeto',
  'Números',
  'Familia y personas',
  'Estados de ánimo',
  'Saludos y normas de cortesía',
] as const;

const CAMERA_ENABLED_CATEGORY_KEYS = new Set(
  CAMERA_ENABLED_CATEGORY_NAMES.map((name) => normalizeSearchText(name)),
);

/**
 * Categorías que HOY tienen un modelo IA activo desplegado (cabezas estática
 * y dinámica). El resto de categorías objetivo de cámara se muestran como
 * «Próximamente» para no abrir una práctica que terminaría en «no soportada».
 */
export const ACTIVE_CAMERA_MODEL_CATEGORIES = ['Alfabeto', 'Números'] as const;

const ACTIVE_CAMERA_MODEL_KEYS = new Set(
  ACTIVE_CAMERA_MODEL_CATEGORIES.map((name) => normalizeSearchText(name)),
);

/**
 * Única fuente de verdad para la lista oficial de 5 categorías habilitadas
 * para práctica con cámara. Compara sin distinguir tildes ni mayúsculas.
 */
export function isCameraEnabledCategoryName(name: string): boolean {
  if (typeof name !== 'string' || name.trim().length === 0) return false;
  return CAMERA_ENABLED_CATEGORY_KEYS.has(normalizeSearchText(name));
}

/** `true` si la categoría tiene un modelo IA de cámara activo desplegado. */
export function isActiveCameraModelCategoryName(name: string): boolean {
  if (typeof name !== 'string' || name.trim().length === 0) return false;
  return ACTIVE_CAMERA_MODEL_KEYS.has(normalizeSearchText(name));
}
