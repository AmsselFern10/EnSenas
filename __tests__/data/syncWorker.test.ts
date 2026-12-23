import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createSyncWorker,
  enqueuePracticeEvent,
  getOfflineSyncQueue,
  getQuarantineQueue,
  type OfflinePracticeEvent,
} from '@/data/sync/syncWorker';

jest.mock('@react-native-async-storage/async-storage', () => {
  let store: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key: string) => store[key] ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        store[key] = value;
      }),
      removeItem: jest.fn(async (key: string) => {
        delete store[key];
      }),
      clear: jest.fn(async () => {
        store = {};
      }),
    },
  };
});

function makeEvent(id: string, ocurrio_en: string): OfflinePracticeEvent {
  return {
    id,
    tipo_actividad: 'ADIVINA_SENA',
    categoria_id: '10000000-0000-4000-8000-000000000001',
    ocurrio_en,
    duracion_segundos: 30,
    con_temporizador: true,
    dispositivo_modelo: 'Android-Test',
    intentos: [
      {
        id: `${id}-att-1`,
        sena_id: '20000000-0000-4000-8000-000000000001',
        resultado: 'ACIERTO',
        tiempo_ms: 1200,
        confianza_ia: null,
        version_modelo_id: null,
        ocurrio_en,
      },
    ],
  };
}

describe('syncWorker — cola idempotente @offline_sync_queue', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  test('enqueuePracticeEvent evita duplicados por UUID y ordena cronológicamente', async () => {
    const e2 = makeEvent('evt-2', '2026-12-15T12:05:00Z');
    const e1 = makeEvent('evt-1', '2026-12-15T12:00:00Z');

    await enqueuePracticeEvent(e2);
    await enqueuePracticeEvent(e1);
    await enqueuePracticeEvent(e1); // intento duplicado

    const queue = await getOfflineSyncQueue();
    expect(queue.map((x) => x.id)).toEqual(['evt-1', 'evt-2']);
  });

  test('drena eventos solo tras confirmación OK y detiene si cae la red sin perder pendientes', async () => {
    await enqueuePracticeEvent(makeEvent('evt-1', '2026-12-15T12:00:00Z'));
    await enqueuePracticeEvent(makeEvent('evt-2', '2026-12-15T12:01:00Z'));

    let calls = 0;
    const worker = createSyncWorker({
      async syncSession() {
        calls += 1;
        if (calls === 1) return { error: null };
        return { error: { code: 'NETWORK_ERR', message: 'Timeout' } };
      },
    });

    const res = await worker.drain();
    expect(res.syncedCount).toBe(1);
    expect(res.remainingCount).toBe(1);
    expect(res.stoppedByNetworkOrAuth).toBe(true);

    const remaining = await getOfflineSyncQueue();
    expect(remaining.map((x) => x.id)).toEqual(['evt-2']);
  });

  test('mueve a cuarentena eventos con error permanente de PostgreSQL sin bloquear la cola', async () => {
    await enqueuePracticeEvent(makeEvent('evt-bad', '2026-12-15T12:00:00Z'));
    await enqueuePracticeEvent(makeEvent('evt-good', '2026-12-15T12:01:00Z'));

    const worker = createSyncWorker({
      async syncSession(ev) {
        if (ev.id === 'evt-bad') {
          return { error: { code: '22008', message: 'ocurrio_en futuro' } };
        }
        return { error: null };
      },
    });

    const res = await worker.drain();
    expect(res.quarantinedCount).toBe(1);
    expect(res.syncedCount).toBe(1);
    expect(res.remainingCount).toBe(0);

    const quarantine = await getQuarantineQueue();
    expect(quarantine).toHaveLength(1);
    expect(quarantine[0].event.id).toBe('evt-bad');
  });

  test('mueve a cuarentena errores permanentes 22023 y 42501 sin bloquear la cola', async () => {
    await enqueuePracticeEvent(makeEvent('evt-22023', '2026-12-15T12:00:00Z'));
    await enqueuePracticeEvent(makeEvent('evt-42501', '2026-12-15T12:01:00Z'));
    await enqueuePracticeEvent(makeEvent('evt-ok', '2026-12-15T12:02:00Z'));

    const worker = createSyncWorker({
      async syncSession(ev) {
        if (ev.id === 'evt-22023') {
          return { error: { code: '22023', message: 'p_intentos inválido' } };
        }
        if (ev.id === 'evt-42501') {
          return { error: { code: '42501', message: 'sesión ajena' } };
        }
        return { error: null };
      },
    });

    const res = await worker.drain();
    expect(res.quarantinedCount).toBe(2);
    expect(res.syncedCount).toBe(1);
    expect(res.remainingCount).toBe(0);
    expect((await getQuarantineQueue()).map((q) => q.event.id)).toEqual([
      'evt-22023',
      'evt-42501',
    ]);
  });

  test('descarta elementos inválidos y respalda JSON corrupto sin romper el drenado', async () => {
    await AsyncStorage.setItem(
      '@offline_sync_queue',
      JSON.stringify([null, { id: 'roto' }, makeEvent('evt-ok', '2026-12-15T12:00:00Z')]),
    );
    const sentIds: string[] = [];
    const worker = createSyncWorker({
      async syncSession(ev) {
        sentIds.push(ev.id);
        return { error: null };
      },
    });
    const res = await worker.drain();
    expect(sentIds).toEqual(['evt-ok']);
    expect(res.syncedCount).toBe(1);

    await AsyncStorage.setItem('@offline_sync_queue', '{json-corrupto');
    expect(await getOfflineSyncQueue()).toEqual([]);
    expect(await AsyncStorage.getItem('@offline_sync_queue_backup')).toContain(
      'json-corrupto',
    );
  });

  test('drain con dueño explícito solo envía eventos de esa cuenta y conserva los ajenos', async () => {
    await enqueuePracticeEvent(
      { ...makeEvent('evt-guest', '2026-12-15T12:00:00Z'), owner_id: 'guest:g1' },
      'guest:g1',
    );
    await enqueuePracticeEvent(
      { ...makeEvent('evt-auth-a', '2026-12-15T12:01:00Z'), owner_id: 'auth:a' },
      'auth:a',
    );
    await enqueuePracticeEvent(
      { ...makeEvent('evt-auth-b', '2026-12-15T12:02:00Z'), owner_id: 'auth:b' },
      'auth:b',
    );

    const sentIds: string[] = [];
    const worker = createSyncWorker({
      async syncSession(ev) {
        sentIds.push(ev.id);
        return { error: null };
      },
    });

    const result = await worker.drain('auth:b');
    expect(sentIds).toEqual(['evt-auth-b']);
    expect(result.syncedCount).toBe(1);
    expect(result.remainingCount).toBe(2);
    const remaining = await getOfflineSyncQueue();
    expect(remaining.map((item) => item.id)).toEqual([
      'evt-guest',
      'evt-auth-a',
    ]);
  });

  test('cancelPending impide que un drain en curso reescriba la cola tras cerrar sesión', async () => {
    await enqueuePracticeEvent(
      { ...makeEvent('evt-a', '2026-12-15T12:00:00Z'), owner_id: 'auth:a' },
      'auth:a',
    );
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let markStarted!: () => void;
    const startedPromise = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const worker = createSyncWorker({
      async syncSession() {
        markStarted();
        await gate;
        return { error: null };
      },
    });

    const drainPromise = worker.drain('auth:a');
    await startedPromise;
    worker.cancelPending();
    // Simula la purga de signOut mientras la petición remota seguía en vuelo.
    await AsyncStorage.removeItem('@offline_sync_queue');
    release();
    const result = await drainPromise;
    expect(result.stoppedByNetworkOrAuth).toBe(true);
    expect(await getOfflineSyncQueue()).toHaveLength(0);
  });

  test('un evento encolado durante el drenado no se pierde al confirmar el anterior', async () => {
    await enqueuePracticeEvent(
      { ...makeEvent('evt-race-1', '2026-12-15T12:00:00Z'), owner_id: 'auth:a' },
      'auth:a',
    );
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let markStarted!: () => void;
    const startedPromise = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const sentIds: string[] = [];
    const worker = createSyncWorker({
      async syncSession(ev) {
        sentIds.push(ev.id);
        markStarted();
        await gate;
        return { error: null };
      },
    });

    const drainPromise = worker.drain('auth:a');
    await startedPromise;
    await enqueuePracticeEvent(
      { ...makeEvent('evt-race-2', '2026-12-15T12:05:00Z'), owner_id: 'auth:a' },
      'auth:a',
    );
    release();
    const result = await drainPromise;

    expect(sentIds).toEqual(['evt-race-1']);
    expect(result.syncedCount).toBe(1);
    const remaining = await getOfflineSyncQueue();
    expect(remaining.map((item) => item.id)).toEqual(['evt-race-2']);
  });

  test('llamadas concurrentes a drain() comparten ejecución y no duplican envíos', async () => {
    await enqueuePracticeEvent(makeEvent('evt-1', '2026-12-15T12:00:00Z'));

    const sentIds: string[] = [];
    const worker = createSyncWorker({
      async syncSession(ev) {
        await new Promise((r) => setTimeout(r, 15));
        sentIds.push(ev.id);
        return { error: null };
      },
    });

    const [r1, r2] = await Promise.all([worker.drain(), worker.drain()]);
    expect(sentIds).toEqual(['evt-1']);
    expect(r1.syncedCount).toBe(1);
    expect(r2.syncedCount).toBe(1);
  });
});
