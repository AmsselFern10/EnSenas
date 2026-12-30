import {
  readJsonStorage,
  removeStorageItem,
  STORAGE_KEYS,
  writeJsonStorage,
} from '@/data/local/asyncStorageKeys';
import { getSessionEpoch } from '@/data/local/sessionContext';

export type LessonRouteId = 'bases_lsn' | 'comunicacion_diaria';

export interface LessonCompletionEntry {
  lessonId: string;
  routeId: LessonRouteId;
  completedAt: string;
  stepsCompleted: number;
  totalSteps: number;
  cameraCompleted: boolean;
}

export type LessonProgressMap = Record<string, LessonCompletionEntry>;

export function getLessonProgressStorageKey(userId?: string | null): string {
  const cleanUserId = typeof userId === 'string' ? userId.trim() : '';
  return cleanUserId.length > 0
    ? `${STORAGE_KEYS.LESSON_PROGRESS}:${cleanUserId}`
    : STORAGE_KEYS.LESSON_PROGRESS;
}

export function sanitizeLessonProgress(raw: unknown): LessonProgressMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: LessonProgressMap = {};
  for (const [id, entry] of Object.entries(raw as Record<string, unknown>)) {
    const cleanId = typeof id === 'string' ? id.trim() : '';
    if (!cleanId || !entry || typeof entry !== 'object' || Array.isArray(entry)) {
      continue;
    }
    const r = entry as Record<string, unknown>;
    const routeId: LessonRouteId =
      r.routeId === 'comunicacion_diaria' ? 'comunicacion_diaria' : 'bases_lsn';
    const completedAt =
      typeof r.completedAt === 'string' && r.completedAt.trim().length > 0
        ? r.completedAt.trim()
        : '';
    const stepsCompleted =
      typeof r.stepsCompleted === 'number' && Number.isFinite(r.stepsCompleted)
        ? Math.max(0, Math.floor(r.stepsCompleted))
        : 0;
    const totalSteps =
      typeof r.totalSteps === 'number' && Number.isFinite(r.totalSteps)
        ? Math.max(1, Math.floor(r.totalSteps))
        : 1;
    if (!completedAt) continue;
    clean[cleanId] = {
      lessonId: cleanId,
      routeId,
      completedAt,
      stepsCompleted: Math.min(stepsCompleted, totalSteps),
      totalSteps,
      cameraCompleted: r.cameraCompleted === true,
    };
  }
  return clean;
}

export const lessonProgressRepository = {
  async getLessonProgress(userId?: string | null): Promise<LessonProgressMap> {
    const key = getLessonProgressStorageKey(userId);
    const raw = await readJsonStorage<unknown>(key, {});
    return sanitizeLessonProgress(raw);
  },

  async saveLessonCompletion(
    entry: LessonCompletionEntry,
    userId?: string | null,
  ): Promise<LessonProgressMap> {
    const epoch = getSessionEpoch();
    const key = getLessonProgressStorageKey(userId);
    const current = await this.getLessonProgress(userId);
    const prev = current[entry.lessonId];
    const next: LessonProgressMap = {
      ...current,
      [entry.lessonId]: {
        lessonId: entry.lessonId,
        routeId: entry.routeId,
        completedAt: entry.completedAt,
        stepsCompleted: Math.max(0, Math.min(entry.stepsCompleted, entry.totalSteps)),
        totalSteps: Math.max(1, entry.totalSteps),
        cameraCompleted: Boolean(entry.cameraCompleted || prev?.cameraCompleted),
      },
    };
    if (epoch !== getSessionEpoch()) {
      return current;
    }
    await writeJsonStorage(key, next);
    return next;
  },

  /**
   * Migra el progreso de lecciones de invitado hacia la cuenta autenticada
   * fusionando por fecha `completedAt` más reciente y preservando `cameraCompleted`.
   * Totalmente aislado de `OFFLINE_SYNC_QUEUE`.
   */
  async migrateGuestLessonProgress(userId: string): Promise<LessonProgressMap> {
    const cleanUserId = typeof userId === 'string' ? userId.trim() : '';
    if (!cleanUserId) return this.getLessonProgress(null);

    const guestKey = getLessonProgressStorageKey(null);
    const userKey = getLessonProgressStorageKey(cleanUserId);
    const [guestRaw, userProgress] = await Promise.all([
      readJsonStorage<unknown>(guestKey, {}),
      this.getLessonProgress(cleanUserId),
    ]);
    const guestProgress = sanitizeLessonProgress(guestRaw);
    if (Object.keys(guestProgress).length === 0) {
      return userProgress;
    }

    const merged: LessonProgressMap = { ...userProgress };
    for (const [id, entry] of Object.entries(guestProgress)) {
      const existing = merged[id];
      const existingMs = existing ? Date.parse(existing.completedAt) : Number.NaN;
      const guestMs = Date.parse(entry.completedAt);
      if (
        !existing ||
        !Number.isFinite(existingMs) ||
        (Number.isFinite(guestMs) && guestMs >= existingMs)
      ) {
        merged[id] = {
          ...entry,
          cameraCompleted: Boolean(
            entry.cameraCompleted || existing?.cameraCompleted,
          ),
        };
      } else if (entry.cameraCompleted && !existing.cameraCompleted) {
        merged[id] = { ...existing, cameraCompleted: true };
      }
    }

    await writeJsonStorage(userKey, merged);
    await removeStorageItem(guestKey).catch(() => {});
    return merged;
  },
};
