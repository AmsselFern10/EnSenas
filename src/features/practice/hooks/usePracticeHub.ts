import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { usePracticeStore } from '@/store/usePracticeStore';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';
import { type PracticeActivityMode } from '../constants/practiceModes';
import { getCameraEligibleCategories } from '../utils/preGameConfig';

export type PracticeHubSegment = 'ACTIVITIES' | 'LESSONS';

export function usePracticeHub(initialMode?: string) {
  const categorias = useDictionaryStore((s) => s.categorias);
  const senas = useDictionaryStore((s) => s.senas);
  const multimedia = useDictionaryStore((s) => s.multimedia);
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
    } else if (initialMode === 'camera') {
      setActiveSegment('ACTIVITIES');
      setCameraSheetVisible(true);
    } else if (initialMode === 'games') {
      setActiveSegment('ACTIVITIES');
    }
  }, [initialMode]);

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

  const sortedCategories = useMemo(
    () =>
      categorias
        .filter((cat) => cat.activo)
        .slice()
        .sort((a, b) => a.orden - b.orden),
    [categorias],
  );

  const activeSenas = useMemo(() => {
    const activeCategoryIds = new Set(
      categorias.filter((cat) => cat.activo).map((cat) => cat.id),
    );
    return senas.filter(
      (sena) => sena.activo && activeCategoryIds.has(sena.categoria_id),
    );
  }, [categorias, senas]);

  const cameraCategories = useMemo(
    () => getCameraEligibleCategories(sortedCategories, activeSenas),
    [activeSenas, sortedCategories],
  );

  const streakDays = summary.racha_actual;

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
    multimedia,
    favorites,
    cameraCategories,
    streakDays,
    streakActual: summary.racha_actual,
    streakMaxima: Math.max(stats.rachaMaxima, summary.racha_actual),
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
