import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { usePracticeStore } from '@/store/usePracticeStore';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';
import { toManaguaDateKey } from '@/utils/dates';
import { computeStreakFromDates } from '@/utils/dates';
import { type PracticeActivityMode } from '../constants/practiceModes';
import { getCameraEligibleCategories } from '../utils/preGameConfig';

export type PracticeHubSegment = 'ACTIVITIES' | 'LESSONS';

export function usePracticeHub(initialMode?: string) {
  const categorias = useDictionaryStore((s) => s.categorias);
  const senas = useDictionaryStore((s) => s.senas);
  const favorites = useDictionaryStore((s) => s.favorites);
  const dictionaryHydrated = useDictionaryStore((s) => s.hydrated);
  const hydrateCatalog = useDictionaryStore((s) => s.hydrateCatalog);

  const stats = usePracticeStore((s) => s.stats);
  const summary = usePracticeStore((s) => s.summary);
  const practiceHydrated = usePracticeStore((s) => s.hydrated);
  const hydratePractice = usePracticeStore((s) => s.hydratePractice);
  const session = useSessionStore((s) => s.session);
  const isOnline = useSyncStore((s) => s.isOnline);

  const [activeSegment, setActiveSegment] = useState<PracticeHubSegment>(() =>
    initialMode === 'lessons' ? 'LESSONS' : 'ACTIVITIES',
  );
  const [cameraSheetVisible, setCameraSheetVisible] = useState(false);
  const [selectedGameMode, setSelectedGameMode] =
    useState<PracticeActivityMode | null>(null);

  useEffect(() => {
    if (initialMode === 'lessons') {
      setActiveSegment('LESSONS');
    } else if (initialMode === 'camera' || initialMode === 'games') {
      setActiveSegment('ACTIVITIES');
    }
  }, [initialMode]);

  useEffect(() => {
    if (!dictionaryHydrated) {
      void hydrateCatalog().catch(() => {});
    }
    if (!practiceHydrated) {
      void hydratePractice(session?.mode === 'auth').catch(() => {});
    }
  }, [
    dictionaryHydrated,
    hydrateCatalog,
    hydratePractice,
    practiceHydrated,
    session?.mode,
  ]);

  const sortedCategories = useMemo(
    () =>
      categorias
        .filter((cat) => cat.activo)
        .slice()
        .sort((a, b) => a.orden - b.orden),
    [categorias],
  );

  const activeSenas = useMemo(
    () => senas.filter((sena) => sena.activo),
    [senas],
  );

  const cameraCategories = useMemo(
    () => getCameraEligibleCategories(sortedCategories, activeSenas),
    [activeSenas, sortedCategories],
  );

  const streakDays = useMemo(() => {
    if (summary.racha_actual > 0) return summary.racha_actual;
    return computeStreakFromDates(stats.practiceDates, `${toManaguaDateKey()}T18:00:00Z`);
  }, [stats.practiceDates, summary.racha_actual]);

  const openCameraCategories = useCallback(() => {
    setCameraSheetVisible(true);
  }, []);

  const closeCameraCategories = useCallback(() => {
    setCameraSheetVisible(false);
  }, []);

  const openPreGame = useCallback((mode: PracticeActivityMode) => {
    setSelectedGameMode(mode);
  }, []);

  const closePreGame = useCallback(() => {
    setSelectedGameMode(null);
  }, []);

  return {
    activeSegment,
    setActiveSegment,
    categorias: sortedCategories,
    senas: activeSenas,
    favorites,
    cameraCategories,
    streakDays,
    streakActual: stats.rachaActual,
    streakMaxima: stats.rachaMaxima,
    streakUltimaFechaLocal: stats.ultimaFechaLocal,
    streakPracticeDates: stats.practiceDates,
    isOnline,
    cameraSheetVisible,
    openCameraCategories,
    closeCameraCategories,
    selectedGameMode,
    openPreGame,
    closePreGame,
  };
}
