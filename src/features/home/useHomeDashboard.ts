import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  type CameraCategoryEntry,
  getCameraEligibleCategories,
} from '@/features/practice';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { usePracticeStore } from '@/store/usePracticeStore';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';
import { toManaguaDateKey } from '@/utils/dates';
import { type HomeHeroState, resolveActiveCategoryState } from './activeCategory';
import { type DailySignItem, selectDailySign } from './dailySign';
import { HOME_SHORTCUTS, type HomeShortcutItem } from './shortcuts';

export interface HomeDashboardData {
  hydrated: boolean;
  alias: string;
  greetingTitle: string;
  isGuest: boolean;
  needsReauth: boolean;
  isOnline: boolean;
  offlineStatusLabel: string;
  pendingQueueCount: number;
  streakDays: number;
  streakActual: number;
  streakMaxima: number;
  streakUltimaFechaLocal: string | null;
  streakPracticeDates: readonly string[];
  heroState: HomeHeroState;
  starterSign: DailySignItem | null;
  dailySign: DailySignItem | null;
  cameraCategories: readonly CameraCategoryEntry[];
  shortcuts: readonly HomeShortcutItem[];
}

export function useHomeDashboard(): HomeDashboardData {
  const session = useSessionStore((s) => s.session);
  const sessionHydrated = useSessionStore((s) => s.hydrated);
  const categorias = useDictionaryStore((s) => s.categorias);
  const senas = useDictionaryStore((s) => s.senas);
  const dictionaryHydrated = useDictionaryStore((s) => s.hydrated);
  const hydrateCatalog = useDictionaryStore((s) => s.hydrateCatalog);
  const stats = usePracticeStore((s) => s.stats);
  const summary = usePracticeStore((s) => s.summary);
  const practiceHydrated = usePracticeStore((s) => s.hydrated);
  const hydratePractice = usePracticeStore((s) => s.hydratePractice);
  const refreshSummary = usePracticeStore((s) => s.refreshSummary);
  const isOnline = useSyncStore((s) => s.isOnline);
  const pendingQueueCount = useSyncStore((s) => s.pendingQueueCount);

  const [managuaDateKey, setManaguaDateKey] = useState<string>(() =>
    toManaguaDateKey(),
  );

  const syncDayKeyIfChanged = useCallback(() => {
    const currentKey = toManaguaDateKey();
    setManaguaDateKey((prevKey) => {
      if (prevKey !== currentKey) {
        void refreshSummary(session?.mode === 'auth').catch(() => {});
        return currentKey;
      }
      return prevKey;
    });
  }, [refreshSummary, session?.mode]);

  useFocusEffect(
    useCallback(() => {
      syncDayKeyIfChanged();
    }, [syncDayKeyIfChanged]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        syncDayKeyIfChanged();
      }
    });
    return () => subscription.remove();
  }, [syncDayKeyIfChanged]);

  useEffect(() => {
    if (!dictionaryHydrated) {
      void hydrateCatalog().catch(() => {});
    }
    if (!practiceHydrated) {
      void hydratePractice(session?.mode === 'auth', session?.userId).catch(
        () => {},
      );
    }
  }, [
    dictionaryHydrated,
    hydrateCatalog,
    hydratePractice,
    practiceHydrated,
    session?.mode,
    session?.userId,
  ]);

  const referenceManaguaMidday = `${managuaDateKey}T18:00:00Z`;

  const heroState = useMemo(
    () => resolveActiveCategoryState({ categorias, senas, stats }),
    [categorias, senas, stats],
  );

  const dailySign = useMemo(
    () =>
      selectDailySign({
        senas,
        categorias,
        referenceNow: referenceManaguaMidday,
      }),
    [senas, categorias, referenceManaguaMidday],
  );

  const starterSign = useMemo<DailySignItem | null>(() => {
    if (heroState.kind !== 'first_time' || !heroState.suggestedSenaId) {
      return null;
    }
    const found = senas.find((item) => item.id === heroState.suggestedSenaId);
    if (!found) return null;
    const cat = categorias.find((c) => c.id === found.categoria_id);
    return {
      dateKey: managuaDateKey,
      sena: found,
      glosa: found.glosa.trim().toUpperCase(),
      nombreComun: found.nombre_comun.trim(),
      categoryId: found.categoria_id,
      categoryName: cat?.nombre ?? 'Catálogo LSN',
      soportaCamara: found.soporta_camara,
      tipo: found.tipo,
    };
  }, [categorias, heroState, managuaDateKey, senas]);

  const cameraCategories = useMemo(
    () => getCameraEligibleCategories(categorias, senas),
    [categorias, senas],
  );

  const shortcuts = useMemo<readonly HomeShortcutItem[]>(() => {
    if (cameraCategories.length === 0) {
      return HOME_SHORTCUTS;
    }
    const categoryLabel =
      cameraCategories.length === 1 ? '1 categoría' : `${cameraCategories.length} categorías`;
    return HOME_SHORTCUTS.map((item) =>
      item.id === 'camera_practice'
        ? { ...item, subtitle: `${categoryLabel} · En tu teléfono` }
        : item,
    );
  }, [cameraCategories.length]);

  const isGuest = !session || session.mode === 'guest';
  const cleanAlias = session?.alias?.trim() || 'Aprendiz';
  const greetingTitle = isGuest ? 'Hola, invitado' : `Hola, ${cleanAlias}`;

  let offlineStatusLabel = 'Sin conexión listo';
  if (isOnline) {
    offlineStatusLabel =
      pendingQueueCount > 0
        ? `En línea · ${pendingQueueCount} pendiente${pendingQueueCount === 1 ? '' : 's'}`
        : 'En línea · Catálogo listo';
  }

  return useMemo(
    () => ({
      hydrated: sessionHydrated && dictionaryHydrated && practiceHydrated,
      alias: cleanAlias,
      greetingTitle,
      isGuest,
      needsReauth: Boolean(session?.needsReauth),
      isOnline,
      offlineStatusLabel,
      pendingQueueCount,
      streakDays: summary.racha_actual,
      streakActual: summary.racha_actual,
      streakMaxima: Math.max(stats.rachaMaxima, summary.racha_actual),
      streakUltimaFechaLocal: stats.ultimaFechaLocal,
      streakPracticeDates: stats.practiceDates,
      heroState,
      starterSign,
      dailySign,
      cameraCategories,
      shortcuts,
    }),
    [
      cameraCategories,
      cleanAlias,
      dailySign,
      dictionaryHydrated,
      greetingTitle,
      heroState,
      isGuest,
      isOnline,
      offlineStatusLabel,
      pendingQueueCount,
      practiceHydrated,
      session?.needsReauth,
      sessionHydrated,
      shortcuts,
      starterSign,
      stats.practiceDates,
      stats.rachaActual,
      stats.rachaMaxima,
      stats.ultimaFechaLocal,
      summary.racha_actual,
    ],
  );
}
