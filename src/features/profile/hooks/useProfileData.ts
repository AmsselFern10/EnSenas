import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useFocusEffect } from 'expo-router';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { usePracticeStore } from '@/store/usePracticeStore';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';
import { buildActiveSenaIdSet } from '@/utils/dictionary';
import { PROFILE_COPY } from '../constants/profileCopy';
import {
  type ProfileMetrics,
  computeLocalProfileMetrics,
  getAvatarInitials,
} from '../utils/profileMetrics';

const PROFILE_SUMMARY_TTL_MS = 30_000;

export interface ProfileData {
  sessionHydrated: boolean;
  isAuth: boolean;
  isGuest: boolean;
  displayName: string;
  secondaryLabel: string;
  initials: string;
  metrics: ProfileMetrics;
  cacheUsedBytes: number;
  cacheMaxBytes: number;
  pendingQueueCount: number;
  isOnline: boolean;
  needsReauth: boolean;
  updateAlias: (alias: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfileData: () => Promise<void>;
}

export function useProfileData(): ProfileData {
  const session = useSessionStore((state) => state.session);
  const sessionHydrated = useSessionStore((state) => state.hydrated);
  const updateAlias = useSessionStore((state) => state.updateAlias);
  const signOut = useSessionStore((state) => state.signOut);

  const stats = usePracticeStore((state) => state.stats);
  const summary = usePracticeStore((state) => state.summary);
  const practiceHydrated = usePracticeStore((state) => state.hydrated);
  const hydratePractice = usePracticeStore((state) => state.hydratePractice);
  const refreshSummary = usePracticeStore((state) => state.refreshSummary);

  const dictionaryHydrated = useDictionaryStore((state) => state.hydrated);
  const categorias = useDictionaryStore((state) => state.categorias);
  const senas = useDictionaryStore((state) => state.senas);
  const hydrateCatalog = useDictionaryStore((state) => state.hydrateCatalog);
  const cacheStats = useDictionaryStore((state) => state.cacheStats);
  const refreshCacheStats = useDictionaryStore((state) => state.refreshCacheStats);

  const isOnline = useSyncStore((state) => state.isOnline);
  const pendingQueueCount = useSyncStore((state) => state.pendingQueueCount);
  const refreshPendingCount = useSyncStore((state) => state.refreshPendingCount);

  const isAuth = session?.mode === 'auth';
  const isGuest = !isAuth;
  const sessionUserId = session?.userId ?? null;
  const lastRemoteSummaryAtRef = useRef<number | null>(null);

  useEffect(() => {
    lastRemoteSummaryAtRef.current = null;
  }, [sessionUserId]);

  useEffect(() => {
    if (!practiceHydrated) {
      void hydratePractice(isAuth && isOnline, session?.userId).catch(() => {});
    }
    if (!dictionaryHydrated) {
      void hydrateCatalog().catch(() => {});
    }
  }, [
    dictionaryHydrated,
    hydrateCatalog,
    hydratePractice,
    isAuth,
    isOnline,
    practiceHydrated,
    session?.userId,
  ]);

  const refreshProfileData = useCallback(async () => {
    const shouldQueryRemoteSummary = isAuth && isOnline;
    if (shouldQueryRemoteSummary) {
      lastRemoteSummaryAtRef.current = Date.now();
    }
    await Promise.allSettled([
      refreshSummary(shouldQueryRemoteSummary),
      refreshCacheStats(),
      refreshPendingCount(),
    ]);
  }, [isAuth, isOnline, refreshCacheStats, refreshPendingCount, refreshSummary]);

  useFocusEffect(
    useCallback(() => {
      const nowMs = Date.now();
      const isFresh =
        lastRemoteSummaryAtRef.current !== null &&
        nowMs - lastRemoteSummaryAtRef.current < PROFILE_SUMMARY_TTL_MS;
      const tasks: Promise<unknown>[] = [refreshCacheStats(), refreshPendingCount()];
      if (!isFresh) {
        if (isAuth && isOnline) {
          lastRemoteSummaryAtRef.current = nowMs;
        }
        tasks.push(refreshSummary(isAuth && isOnline));
      }
      void Promise.allSettled(tasks);
    }, [isAuth, isOnline, refreshCacheStats, refreshPendingCount, refreshSummary]),
  );

  const localMetrics = useMemo(
    () =>
      computeLocalProfileMetrics(
        stats,
        new Date(),
        dictionaryHydrated
          ? buildActiveSenaIdSet(categorias, senas)
          : undefined,
      ),
    [categorias, dictionaryHydrated, senas, stats],
  );

  const metrics = useMemo<ProfileMetrics>(() => {
    if (!isAuth || !practiceHydrated) {
      return localMetrics;
    }
    return {
      masteredSigns: Math.max(0, Math.floor(summary.senas_practicadas || 0)),
      streakDays: Math.max(0, Math.floor(summary.racha_actual || 0)),
      totalSeconds: Math.max(0, Math.floor(summary.tiempo_total_segundos || 0)),
    };
  }, [isAuth, localMetrics, practiceHydrated, summary]);

  const displayName = isAuth
    ? session?.alias?.trim() || 'Aprendiz'
    : PROFILE_COPY.headerFallbackName;
  const secondaryLabel = isAuth
    ? session?.email?.trim() || 'Cuenta en EnSeñas'
    : 'Tu avance se guarda en este teléfono';
  const initials = getAvatarInitials(displayName);

  return {
    sessionHydrated,
    isAuth,
    isGuest,
    displayName,
    secondaryLabel,
    initials,
    metrics,
    cacheUsedBytes: cacheStats.usedBytes,
    cacheMaxBytes: cacheStats.maxBytes,
    pendingQueueCount,
    isOnline,
    needsReauth: Boolean(isAuth && session?.needsReauth),
    updateAlias,
    signOut,
    refreshProfileData,
  };
}
