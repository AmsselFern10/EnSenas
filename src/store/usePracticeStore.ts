import { create } from 'zustand';
import {
  type CulturalQuizProgress,
  type LocalPracticeStats,
  type OfflinePracticeEvent,
  practiceRepository,
} from '@/data/repositories/practiceRepository';
import type { ResumenPerfil } from '@/data/supabase/types';
import { useSyncStore } from './useSyncStore';

interface PracticeState {
  stats: LocalPracticeStats;
  summary: ResumenPerfil;
  failedSignIds: string[];
  culturalQuizProgress: CulturalQuizProgress;
  hydrated: boolean;
  hydratePractice: (isAuth: boolean) => Promise<void>;
  recordSession: (event: OfflinePracticeEvent, isAuth: boolean) => Promise<void>;
  removeFailedSign: (senaId: string) => Promise<void>;
  saveCulturalQuiz: (slug: string, score: number, total: number) => Promise<void>;
  refreshSummary: (isAuth: boolean) => Promise<void>;
}

const INITIAL_SUMMARY: ResumenPerfil = {
  senas_practicadas: 0,
  senas_dominadas: 0,
  racha_actual: 0,
  tiempo_total_segundos: 0,
};

export const usePracticeStore = create<PracticeState>((set) => ({
  stats: {
    practiceDates: [],
    totalSeconds: 0,
    signStats: {},
    lastActiveCategoryId: null,
    rachaActual: 0,
    rachaMaxima: 0,
    ultimaFechaLocal: null,
  },
  summary: INITIAL_SUMMARY,
  failedSignIds: [],
  culturalQuizProgress: {},
  hydrated: false,

  hydratePractice: async (isAuth) => {
    const [stats, summary, failedSignIds, culturalQuizProgress] = await Promise.all([
      practiceRepository.getLocalStats(),
      practiceRepository.fetchProfileSummary(isAuth),
      practiceRepository.getFailedSignsQueue(),
      practiceRepository.getCulturalQuizProgress(),
    ]);
    set({
      stats,
      summary,
      failedSignIds,
      culturalQuizProgress,
      hydrated: true,
    });
  },

  recordSession: async (event, isAuth) => {
    const nextStats = await practiceRepository.recordCompletedSession(event);
    const failedSignIds = await practiceRepository.getFailedSignsQueue();
    const localSummary = practiceRepository.computeLocalSummary(nextStats);

    set({
      stats: nextStats,
      summary: localSummary,
      failedSignIds,
    });

    await useSyncStore.getState().refreshPendingCount();
    if (isAuth) {
      await useSyncStore.getState().syncNow(true);
    }
  },

  removeFailedSign: async (senaId) => {
    const failedSignIds = await practiceRepository.removeFromFailedSignsQueue(senaId);
    set({ failedSignIds });
  },

  saveCulturalQuiz: async (slug, score, total) => {
    const culturalQuizProgress = await practiceRepository.saveCulturalQuizResult(
      slug,
      score,
      total,
    );
    set({ culturalQuizProgress });
  },

  refreshSummary: async (isAuth) => {
    const summary = await practiceRepository.fetchProfileSummary(isAuth);
    set({ summary });
  },
}));
