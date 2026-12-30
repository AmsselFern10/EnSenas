import { create } from 'zustand';
import {
  type CulturalQuizProgress,
  type LocalPracticeStats,
  type OfflinePracticeEvent,
  practiceRepository,
} from '@/data/repositories/practiceRepository';
import type { ResumenPerfil } from '@/data/supabase/types';
import {
  buildOwnerIdFromSession,
  getSessionEpoch,
} from '@/data/local/sessionContext';
import { buildActiveSenaIdSet } from '@/utils/dictionary';
import {
  getSessionSnapshot,
  registerPracticeLifecycleHandlers,
} from './sessionBridge';
import { useDictionaryStore } from './useDictionaryStore';
import { useSyncStore } from './useSyncStore';

interface PracticeState {
  stats: LocalPracticeStats;
  summary: ResumenPerfil;
  failedSignIds: string[];
  culturalQuizProgress: CulturalQuizProgress;
  hydrated: boolean;
  hydratePractice: (isAuth: boolean, userId?: string | null) => Promise<void>;
  recordSession: (event: OfflinePracticeEvent, isAuth: boolean) => Promise<void>;
  saveCulturalQuiz: (
    slug: string,
    score: number,
    total: number,
    userId?: string | null,
  ) => Promise<void>;
  refreshSummary: (isAuth: boolean) => Promise<void>;
  resetForSignOut: () => void;
}

const INITIAL_SUMMARY: ResumenPerfil = {
  senas_practicadas: 0,
  senas_dominadas: 0,
  racha_actual: 0,
  tiempo_total_segundos: 0,
};

function createEmptyPracticeStats(): LocalPracticeStats {
  return {
    practiceDates: [],
    totalSeconds: 0,
    signStats: {},
    lastActiveCategoryId: null,
    rachaActual: 0,
    rachaMaxima: 0,
    ultimaFechaLocal: null,
  };
}

let activeHydration: { key: string; promise: Promise<void> } | null = null;

function resolveQuizUserId(
  isAuth: boolean,
  explicitUserId?: string | null,
): string | null {
  if (typeof explicitUserId === 'string') {
    const clean = explicitUserId.trim();
    return clean.length > 0 ? clean : null;
  }
  if (!isAuth) return null;
  return getSessionSnapshot()?.userId ?? null;
}

function resolveActiveSenaIds(): ReadonlySet<string> | undefined {
  const dictionary = useDictionaryStore.getState();
  if (!dictionary.hydrated) return undefined;
  return buildActiveSenaIdSet(dictionary.categorias, dictionary.senas);
}

export const usePracticeStore = create<PracticeState>((set) => ({
  stats: createEmptyPracticeStats(),
  summary: { ...INITIAL_SUMMARY },
  failedSignIds: [],
  culturalQuizProgress: {},
  hydrated: false,

  hydratePractice: (isAuth, explicitUserId) => {
    const epoch = getSessionEpoch();
    const quizUserId = resolveQuizUserId(isAuth, explicitUserId);
    const hydrationKey = `${epoch}:${isAuth ? 'auth' : 'guest'}:${quizUserId ?? ''}`;
    if (activeHydration && activeHydration.key === hydrationKey) {
      return activeHydration.promise;
    }

    const promise = (async () => {
      const dictionary = useDictionaryStore.getState();
      if (!dictionary.hydrated) {
        await dictionary.hydrateCatalog().catch(() => {});
      }
      if (epoch !== getSessionEpoch()) return;
      const [stats, summary, failedSignIds, culturalQuizProgress] =
        await Promise.all([
          isAuth
            ? practiceRepository.hydrateSignStatsFromCloud(true)
            : practiceRepository.getLocalStats(),
          practiceRepository.fetchProfileSummary(isAuth, resolveActiveSenaIds()),
          practiceRepository.getFailedSignsQueue(),
          practiceRepository.getCulturalQuizProgress(quizUserId),
        ]);
      if (epoch !== getSessionEpoch()) return;
      set({
        stats,
        summary,
        failedSignIds,
        culturalQuizProgress,
        hydrated: true,
      });
    })().finally(() => {
      if (activeHydration?.promise === promise) {
        activeHydration = null;
      }
    });

    activeHydration = { key: hydrationKey, promise };
    return promise;
  },

  recordSession: async (event, isAuth) => {
    const epoch = getSessionEpoch();
    const ownerId = buildOwnerIdFromSession(getSessionSnapshot());
    const nextStats = await practiceRepository.recordCompletedSession(
      event,
      ownerId,
    );
    const failedSignIds = await practiceRepository.getFailedSignsQueue();
    if (epoch !== getSessionEpoch()) return;
    const localSummary = practiceRepository.computeLocalSummary(
      nextStats,
      resolveActiveSenaIds(),
    );

    set((state) => ({
      stats: nextStats,
      summary: isAuth
        ? {
            senas_practicadas: Math.max(
              state.summary.senas_practicadas,
              localSummary.senas_practicadas,
            ),
            senas_dominadas: Math.max(
              state.summary.senas_dominadas,
              localSummary.senas_dominadas,
            ),
            racha_actual: Math.max(
              state.summary.racha_actual,
              localSummary.racha_actual,
            ),
            tiempo_total_segundos: Math.max(
              state.summary.tiempo_total_segundos,
              localSummary.tiempo_total_segundos,
            ),
          }
        : localSummary,
      failedSignIds,
    }));

    await useSyncStore.getState().refreshPendingCount();
    if (epoch !== getSessionEpoch()) return;
    if (isAuth) {
      await useSyncStore.getState().syncNow(true);
    }
  },

  saveCulturalQuiz: async (slug, score, total, explicitUserId) => {
    const epoch = getSessionEpoch();
    const isAuth = getSessionSnapshot()?.mode === 'auth';
    const quizUserId = resolveQuizUserId(isAuth, explicitUserId);
    const culturalQuizProgress = await practiceRepository.saveCulturalQuizResult(
      slug,
      score,
      total,
      quizUserId,
    );
    if (epoch !== getSessionEpoch()) return;
    set({ culturalQuizProgress });
  },

  refreshSummary: async (isAuth) => {
    const epoch = getSessionEpoch();
    const summary = await practiceRepository.fetchProfileSummary(
      isAuth,
      resolveActiveSenaIds(),
    );
    if (epoch !== getSessionEpoch()) return;
    set({ summary });
  },

  resetForSignOut: () => {
    activeHydration = null;
    set({
      stats: createEmptyPracticeStats(),
      summary: { ...INITIAL_SUMMARY },
      failedSignIds: [],
      culturalQuizProgress: {},
      hydrated: false,
    });
  },
}));

registerPracticeLifecycleHandlers({
  resetForSignOut: () => usePracticeStore.getState().resetForSignOut(),
  isHydrated: () => usePracticeStore.getState().hydrated,
  hydratePractice: (isAuth, userId) =>
    usePracticeStore.getState().hydratePractice(isAuth, userId),
  refreshSummary: (isAuth) => usePracticeStore.getState().refreshSummary(isAuth),
});
