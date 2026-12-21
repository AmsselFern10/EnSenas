export type UiTextScale = 'NORMAL' | 'GRANDE' | 'EXTRA_GRANDE';

/**
 * Familia única oficial: Plus Jakarta Sans (4 pesos para proteger tamaño de APK).
 * Incluye escalado óptico amortiguado para WCAG 2.2 / DUA.
 */

export const FONT_FAMILY = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semiBold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
} as const;

export type TypographyRole =
  | 'display'
  | 'h1'
  | 'topbar'
  | 'button'
  | 'rowTitle'
  | 'body'
  | 'label'
  | 'tabBar';

const SCALE_FACTORS: Record<UiTextScale, number> = {
  NORMAL: 1.0,
  GRANDE: 1.12,
  EXTRA_GRANDE: 1.22,
};

const DAMPENING_BY_ROLE: Record<TypographyRole, number> = {
  display: 0.45,
  h1: 0.5,
  topbar: 0.5,
  button: 0.65,
  rowTitle: 0.65,
  body: 1.0,
  label: 0.65,
  tabBar: 0, // Fijo 10.5-11 sp en BottomTabBar
};

export function getScaledFontSize(
  baseSize: number,
  textScale: UiTextScale,
  role: TypographyRole,
): number {
  const factor = SCALE_FACTORS[textScale];
  if (factor <= 1 || role === 'tabBar') {
    return baseSize;
  }
  const delta = factor - 1;
  const dampening = DAMPENING_BY_ROLE[role];
  const effectiveFactor = 1 + delta * dampening;
  const cappedFactor =
    role === 'button' || role === 'rowTitle' || role === 'label'
      ? Math.min(effectiveFactor, 1.2)
      : effectiveFactor;
  return Math.round(baseSize * cappedFactor * 10) / 10;
}

export const EDITORIAL_LINE_HEIGHT_RATIO = 1.52;
export const UI_TITLE_LINE_HEIGHT_RATIO = 1.35;

export function getLineHeightForFontSize(
  fontSize: number,
  ratio: number = EDITORIAL_LINE_HEIGHT_RATIO,
): number {
  const safeFontSize =
    typeof fontSize === 'number' && Number.isFinite(fontSize) && fontSize > 0
      ? fontSize
      : 14;
  const safeRatio =
    typeof ratio === 'number' && Number.isFinite(ratio) && ratio > 0
      ? ratio
      : EDITORIAL_LINE_HEIGHT_RATIO;
  return Math.round(safeFontSize * safeRatio);
}

export const BASE_FONT_SIZES = {
  splashWordmark: 22,
  h1Onboarding: 19,
  h1Hero: 18,
  topbar: 16,
  glosa: 16,
  inputMin: 16,
  buttonPrimary: 14.5,
  rowTitle: 14,
  body: 14,
  label: 12,
  tabBarCompact: 10.5,
  tabBarRegular: 11,
} as const;

export const LINE_HEIGHTS = {
  tight: 17,
  compact: 18,
  body: 20,
  error: 21,
  relaxed: 22,
  hero: 24,
  title: 28,
  display: 30,
} as const;
