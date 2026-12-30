import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { type Href, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { aiModelsRepository } from '@/data/repositories/aiModelsRepository';
import { dictionaryRepository } from '@/data/repositories/dictionaryRepository';
import { profileRepository } from '@/data/repositories/profileRepository';
import { resourceDownloads } from '@/data/local/resourceDownloads';
import {
  configureReminderNotificationHandler,
  reconcileReminderState,
  subscribeReminderNotificationTap,
} from '@/features/profile/utils/reminderNotifications';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { usePracticeStore } from '@/store/usePracticeStore';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';

const SPLASH_FALLBACK_TIMEOUT_MS = 2600;
const FONT_FALLBACK_TIMEOUT_MS = 2200;

export interface UseAppBootstrapInput {
  fontsLoaded: boolean;
  fontError: Error | null;
}

export interface UseAppBootstrapResult {
  fontsReady: boolean;
}

/**
 * Orquesta el arranque de la aplicación desde `src/core/bootstrap/` para evitar
 * dependencias cruzadas entre `features/auth` y `features/profile`:
 * - Hidrata preferencias, sesión, catálogo, contador pendiente y práctica.
 * - Reconcilia la caché LRU de videos en segundo plano.
 * - Arranca el listener de red para sincronización automática.
 * - Gestiona los temporizadores de respaldo de fuentes y splash nativo.
 */
export function useAppBootstrap({
  fontsLoaded,
  fontError,
}: UseAppBootstrapInput): UseAppBootstrapResult {
  const [fontFallbackReached, setFontFallbackReached] = useState(false);

  const preferencesHydrated = usePreferencesStore((s) => s.hydrated);
  const hydratePreferences = usePreferencesStore((s) => s.hydratePreferences);
  const sessionHydrated = useSessionStore((s) => s.hydrated);
  const hydrateSession = useSessionStore((s) => s.hydrateSession);
  const hydrateCatalog = useDictionaryStore((s) => s.hydrateCatalog);
  const hydratePractice = usePracticeStore((s) => s.hydratePractice);
  const startNetworkListener = useSyncStore((s) => s.startNetworkListener);
  const refreshPendingCount = useSyncStore((s) => s.refreshPendingCount);
  const splashHiddenRef = useRef(false);

  const hideSplash = useCallback(() => {
    if (splashHiddenRef.current) return;
    splashHiddenRef.current = true;
    void SplashScreen.hideAsync().catch(() => {});
  }, []);

  useEffect(() => {
    const reconcileReminderSilently = async () => {
      try {
        const currentPref =
          usePreferencesStore.getState().preferences.recordatorio_racha;
        const { actualActive } = await reconcileReminderState();
        if (currentPref !== actualActive) {
          const currentSession = useSessionStore.getState().session;
          await usePreferencesStore
            .getState()
            .updatePreference(
              { recordatorio_racha: actualActive },
              currentSession?.userId ?? null,
              currentSession?.mode === 'auth',
            );
        }
      } catch {
        // Silencioso: jamás interrumpe el arranque ni solicita permisos.
      }
    };

    configureReminderNotificationHandler();
    const stopNotificationTap = subscribeReminderNotificationTap(() => {
      try {
        router.push('/(tabs)/practice' as Href);
      } catch {
        // Ignorar si el router aún no está listo.
      }
    });

    void (async () => {
      await Promise.allSettled([
        hydratePreferences(),
        hydrateSession(),
        hydrateCatalog(),
        refreshPendingCount(),
      ]);
      const currentSession = useSessionStore.getState().session;
      await hydratePractice(
        currentSession?.mode === 'auth',
        currentSession?.userId,
      ).catch(() => {});
      void reconcileReminderSilently();
      if (currentSession?.mode === 'auth' && !currentSession.needsReauth) {
        void profileRepository.syncPendingPreferences().catch(() => {});
      }
      void dictionaryRepository.reconcileVideoCache().catch(() => {});
      void resourceDownloads.reconcileDownloadedResources().catch(() => {});
      void aiModelsRepository
        .syncActiveModels({
          wifiOnly:
            usePreferencesStore.getState().preferences.wifi_only_downloads ??
            true,
        })
        .catch(() => {});
    })();

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && usePreferencesStore.getState().hydrated) {
        void reconcileReminderSilently();
        const current = useSessionStore.getState().session;
        const syncState = useSyncStore.getState();
        if (
          current?.mode === 'auth' &&
          !current.needsReauth &&
          syncState.isOnline &&
          syncState.pendingQueueCount > 0 &&
          !syncState.isSyncing
        ) {
          void syncState.syncNow(true);
        }
      }
    });

    const stopNetListener = startNetworkListener(() => {
      const current = useSessionStore.getState().session;
      return current?.mode === 'auth' && !current.needsReauth;
    });
    return () => {
      stopNetListener();
      stopNotificationTap();
      appStateSub.remove();
    };
  }, [
    hydrateCatalog,
    hydratePractice,
    hydratePreferences,
    hydrateSession,
    refreshPendingCount,
    startNetworkListener,
  ]);

  useEffect(() => {
    const fallbackTimer = setTimeout(
      () => setFontFallbackReached(true),
      FONT_FALLBACK_TIMEOUT_MS,
    );
    return () => clearTimeout(fallbackTimer);
  }, []);

  const fontsReady = fontsLoaded || Boolean(fontError) || fontFallbackReached;

  useEffect(() => {
    if (fontsReady && preferencesHydrated && sessionHydrated) {
      hideSplash();
    }
  }, [fontsReady, hideSplash, preferencesHydrated, sessionHydrated]);

  useEffect(() => {
    const fallbackTimer = setTimeout(hideSplash, SPLASH_FALLBACK_TIMEOUT_MS);
    return () => clearTimeout(fallbackTimer);
  }, [hideSplash]);

  return { fontsReady };
}
