import { useEffect, useRef, useState } from 'react';
import { practiceRepository } from '@/data/repositories/practiceRepository';
import type {
  OfflineAttemptItem,
  OfflinePracticeEvent,
} from '@/data/sync/syncWorker';
import type { ResultadoIntento } from '@/data/supabase/types';
import { usePracticeStore } from '@/store/usePracticeStore';
import { useSyncStore } from '@/store/useSyncStore';
import {
  computeStreakUpdate,
  resolveManaguaDateKey,
  type StreakState,
  type StreakUpdateReason,
  type StreakUpdateResult,
} from '@/utils/dates';
import { generateUuidV4 } from '@/utils/uuid';
import type { PracticeActivityMode } from '../constants/practiceModes';
import type { RoundAttemptRecord } from '../engines/types';

export {
  computeStreakUpdate,
  resolveManaguaDateKey,
  type StreakState,
  type StreakUpdateReason,
  type StreakUpdateResult,
};

export interface BuildCompletedPracticeEventInput {
  sessionId: string;
  gameMode: PracticeActivityMode;
  categoryId?: string | null;
  withTimer: boolean;
  occurredAt?: string | null;
  durationSeconds: number;
  attempts: readonly RoundAttemptRecord[];
  dispositivoModelo?: string | null;
}

/**
 * Construye el evento local de una sesión completada con el contrato oficial
 * de `sesiones_practica` (sin `dificultad` ni columnas nuevas):
 * UUID v4 del cliente, `con_temporizador`, `ocurrio_en`, `fecha_local`
 * derivada en America/Managua (UTC-6) y `duracion_segundos` saneada.
 */
export function buildCompletedPracticeEvent(
  input: BuildCompletedPracticeEventInput,
): OfflinePracticeEvent {
  const rawSessionId =
    typeof input.sessionId === 'string' ? input.sessionId.trim() : '';
  const sessionId = rawSessionId || generateUuidV4();

  const rawOccurredAt =
    typeof input.occurredAt === 'string' ? input.occurredAt.trim() : '';
  let occurredAt: string;
  if (rawOccurredAt.length > 0 && !Number.isNaN(new Date(rawOccurredAt).getTime())) {
    occurredAt = rawOccurredAt;
  } else {
    occurredAt = new Date().toISOString();
  }
  const fechaLocal = resolveManaguaDateKey(occurredAt);

  const rawDuration = Number(input.durationSeconds);
  const durationSeconds =
    Number.isFinite(rawDuration) && rawDuration >= 0
      ? Math.min(7200, Math.round(rawDuration))
      : 0;

  const categoriaId =
    typeof input.categoryId === 'string' && input.categoryId.trim().length > 0
      ? input.categoryId.trim()
      : null;
  const dispositivoModelo =
    typeof input.dispositivoModelo === 'string' &&
    input.dispositivoModelo.trim().length > 0
      ? input.dispositivoModelo.trim()
      : null;

  const attempts = Array.isArray(input.attempts) ? input.attempts : [];
  const intentos: OfflineAttemptItem[] = [];

  for (const attempt of attempts) {
    if (!attempt || typeof attempt.senaId !== 'string') continue;
    const senaId = attempt.senaId.trim();
    if (!senaId) continue;

    const resultadoRaw = attempt.resultado;
    if (
      resultadoRaw !== 'ACIERTO' &&
      resultadoRaw !== 'FALLO' &&
      resultadoRaw !== 'TIMEOUT'
    ) {
      continue;
    }
    const resultado: ResultadoIntento = resultadoRaw;

    const rawTiempo = attempt.tiempoMs;
    const tiempoMs =
      typeof rawTiempo === 'number' && Number.isFinite(rawTiempo) && rawTiempo >= 0
        ? Math.round(rawTiempo)
        : 0;

    intentos.push({
      id: generateUuidV4(),
      sena_id: senaId,
      resultado,
      tiempo_ms: tiempoMs,
      confianza_ia: null,
      version_modelo_id: null,
      ocurrio_en: occurredAt,
    });
  }

  return {
    id: sessionId,
    tipo_actividad: input.gameMode,
    categoria_id: categoriaId,
    ocurrio_en: occurredAt,
    fecha_local: fechaLocal,
    duracion_segundos: durationSeconds,
    con_temporizador: Boolean(input.withTimer),
    dispositivo_modelo: dispositivoModelo,
    intentos,
  };
}

export interface GamePersistenceGuard {
  hasHandled: (sessionId: string) => boolean;
  tryMarkHandled: (sessionId: string) => boolean;
  reset: () => void;
}

export function createGamePersistenceGuard(): GamePersistenceGuard {
  const handled = new Set<string>();
  return {
    hasHandled: (sessionId: string) => handled.has(sessionId),
    tryMarkHandled: (sessionId: string) => {
      const normalized = typeof sessionId === 'string' ? sessionId.trim() : '';
      if (!normalized || handled.has(normalized)) return false;
      handled.add(normalized);
      return true;
    },
    reset: () => {
      handled.clear();
    },
  };
}

/**
 * Ejecuta la persistencia una única vez por sesión completada. Si la ronda no
 * terminó (salida temprana), no dispara nada. Re-renders o dobles llamadas con
 * el mismo `sessionId` se ignoran de forma síncrona.
 */
export function runCompletionPersistenceOnce<T>(
  completed: boolean,
  sessionId: string,
  guard: GamePersistenceGuard,
  persist: (normalizedSessionId: string) => Promise<T>,
): Promise<T> | null {
  if (!completed) return null;
  const normalized =
    typeof sessionId === 'string' ? sessionId.trim() : '';
  if (!normalized) return null;
  if (!guard.tryMarkHandled(normalized)) return null;
  return persist(normalized);
}

export interface PersistCompletedPracticeSessionInput
  extends BuildCompletedPracticeEventInput {
  isAuth: boolean;
  isOnline: boolean;
}

export interface GamePersistenceResult {
  sessionId: string;
  event: OfflinePracticeEvent;
  persisted: boolean;
  streak: StreakState;
  failedSignIds: string[];
}

const persistenceBySessionId = new Map<
  string,
  Promise<GamePersistenceResult>
>();

/**
 * Persiste localmente una sesión completada de forma idempotente:
 * - Guarda el evento en `@offline_sync_queue` y actualiza estadísticas/racha UTC-6.
 * - Mantiene `@failed_signs_queue` sin duplicados para FALLO/TIMEOUT.
 * - Si hay cuenta autenticada y conexión, dispara el drenado en segundo plano
 *   sin bloquear ni fallar la vista de resultados.
 * - Tolera fallos de almacenamiento o red sin lanzar excepciones.
 */
export function persistCompletedPracticeSession(
  input: PersistCompletedPracticeSessionInput,
): Promise<GamePersistenceResult> {
  const rawSessionId =
    typeof input.sessionId === 'string' ? input.sessionId.trim() : '';
  const normalizedSessionId = rawSessionId || generateUuidV4();

  const existing = persistenceBySessionId.get(normalizedSessionId);
  if (existing) return existing;

  const task = (async (): Promise<GamePersistenceResult> => {
    const event = buildCompletedPracticeEvent({
      ...input,
      sessionId: normalizedSessionId,
    });

    let persisted = false;
    try {
      await usePracticeStore.getState().recordSession(event, false);
      persisted = true;
    } catch {
      persisted = false;
    }

    let failedSignIds: string[] = [];
    try {
      failedSignIds = await practiceRepository.getFailedSignsQueue();
    } catch {
      failedSignIds = [];
    }

    const stats = usePracticeStore.getState().stats;
    const streak: StreakState = {
      rachaActual: Number.isFinite(stats.rachaActual)
        ? Math.max(0, Math.floor(stats.rachaActual))
        : 0,
      rachaMaxima: Number.isFinite(stats.rachaMaxima)
        ? Math.max(0, Math.floor(stats.rachaMaxima))
        : 0,
      ultimaFechaLocal:
        typeof stats.ultimaFechaLocal === 'string'
          ? stats.ultimaFechaLocal
          : null,
    };

    if (input.isAuth && input.isOnline) {
      void Promise.resolve()
        .then(() => useSyncStore.getState().syncNow(true))
        .catch(() => {});
    }

    return {
      sessionId: normalizedSessionId,
      event,
      persisted,
      streak,
      failedSignIds,
    };
  })();

  persistenceBySessionId.set(normalizedSessionId, task);
  return task;
}

export interface UseGamePersistenceParams {
  completed: boolean;
  sessionId: string;
  gameMode: PracticeActivityMode;
  categoryId?: string | null;
  withTimer: boolean;
  attempts: readonly RoundAttemptRecord[];
  startedAtMs: number;
  isAuth: boolean;
  isOnline: boolean;
  occurredAt?: string;
  durationSeconds?: number;
}

export interface GamePersistenceSnapshot {
  sessionId: string | null;
  status: 'idle' | 'saving' | 'saved';
  persisted: boolean;
  streak: StreakState;
  failedSignIds: string[];
}

const INITIAL_SNAPSHOT: GamePersistenceSnapshot = {
  sessionId: null,
  status: 'idle',
  persisted: false,
  streak: {
    rachaActual: 0,
    rachaMaxima: 0,
    ultimaFechaLocal: null,
  },
  failedSignIds: [],
};

/**
 * Hook de persistencia para la pantalla 2.3:
 * - Se dispara solo cuando `completed === true`.
 * - Guard síncrono en `ref` por `sessionId` para no duplicar guardados.
 * - Guarda en segundo plano y tolera ausencia de red o errores de almacenamiento.
 */
export function useGamePersistence({
  completed,
  sessionId,
  gameMode,
  categoryId,
  withTimer,
  attempts,
  startedAtMs,
  isAuth,
  isOnline,
  occurredAt,
  durationSeconds,
}: UseGamePersistenceParams): GamePersistenceSnapshot {
  const guardRef = useRef<GamePersistenceGuard>(createGamePersistenceGuard());
  const mountedRef = useRef<boolean>(true);
  const [snapshot, setSnapshot] =
    useState<GamePersistenceSnapshot>(INITIAL_SNAPSHOT);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const task = runCompletionPersistenceOnce(
      completed,
      sessionId,
      guardRef.current,
      (normalizedSessionId) => {
        const nowMs = Date.now();
        const resolvedOccurredAt =
          typeof occurredAt === 'string' && occurredAt.trim().length > 0
            ? occurredAt.trim()
            : new Date(nowMs).toISOString();
        const resolvedDuration =
          typeof durationSeconds === 'number' &&
          Number.isFinite(durationSeconds) &&
          durationSeconds >= 0
            ? Math.min(7200, durationSeconds)
            : Number.isFinite(startedAtMs) && startedAtMs > 0
              ? Math.min(7200, Math.max(0, (nowMs - startedAtMs) / 1000))
              : 0;

        if (mountedRef.current) {
          setSnapshot((prev) => ({
            ...prev,
            sessionId: normalizedSessionId,
            status: 'saving',
          }));
        }

        return persistCompletedPracticeSession({
          sessionId: normalizedSessionId,
          gameMode,
          categoryId,
          withTimer,
          occurredAt: resolvedOccurredAt,
          durationSeconds: resolvedDuration,
          attempts,
          isAuth,
          isOnline,
        })
          .then((result) => {
            if (mountedRef.current) {
              setSnapshot({
                sessionId: result.sessionId,
                status: 'saved',
                persisted: result.persisted,
                streak: result.streak,
                failedSignIds: result.failedSignIds,
              });
            }
            return result;
          })
          .catch(() => {
            if (mountedRef.current) {
              setSnapshot((prev) => ({
                ...prev,
                status: 'saved',
                persisted: false,
              }));
            }
            throw new Error('No se pudo guardar la sesión localmente.');
          });
      },
    );

    if (task) {
      void task.catch(() => {});
    }
  }, [
    attempts,
    categoryId,
    completed,
    durationSeconds,
    gameMode,
    isAuth,
    isOnline,
    occurredAt,
    sessionId,
    startedAtMs,
    withTimer,
  ]);

  return snapshot;
}
