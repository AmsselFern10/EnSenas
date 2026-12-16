import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import type { TemaApp, TextScale } from '@/data/supabase/types';
import {
  DARK_COLORS,
  HIGH_CONTRAST_DARK,
  HIGH_CONTRAST_LIGHT,
  LIGHT_COLORS,
  type ThemeColors,
} from '@/ui/tokens/colors';
import { getScaledFontSize, type TypographyRole } from '@/ui/tokens/typography';

export interface AppThemeContextValue {
  colors: ThemeColors;
  isDark: boolean;
  highContrast: boolean;
  textScale: TextScale;
  reducedMotion: boolean;
  borderWidth: number;
  scaleFont: (baseSize: number, role: TypographyRole) => number;
}

const ThemeContext = createContext<AppThemeContextValue | null>(null);

interface ThemeProviderProps {
  children: React.ReactNode;
  tema?: TemaApp;
  textScale?: TextScale;
  highContrast?: boolean;
}

export function ThemeProvider({
  children,
  tema = 'SISTEMA',
  textScale = 'NORMAL',
  highContrast = false,
}: ThemeProviderProps) {
  const systemScheme = useColorScheme();
  const reducedMotion = useReducedMotion();

  const isDark = useMemo(() => {
    if (tema === 'OSCURO') return true;
    if (tema === 'CLARO') return false;
    return systemScheme === 'dark';
  }, [tema, systemScheme]);

  const colors = useMemo(() => {
    if (highContrast) {
      return isDark ? HIGH_CONTRAST_DARK : HIGH_CONTRAST_LIGHT;
    }
    return isDark ? DARK_COLORS : LIGHT_COLORS;
  }, [isDark, highContrast]);

  const value = useMemo<AppThemeContextValue>(
    () => ({
      colors,
      isDark,
      highContrast,
      textScale,
      reducedMotion,
      borderWidth: highContrast ? 2 : 1,
      scaleFont: (baseSize: number, role: TypographyRole) =>
        getScaledFontSize(baseSize, textScale, role),
    }),
    [colors, isDark, highContrast, textScale, reducedMotion],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): AppThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useAppTheme debe usarse dentro de ThemeProvider.');
  }
  return ctx;
}
