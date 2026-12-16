/**
 * Sistema de espaciado (base 8 dp, paso fino 4 dp), retícula y radios oficiales.
 */

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const RADII = {
  chip: 8,
  button: 12,
  card: 16,
  cardLarge: 20,
  sheet: 24,
  headerRoot: 28,
  headerInner: 24,
  headerDetail: 20,
  pill: 999,
} as const;

export const TOUCH_TARGET = {
  minSize: 48,
  primaryButtonHeight: 52,
  secondaryButtonHeight: 48,
  topBarHeight: 56,
  bottomTabHeight: 60,
  segmentedHeight: 44,
} as const;
