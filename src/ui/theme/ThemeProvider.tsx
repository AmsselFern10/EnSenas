import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { useReducedMotion } from 'react-native-reanimated';
import {
  DARK_COLORS,
  HIGH_CONTRAST_DARK,
  HIGH_CONTRAST_LIGHT,
  LIGHT_COLORS,
  type ThemeColors,
  type ThemeMode,
} from '@/ui/tokens/colors';
import {
  getScaledFontSize,
  type TypographyRole,
  type UiTextScale,
} from '@/ui/tokens/typography';
import { triggerSelectionHaptic } from '@/utils/haptics';
import { type AppSoundCue, playAppSound } from '@/utils/sounds';

export interface AppThemeContextValue {
  colors: ThemeColors;
  isDark: boolean;
  highContrast: boolean;
  textScale: UiTextScale;
  hapticsEnabled: boolean;
  soundEffectsEnabled: boolean;
  reducedMotion: boolean;
  borderWidth: number;
  scaleFont: (baseSize: number, role: TypographyRole) => number;
  triggerSelectionHaptic: () => void;
  triggerSoundCue: (cue: AppSoundCue) => void;
}

const ThemeContext = createContext<AppThemeContextValue | null>(null);

interface ThemeProviderProps {
  children: React.ReactNode;
  tema?: ThemeMode;
  textScale?: UiTextScale;
  highContrast?: boolean;
  hapticsEnabled?: boolean;
  soundEffectsEnabled?: boolean;
}

export function ThemeProvider({
  children,
  tema = 'SISTEMA',
  textScale = 'NORMAL',
  highContrast = false,
  hapticsEnabled = false,
  soundEffectsEnabled = false,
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

  useEffect(() => {
    try {
      if (typeof SystemUI.setBackgroundColorAsync === 'function') {
        void SystemUI.setBackgroundColorAsync(colors.background).catch(
          () => {},
        );
      }
    } catch {
      // Sin UI nativa disponible (Jest / web)
    }
  }, [colors.background]);

  const value = useMemo<AppThemeContextValue>(
    () => ({
      colors,
      isDark,
      highContrast,
      textScale,
      hapticsEnabled,
      soundEffectsEnabled,
      reducedMotion,
      borderWidth: highContrast ? 2 : 1,
      scaleFont: (baseSize: number, role: TypographyRole) =>
        getScaledFontSize(baseSize, textScale, role),
      triggerSelectionHaptic: () => {
        triggerSelectionHaptic(hapticsEnabled);
        if (soundEffectsEnabled) {
          void playAppSound('tap', true);
        }
      },
      triggerSoundCue: (cue: AppSoundCue) => {
        if (soundEffectsEnabled) {
          void playAppSound(cue, true);
        }
      },
    }),
    [
      colors,
      isDark,
      highContrast,
      textScale,
      hapticsEnabled,
      soundEffectsEnabled,
      reducedMotion,
    ],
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
