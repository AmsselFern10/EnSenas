import { readJsonStorage, STORAGE_KEYS, writeJsonStorage } from '@/data/local/asyncStorageKeys';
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

const PERMANENT_PG_ERROR_CODES = new Set(['22008', '22P02', '23502', '23503', '23514']);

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
      const { error } = await supabase.rpc('sincronizar_sesion', {
        p_sesion,
        p_intentos,
      });
      return { error: error ? { code: error.code, message: error.message } : null };
    },
  };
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
 * Encola una sesión de práctica garantizando idempotencia local por event.id.
 */
export async function enqueuePracticeEvent(
  event: OfflinePracticeEvent,
): Promise<OfflinePracticeEvent[]> {
  const queue = await getOfflineSyncQueue();
  if (queue.some((item) => item.id === event.id)) {
    return queue;
  }
  const next = [...queue, event].sort((a, b) =>
    a.ocurrio_en.localeCompare(b.ocurrio_en),
  );
  await writeJsonStorage(STORAGE_KEYS.OFFLINE_SYNC_QUEUE, next);
  return next;
}

export interface DrainQueueResult {
  syncedCount: number;
  quarantinedCount: number;
  remainingCount: number;
  stoppedByNetworkOrAuth: boolean;
}

export function createSyncWorker(
  executor: SyncSessionRpcExecutor = createSupabaseSyncExecutor(),
) {
  let inFlightDrain: Promise<DrainQueueResult> | null = null;

  async function drain(): Promise<DrainQueueResult> {
    if (inFlightDrain) {
      return inFlightDrain;
    }

    inFlightDrain = (async () => {
      let queue = (await getOfflineSyncQueue()).sort((a, b) =>
        a.ocurrio_en.localeCompare(b.ocurrio_en),
      );
      let syncedCount = 0;
      let quarantinedCount = 0;
      let stoppedByNetworkOrAuth = false;

      while (queue.length > 0) {
        const current = queue[0];
        let result: { error: { code?: string; message: string } | null };

        try {
          result = await executor.syncSession(current);
        } catch {
          stoppedByNetworkOrAuth = true;
          break;
        }

        if (!result.error) {
          queue = queue.slice(1);
          await writeJsonStorage(STORAGE_KEYS.OFFLINE_SYNC_QUEUE, queue);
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
          queue = queue.slice(1);
          await writeJsonStorage(STORAGE_KEYS.OFFLINE_SYNC_QUEUE, queue);
          quarantinedCount += 1;
          continue;
        }

        // Error transitorio de red o sesión expirada: conservar evento y detener drenaje
        stoppedByNetworkOrAuth = true;
        break;
      }

      return {
        syncedCount,
        quarantinedCount,
        remainingCount: queue.length,
        stoppedByNetworkOrAuth,
      };
    })();

    try {
      return await inFlightDrain;
    } finally {
      inFlightDrain = null;
    }
  }

  return { drain };
}

export const defaultSyncWorker = createSyncWorker();
