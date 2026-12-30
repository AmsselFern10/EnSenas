import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  readJsonStorage,
  removeStorageItem,
  STORAGE_KEYS,
  writeJsonStorage,
} from '@/data/local/asyncStorageKeys';
import { getSessionEpoch } from '@/data/local/sessionContext';
import { supabase } from '@/data/supabase/client';
import { withQueryTimeout } from '@/data/supabase/queryTimeout';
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
  aciertosCamara?: number;
  fallos: number;
}

export function isCameraActivity(tipoActividad: string | null | undefined): boolean {
  return tipoActividad === 'CAMARA' || tipoActividad === 'CAMARA_DELETREO';
}

export interface LocalPracticeStats {
  practiceDates: string[];
  totalSeconds: number;
  signStats: Record<string, LocalSignStat>;
  lastActiveCategoryId: string | null;
  rachaActual: number;
  rachaMaxima: number;
  ultimaFechaLocal: string | null;
  /**
   * Ring buffer local (últimos 200 UUID) para idempotencia durable incluso
   * después de drenar `@offline_sync_queue`.
   */
  recordedSessionIds?: string[];
}

const MAX_RECORDED_SESSION_IDS = 200;

export interface CulturalQuizEntry {
  score: number;
  total: number;
  completedAt: string;
}

export interface CulturalQuizProgress {
  [articleSlug: string]: CulturalQuizEntry;
}

export function getCulturalQuizProgressStorageKey(
  userId?: string | null,
): string {
  const cleanUserId = typeof userId === 'string' ? userId.trim() : '';
  return cleanUserId.length > 0
    ? `${STORAGE_KEYS.CULTURAL_QUIZ_PROGRESS}:${cleanUserId}`
    : STORAGE_KEYS.CULTURAL_QUIZ_PROGRESS;
}

export function sanitizeCulturalQuizProgress(
  raw: unknown,
): CulturalQuizProgress {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: CulturalQuizProgress = {};
  for (const [slug, entry] of Object.entries(
    raw as Record<string, unknown>,
  )) {
    const cleanSlug = typeof slug === 'string' ? slug.trim() : '';
    if (!cleanSlug) continue;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    const score = record.score;
    const total = record.total;
    const completedAt = record.completedAt;
    if (
      typeof score !== 'number' ||
      !Number.isInteger(score) ||
      score < 0 ||
      typeof total !== 'number' ||
      !Number.isInteger(total) ||
      total <= 0 ||
      score > total ||
      typeof completedAt !== 'string' ||
      completedAt.trim().length === 0
    ) {
      continue;
    }
    clean[cleanSlug] = {
      score,
      total,
      completedAt: completedAt.trim(),
    };
  }
  return clean;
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

function toSafeNonNegativeInt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0;
}

function sanitizeSignStats(
  raw: unknown,
): Record<string, LocalSignStat> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: Record<string, LocalSignStat> = {};
  for (const [rawId, rawEntry] of Object.entries(raw as Record<string, unknown>)) {
    const senaId = typeof rawId === 'string' ? rawId.trim() : '';
    if (!senaId) continue;
    if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
      continue;
    }
    const entry = rawEntry as Record<string, unknown>;
    const rawAciertos = entry.aciertos;
    const rawAciertosCamara = entry.aciertosCamara;
    const rawFallos = entry.fallos;
    const hasAciertos =
      typeof rawAciertos === 'number' && Number.isFinite(rawAciertos);
    const hasAciertosCamara =
      typeof rawAciertosCamara === 'number' && Number.isFinite(rawAciertosCamara);
    const hasFallos =
      typeof rawFallos === 'number' && Number.isFinite(rawFallos);
    if (!hasAciertos && !hasAciertosCamara && !hasFallos) continue;
    clean[senaId] = {
      aciertos: hasAciertos ? Math.max(0, Math.floor(rawAciertos as number)) : 0,
      aciertosCamara: hasAciertosCamara
        ? Math.max(0, Math.floor(rawAciertosCamara as number))
        : 0,
      fallos: hasFallos ? Math.max(0, Math.floor(rawFallos as number)) : 0,
    };
  }
  return clean;
}

/**
 * Sanea cualquier JSON parcial o legado de `@practice_stats` sin lanzar
 * excepciones y sin dejar entrar entradas corruptas en `signStats`.
 */
export function sanitizeLocalPracticeStats(raw: unknown): LocalPracticeStats {
  const source =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const practiceDates = Array.isArray(source.practiceDates)
    ? Array.from(
        new Set(
          source.practiceDates
            .filter(
              (date): date is string =>
                typeof date === 'string' && date.trim().length > 0,
            )
            .map((date) => date.trim()),
        ),
      )
    : [];
  const storedUltimaFechaLocal = isValidDateKey(source.ultimaFechaLocal)
    ? source.ultimaFechaLocal.trim()
    : null;
  const storedRachaActual =
    typeof source.rachaActual === 'number' &&
    Number.isFinite(source.rachaActual)
      ? Math.max(0, Math.floor(source.rachaActual))
      : null;
  const storedRachaMaxima =
    typeof source.rachaMaxima === 'number' &&
    Number.isFinite(source.rachaMaxima)
      ? Math.max(0, Math.floor(source.rachaMaxima))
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
  const ultimaFechaLocal =
    storedUltimaFechaLocal ?? legacy?.ultimaFechaLocal ?? null;

  const recordedSessionIds = Array.isArray(source.recordedSessionIds)
    ? Array.from(
        new Set(
          source.recordedSessionIds.filter(
            (id): id is string => typeof id === 'string' && id.trim().length > 0,
          ),
        ),
      ).slice(-MAX_RECORDED_SESSION_IDS)
    : [];

  return {
    practiceDates,
    totalSeconds:
      typeof source.totalSeconds === 'number' &&
      Number.isFinite(source.totalSeconds)
        ? Math.max(0, source.totalSeconds)
        : 0,
    signStats: sanitizeSignStats(source.signStats),
    lastActiveCategoryId:
      typeof source.lastActiveCategoryId === 'string'
        ? source.lastActiveCategoryId
        : null,
    rachaActual,
    rachaMaxima,
    ultimaFechaLocal,
    recordedSessionIds,
  };
}

async function backupCorruptedPracticeStats(raw: string): Promise<void> {
  try {
    await writeJsonStorage(STORAGE_KEYS.PRACTICE_STATS_BACKUP, {
      corruptedAt: new Date().toISOString(),
      raw: raw.slice(0, 100_000),
    });
  } catch {
    // La copia de resguardo es best-effort; nunca debe impedir continuar.
  }
}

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
    let rawString: string | null = null;
    try {
      rawString = await AsyncStorage.getItem(STORAGE_KEYS.PRACTICE_STATS);
    } catch {
      return sanitizeLocalPracticeStats(DEFAULT_PRACTICE_STATS);
    }
    if (!rawString) {
      return sanitizeLocalPracticeStats(DEFAULT_PRACTICE_STATS);
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawString);
    } catch {
      await backupCorruptedPracticeStats(rawString);
      return sanitizeLocalPracticeStats(DEFAULT_PRACTICE_STATS);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      await backupCorruptedPracticeStats(rawString);
      return sanitizeLocalPracticeStats(DEFAULT_PRACTICE_STATS);
    }
    return sanitizeLocalPracticeStats(parsed);
  },

  async getFailedSignsQueue(): Promise<string[]> {
    const raw = await readJsonStorage<unknown>(STORAGE_KEYS.FAILED_SIGNS_QUEUE, []);
    if (!Array.isArray(raw)) return [];
    return Array.from(
      new Set(
        raw
          .filter((id): id is string => typeof id === 'string')
          .map((id) => id.trim())
          .filter((id) => id.length > 0),
      ),
    );
  },

  async removeFromFailedSignsQueue(senaId: string): Promise<string[]> {
    const queue = await this.getFailedSignsQueue();
    const next = queue.filter((id) => id !== senaId);
    await writeJsonStorage(STORAGE_KEYS.FAILED_SIGNS_QUEUE, next);
    return next;
  },

  async recordCompletedSession(
    event: OfflinePracticeEvent,
    ownerId?: string | null,
  ): Promise<LocalPracticeStats> {
    const epoch = getSessionEpoch();
    // Idempotencia durable por UUID de sesión: evita doble conteo tanto mientras
    // está en cola como después de haber sido drenada.
    const [existingQueue, currentStats] = await Promise.all([
      getOfflineSyncQueue(),
      this.getLocalStats(),
    ]);
    if (epoch !== getSessionEpoch()) {
      return currentStats;
    }
    const alreadyRecorded =
      existingQueue.some((item) => item.id === event.id) ||
      Boolean(currentStats.recordedSessionIds?.includes(event.id));
    if (alreadyRecorded) {
      return currentStats;
    }

    const cleanOwner =
      typeof ownerId === 'string' && ownerId.trim().length > 0
        ? ownerId.trim()
        : typeof event.owner_id === 'string' && event.owner_id.trim().length > 0
          ? event.owner_id.trim()
          : null;
    const ownedEvent: OfflinePracticeEvent = cleanOwner
      ? { ...event, owner_id: cleanOwner }
      : event;

    // Fallo parcial de la cola offline no debe impedir actualizar progreso local ni lanzar
    let enqueueSucceeded = false;
    try {
      await enqueuePracticeEvent(ownedEvent, cleanOwner);
      enqueueSucceeded = true;
    } catch {
      // Se continúa con estadísticas, racha y cola de repaso locales
    }
    if (!enqueueSucceeded) {
      return currentStats;
    }

    const stats = currentStats;
    const dateKey = resolveManaguaDateKey(event.ocurrio_en);
    if (!stats.practiceDates.includes(dateKey)) {
      stats.practiceDates.push(dateKey);
    }
    const rawDuration = Number(event.duracion_segundos);
    const safeDuration =
      Number.isFinite(rawDuration) && rawDuration >= 0
        ? Math.min(7200, rawDuration)
        : 0;
    stats.totalSeconds += safeDuration;
    const prevRecorded = Array.isArray(stats.recordedSessionIds)
      ? stats.recordedSessionIds
      : [];
    stats.recordedSessionIds = [...prevRecorded, event.id].slice(
      -MAX_RECORDED_SESSION_IDS,
    );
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
    const fromCamera = isCameraActivity(event.tipo_actividad);
    for (const attempt of attempts) {
      if (!attempt || typeof attempt.sena_id !== 'string' || !attempt.sena_id.trim()) {
        continue;
      }
      const senaId = attempt.sena_id.trim();
      const prev = stats.signStats[senaId] ?? {
        aciertos: 0,
        aciertosCamara: 0,
        fallos: 0,
      };
      if (attempt.resultado === 'ACIERTO') {
        prev.aciertos += 1;
        if (fromCamera) {
          prev.aciertosCamara = (prev.aciertosCamara ?? 0) + 1;
        }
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

    // La sesión pudo cerrarse durante las lecturas: no escribir datos de la cuenta anterior.
    if (epoch !== getSessionEpoch()) {
      return stats;
    }

    // Tolerancia a fallos parciales de almacenamiento: cada escritura se intenta por separado
    await Promise.allSettled([
      writeJsonStorage(STORAGE_KEYS.PRACTICE_STATS, stats),
      writeJsonStorage(STORAGE_KEYS.FAILED_SIGNS_QUEUE, Array.from(failedQueueSet)),
    ]);

    return stats;
  },

  computeLocalSummary(
    stats: LocalPracticeStats,
    activeSenaIds?: ReadonlySet<string> | readonly string[] | null,
  ): ResumenPerfil {
    const allowedIds =
      activeSenaIds === undefined || activeSenaIds === null
        ? null
        : activeSenaIds instanceof Set
          ? activeSenaIds
          : new Set(activeSenaIds);
    const values = Object.entries(stats.signStats)
      .filter(([senaId]) => allowedIds === null || allowedIds.has(senaId))
      .map(([, value]) => value);
    const senas_practicadas = values.filter(
      (v) => (v.aciertosCamara ?? 0) >= 1,
    ).length;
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

  async hydrateSignStatsFromCloud(isAuth: boolean): Promise<LocalPracticeStats> {
    const epoch = getSessionEpoch();
    const localStats = await this.getLocalStats();
    if (!isAuth || !supabase) {
      return localStats;
    }
    try {
      const { data, error } = await withQueryTimeout(
        supabase
          .from('v_progreso_senas')
          .select('sena_id, aciertos_juego, aciertos_camara, fallos'),
        8_000,
      );
      if (error || !Array.isArray(data) || data.length === 0) {
        return localStats;
      }
      if (epoch !== getSessionEpoch()) {
        return localStats;
      }
      const mergedSignStats: Record<string, LocalSignStat> = {
        ...localStats.signStats,
      };
      let changed = false;
      for (const row of data) {
        const senaId =
          row && typeof row.sena_id === 'string' ? row.sena_id.trim() : '';
        if (!senaId) continue;
        const remoteCamara = toSafeNonNegativeInt(Number(row.aciertos_camara));
        const remoteJuego = toSafeNonNegativeInt(Number(row.aciertos_juego));
        const remoteFallos = toSafeNonNegativeInt(Number(row.fallos));
        const prev = mergedSignStats[senaId] ?? {
          aciertos: 0,
          aciertosCamara: 0,
          fallos: 0,
        };
        const next: LocalSignStat = {
          aciertos: Math.max(prev.aciertos, remoteJuego + remoteCamara),
          aciertosCamara: Math.max(prev.aciertosCamara ?? 0, remoteCamara),
          fallos: Math.max(prev.fallos, remoteFallos),
        };
        if (
          next.aciertos !== prev.aciertos ||
          next.aciertosCamara !== (prev.aciertosCamara ?? 0) ||
          next.fallos !== prev.fallos ||
          !mergedSignStats[senaId]
        ) {
          mergedSignStats[senaId] = next;
          changed = true;
        }
      }
      if (!changed) {
        return localStats;
      }
      const nextStats: LocalPracticeStats = {
        ...localStats,
        signStats: mergedSignStats,
      };
      await writeJsonStorage(STORAGE_KEYS.PRACTICE_STATS, nextStats).catch(
        () => {},
      );
      return nextStats;
    } catch {
      return localStats;
    }
  },

  async fetchProfileSummary(
    isAuth: boolean,
    activeSenaIds?: ReadonlySet<string> | readonly string[] | null,
  ): Promise<ResumenPerfil> {
    const localStats = await this.getLocalStats();
    const localSummary = this.computeLocalSummary(localStats, activeSenaIds);

    if (!isAuth || !supabase) {
      return localSummary;
    }

    try {
      const { data, error } = await withQueryTimeout(
        supabase.rpc('resumen_perfil'),
        8_000,
      );
      if (error || !data || data.length === 0) {
        return localSummary;
      }
      const row = data[0];
      // La nube es la fuente autoritativa cuando está disponible. No se mezcla
      // con Math.max porque ocultaría desincronizaciones reales entre cuentas.
      return {
        senas_practicadas: Math.max(
          0,
          Math.floor(Number(row.senas_practicadas) || 0),
        ),
        senas_dominadas: Math.max(0, Math.floor(Number(row.senas_dominadas) || 0)),
        racha_actual: Math.max(0, Math.floor(Number(row.racha_actual) || 0)),
        tiempo_total_segundos: Math.max(
          0,
          Math.floor(Number(row.tiempo_total_segundos) || 0),
        ),
      };
    } catch {
      return localSummary;
    }
  },

  async getCulturalQuizProgress(
    userId?: string | null,
  ): Promise<CulturalQuizProgress> {
    const key = getCulturalQuizProgressStorageKey(userId);
    const raw = await readJsonStorage<unknown>(key, {});
    return sanitizeCulturalQuizProgress(raw);
  },

  /**
   * Migra el progreso de quizzes culturales realizado como invitado a la clave
   * privada `@cultural_quiz_progress:<userId>`, fusionando por fecha más reciente
   * y limpiando la clave de invitado solo tras escribir correctamente la cuenta.
   */
  async migrateGuestCulturalQuizProgress(
    userId: string,
  ): Promise<CulturalQuizProgress> {
    const cleanUserId = typeof userId === 'string' ? userId.trim() : '';
    if (!cleanUserId) return this.getCulturalQuizProgress(null);
    const guestKey = getCulturalQuizProgressStorageKey(null);
    const userKey = getCulturalQuizProgressStorageKey(cleanUserId);
    const [guestRaw, userProg] = await Promise.all([
      readJsonStorage<unknown>(guestKey, {}),
      this.getCulturalQuizProgress(cleanUserId),
    ]);
    const guestProgress = sanitizeCulturalQuizProgress(guestRaw);
    if (Object.keys(guestProgress).length === 0) {
      return userProg;
    }
    const merged: CulturalQuizProgress = { ...userProg };
    for (const [slug, entry] of Object.entries(guestProgress)) {
      const existing = merged[slug];
      const existingMs = existing ? Date.parse(existing.completedAt) : Number.NaN;
      const guestMs = Date.parse(entry.completedAt);
      if (
        !existing ||
        !Number.isFinite(existingMs) ||
        (Number.isFinite(guestMs) && guestMs >= existingMs)
      ) {
        merged[slug] = entry;
      }
    }
    await writeJsonStorage(userKey, merged);
    await removeStorageItem(guestKey).catch(() => {});
    return merged;
  },

  async saveCulturalQuizResult(
    articleSlug: string,
    score: number,
    total: number,
    userId?: string | null,
  ): Promise<CulturalQuizProgress> {
    const epoch = getSessionEpoch();
    const key = getCulturalQuizProgressStorageKey(userId);
    const current = await this.getCulturalQuizProgress(userId);
    if (epoch !== getSessionEpoch()) {
      return current;
    }
    const safeTotal =
      typeof total === 'number' && Number.isInteger(total) && total > 0
        ? total
        : 0;
    const safeScore =
      typeof score === 'number' &&
      Number.isInteger(score) &&
      score >= 0 &&
      score <= safeTotal
        ? score
        : 0;
    if (safeTotal === 0) {
      return current;
    }
    const cleanSlug = typeof articleSlug === 'string' ? articleSlug.trim() : '';
    if (!cleanSlug) return current;
    const next: CulturalQuizProgress = {
      ...current,
      [cleanSlug]: {
        score: safeScore,
        total: safeTotal,
        completedAt: new Date().toISOString(),
      },
    };
    if (epoch !== getSessionEpoch()) {
      return current;
    }
    await writeJsonStorage(key, next);
    return next;
  },
};
