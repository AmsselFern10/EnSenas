import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/data/local/asyncStorageKeys';
import { practiceRepository } from '@/data/repositories/practiceRepository';
import { syncRepository } from '@/data/repositories/syncRepository';
import { supabase } from '@/data/supabase/client';
import { createSyncWorker, getOfflineSyncQueue } from '@/data/sync/syncWorker';
import {
  buildCompletedPracticeEvent,
  computeStreakUpdate,
  createGamePersistenceGuard,
  type RoundAttemptRecord,
  persistCompletedPracticeSession,
  resolveManaguaDateKey,
  runCompletionPersistenceOnce,
} from '@/features/practice';
import { usePracticeStore } from '@/store/usePracticeStore';
import { useSyncStore } from '@/store/useSyncStore';
import { toManaguaDateKey } from '@/utils/dates';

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

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: jest.fn(() => jest.fn()),
    fetch: jest.fn(async () => ({ isConnected: false, isInternetReachable: false })),
  },
}));

jest.mock('@/data/supabase/client', () => ({
  __esModule: true,
  isSupabaseConfigured: true,
  supabase: {
    rpc: jest.fn(async () => ({ data: null, error: null })),
  },
}));

const rpcMock = supabase?.rpc as unknown as jest.Mock;

function makeAttempt(
  senaId: string,
  resultado: RoundAttemptRecord['resultado'],
  tiempoMs = 1200,
): RoundAttemptRecord {
  return {
    senaId,
    glosa: senaId.toUpperCase(),
    resultado,
    tiempoMs,
    correctAnswerLabel: `Seña ${senaId}`,
    isReviewCandidate: resultado !== 'ACIERTO',
  };
}

function uuid(n: number): string {
  const tail = String(n).padStart(12, '0');
  return `11111111-1111-4111-8111-${tail}`;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  rpcMock.mockClear();
  useSyncStore.setState({
    isOnline: false,
    isSyncing: false,
    pendingQueueCount: 0,
    lastError: null,
  });
  await usePracticeStore.getState().hydratePractice(false);
});

describe('Racha diaria America/Managua (UTC-6) — computeStreakUpdate', () => {
  test('primera sesión inicia en 1 con racha máxima 1 y guarda la fecha local', () => {
    expect(
      computeStreakUpdate(
        { rachaActual: 0, rachaMaxima: 0, ultimaFechaLocal: null },
        '2026-12-15',
      ),
    ).toEqual({
      rachaActual: 1,
      rachaMaxima: 1,
      ultimaFechaLocal: '2026-12-15',
      diffDias: null,
      motivo: 'PRIMERA',
    });
  });

  test('mismo día no incrementa ni duplica la racha', () => {
    const result = computeStreakUpdate(
      { rachaActual: 3, rachaMaxima: 5, ultimaFechaLocal: '2026-12-15' },
      '2026-12-15',
    );
    expect(result.rachaActual).toBe(3);
    expect(result.rachaMaxima).toBe(5);
    expect(result.ultimaFechaLocal).toBe('2026-12-15');
    expect(result.diffDias).toBe(0);
    expect(result.motivo).toBe('MISMO_DIA');

    const repaired = computeStreakUpdate(
      { rachaActual: 0, rachaMaxima: 0, ultimaFechaLocal: '2026-12-15' },
      '2026-12-15',
    );
    expect(repaired.rachaActual).toBe(1);
    expect(repaired.rachaMaxima).toBe(1);
  });

  test('día consecutivo exacto suma 1 y actualiza la racha máxima cuando corresponde', () => {
    const grows = computeStreakUpdate(
      { rachaActual: 4, rachaMaxima: 4, ultimaFechaLocal: '2026-12-15' },
      '2026-12-16',
    );
    expect(grows.rachaActual).toBe(5);
    expect(grows.rachaMaxima).toBe(5);
    expect(grows.ultimaFechaLocal).toBe('2026-12-16');
    expect(grows.diffDias).toBe(1);
    expect(grows.motivo).toBe('CONSECUTIVO');

    const keepsMax = computeStreakUpdate(
      { rachaActual: 2, rachaMaxima: 6, ultimaFechaLocal: '2026-12-15' },
      '2026-12-16',
    );
    expect(keepsMax.rachaActual).toBe(3);
    expect(keepsMax.rachaMaxima).toBe(6);
  });

  test('hueco de 2 o más días reinicia la racha a 1 conservando la racha máxima', () => {
    const result = computeStreakUpdate(
      { rachaActual: 5, rachaMaxima: 7, ultimaFechaLocal: '2026-12-10' },
      '2026-12-15',
    );
    expect(result.rachaActual).toBe(1);
    expect(result.rachaMaxima).toBe(7);
    expect(result.ultimaFechaLocal).toBe('2026-12-15');
    expect(result.diffDias).toBe(5);
    expect(result.motivo).toBe('REINICIO');
  });

  test('fecha antigua o fuera de orden no corrompe la racha ni retrocede la máxima', () => {
    const result = computeStreakUpdate(
      { rachaActual: 4, rachaMaxima: 6, ultimaFechaLocal: '2026-12-15' },
      '2026-12-10',
    );
    expect(result.rachaActual).toBe(4);
    expect(result.rachaMaxima).toBe(6);
    expect(result.ultimaFechaLocal).toBe('2026-12-15');
    expect(result.diffDias).toBe(-5);
    expect(result.motivo).toBe('FECHA_ANTERIOR');
  });

  test('cruce de medianoche UTC vs America/Managua usa la fecha local correcta', () => {
    // 2026-12-16 05:30 UTC = 2026-12-15 23:30 en Managua
    expect(resolveManaguaDateKey('2026-12-16T05:30:00Z')).toBe('2026-12-15');
    // 2026-12-16 06:00 UTC = 2026-12-16 00:00 en Managua
    expect(resolveManaguaDateKey('2026-12-16T06:00:00Z')).toBe('2026-12-16');

    // Sin ocurrio_en o con fecha inválida usa la hora actual formateada en Managua
    expect(resolveManaguaDateKey(undefined, '2026-12-16T05:30:00Z')).toBe(
      '2026-12-15',
    );
    expect(resolveManaguaDateKey('fecha-invalida', '2026-12-16T05:30:00Z')).toBe(
      '2026-12-15',
    );

    // Practicó el 14 local; la sesión de 05:30 UTC del día 16 sigue siendo día 15 local -> +1
    const crossMidnight = computeStreakUpdate(
      { rachaActual: 1, rachaMaxima: 1, ultimaFechaLocal: '2026-12-14' },
      resolveManaguaDateKey('2026-12-16T05:30:00Z'),
    );
    expect(crossMidnight.rachaActual).toBe(2);
    expect(crossMidnight.rachaMaxima).toBe(2);
    expect(crossMidnight.ultimaFechaLocal).toBe('2026-12-15');
    expect(crossMidnight.motivo).toBe('CONSECUTIVO');
  });
});

describe('Persistencia offline idempotente y cola @failed_signs_queue', () => {
  test('guarda una sola vez por sessionId y aplica la racha sin duplicar métricas', async () => {
    const todayManagua = toManaguaDateKey();
    const occurredAt = `${todayManagua}T18:00:00Z`;
    const sessionId = uuid(10);
    const input = {
      sessionId,
      gameMode: 'ADIVINA_SENA' as const,
      categoryId: 'cat-saludos',
      withTimer: true,
      occurredAt,
      durationSeconds: 45,
      attempts: [
        makeAttempt('s1', 'ACIERTO', 900),
        makeAttempt('s2', 'FALLO', 1600),
        makeAttempt('s3', 'TIMEOUT', 15000),
      ],
      isAuth: false,
      isOnline: false,
    };

    const [r1, r2] = await Promise.all([
      persistCompletedPracticeSession(input),
      persistCompletedPracticeSession(input),
    ]);
    const r3 = await persistCompletedPracticeSession(input);
    expect(r1.sessionId).toBe(sessionId);
    expect(r2.sessionId).toBe(sessionId);
    expect(r3.sessionId).toBe(sessionId);

    const queue = await getOfflineSyncQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0]?.id).toBe(sessionId);
    expect(queue[0]?.fecha_local).toBe(todayManagua);
    expect(queue[0]?.con_temporizador).toBe(true);
    expect(queue[0]?.categoria_id).toBe('cat-saludos');
    expect(queue[0]?.duracion_segundos).toBe(45);
    expect(queue[0]?.intentos).toHaveLength(3);

    const stats = usePracticeStore.getState().stats;
    expect(stats.totalSeconds).toBe(45);
    expect(stats.practiceDates).toEqual([todayManagua]);
    expect(stats.rachaActual).toBe(1);
    expect(stats.rachaMaxima).toBe(1);
    expect(stats.ultimaFechaLocal).toBe(todayManagua);
    expect(usePracticeStore.getState().summary.racha_actual).toBe(1);
  });

  test('runCompletionPersistenceOnce no persiste si la ronda no terminó (salida temprana) y bloquea dobles llamadas', async () => {
    const guard = createGamePersistenceGuard();
    const persistMock = jest.fn(async (normalizedId: string) => normalizedId);

    const cancelled = runCompletionPersistenceOnce(
      false,
      uuid(11),
      guard,
      persistMock,
    );
    expect(cancelled).toBeNull();
    expect(persistMock).not.toHaveBeenCalled();

    const first = runCompletionPersistenceOnce(
      true,
      uuid(11),
      guard,
      persistMock,
    );
    expect(first).not.toBeNull();
    await expect(first).resolves.toBe(uuid(11));

    const duplicate = runCompletionPersistenceOnce(
      true,
      uuid(11),
      guard,
      persistMock,
    );
    expect(duplicate).toBeNull();
    expect(persistMock).toHaveBeenCalledTimes(1);
  });

  test('con_temporizador true/false, campos oficiales y exclusión de dificultad', async () => {
    const timedId = uuid(12);
    const untimedId = uuid(13);

    await persistCompletedPracticeSession({
      sessionId: timedId,
      gameMode: 'EMPAREJA_SENA',
      categoryId: null,
      withTimer: true,
      occurredAt: '2026-12-15T18:00:00Z',
      durationSeconds: 32,
      attempts: [makeAttempt('s1', 'ACIERTO', 1000)],
      isAuth: false,
      isOnline: false,
    });
    await persistCompletedPracticeSession({
      sessionId: untimedId,
      gameMode: 'DACTILOLOGIA_ORDEN',
      categoryId: 'cat-alfabeto',
      withTimer: false,
      occurredAt: '2026-12-15T18:05:00Z',
      durationSeconds: Number.NaN,
      attempts: [makeAttempt('s2', 'FALLO', -50)],
      isAuth: false,
      isOnline: false,
    });

    const queue = await getOfflineSyncQueue();
    const timedEvent = queue.find((event) => event.id === timedId);
    const untimedEvent = queue.find((event) => event.id === untimedId);

    expect(timedEvent).toBeDefined();
    expect(timedEvent?.con_temporizador).toBe(true);
    expect(timedEvent?.duracion_segundos).toBe(32);
    expect(timedEvent?.tipo_actividad).toBe('EMPAREJA_SENA');
    expect(timedEvent?.categoria_id).toBeNull();
    expect(Object.prototype.hasOwnProperty.call(timedEvent ?? {}, 'dificultad')).toBe(
      false,
    );
    expect(Object.keys(timedEvent ?? {})).not.toContain('dificultad');

    expect(untimedEvent).toBeDefined();
    expect(untimedEvent?.con_temporizador).toBe(false);
    expect(untimedEvent?.duracion_segundos).toBe(0);
    expect(untimedEvent?.categoria_id).toBe('cat-alfabeto');
    expect(untimedEvent?.intentos[0]?.tiempo_ms).toBe(0);
    expect(untimedEvent?.intentos[0]?.resultado).toBe('FALLO');

    // El payload remoto de sincronizar_sesion tampoco envía dificultad
    await createSyncWorker().drain();
    expect(rpcMock).toHaveBeenCalled();
    const rpcArgs = rpcMock.mock.calls[0]?.[1] as {
      p_sesion: Record<string, unknown>;
      p_intentos: Record<string, unknown>[];
    };
    expect(rpcArgs).toBeDefined();
    expect(Object.keys(rpcArgs.p_sesion).sort()).toEqual(
      [
        'categoria_id',
        'con_temporizador',
        'dispositivo_modelo',
        'duracion_segundos',
        'id',
        'ocurrio_en',
        'tipo_actividad',
      ].sort(),
    );
    expect(JSON.stringify(rpcArgs.p_sesion)).not.toContain('dificultad');
    expect(JSON.stringify(rpcArgs.p_intentos)).not.toContain('dificultad');
    expect(rpcArgs.p_sesion.con_temporizador).toBe(true);
    expect(rpcArgs.p_sesion.id).toBe(timedId);
  });

  test('encola en @failed_signs_queue solo FALLO/TIMEOUT sin duplicados de la misma seña pendiente', async () => {
    const sessionId = uuid(14);
    const result = await persistCompletedPracticeSession({
      sessionId,
      gameMode: 'EMPAREJA_SENA',
      categoryId: null,
      withTimer: false,
      occurredAt: '2026-12-15T18:00:00Z',
      durationSeconds: 20,
      attempts: [
        makeAttempt('s1', 'ACIERTO'),
        makeAttempt('s2', 'FALLO'),
        makeAttempt('s2', 'FALLO'),
        makeAttempt('s3', 'TIMEOUT'),
        makeAttempt('s4', 'ACIERTO'),
      ],
      isAuth: false,
      isOnline: false,
    });

    expect(result.failedSignIds).toEqual(['s2', 's3']);
    const rawFailed = await AsyncStorage.getItem(STORAGE_KEYS.FAILED_SIGNS_QUEUE);
    expect(rawFailed).not.toBeNull();
    expect(JSON.parse(rawFailed ?? '[]')).toEqual(['s2', 's3']);
    expect(await practiceRepository.getFailedSignsQueue()).toEqual(['s2', 's3']);
  });

  test('tolera fallos parciales de almacenamiento sin lanzar excepciones', async () => {
    const setItemMock = AsyncStorage.setItem as jest.Mock;
    const originalImplementation = setItemMock.getMockImplementation();
    expect(originalImplementation).toBeDefined();

    setItemMock.mockImplementation(async (key: string, value: string) => {
      if (key === STORAGE_KEYS.FAILED_SIGNS_QUEUE) {
        throw new Error('Fallo simulado de almacenamiento');
      }
      if (originalImplementation) {
        await originalImplementation(key, value);
      }
    });

    try {
      const sessionId = uuid(15);
      const result = await persistCompletedPracticeSession({
        sessionId,
        gameMode: 'VERDADERO_FALSO',
        categoryId: null,
        withTimer: false,
        occurredAt: '2026-12-15T18:00:00Z',
        durationSeconds: 15,
        attempts: [makeAttempt('s1', 'FALLO')],
        isAuth: false,
        isOnline: false,
      });

      expect(result.sessionId).toBe(sessionId);
      const queue = await getOfflineSyncQueue();
      expect(queue).toHaveLength(1);
      expect(queue[0]?.id).toBe(sessionId);
      const stats = usePracticeStore.getState().stats;
      expect(stats.rachaActual).toBe(1);
      expect(stats.totalSeconds).toBe(15);
    } finally {
      if (originalImplementation) {
        setItemMock.mockImplementation(originalImplementation);
      }
    }
  });

  test('actualiza la racha persistida en días consecutivos, mismo día y hueco', async () => {
    const first = await persistCompletedPracticeSession({
      sessionId: uuid(21),
      gameMode: 'ADIVINA_SENA',
      withTimer: false,
      occurredAt: '2026-12-15T18:00:00Z', // 2026-12-15 en Managua
      durationSeconds: 30,
      attempts: [makeAttempt('s1', 'ACIERTO')],
      isAuth: false,
      isOnline: false,
    });
    expect(first.streak).toEqual({
      rachaActual: 1,
      rachaMaxima: 1,
      ultimaFechaLocal: '2026-12-15',
    });

    const sameLocalDay = await persistCompletedPracticeSession({
      sessionId: uuid(22),
      gameMode: 'ADIVINA_SENA',
      withTimer: false,
      occurredAt: '2026-12-16T03:00:00Z', // 2026-12-15 21:00 en Managua
      durationSeconds: 20,
      attempts: [makeAttempt('s2', 'ACIERTO')],
      isAuth: false,
      isOnline: false,
    });
    expect(sameLocalDay.event.fecha_local).toBe('2026-12-15');
    expect(sameLocalDay.streak.rachaActual).toBe(1);
    expect(sameLocalDay.streak.rachaMaxima).toBe(1);
    expect(usePracticeStore.getState().stats.practiceDates).toEqual(['2026-12-15']);

    const nextDay = await persistCompletedPracticeSession({
      sessionId: uuid(23),
      gameMode: 'ADIVINA_SENA',
      withTimer: false,
      occurredAt: '2026-12-16T18:00:00Z', // 2026-12-16 en Managua
      durationSeconds: 25,
      attempts: [makeAttempt('s3', 'ACIERTO')],
      isAuth: false,
      isOnline: false,
    });
    expect(nextDay.streak).toEqual({
      rachaActual: 2,
      rachaMaxima: 2,
      ultimaFechaLocal: '2026-12-16',
    });

    const afterGap = await persistCompletedPracticeSession({
      sessionId: uuid(24),
      gameMode: 'ADIVINA_SENA',
      withTimer: false,
      occurredAt: '2026-12-20T18:00:00Z', // hueco de 4 días
      durationSeconds: 25,
      attempts: [makeAttempt('s4', 'ACIERTO')],
      isAuth: false,
      isOnline: false,
    });
    expect(afterGap.streak).toEqual({
      rachaActual: 1,
      rachaMaxima: 2,
      ultimaFechaLocal: '2026-12-20',
    });
    expect(usePracticeStore.getState().stats.rachaMaxima).toBe(2);
  });

  test('dispara el drenado en segundo plano solo con sesión autenticada y conexión', async () => {
    const catalogSpy = jest
      .spyOn(syncRepository, 'syncCatalog')
      .mockResolvedValue(null);
    const drainSpy = jest
      .spyOn(syncRepository, 'drainPracticeQueue')
      .mockResolvedValue({
        syncedCount: 0,
        quarantinedCount: 0,
        remainingCount: 1,
        stoppedByNetworkOrAuth: true,
      });
    useSyncStore.setState({ isOnline: true, isSyncing: false });

    try {
      await persistCompletedPracticeSession({
        sessionId: uuid(31),
        gameMode: 'ADIVINA_SENA',
        withTimer: false,
        occurredAt: '2026-12-15T18:00:00Z',
        durationSeconds: 10,
        attempts: [makeAttempt('s1', 'ACIERTO')],
        isAuth: true,
        isOnline: true,
      });
      await new Promise((resolve) => setTimeout(resolve, 15));
      expect(drainSpy).toHaveBeenCalledTimes(1);

      drainSpy.mockClear();
      await persistCompletedPracticeSession({
        sessionId: uuid(32),
        gameMode: 'ADIVINA_SENA',
        withTimer: false,
        occurredAt: '2026-12-15T18:05:00Z',
        durationSeconds: 10,
        attempts: [makeAttempt('s2', 'ACIERTO')],
        isAuth: false,
        isOnline: true,
      });
      await new Promise((resolve) => setTimeout(resolve, 15));
      expect(drainSpy).not.toHaveBeenCalled();
    } finally {
      catalogSpy.mockRestore();
      drainSpy.mockRestore();
    }
  });

  test('buildCompletedPracticeEvent genera UUID v4 y sanea campos inválidos', () => {
    const event = buildCompletedPracticeEvent({
      sessionId: '',
      gameMode: 'SELECCIONA_DIFERENTE',
      categoryId: '   ',
      withTimer: false,
      occurredAt: 'fecha-invalida',
      durationSeconds: -10,
      attempts: [
        makeAttempt('s1', 'TIMEOUT', Number.NaN),
        { ...makeAttempt('s2', 'ACIERTO'), senaId: '   ' },
      ],
    });

    expect(event.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(event.duracion_segundos).toBe(0);
    expect(event.categoria_id).toBeNull();
    expect(event.fecha_local).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(event.intentos).toHaveLength(1);
    expect(event.intentos[0]?.tiempo_ms).toBe(0);
    expect(event).not.toHaveProperty('dificultad');
  });
});
