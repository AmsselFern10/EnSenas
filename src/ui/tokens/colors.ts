/**
 * Paleta oficial de EnSeñas (Clean Academic EdTech — Operate Mode, WCAG 2.2 AA).
 * Regla 60-30-10: neutros editoriales (60 %), Turquesa + Azul Pacífico (30 %), estados semánticos (10 %).
 */

export type ThemeMode = 'SISTEMA' | 'CLARO' | 'OSCURO';

export interface ThemeColors {
  primary: string;
  onPrimary: string;
  primarySoft: string;
  secondary: string;
  secondarySoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningText: string;
  warningSoft: string;
  error: string;
  errorSoft: string;
  background: string;
  surface: string;
  border: string;
  chipNeutral: string;
  chipNeutralText: string;
  textPrimary: string;
  textSecondary: string;
  cameraBackground: string;
  cameraOverlay: string;
  headerGradient: readonly [string, string, string];
  tabBarBg: string;
}

export const LIGHT_COLORS: ThemeColors = {
  primary: '#0B6E68',
  onPrimary: '#FFFFFF',
  primarySoft: '#E6F5F3',
  secondary: '#0A5894',
  secondarySoft: '#EAF4FC',
  success: '#008240',
  successSoft: '#ECFDF5',
  warning: '#D97706',
  warningText: '#B45309',
  warningSoft: '#FFFBEB',
  error: '#DC2626',
  errorSoft: '#FEF2F2',
  background: '#F7F8F6',
  surface: '#FFFFFF',
  border: '#E5E7E3',
  chipNeutral: '#F1F3F0',
  chipNeutralText: '#374151',
  textPrimary: '#111827',
  textSecondary: '#4B5563',
  cameraBackground: '#0B1120',
  cameraOverlay: 'rgba(15, 23, 42, 0.78)',
  headerGradient: ['#0B6E68', '#095F6E', '#0A5894'],
  tabBarBg: 'rgba(255, 255, 255, 0.94)',
};

export const DARK_COLORS: ThemeColors = {
  primary: '#2DD4BF',
  onPrimary: '#042F2E',
  primarySoft: '#113837',
  secondary: '#38BDF8',
  secondarySoft: '#122D47',
  success: '#22C55E',
  successSoft: '#052E16',
  warning: '#F59E0B',
  warningText: '#F59E0B',
  warningSoft: '#2D1D06',
  error: '#F87171',
  errorSoft: '#3B1219',
  background: '#0B1120',
  surface: '#162032',
  border: '#263348',
  chipNeutral: '#1E293B',
  chipNeutralText: '#CBD5E1',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  cameraBackground: '#0B1120',
  cameraOverlay: 'rgba(15, 23, 42, 0.78)',
  headerGradient: ['#0D3538', '#0E2F44', '#122D47'],
  tabBarBg: 'rgba(22, 32, 50, 0.94)',
};

export const HIGH_CONTRAST_LIGHT: ThemeColors = {
  ...LIGHT_COLORS,
  background: '#FFFFFF',
  surface: '#FFFFFF',
  border: '#000000',
  textPrimary: '#000000',
  textSecondary: '#111827',
  primary: '#005A54',
  secondary: '#003D73',
  tabBarBg: '#FFFFFF',
};

export const HIGH_CONTRAST_DARK: ThemeColors = {
  ...DARK_COLORS,
  background: '#000000',
  surface: '#000000',
  border: '#FFFFFF',
  textPrimary: '#FFFFFF',
  textSecondary: '#E2E8F0',
  tabBarBg: '#000000',
};
