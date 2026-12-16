import React, { useEffect } from 'react';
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
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { usePracticeStore } from '@/store/usePracticeStore';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';
import { GlobalErrorBoundary } from '@/ui/components/GlobalErrorBoundary';
import { ThemeProvider } from '@/ui/theme/ThemeProvider';

void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  const preferences = usePreferencesStore((s) => s.preferences);
  const hydratePreferences = usePreferencesStore((s) => s.hydratePreferences);
  const hydrateSession = useSessionStore((s) => s.hydrateSession);
  const hydrateCatalog = useDictionaryStore((s) => s.hydrateCatalog);
  const hydratePractice = usePracticeStore((s) => s.hydratePractice);
  const startNetworkListener = useSyncStore((s) => s.startNetworkListener);
  const refreshPendingCount = useSyncStore((s) => s.refreshPendingCount);

  useEffect(() => {
    void (async () => {
      await Promise.allSettled([
        hydratePreferences(),
        hydrateSession(),
        hydrateCatalog(),
        refreshPendingCount(),
      ]);
      const currentSession = useSessionStore.getState().session;
      await hydratePractice(currentSession?.mode === 'auth').catch(() => {});
    })();

    const stopNetListener = startNetworkListener(
      () => useSessionStore.getState().session?.mode === 'auth',
    );
    return stopNetListener;
  }, [
    hydrateCatalog,
    hydratePractice,
    hydratePreferences,
    hydrateSession,
    refreshPendingCount,
    startNetworkListener,
  ]);

  useEffect(() => {
    if (fontsLoaded) {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider
          tema={preferences.tema}
          textScale={preferences.text_scale}
          highContrast={preferences.high_contrast}
          hapticsEnabled={preferences.haptics_enabled}
        >
          <GlobalErrorBoundary>
            <Stack screenOptions={{ headerShown: false }} />
          </GlobalErrorBoundary>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
