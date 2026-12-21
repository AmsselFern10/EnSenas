/**
 * Constantes globales de negocio, tiempos, límites de validación y zona horaria.
 * Fuente única para evitar números y cadenas mágicas dispersas en la app.
 */
export const TIMEZONE_IANA = 'America/Managua' as const;
export const MANAGUA_UTC_OFFSET_HOURS = 6;
export const MANAGUA_OFFSET_MS = MANAGUA_UTC_OFFSET_HOURS * 60 * 60 * 1000;
export const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const SPLASH_TIMINGS = {
  holdMs: 1700,
  reducedHoldMs: 300,
  hydrationFailsafeMs: 5000,
} as const;

export const AUTH_LIMITS = {
  aliasMinLength: 2,
  aliasMaxLength: 40,
  passwordMinLength: 6,
} as const;

export const PRACTICE_RULES = {
  masteredSignThreshold: 3,
} as const;

export const NAVIGATION_TIMINGS = {
  doubleBackExitMs: 2000,
  tabPressDebounceMs: 250,
} as const;

export const VIDEO_PLAYBACK_SPEEDS = {
  normal: 1.0,
  medium: 0.75,
  slow: 0.5,
} as const;

export type VideoPlaybackSpeed =
  (typeof VIDEO_PLAYBACK_SPEEDS)[keyof typeof VIDEO_PLAYBACK_SPEEDS];
