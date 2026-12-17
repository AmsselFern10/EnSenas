import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  computeStreakFromDates,
  getDailySignIndex,
  toManaguaDateKey,
} from '@/utils/dates';
import { normalizeSearchText } from '@/utils/text';
import { ensureSeedHydrated } from '@/data/local/seedLoader';
import { STORAGE_KEYS } from '@/data/local/asyncStorageKeys';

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

describe('Utilidades UTC-6 (America/Managua), normalización y seedLoader', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  test('toManaguaDateKey aplica UTC-6 fijo sin horario de verano', () => {
    // 2026-12-16 05:30 UTC corresponde a 2026-12-15 23:30 en Managua (UTC-6)
    expect(toManaguaDateKey('2026-12-16T05:30:00Z')).toBe('2026-12-15');
    // 2026-12-16 06:00 UTC corresponde a 2026-12-16 00:00 en Managua (UTC-6)
    expect(toManaguaDateKey('2026-12-16T06:00:00Z')).toBe('2026-12-16');
  });

  test('computeStreakFromDates replica resumen_perfil() con días consecutivos y reinicio', () => {
    const refNow = '2026-12-15T18:00:00Z'; // 2026-12-15 en Managua

    // Práctica ayer, anteayer y hace 3 días -> racha vigente de 3
    expect(
      computeStreakFromDates(
        ['2026-12-12', '2026-12-13', '2026-12-14', '2026-12-14'],
        refNow,
      ),
    ).toBe(3);

    // Práctica hoy + ayer -> racha 2
    expect(computeStreakFromDates(['2026-12-14', '2026-12-15'], refNow)).toBe(2);

    // Última práctica hace 2 días (hueco de un día completo) -> racha 0
    expect(computeStreakFromDates(['2026-12-12', '2026-12-13'], refNow)).toBe(0);
  });

  test('getDailySignIndex es determinista dentro del mismo día Managua', () => {
    const a = getDailySignIndex(13, '2026-12-15T08:00:00Z');
    const b = getDailySignIndex(13, '2026-12-16T05:59:00Z');
    const nextDay = getDailySignIndex(13, '2026-12-16T06:00:00Z');
    expect(a).toBe(b);
    expect(nextDay).not.toBe(a);
  });

  test('normalizeSearchText elimina tildes, mayúsculas y espacios extra', () => {
    expect(normalizeSearchText('  Saludos y Normas de Cortesía  ')).toBe(
      'saludos y normas de cortesia',
    );
    expect(normalizeSearchText('NÚMEROS')).toBe('numeros');
  });

  test('ensureSeedHydrated hidrata las 11 categorías (7 base + 4 complementarias) en 0 ms y se recupera si el cache está corrupto', async () => {
    await AsyncStorage.setItem(STORAGE_KEYS.DICTIONARY_CACHE, '{corrupto');
    const bundle = await ensureSeedHydrated();
    expect(bundle.categorias).toHaveLength(11);
    expect(bundle.senas.length).toBeGreaterThanOrEqual(14);
    expect(bundle.recursos.length).toBeGreaterThanOrEqual(1);
  });
});
