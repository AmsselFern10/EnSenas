import { readJsonStorage, STORAGE_KEYS, writeJsonStorage } from '@/data/local/asyncStorageKeys';
import { getSessionEpoch, notifySessionNeedsReauth } from '@/data/local/sessionContext';
import { withQueryTimeout } from '@/data/supabase/queryTimeout';
import { supabase } from '@/data/supabase/client';
import type {
  CodigoActividad,
  Json,
  ResultadoIntento,
} from '@/data/supabase/types';

export interface OfflineAttemptItem {
  id: string;
  sena_id: string;
  resultado: ResultadoIntento;
  tiempo_ms: number;
  confianza_ia: number | null;
  version_modelo_id: string | null;
  ocurrio_en: string;
}

export interface OfflinePracticeEvent {
  id: string;
  /**
   * Dueño local del evento (`auth:<uuid>` o `guest:<uuid>`).
   * Los eventos antiguos sin dueño solo se adoptan durante migración explícita.
   */
  owner_id?: string | null;
  tipo_actividad: CodigoActividad;
  categoria_id: string | null;
  ocurrio_en: string;
  fecha_local?: string;
  duracion_segundos: number;
  con_temporizador: boolean;
  dispositivo_modelo: string | null;
  intentos: OfflineAttemptItem[];
}

export interface QuarantinedPracticeEvent {
  event: OfflinePracticeEvent;
  reason: string;
  quarantinedAt: string;
}

export interface SyncSessionRpcExecutor {
  syncSession(event: OfflinePracticeEvent): Promise<{ error: { code?: string; message: string } | null }>;
}

const PERMANENT_PG_ERROR_CODES = new Set(['22004', '22008', '22P02', '23502', '23503', '23514']);

function isAuthExpiredError(error: { code?: string; message: string }): boolean {
  const code = (error.code ?? '').trim().toLowerCase();
  const message = error.message.toLowerCase();
  return (
    code === '401' ||
    code === 'pgrst301' ||
    code === 'bad_jwt' ||
    code === 'invalid_jwt' ||
    message.includes('jwt expired') ||
    message.includes('invalid jwt') ||
    message.includes('jwt is expired')
  );
}

function createSupabaseSyncExecutor(): SyncSessionRpcExecutor {
  return {
    async syncSession(event: OfflinePracticeEvent) {
      if (!supabase) {
        return { error: { code: 'NO_CLIENT', message: 'Supabase no configurado.' } };
      }
      const p_sesion: Json = {
        id: event.id,
        tipo_actividad: event.tipo_actividad,
        categoria_id: event.categoria_id,
        ocurrio_en: event.ocurrio_en,
        duracion_segundos: event.duracion_segundos,
        con_temporizador: event.con_temporizador,
        dispositivo_modelo: event.dispositivo_modelo,
      };
      const p_intentos: Json = event.intentos.map((item) => ({
        id: item.id,
        sena_id: item.sena_id,
        resultado: item.resultado,
        tiempo_ms: item.tiempo_ms,
        confianza_ia: item.confianza_ia,
        version_modelo_id: item.version_modelo_id,
        ocurrio_en: item.ocurrio_en,
      }));
      const { error } = await withQueryTimeout(
        supabase.rpc('sincronizar_sesion', {
          p_sesion,
          p_intentos,
        }),
        10_000,
      );
      return { error: error ? { code: error.code, message: error.message } : null };
    },
  };
}

let queueMutationChain: Promise<unknown> = Promise.resolve();

/**
 * Serializa mutaciones locales de la cola dentro del proceso para evitar que
 * un drenado y un encolado concurrentes se pisen entre sí.
 */
function runQueueMutation<T>(operation: () => Promise<T>): Promise<T> {
  const next = queueMutationChain.then(operation, operation);
  queueMutationChain = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export async function getOfflineSyncQueue(): Promise<OfflinePracticeEvent[]> {
  const queue = await readJsonStorage<unknown>(STORAGE_KEYS.OFFLINE_SYNC_QUEUE, []);
  return Array.isArray(queue) ? (queue as OfflinePracticeEvent[]) : [];
}

export async function getQuarantineQueue(): Promise<QuarantinedPracticeEvent[]> {
  const queue = await readJsonStorage<unknown>(STORAGE_KEYS.OFFLINE_QUARANTINE_QUEUE, []);
  return Array.isArray(queue) ? (queue as QuarantinedPracticeEvent[]) : [];
}

/**
 * Encola una sesión de práctica garantizando idempotencia local por event.id
 * y dejando explícito el dueño del evento cuando se conoce.
 */
export async function enqueuePracticeEvent(
  event: OfflinePracticeEvent,
  ownerId?: string | null,
): Promise<OfflinePracticeEvent[]> {
  return runQueueMutation(async () => {
    const queue = await getOfflineSyncQueue();
    if (queue.some((item) => item.id === event.id)) {
      return queue;
    }
    const cleanOwner =
      typeof ownerId === 'string' && ownerId.trim().length > 0
        ? ownerId.trim()
        : typeof event.owner_id === 'string' && event.owner_id.trim().length > 0
          ? event.owner_id.trim()
          : null;
    const storedEvent: OfflinePracticeEvent = {
      ...event,
      ...(cleanOwner ? { owner_id: cleanOwner } : {}),
    };
    const next = [...queue, storedEvent].sort((a, b) =>
      a.ocurrio_en.localeCompare(b.ocurrio_en),
    );
    await writeJsonStorage(STORAGE_KEYS.OFFLINE_SYNC_QUEUE, next);
    return next;
  });
}

/**
 * Reasigna eventos de la sesión de invitado (o legados sin dueño) a la cuenta
 * autenticada durante la vinculación inicial Invitado -> Cuenta.
 */
export async function adoptOfflineQueueOwner(
  fromOwnerId: string | null | undefined,
  toOwnerId: string,
): Promise<number> {
  const cleanTarget = typeof toOwnerId === 'string' ? toOwnerId.trim() : '';
  if (!cleanTarget) return 0;
  const cleanSource =
    typeof fromOwnerId === 'string' && fromOwnerId.trim().length > 0
      ? fromOwnerId.trim()
      : null;
  if (cleanSource === null) return 0;
  return runQueueMutation(async () => {
    const queue = await getOfflineSyncQueue();
    let changed = 0;
    const next = queue.map((item) => {
      const currentOwner =
        typeof item.owner_id === 'string' && item.owner_id.trim().length > 0
          ? item.owner_id.trim()
          : null;
      const isOwnerMatch =
        currentOwner === cleanSource || currentOwner === null;
      if (!isOwnerMatch) return item;
      changed += 1;
      return { ...item, owner_id: cleanTarget };
    });
    if (changed > 0) {
      await writeJsonStorage(STORAGE_KEYS.OFFLINE_SYNC_QUEUE, next);
    }
    return changed;
  });
}

export interface DrainQueueResult {
  syncedCount: number;
  quarantinedCount: number;
  remainingCount: number;
  stoppedByNetworkOrAuth: boolean;
  authExpired?: boolean;
}

export interface SyncWorker {
  drain: (ownerId?: string | null) => Promise<DrainQueueResult>;
  cancelPending: () => void;
}

export function createSyncWorker(
  executor: SyncSessionRpcExecutor = createSupabaseSyncExecutor(),
): SyncWorker {
  let inFlightDrain: Promise<DrainQueueResult> | null = null;
  let generation = 0;

  function cancelPending(): void {
    generation += 1;
    inFlightDrain = null;
  }

  async function drain(ownerId?: string | null): Promise<DrainQueueResult> {
    if (inFlightDrain) {
      return inFlightDrain;
    }

    const myGeneration = generation;
    const initialEpoch = getSessionEpoch();
    const expectedOwner =
      typeof ownerId === 'string' && ownerId.trim().length > 0
        ? ownerId.trim()
        : null;

    const run = (async (): Promise<DrainQueueResult> => {
      let fullQueue = (await getOfflineSyncQueue()).sort((a, b) =>
        a.ocurrio_en.localeCompare(b.ocurrio_en),
      );
      let syncedCount = 0;
      let quarantinedCount = 0;
      let stoppedByNetworkOrAuth = false;
      let authExpired = false;

      const isCancelled = () =>
        generation !== myGeneration || getSessionEpoch() !== initialEpoch;

      const removePersistedEvent = async (
        eventId: string,
      ): Promise<OfflinePracticeEvent[] | null> => {
        if (isCancelled()) return null;
        return runQueueMutation(async () => {
          if (isCancelled()) return null;
          const latest = await getOfflineSyncQueue();
          if (isCancelled()) return null;
          // Se elimina solo el evento confirmado de la cola más reciente para
          // no perder eventos nuevos ni repoblar una cola purgada por signOut.
          const next = latest.filter((item) => item.id !== eventId);
          await writeJsonStorage(STORAGE_KEYS.OFFLINE_SYNC_QUEUE, next);
          return next;
        });
      };

      const eligibleEvents = fullQueue.filter((item) => {
        if (expectedOwner === null) return true;
        const itemOwner =
          typeof item.owner_id === 'string' && item.owner_id.trim().length > 0
            ? item.owner_id.trim()
            : null;
        return itemOwner === expectedOwner || itemOwner === null;
      });

      for (const current of eligibleEvents) {
        if (isCancelled()) {
          stoppedByNetworkOrAuth = true;
          break;
        }

        let result: { error: { code?: string; message: string } | null };
        try {
          result = await executor.syncSession(current);
        } catch {
          stoppedByNetworkOrAuth = true;
          break;
        }

        if (isCancelled()) {
          stoppedByNetworkOrAuth = true;
          break;
        }

        if (!result.error) {
          const nextQueue = await removePersistedEvent(current.id);
          if (nextQueue === null) {
            stoppedByNetworkOrAuth = true;
            break;
          }
          fullQueue = nextQueue;
          syncedCount += 1;
          continue;
        }

        const code = result.error.code ?? '';
        if (PERMANENT_PG_ERROR_CODES.has(code)) {
          const quarantine = await getQuarantineQueue();
          quarantine.push({
            event: current,
            reason: `${code}: ${result.error.message}`,
            quarantinedAt: new Date().toISOString(),
          });
          await writeJsonStorage(STORAGE_KEYS.OFFLINE_QUARANTINE_QUEUE, quarantine);
          const nextQueue = await removePersistedEvent(current.id);
          if (nextQueue === null) {
            stoppedByNetworkOrAuth = true;
            break;
          }
          fullQueue = nextQueue;
          quarantinedCount += 1;
          continue;
        }

        if (isAuthExpiredError(result.error)) {
          authExpired = true;
          notifySessionNeedsReauth();
        }
        // Error transitorio de red o sesión expirada: conservar evento y detener drenaje
        stoppedByNetworkOrAuth = true;
        break;
      }

      return {
        syncedCount,
        quarantinedCount,
        remainingCount: fullQueue.length,
        stoppedByNetworkOrAuth,
        ...(authExpired ? { authExpired: true } : {}),
      };
    })();

    inFlightDrain = run;
    try {
      return await run;
    } finally {
      if (inFlightDrain === run) {
        inFlightDrain = null;
      }
    }
  }

  return { drain, cancelPending };
}

export const defaultSyncWorker: SyncWorker = createSyncWorker();
