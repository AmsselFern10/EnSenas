import AsyncStorage from '@react-native-async-storage/async-storage';
import { dictionaryRepository } from '@/data/repositories/dictionaryRepository';
import type { Categoria, Sena } from '@/data/supabase/types';
import {
  buildCameraHref,
  buildGameHref,
  buildGameRouteConfig,
  DEFAULT_GAME_DIFFICULTY,
  DIFFICULTY_OPTIONS,
  evaluatePreGamePool,
  FILTERED_QUESTION_COUNT_OPTIONS,
  getAllowedQuestionCounts,
  getCameraEligibleCategories,
  getRequiredSignCount,
  getTimerSecondsForDifficulty,
  MINIGAME_DEFINITIONS,
  parseDifficulty,
  parseGameRouteParams,
  parseQuestionCount,
  type PracticeActivityMode,
  QUESTION_COUNT_OPTIONS,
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

describe('Paso 6.1 — Hub de Práctica, 2.0C Cámara y Pre-Partida 2.1 con dificultad local', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  test('define exactamente los 6 minijuegos canónicos y dificultad local por defecto MEDIO', () => {
    expect(MINIGAME_DEFINITIONS.map((m) => m.code)).toEqual([
      'ADIVINA_SENA',
      'ASOCIACION_INVERSA',
      'VERDADERO_FALSO',
      'EMPAREJA_SENA',
      'SELECCIONA_DIFERENTE',
      'DACTILOLOGIA_ORDEN',
    ]);
    expect(DEFAULT_GAME_DIFFICULTY).toBe('MEDIO');
    expect(DIFFICULTY_OPTIONS.map((d) => [d.value, d.timerSeconds])).toEqual([
      ['FACIL', 20],
      ['MEDIO', 15],
      ['DIFICIL', 10],
    ]);
  });

  test('getCameraEligibleCategories filtra estrictamente categorías activas con soporta_camara = true', async () => {
    const catalog = await dictionaryRepository.loadLocalCatalog();
    const eligible = getCameraEligibleCategories(catalog.categorias, catalog.senas);

    expect(eligible).toHaveLength(5);
    expect(eligible.map((entry) => entry.category.nombre)).toEqual([
      'Alfabeto',
      'Números',
      'Saludos y normas de cortesía',
      'Familia y personas',
      'Estados de ánimo',
    ]);
    expect(eligible.map((entry) => entry.category.nombre)).not.toContain('Colores');

    const extraEmptyCategory: Categoria = {
      id: 'cat-empty-camera',
      nombre: 'Vacía',
      grupo: 'ENTORNO',
      icono: 'Bus',
      orden: 99,
      activo: true,
      created_at: '2026-12-16T00:00:00Z',
      updated_at: '2026-12-16T00:00:00Z',
    };
    const inactiveSign: Sena = {
      ...catalog.senas[0],
      id: 'sign-inactive-cam',
      categoria_id: extraEmptyCategory.id,
      soporta_camara: true,
      activo: false,
    };

    const withEmpty = getCameraEligibleCategories(
      [...catalog.categorias, extraEmptyCategory],
      [...catalog.senas, inactiveSign],
    );
    expect(withEmpty.map((e) => e.category.id)).not.toContain('cat-empty-camera');
  });

  test('parseDifficulty, getTimerSecondsForDifficulty y mínimos por modo/dificultad funcionan con fallback seguro', () => {
    expect(parseDifficulty(undefined)).toBe('MEDIO');
    expect(parseDifficulty('')).toBe('MEDIO');
    expect(parseDifficulty('IMPOSIBLE')).toBe('MEDIO');
    expect(parseDifficulty('FACIL')).toBe('FACIL');
    expect(parseDifficulty('DIFICIL')).toBe('DIFICIL');

    expect(getTimerSecondsForDifficulty('FACIL')).toBe(20);
    expect(getTimerSecondsForDifficulty('MEDIO')).toBe(15);
    expect(getTimerSecondsForDifficulty('DIFICIL')).toBe(10);

    expect(getRequiredSignCount('ADIVINA_SENA', 'FACIL')).toBe(3);
    expect(getRequiredSignCount('ADIVINA_SENA', 'MEDIO')).toBe(4);
    expect(getRequiredSignCount('ADIVINA_SENA', 'DIFICIL')).toBe(4);

    expect(getRequiredSignCount('ASOCIACION_INVERSA', 'FACIL')).toBe(3);
    expect(getRequiredSignCount('ASOCIACION_INVERSA', 'MEDIO')).toBe(4);
    expect(getRequiredSignCount('ASOCIACION_INVERSA', 'DIFICIL')).toBe(4);

    expect(getRequiredSignCount('EMPAREJA_SENA', 'FACIL')).toBe(3);
    expect(getRequiredSignCount('EMPAREJA_SENA', 'MEDIO')).toBe(3);
    expect(getRequiredSignCount('EMPAREJA_SENA', 'DIFICIL')).toBe(4);

    expect(getRequiredSignCount('VERDADERO_FALSO', 'FACIL')).toBe(2);
    expect(getRequiredSignCount('SELECCIONA_DIFERENTE', 'FACIL')).toBe(4);
    expect(getRequiredSignCount('DACTILOLOGIA_ORDEN', 'DIFICIL')).toBe(1);
  });

  test('evaluatePreGamePool detecta Favoritas insuficientes (0 y parciales) y habilita canFillWithAll', async () => {
    const catalog = await dictionaryRepository.loadLocalCatalog();

    // 0 favoritas en ADIVINA_SENA (MEDIO requiere 4)
    const zeroFavs = evaluatePreGamePool({
      mode: 'ADIVINA_SENA',
      difficulty: 'MEDIO',
      filterScope: 'FAVORITES',
      senas: catalog.senas,
      categorias: catalog.categorias,
      favorites: [],
    });
    expect(zeroFavs.isInsufficient).toBe(true);
    expect(zeroFavs.availableCount).toBe(0);
    expect(zeroFavs.requiredCount).toBe(4);
    expect(zeroFavs.missingCount).toBe(4);
    expect(zeroFavs.canFillWithAll).toBe(true);

    // 3 favoritas: suficiente en FACIL (min 3), insuficiente en MEDIO (min 4)
    const threeFavIds = catalog.senas.slice(0, 3).map((s) => s.id);
    const threeFavsEasy = evaluatePreGamePool({
      mode: 'ADIVINA_SENA',
      difficulty: 'FACIL',
      filterScope: 'FAVORITES',
      senas: catalog.senas,
      categorias: catalog.categorias,
      favorites: threeFavIds,
    });
    expect(threeFavsEasy.isInsufficient).toBe(false);

    const threeFavsMedium = evaluatePreGamePool({
      mode: 'ADIVINA_SENA',
      difficulty: 'MEDIO',
      filterScope: 'FAVORITES',
      senas: catalog.senas,
      categorias: catalog.categorias,
      favorites: threeFavIds,
    });
    expect(threeFavsMedium.isInsufficient).toBe(true);
    expect(threeFavsMedium.missingCount).toBe(1);
    expect(threeFavsMedium.canFillWithAll).toBe(true);
  });

  test('contratos de ruta game.tsx y camera.tsx validan 3/6/10 rondas (10 solo en Todas), temporizador y dificultad local', () => {
    expect(QUESTION_COUNT_OPTIONS).toEqual([3, 6, 10]);
    expect(FILTERED_QUESTION_COUNT_OPTIONS).toEqual([3, 6]);
    expect(getAllowedQuestionCounts('ALL')).toEqual([3, 6, 10]);
    expect(getAllowedQuestionCounts('CATEGORY')).toEqual([3, 6]);
    expect(getAllowedQuestionCounts('FAVORITES')).toEqual([3, 6]);

    // 10 rondas solo permitido en ALL; en CATEGORY/FAVORITES normaliza automáticamente a 3
    expect(parseQuestionCount(10, 'ALL')).toBe(10);
    expect(parseQuestionCount(10, 'CATEGORY')).toBe(3);
    expect(parseQuestionCount(10, 'FAVORITES')).toBe(3);
    expect(parseQuestionCount(6, 'CATEGORY')).toBe(6);
    expect(parseQuestionCount('99', 'ALL')).toBe(3);

    const modes: PracticeActivityMode[] = MINIGAME_DEFINITIONS.map((m) => m.code);

    for (const mode of modes) {
      const cfg = buildGameRouteConfig({
        gameMode: mode,
        filterScope: 'ALL',
        questionCount: 10,
        difficulty: 'DIFICIL',
        withTimer: true,
      });
      expect(cfg.gameMode).toBe(mode);
      expect(cfg.questionCount).toBe(10);
      expect(cfg.difficulty).toBe('DIFICIL');
      expect(cfg.withTimer).toBe(true);
      expect(cfg.timerSeconds).toBe(10);

      const href = buildGameHref(cfg);
      const url = new URL(`https://ensenas.local${href}`);
      const parsed = parseGameRouteParams({
        gameMode: url.searchParams.get('gameMode'),
        filterScope: url.searchParams.get('filterScope'),
        categoryId: url.searchParams.get('categoryId'),
        questionCount: url.searchParams.get('questionCount'),
        difficulty: url.searchParams.get('difficulty'),
        withTimer: url.searchParams.get('withTimer'),
        fillWithAll: url.searchParams.get('fillWithAll'),
      });
      expect(parsed).toEqual(cfg);

      // Si llega 10 con CATEGORY o FAVORITES, normaliza a 3 sin lanzar error
      const filteredCfg = buildGameRouteConfig({
        gameMode: mode,
        filterScope: 'CATEGORY',
        categoryId: 'cat-1',
        questionCount: 10,
        difficulty: 'MEDIO',
        withTimer: false,
      });
      expect(filteredCfg.questionCount).toBe(3);

      const favCfg = parseGameRouteParams({
        gameMode: mode,
        filterScope: 'FAVORITES',
        questionCount: '10',
        difficulty: 'FACIL',
      });
      expect(favCfg.questionCount).toBe(3);
    }

    // Valores inválidos caen a MEDIO (15 s) y 3 rondas
    const safeFallback = parseGameRouteParams({
      gameMode: 'MODO_INEXISTENTE',
      filterScope: 'CATEGORY',
      questionCount: '99',
      difficulty: 'DESCONOCIDO',
      withTimer: 'false',
    });
    expect(safeFallback).toEqual({
      gameMode: 'ADIVINA_SENA',
      filterScope: 'ALL',
      categoryId: undefined,
      questionCount: 3,
      difficulty: 'MEDIO',
      withTimer: false,
      timerSeconds: 15,
      fillWithAll: false,
    });

    expect(buildCameraHref({ mode: 'spelling' })).toBe('/practice/camera?mode=spelling');
    expect(buildCameraHref({ mode: 'category', categoryId: 'cat-1' })).toBe(
      '/practice/camera?mode=category&categoryId=cat-1',
    );
  });
});
