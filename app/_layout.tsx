import React from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { useAppBootstrap } from '@/core/bootstrap/useAppBootstrap';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { GlobalErrorBoundary } from '@/ui/components/GlobalErrorBoundary';
import { ThemeProvider, useAppTheme } from '@/ui/theme/ThemeProvider';

void SplashScreen.preventAutoHideAsync().catch(() => {});

function ThemedStack() {
  const { colors } = useAppTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });
  const { fontsReady } = useAppBootstrap({ fontsLoaded, fontError });

  const tema = usePreferencesStore((s) => s.preferences.tema);
  const textScale = usePreferencesStore((s) => s.preferences.text_scale);
  const highContrast = usePreferencesStore((s) => s.preferences.high_contrast);
  const hapticsEnabled = usePreferencesStore((s) => s.preferences.haptics_enabled);
  const soundEffectsEnabled = usePreferencesStore(
    (s) => s.preferences.sound_effects_enabled,
  );

  if (!fontsReady) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider
          tema={tema}
          textScale={textScale}
          highContrast={highContrast}
          hapticsEnabled={hapticsEnabled}
          soundEffectsEnabled={soundEffectsEnabled}
        >
          <GlobalErrorBoundary>
            <ThemedStack />
          </GlobalErrorBoundary>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
