import {
  readJsonStorage,
  STORAGE_KEYS,
  writeJsonStorage,
} from '@/data/local/asyncStorageKeys';
import { supabase } from '@/data/supabase/client';
import {
  enqueuePracticeEvent,
  getOfflineSyncQueue,
  type OfflinePracticeEvent,
} from '@/data/sync/syncWorker';
import type { ResumenPerfil } from '@/data/supabase/types';
import {
  computeStreakFromDates,
  computeStreakUpdate,
  diffCalendarDays,
  resolveManaguaDateKey,
  toManaguaDateKey,
} from '@/utils/dates';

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
  rachaActual: number;
  rachaMaxima: number;
  ultimaFechaLocal: string | null;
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
  rachaActual: 0,
  rachaMaxima: 0,
  ultimaFechaLocal: null,
};

const CALENDAR_DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateKey(value: unknown): value is string {
  return typeof value === 'string' && CALENDAR_DATE_KEY_PATTERN.test(value.trim());
}

function deriveLegacyStreak(practiceDates: readonly string[]): {
  ultimaFechaLocal: string | null;
  rachaActual: number;
  rachaMaxima: number;
} {
  const uniqueDays = Array.from(
    new Set(practiceDates.filter(isValidDateKey).map((key) => key.trim())),
  ).sort();
  if (uniqueDays.length === 0) {
    return { ultimaFechaLocal: null, rachaActual: 0, rachaMaxima: 0 };
  }

  let maxRun = 1;
  let run = 1;
  for (let i = 1; i < uniqueDays.length; i += 1) {
    if (diffCalendarDays(uniqueDays[i - 1], uniqueDays[i]) === 1) {
      run += 1;
      if (run > maxRun) maxRun = run;
    } else {
      run = 1;
    }
  }

  let endingRun = 1;
  for (let i = uniqueDays.length - 1; i > 0; i -= 1) {
    if (diffCalendarDays(uniqueDays[i - 1], uniqueDays[i]) === 1) {
      endingRun += 1;
    } else {
      break;
    }
  }

  return {
    ultimaFechaLocal: uniqueDays[uniqueDays.length - 1],
    rachaActual: endingRun,
    rachaMaxima: Math.max(maxRun, endingRun),
  };
}

export const practiceRepository = {
  async getLocalStats(): Promise<LocalPracticeStats> {
    const raw = await readJsonStorage<Partial<LocalPracticeStats>>(
      STORAGE_KEYS.PRACTICE_STATS,
      DEFAULT_PRACTICE_STATS,
    );
    const practiceDates = Array.isArray(raw.practiceDates)
      ? raw.practiceDates.filter(
          (date): date is string => typeof date === 'string' && date.trim().length > 0,
        )
      : [];
    const storedUltimaFechaLocal = isValidDateKey(raw.ultimaFechaLocal)
      ? raw.ultimaFechaLocal.trim()
      : null;
    const storedRachaActual =
      typeof raw.rachaActual === 'number' && Number.isFinite(raw.rachaActual)
        ? Math.max(0, Math.floor(raw.rachaActual))
        : null;
    const storedRachaMaxima =
      typeof raw.rachaMaxima === 'number' && Number.isFinite(raw.rachaMaxima)
        ? Math.max(0, Math.floor(raw.rachaMaxima))
        : null;

    const legacy =
      storedUltimaFechaLocal === null ||
      storedRachaActual === null ||
      storedRachaMaxima === null
        ? deriveLegacyStreak(practiceDates)
        : null;

    const rachaActual = storedRachaActual ?? legacy?.rachaActual ?? 0;
    const rachaMaxima = Math.max(
      storedRachaMaxima ?? legacy?.rachaMaxima ?? 0,
      rachaActual,
    );
    const ultimaFechaLocal = storedUltimaFechaLocal ?? legacy?.ultimaFechaLocal ?? null;

    return {
      practiceDates,
      totalSeconds:
        typeof raw.totalSeconds === 'number' && Number.isFinite(raw.totalSeconds)
          ? Math.max(0, raw.totalSeconds)
          : 0,
      signStats:
        raw.signStats && typeof raw.signStats === 'object' && !Array.isArray(raw.signStats)
          ? raw.signStats
          : {},
      lastActiveCategoryId:
        typeof raw.lastActiveCategoryId === 'string' ? raw.lastActiveCategoryId : null,
      rachaActual,
      rachaMaxima,
      ultimaFechaLocal,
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
    // Idempotencia por UUID de sesión: un reintento del mismo evento no vuelve a sumar métricas
    const existingQueue = await getOfflineSyncQueue();
    if (existingQueue.some((item) => item.id === event.id)) {
      return this.getLocalStats();
    }

    // Fallo parcial de la cola offline no debe impedir actualizar progreso local ni lanzar
    try {
      await enqueuePracticeEvent(event);
    } catch {
      // Se continúa con estadísticas, racha y cola de repaso locales
    }

    const stats = await this.getLocalStats();
    const dateKey = resolveManaguaDateKey(event.ocurrio_en);
    if (!stats.practiceDates.includes(dateKey)) {
      stats.practiceDates.push(dateKey);
    }
    const rawDuration = Number(event.duracion_segundos);
    const safeDuration =
      Number.isFinite(rawDuration) && rawDuration >= 0 ? rawDuration : 0;
    stats.totalSeconds += safeDuration;
    if (typeof event.categoria_id === 'string' && event.categoria_id.trim()) {
      stats.lastActiveCategoryId = event.categoria_id;
    }

    const streakUpdate = computeStreakUpdate(
      {
        rachaActual: stats.rachaActual,
        rachaMaxima: stats.rachaMaxima,
        ultimaFechaLocal: stats.ultimaFechaLocal,
      },
      dateKey,
    );
    stats.rachaActual = streakUpdate.rachaActual;
    stats.rachaMaxima = streakUpdate.rachaMaxima;
    stats.ultimaFechaLocal = streakUpdate.ultimaFechaLocal;

    let failedQueue: string[];
    try {
      failedQueue = await this.getFailedSignsQueue();
    } catch {
      failedQueue = [];
    }
    const failedQueueSet = new Set(
      failedQueue.filter((id): id is string => typeof id === 'string' && id.trim().length > 0),
    );

    const attempts = Array.isArray(event.intentos) ? event.intentos : [];
    for (const attempt of attempts) {
      if (!attempt || typeof attempt.sena_id !== 'string' || !attempt.sena_id.trim()) {
        continue;
      }
      const senaId = attempt.sena_id.trim();
      const prev = stats.signStats[senaId] ?? { aciertos: 0, fallos: 0 };
      if (attempt.resultado === 'ACIERTO') {
        prev.aciertos += 1;
        failedQueueSet.delete(senaId);
      } else if (
        attempt.resultado === 'FALLO' ||
        attempt.resultado === 'TIMEOUT'
      ) {
        prev.fallos += 1;
        failedQueueSet.add(senaId);
      }
      stats.signStats[senaId] = prev;
    }

    // Tolerancia a fallos parciales de almacenamiento: cada escritura se intenta por separado
    await Promise.allSettled([
      writeJsonStorage(STORAGE_KEYS.PRACTICE_STATS, stats),
      writeJsonStorage(STORAGE_KEYS.FAILED_SIGNS_QUEUE, Array.from(failedQueueSet)),
    ]);

    return stats;
  },

  computeLocalSummary(stats: LocalPracticeStats): ResumenPerfil {
    const values = Object.values(stats.signStats);
    const senas_practicadas = values.filter((v) => v.aciertos >= 1).length;
    const senas_dominadas = values.filter((v) => v.aciertos >= 3).length;
    let racha_actual = 0;
    if (Number.isFinite(stats.rachaActual) && stats.rachaActual > 0) {
      if (stats.ultimaFechaLocal) {
        const diff = diffCalendarDays(stats.ultimaFechaLocal, toManaguaDateKey());
        if (diff !== null && diff >= 0 && diff <= 1) {
          racha_actual = Math.floor(stats.rachaActual);
        }
      } else {
        racha_actual = computeStreakFromDates(stats.practiceDates);
      }
    } else {
      racha_actual = computeStreakFromDates(stats.practiceDates);
    }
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
