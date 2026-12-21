import { normalizeSearchText } from '@/utils/text';

/**
 * Contrato técnico congelado para Edge AI (MediaPipe Hands + TensorFlow Lite).
 * Paridad matemática estricta (< 1e-5) con Dataset_LSN/ y Contrato_Landmarks_y_Datos_IA.md.
 */

export const AI_FEATURE_CONTRACT = {
  contract_version: '1.0.0',
  min_app_version: '1.0.0',
  mediapipe_version: '0.10.35',
  scale_method: 'mcp_mean_3d',
  mcp_indices: [5, 9, 13, 17] as const,
  canonize_left_to_right: true,
  epsilon: 1e-4,
  static_input_dim: 104,
  dynamic_window_frames: 30,
  dynamic_input_dim: 93,
  inference_thresholds: {
    confidence_min: 0.85,
    ema_alpha: 0.35,
    top1_top2_margin: 0.15,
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
 * Única fuente de verdad para la lista oficial de 5 categorías habilitadas
 * para práctica con cámara. Compara sin distinguir tildes ni mayúsculas.
 */
export function isCameraEnabledCategoryName(name: string): boolean {
  if (typeof name !== 'string' || name.trim().length === 0) return false;
  return CAMERA_ENABLED_CATEGORY_KEYS.has(normalizeSearchText(name));
}
