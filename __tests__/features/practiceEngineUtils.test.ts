import type { Sena } from '@/data/supabase/types';
import {
  createSeededRng,
  type EngineBuildConfig,
  pickDistractorsSameOrAny,
  selectSignPool,
  shuffleItems,
} from '@/features/practice';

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

function makeSign(
  id: string,
  categoriaId: string,
  glosa: string,
  orden: number,
  activo = true,
): Sena {
  return {
    id,
    categoria_id: categoriaId,
    glosa,
    nombre_comun: glosa,
    tipo: 'ESTATICA',
    definicion: null,
    contexto_uso: null,
    advertencia: null,
    configuracion_mano: 'Mano abierta',
    punto_articulacion: 'Espacio neutro',
    orientacion_palma: 'Palma al frente',
    movimiento_trazo: 'Postura sostenida',
    orden_en_categoria: orden,
    soporta_camara: true,
    validada_en: null,
    activo,
    created_at: '2026-12-16T00:00:00Z',
    updated_at: '2026-12-16T00:00:00Z',
  };
}

const SAMPLE_SIGNS: Sena[] = [
  makeSign('s1', 'cat-a', 'LETRA A', 1),
  makeSign('s2', 'cat-a', 'LETRA B', 2),
  makeSign('s3', 'cat-a', 'LETRA C', 3),
  makeSign('s4', 'cat-b', 'HOLA', 1),
  makeSign('s5', 'cat-b', 'GRACIAS', 2),
  makeSign('s6', 'cat-c', 'AZUL', 1),
  makeSign('s-off', 'cat-a', 'INACTIVA', 99, false),
];

function baseConfig(overrides: Partial<EngineBuildConfig> = {}): EngineBuildConfig {
  return {
    mode: 'ADIVINA_SENA',
    signs: SAMPLE_SIGNS,
    allSigns: SAMPLE_SIGNS,
    favoriteIds: ['s1', 's4'],
    filterScope: 'ALL',
    questionCount: 5,
    difficulty: 'MEDIO',
    fillWithAll: false,
    withTimer: false,
    timerSeconds: 15,
    seed: 'seed-6-2-0',
    ...overrides,
  };
}

describe('Paso 6.2.0 — Utilidades puras compartidas de motores (engines/utils.ts)', () => {
  test('createSeededRng es determinista para semillas numéricas y de texto', () => {
    const rngA1 = createSeededRng('semilla-lsn');
    const rngA2 = createSeededRng('semilla-lsn');
    const rngB = createSeededRng('otra-semilla');

    const seqA1 = Array.from({ length: 6 }, () => rngA1());
    const seqA2 = Array.from({ length: 6 }, () => rngA2());
    const seqB = Array.from({ length: 6 }, () => rngB());

    expect(seqA1).toEqual(seqA2);
    expect(seqA1.every((n) => n >= 0 && n < 1)).toBe(true);
    expect(seqA1).not.toEqual(seqB);

    const num1 = createSeededRng(42);
    const num2 = createSeededRng(42);
    expect([num1(), num1(), num1()]).toEqual([num2(), num2(), num2()]);
  });

  test('shuffleItems mezcla sin mutar el arreglo original y conserva determinismo con seed', () => {
    const original = ['A', 'B', 'C', 'D', 'E', 'F'];
    const snapshot = [...original];

    const mixed1 = shuffleItems(original, createSeededRng(101));
    const mixed2 = shuffleItems(original, createSeededRng(101));

    expect(original).toEqual(snapshot);
    expect(mixed1).toEqual(mixed2);
    expect(mixed1.slice().sort()).toEqual(original.slice().sort());
  });

  test('selectSignPool filtra por scope y completa sin duplicados cuando fillWithAll = true', () => {
    // Filtro FAVORITES con 2 favoritas y fillWithAll = false -> solo 2 activas
    const favOnly = selectSignPool(
      baseConfig({
        filterScope: 'FAVORITES',
        favoriteIds: ['s1', 's4', 's-off'],
        fillWithAll: false,
      }),
    );
    expect(favOnly.usedPoolFallback).toBe(false);
    expect(favOnly.pool.map((s) => s.id)).toEqual(['s1', 's4']);

    // Filtro FAVORITES con fillWithAll = true -> prioriza favoritas y completa con todas las activas sin duplicar
    const favFilled = selectSignPool(
      baseConfig({
        filterScope: 'FAVORITES',
        favoriteIds: ['s1', 's4'],
        fillWithAll: true,
      }),
    );
    expect(favFilled.usedPoolFallback).toBe(true);
    expect(favFilled.fallbackReason).toBeDefined();
    expect(favFilled.pool.map((s) => s.id)).toEqual([
      's1',
      's4',
      's2',
      's3',
      's5',
      's6',
    ]);

    // Filtro CATEGORY sin fillWithAll -> solo señas activas de cat-a
    const catOnly = selectSignPool(
      baseConfig({
        filterScope: 'CATEGORY',
        categoryId: 'cat-a',
        fillWithAll: false,
      }),
    );
    expect(catOnly.usedPoolFallback).toBe(false);
    expect(catOnly.pool.map((s) => s.id)).toEqual(['s1', 's2', 's3']);
  });

  test('pickDistractorsSameOrAny prioriza predicado y activa usedFallback cuando faltan preferidas', () => {
    const target = SAMPLE_SIGNS[0]; // s1 en cat-a

    // Solo hay 2 compañeras activas en cat-a (s2, s3). Pedimos 3 -> 1 viene por fallback
    const result = pickDistractorsSameOrAny(
      target,
      SAMPLE_SIGNS,
      (candidate) => candidate.categoria_id === target.categoria_id,
      3,
      createSeededRng('distractores'),
    );

    expect(result.usedFallback).toBe(true);
    expect(result.items).toHaveLength(3);
    expect(result.items.map((s) => s.id)).not.toContain('s1');
    expect(result.items.map((s) => s.id)).not.toContain('s-off');

    const pickedIds = result.items.map((s) => s.id);
    expect(pickedIds).toContain('s2');
    expect(pickedIds).toContain('s3');

    // Si pedimos 2 de cat-a sí alcanzan sin fallback
    const exactMatch = pickDistractorsSameOrAny(
      target,
      SAMPLE_SIGNS,
      (candidate) => candidate.categoria_id === target.categoria_id,
      2,
      createSeededRng('exacto'),
    );
    expect(exactMatch.usedFallback).toBe(false);
    expect(exactMatch.items.map((s) => s.id).sort()).toEqual(['s2', 's3']);
  });
});
