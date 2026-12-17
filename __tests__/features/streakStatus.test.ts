import {
  resolveStreakStatus,
  type StreakImageFileName,
  type StreakStatusKey,
} from '@/features/practice/utils/streakStatus';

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

const IMAGE_BY_STATUS: Record<StreakStatusKey, StreakImageFileName> = {
  activa_hoy: 'Racha_Activa.webp',
  en_marcha: 'Racha_Normal.webp',
  apagada: 'Racha_Apagada.webp',
};

describe('Estado visual y mensajes del modal de racha (America/Managua, UTC-6)', () => {
  test('racha activa hoy: racha > 0 con práctica registrada en la fecha local de hoy', () => {
    const status = resolveStreakStatus({
      rachaActual: 3,
      rachaMaxima: 5,
      ultimaFechaLocal: '2026-12-15',
      practiceDates: ['2026-12-13', '2026-12-14', '2026-12-15'],
      referenceNow: '2026-12-15T18:00:00Z', // 2026-12-15 12:00 en Managua
    });

    expect(status.status).toBe('activa_hoy');
    expect(status.imageFileName).toBe('Racha_Activa.webp');
    expect(status.practicedToday).toBe(true);
    expect(status.actual).toBe(3);
    expect(status.maxima).toBe(5);
    expect(status.title).toContain('activa');
    expect(status.message).toContain('3 días');
    expect(status.recommendation).toContain('3 preguntas');
    expect(status.actionLabel.length).toBeGreaterThan(0);
  });

  test('racha en marcha / pendiente hoy: racha > 0 y última fecha local anterior a hoy', () => {
    const status = resolveStreakStatus({
      rachaActual: 2,
      rachaMaxima: 4,
      ultimaFechaLocal: '2026-12-14',
      practiceDates: ['2026-12-13', '2026-12-14'],
      referenceNow: '2026-12-15T18:00:00Z',
    });

    expect(status.status).toBe('en_marcha');
    expect(status.imageFileName).toBe('Racha_Normal.webp');
    expect(status.practicedToday).toBe(false);
    expect(status.daysSinceLastPractice).toBe(1);
    expect(status.title).toContain('marcha');
    expect(status.message).toContain('2 días');
    expect(status.recommendation).toContain('3 preguntas');
    expect(status.actionLabel).toBe('Hacer una ronda rápida');
  });

  test('primer paso sin racha previa: racha 1 pendiente de hoy usa Racha_Normal con mensaje cercano', () => {
    const status = resolveStreakStatus({
      rachaActual: 1,
      rachaMaxima: 1,
      ultimaFechaLocal: '2026-12-14',
      practiceDates: ['2026-12-14'],
      referenceNow: '2026-12-15T18:00:00Z',
    });

    expect(status.status).toBe('en_marcha');
    expect(status.imageFileName).toBe('Racha_Normal.webp');
    expect(status.title).toContain('primer paso');
    expect(status.message).toContain('Hoy todavía no');
    expect(status.actionLabel).toBe('Hacer una ronda rápida');
  });

  test('racha apagada con 0 días y sin historial invita a empezar sin tono punitivo', () => {
    const status = resolveStreakStatus({
      rachaActual: 0,
      rachaMaxima: 0,
      ultimaFechaLocal: null,
      practiceDates: [],
      referenceNow: '2026-12-15T18:00:00Z',
    });

    expect(status.status).toBe('apagada');
    expect(status.imageFileName).toBe('Racha_Apagada.webp');
    expect(status.actual).toBe(0);
    expect(status.maxima).toBe(0);
    expect(status.title).toContain('empezar');
    expect(status.message).toContain('Aún no registras');
    expect(status.recommendation).toContain('3 preguntas');
    expect(status.actionLabel).toBe('Empezar a practicar');
    expect(status.message.toLowerCase()).not.toContain('castigo');
  });

  test('racha interrumpida tras hueco mayor a 1 día usa Racha_Apagada conservando la mejor racha', () => {
    const status = resolveStreakStatus({
      rachaActual: 4,
      rachaMaxima: 6,
      ultimaFechaLocal: '2026-12-10',
      practiceDates: ['2026-12-08', '2026-12-09', '2026-12-10'],
      referenceNow: '2026-12-15T18:00:00Z',
    });

    expect(status.status).toBe('apagada');
    expect(status.imageFileName).toBe('Racha_Apagada.webp');
    expect(status.daysSinceLastPractice).toBe(5);
    expect(status.maxima).toBe(6);
    expect(status.title).toContain('pausa');
    expect(status.message).toContain('retomar');
    expect(status.actionLabel).toBe('Retomar la práctica');
  });

  test('cruce de medianoche UTC vs America/Managua decide activa hoy o pendiente hoy correctamente', () => {
    // 05:30 UTC del 16 = 23:30 del 15 en Managua -> si practicó el 15 sigue activa hoy
    const stillActive = resolveStreakStatus({
      rachaActual: 2,
      rachaMaxima: 2,
      ultimaFechaLocal: '2026-12-15',
      practiceDates: ['2026-12-14', '2026-12-15'],
      referenceNow: '2026-12-16T05:30:00Z',
    });
    expect(stillActive.todayKey).toBe('2026-12-15');
    expect(stillActive.status).toBe('activa_hoy');
    expect(stillActive.imageFileName).toBe('Racha_Activa.webp');

    // 06:00 UTC del 16 = 00:00 del 16 en Managua -> aún no practica hoy: en marcha
    const pendingToday = resolveStreakStatus({
      rachaActual: 2,
      rachaMaxima: 2,
      ultimaFechaLocal: '2026-12-15',
      practiceDates: ['2026-12-14', '2026-12-15'],
      referenceNow: '2026-12-16T06:00:00Z',
    });
    expect(pendingToday.todayKey).toBe('2026-12-16');
    expect(pendingToday.status).toBe('en_marcha');
    expect(pendingToday.imageFileName).toBe('Racha_Normal.webp');
    expect(pendingToday.daysSinceLastPractice).toBe(1);
  });

  test('las 3 imágenes se asocian de forma unívoca a los 3 estados y los mensajes son distintos', () => {
    const active = resolveStreakStatus({
      rachaActual: 1,
      rachaMaxima: 1,
      ultimaFechaLocal: '2026-12-15',
      practiceDates: ['2026-12-15'],
      referenceNow: '2026-12-15T18:00:00Z',
    });
    const pending = resolveStreakStatus({
      rachaActual: 1,
      rachaMaxima: 1,
      ultimaFechaLocal: '2026-12-14',
      practiceDates: ['2026-12-14'],
      referenceNow: '2026-12-15T18:00:00Z',
    });
    const off = resolveStreakStatus({
      rachaActual: 0,
      rachaMaxima: 0,
      ultimaFechaLocal: null,
      practiceDates: [],
      referenceNow: '2026-12-15T18:00:00Z',
    });

    expect(active.imageFileName).toBe(IMAGE_BY_STATUS.activa_hoy);
    expect(pending.imageFileName).toBe(IMAGE_BY_STATUS.en_marcha);
    expect(off.imageFileName).toBe(IMAGE_BY_STATUS.apagada);
    expect(
      new Set([active.imageFileName, pending.imageFileName, off.imageFileName]).size,
    ).toBe(3);
    expect(
      new Set([active.message, pending.message, off.message]).size,
    ).toBe(3);
  });

  test('tolera datos límite: negativos, fechas inválidas y valores no finitos sin lanzar', () => {
    const negative = resolveStreakStatus({
      rachaActual: -5,
      rachaMaxima: -2,
      ultimaFechaLocal: 'fecha-invalida',
      practiceDates: ['', '2026-13-40'],
      referenceNow: '2026-12-15T18:00:00Z',
    });
    expect(negative.status).toBe('apagada');
    expect(negative.actual).toBe(0);
    expect(negative.maxima).toBe(0);
    expect(negative.lastPracticeDateKey).toBeNull();

    const nonFinite = resolveStreakStatus({
      rachaActual: Number.NaN,
      rachaMaxima: Number.POSITIVE_INFINITY,
      ultimaFechaLocal: null,
      practiceDates: [],
      referenceNow: '2026-12-15T18:00:00Z',
    });
    expect(nonFinite.status).toBe('apagada');
    expect(nonFinite.actual).toBe(0);

    const onlyDatesFallback = resolveStreakStatus({
      rachaActual: 2,
      rachaMaxima: 2,
      ultimaFechaLocal: null,
      practiceDates: ['2026-12-14', '2026-12-15'],
      referenceNow: '2026-12-15T18:00:00Z',
    });
    expect(onlyDatesFallback.status).toBe('activa_hoy');
    expect(onlyDatesFallback.lastPracticeDateKey).toBe('2026-12-15');
  });

  test('los textos visibles evitan tecnicismos y no mencionan XP, vidas ni castigos', () => {
    const samples = [
      resolveStreakStatus({
        rachaActual: 3,
        rachaMaxima: 5,
        ultimaFechaLocal: '2026-12-15',
        practiceDates: ['2026-12-15'],
        referenceNow: '2026-12-15T18:00:00Z',
      }),
      resolveStreakStatus({
        rachaActual: 2,
        rachaMaxima: 4,
        ultimaFechaLocal: '2026-12-14',
        practiceDates: ['2026-12-14'],
        referenceNow: '2026-12-15T18:00:00Z',
      }),
      resolveStreakStatus({
        rachaActual: 0,
        rachaMaxima: 0,
        ultimaFechaLocal: null,
        practiceDates: [],
        referenceNow: '2026-12-15T18:00:00Z',
      }),
    ];

    for (const sample of samples) {
      const visibleCopy = `${sample.title} ${sample.message} ${sample.recommendation} ${sample.actionLabel}`;
      expect(visibleCopy).not.toMatch(/UTC|timeout|fallback|feedback|queue|XP|vidas|castigo/i);
    }
  });
});
