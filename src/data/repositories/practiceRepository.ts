import {
  readJsonStorage,
  STORAGE_KEYS,
  writeJsonStorage,
} from '@/data/local/asyncStorageKeys';
import { supabase } from '@/data/supabase/client';
import {
  enqueuePracticeEvent,
  type OfflinePracticeEvent,
} from '@/data/sync/syncWorker';
import type { ResumenPerfil } from '@/data/supabase/types';
import { computeStreakFromDates, toManaguaDateKey } from '@/utils/dates';

export type { OfflinePracticeEvent };

export interface LocalSignStat {
  aciertos: number;
  fallos: number;
}

export interface LocalPracticeStats {
  practiceDates: string[];
  totalSeconds: number;
  signStats: Record<string, LocalSignStat>;
  lastActiveCategoryId: string | null;
}

export interface CulturalQuizProgress {
  [articleSlug: string]: {
    score: number;
    total: number;
    completedAt: string;
  };
}

const DEFAULT_PRACTICE_STATS: LocalPracticeStats = {
  practiceDates: [],
  totalSeconds: 0,
  signStats: {},
  lastActiveCategoryId: null,
};

export const practiceRepository = {
  async getLocalStats(): Promise<LocalPracticeStats> {
    const raw = await readJsonStorage<Partial<LocalPracticeStats>>(
      STORAGE_KEYS.PRACTICE_STATS,
      DEFAULT_PRACTICE_STATS,
    );
    return {
      practiceDates: Array.isArray(raw.practiceDates) ? raw.practiceDates : [],
      totalSeconds: typeof raw.totalSeconds === 'number' ? raw.totalSeconds : 0,
      signStats: raw.signStats && typeof raw.signStats === 'object' ? raw.signStats : {},
      lastActiveCategoryId:
        typeof raw.lastActiveCategoryId === 'string' ? raw.lastActiveCategoryId : null,
    };
  },

  async getFailedSignsQueue(): Promise<string[]> {
    const raw = await readJsonStorage<unknown>(STORAGE_KEYS.FAILED_SIGNS_QUEUE, []);
    return Array.isArray(raw) ? (raw as string[]) : [];
  },

  async removeFromFailedSignsQueue(senaId: string): Promise<string[]> {
    const queue = await this.getFailedSignsQueue();
    const next = queue.filter((id) => id !== senaId);
    await writeJsonStorage(STORAGE_KEYS.FAILED_SIGNS_QUEUE, next);
    return next;
  },

  async recordCompletedSession(event: OfflinePracticeEvent): Promise<LocalPracticeStats> {
    await enqueuePracticeEvent(event);

    const stats = await this.getLocalStats();
    const dateKey = toManaguaDateKey(event.ocurrio_en);
    if (!stats.practiceDates.includes(dateKey)) {
      stats.practiceDates.push(dateKey);
    }
    stats.totalSeconds += Math.max(0, event.duracion_segundos);
    if (event.categoria_id) {
      stats.lastActiveCategoryId = event.categoria_id;
    }

    const failedQueue = new Set(await this.getFailedSignsQueue());
    for (const attempt of event.intentos) {
      const prev = stats.signStats[attempt.sena_id] ?? { aciertos: 0, fallos: 0 };
      if (attempt.resultado === 'ACIERTO') {
        prev.aciertos += 1;
        failedQueue.delete(attempt.sena_id);
      } else {
        prev.fallos += 1;
        failedQueue.add(attempt.sena_id);
      }
      stats.signStats[attempt.sena_id] = prev;
    }

    await Promise.all([
      writeJsonStorage(STORAGE_KEYS.PRACTICE_STATS, stats),
      writeJsonStorage(STORAGE_KEYS.FAILED_SIGNS_QUEUE, Array.from(failedQueue)),
    ]);

    return stats;
  },

  computeLocalSummary(stats: LocalPracticeStats): ResumenPerfil {
    const values = Object.values(stats.signStats);
    const senas_practicadas = values.filter((v) => v.aciertos >= 1).length;
    const senas_dominadas = values.filter((v) => v.aciertos >= 3).length;
    const racha_actual = computeStreakFromDates(stats.practiceDates);
    return {
      senas_practicadas,
      senas_dominadas,
      racha_actual,
      tiempo_total_segundos: stats.totalSeconds,
    };
  },

  async fetchProfileSummary(isAuth: boolean): Promise<ResumenPerfil> {
    const localStats = await this.getLocalStats();
    const localSummary = this.computeLocalSummary(localStats);

    if (!isAuth || !supabase) {
      return localSummary;
    }

    try {
      const { data, error } = await supabase.rpc('resumen_perfil');
      if (error || !data || data.length === 0) {
        return localSummary;
      }
      const row = data[0];
      return {
        senas_practicadas: Math.max(row.senas_practicadas, localSummary.senas_practicadas),
        senas_dominadas: Math.max(row.senas_dominadas, localSummary.senas_dominadas),
        racha_actual: Math.max(row.racha_actual, localSummary.racha_actual),
        tiempo_total_segundos: Math.max(
          row.tiempo_total_segundos,
          localSummary.tiempo_total_segundos,
        ),
      };
    } catch {
      return localSummary;
    }
  },

  async getCulturalQuizProgress(): Promise<CulturalQuizProgress> {
    const raw = await readJsonStorage<unknown>(STORAGE_KEYS.CULTURAL_QUIZ_PROGRESS, {});
    return raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as CulturalQuizProgress)
      : {};
  },

  async saveCulturalQuizResult(
    articleSlug: string,
    score: number,
    total: number,
  ): Promise<CulturalQuizProgress> {
    const current = await this.getCulturalQuizProgress();
    const next: CulturalQuizProgress = {
      ...current,
      [articleSlug]: {
        score,
        total,
        completedAt: new Date().toISOString(),
      },
    };
    await writeJsonStorage(STORAGE_KEYS.CULTURAL_QUIZ_PROGRESS, next);
    return next;
  },
};
