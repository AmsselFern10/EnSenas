import { Easing } from 'react-native-reanimated';

/**
 * Tokens centralizados de animación y micro-interacción (EnSeñas).
 * Todas las duraciones y curvas respetan prefers-reduced-motion / useReducedMotion().
 */
export const MOTION_EASING = {
  easeOut: Easing.bezier(0.23, 1, 0.32, 1),
  easeInOut: Easing.bezier(0.45, 0, 0.55, 1),
  pressOut: Easing.out(Easing.cubic),
} as const;

export const MOTION_DURATION = {
  press: 120,
  togglePill: 150,
  reducedFade: 160,
  feedbackPulse: 180,
  feedbackNudge: 180,
  dot: 200,
  cardEnter: 210,
  haloIn: 220,
  sheetEnter: 260,
  exitFade: 260,
  entranceFade: 420,
  entranceSlide: 440,
  breathe: 600,
  haloOut: 680,
  haloScale: 900,
  staggerStep: 35,
} as const;

export const MOTION_DELAY = {
  halo: 100,
  wordmark: 160,
  breathe: 260,
  subtitle: 300,
} as const;

export const MOTION_SCALE = {
  pressed: 0.97,
  enterStart: 0.95,
  confirmPulse: 1.02,
  splashEmblemStart: 0.88,
  splashHaloStart: 0.85,
  splashBreathe: 1.045,
  splashHaloEnd: 1.24,
} as const;

export const MOTION_OFFSET = {
  nudgeX: 4,
} as const;
