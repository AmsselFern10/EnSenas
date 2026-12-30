import { dictionaryRepository } from '@/data/repositories/dictionaryRepository';
import type { LocalPracticeStats } from '@/data/repositories/practiceRepository';
import type { Categoria, Sena } from '@/data/supabase/types';
import {
  HOME_SHORTCUTS,
  MASTERED_SIGN_THRESHOLD,
  resolveActiveCategoryState,
  resolveHomeShortcutAction,
  resolveInitialRoute,
  resolveStartupRouteState,
  selectDailySign,
} from '@/features/home';
import { getCameraEligibleCategories } from '@/features/practice';
import { computeStreakFromDates, getDailySignIndex } from '@/utils/dates';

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

const SAMPLE_CATEGORIES: Categoria[] = [
  {
    id: 'cat-1',
    nombre: 'Alfabeto',
    grupo: 'BASICAS',
    icono: 'TextAa',
    orden: 1,
    activo: true,
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
  },
  {
    id: 'cat-3',
    nombre: 'Saludos y normas de cortesía',
    grupo: 'INTERACCION',
    icono: 'Handshake',
    orden: 3,
    activo: true,
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
  },
  {
    id: 'cat-off',
    nombre: 'Inactiva',
    grupo: 'ENTORNO',
    icono: 'Bus',
    orden: 99,
    activo: false,
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
  },
];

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
    configuracion_mano: 'Puño',
    punto_articulacion: 'Espacio neutro',
    orientacion_palma: 'Al frente',
    movimiento_trazo: 'Sostenida',
    orden_en_categoria: orden,
    soporta_camara: true,
    validada_en: null,
    activo,
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
  };
}

const SAMPLE_SIGNS: Sena[] = [
  makeSign('sena-1', 'cat-1', 'letra a', 1),
  makeSign('sena-2', 'cat-1', 'letra b', 2),
  makeSign('sena-3', 'cat-3', 'hola', 1),
  makeSign('sena-4', 'cat-3', 'gracias', 2),
  makeSign('sena-5', 'cat-3', 'buenos dias', 3),
  makeSign('sena-inactive', 'cat-3', 'oculta', 4, false),
];

describe('Lógica pura de Inicio y Arranque (Paso 4.1)', () => {
  test('resolveInitialRoute y resolveStartupRouteState respetan flujo offline-first', () => {
    expect(
      resolveStartupRouteState({
        hydrated: false,
        onboardingSeen: false,
        session: null,
      }),
    ).toBeNull();

    expect(
      resolveInitialRoute({ onboardingSeen: false, session: null }),
    ).toBe('/(auth)/onboarding');

    expect(
      resolveInitialRoute({ onboardingSeen: true, session: null }),
    ).toBe('/(auth)/access');

    expect(
      resolveInitialRoute({
        onboardingSeen: true,
        session: { mode: 'guest', userId: 'guest-uuid' },
      }),
    ).toBe('/(tabs)');

    // Sesión expirada sin red conserva acceso completo a /(tabs)
    expect(
      resolveInitialRoute({
        onboardingSeen: true,
        session: { mode: 'auth', userId: 'auth-uuid', needsReauth: true },
      }),
    ).toBe('/(tabs)');
  });

  test('selectDailySign calcula Seña del día determinista en America/Managua (UTC-6)', () => {
    const startOfManaguaDay = selectDailySign({
      senas: SAMPLE_SIGNS,
      categorias: SAMPLE_CATEGORIES,
      referenceNow: '2026-12-15T06:00:00Z', // 2026-12-15 00:00 UTC-6
    });
    const endOfSameManaguaDay = selectDailySign({
      senas: [...SAMPLE_SIGNS].reverse(), // Orden distinto de entrada
      categorias: SAMPLE_CATEGORIES,
      referenceNow: '2026-12-16T05:59:59Z', // 2026-12-15 23:59:59 UTC-6
    });
    const nextManaguaDay = selectDailySign({
      senas: SAMPLE_SIGNS,
      categorias: SAMPLE_CATEGORIES,
      referenceNow: '2026-12-16T06:00:00Z', // 2026-12-16 00:00 UTC-6
    });

    expect(startOfManaguaDay).not.toBeNull();
    expect(startOfManaguaDay?.dateKey).toBe('2026-12-15');
    expect(startOfManaguaDay?.sena.id).toBe(endOfSameManaguaDay?.sena.id);
    expect(startOfManaguaDay?.glosa).toBe(startOfManaguaDay?.glosa.toUpperCase());
    expect(startOfManaguaDay?.sena.activo).toBe(true);

    expect(nextManaguaDay?.dateKey).toBe('2026-12-16');
    expect(nextManaguaDay?.sena.id).not.toBe(startOfManaguaDay?.sena.id);

    expect(
      selectDailySign({
        senas: [makeSign('inactive-only', 'cat-1', 'NADA', 1, false)],
        categorias: SAMPLE_CATEGORIES,
      }),
    ).toBeNull();
  });

  test('resolveActiveCategoryState aplica Zero Dead Screens cuando no hay historial', () => {
    const emptyStats: LocalPracticeStats = {
      practiceDates: [],
      totalSeconds: 0,
      signStats: {},
      lastActiveCategoryId: null,
      rachaActual: 0,
      rachaMaxima: 0,
      ultimaFechaLocal: null,
    };

    const result = resolveActiveCategoryState({
      categorias: SAMPLE_CATEGORIES,
      senas: SAMPLE_SIGNS,
      stats: emptyStats,
    });

    expect(result.kind).toBe('first_time');
    if (result.kind === 'first_time') {
      expect(result.title).toBe('Estudia tu primera seña');
      expect(result.ctaLabel).toBe('Ver primera seña');
      expect(result.suggestedCategoryId).toBe('cat-3');
      expect(result.suggestedSenaId).toBe('sena-3');
    }
  });

  test('resolveActiveCategoryState calcula X de Y exploradas en actividades cuando la categoría no tiene modelo de cámara', () => {
    const stats: LocalPracticeStats = {
      practiceDates: ['2026-12-15'],
      totalSeconds: 180,
      lastActiveCategoryId: 'cat-3',
      rachaActual: 1,
      rachaMaxima: 1,
      ultimaFechaLocal: '2026-12-15',
      signStats: {
        'sena-3': { aciertos: MASTERED_SIGN_THRESHOLD, fallos: 0 },
        'sena-4': { aciertos: 1, fallos: 1 },
        'sena-5': { aciertos: 0, fallos: 1 },
      },
    };

    const result = resolveActiveCategoryState({
      categorias: SAMPLE_CATEGORIES,
      senas: SAMPLE_SIGNS,
      stats,
    });

    expect(result.kind).toBe('active');
    if (result.kind === 'active') {
      expect(result.category.id).toBe('cat-3');
      expect(result.eyebrow).toBe('Categoría activa · Saludos y normas de cortesía');
      expect(result.masteredCount).toBe(2);
      expect(result.totalCount).toBe(3);
      expect(result.progressLabel).toBe('2 de 3 exploradas en actividades');
      expect(result.progressRatio).toBeCloseTo(2 / 3);
      expect(result.ctaLabel).toBe('Continuar práctica');
    }
  });

  test('resolveActiveCategoryState usa fallback a la categoría con más intentos si lastActiveCategoryId no aplica', () => {
    const stats: LocalPracticeStats = {
      practiceDates: ['2026-12-15'],
      totalSeconds: 60,
      lastActiveCategoryId: 'cat-off',
      rachaActual: 1,
      rachaMaxima: 1,
      ultimaFechaLocal: '2026-12-15',
      signStats: {
        'sena-1': { aciertos: 3, aciertosCamara: 1, fallos: 1 },
        'sena-2': { aciertos: 1, aciertosCamara: 0, fallos: 0 },
      },
    };

    const result = resolveActiveCategoryState({
      categorias: SAMPLE_CATEGORIES,
      senas: SAMPLE_SIGNS,
      stats,
    });

    expect(result.kind).toBe('active');
    if (result.kind === 'active') {
      expect(result.category.id).toBe('cat-1');
      expect(result.progressLabel).toMatch(/^1 de 2 (practicadas|exploradas en actividades)$/);
    }
  });

  test('HOME_SHORTCUTS incluye cámara por categoría, minijuegos, chatbot, ajustes, historia y mapa sin emojis', () => {
    expect(HOME_SHORTCUTS).toHaveLength(6);
    expect(HOME_SHORTCUTS.map((s) => s.id)).toEqual([
      'camera_practice',
      'minigames',
      'lsn_history',
      'lsn_map',
      'chatbot',
      'settings',
    ]);

    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u2600-\u26FF\u2700-\u27BF]/u;
    for (const item of HOME_SHORTCUTS) {
      expect(emojiRegex.test(item.title)).toBe(false);
      expect(emojiRegex.test(item.subtitle)).toBe(false);
    }

    const byId = new Map(HOME_SHORTCUTS.map((item) => [item.id, item]));
    expect(resolveHomeShortcutAction(byId.get('camera_practice')!)).toEqual({
      kind: 'open_camera_categories',
    });
    expect(resolveHomeShortcutAction(byId.get('minigames')!)).toEqual({
      kind: 'navigate',
      route: '/(tabs)/practice?mode=games',
    });
    expect(resolveHomeShortcutAction(byId.get('chatbot')!)).toEqual({
      kind: 'navigate',
      route: '/(tabs)/community?section=tutor',
    });
    expect(resolveHomeShortcutAction(byId.get('settings')!)).toEqual({
      kind: 'navigate',
      route: '/settings',
    });
  });

  test('el catálogo semilla entrega las 5 categorías habilitadas con cámara (sin Colores) para el selector desde Inicio', async () => {
    const catalog = await dictionaryRepository.loadLocalCatalog();
    const cameraCategories = getCameraEligibleCategories(
      catalog.categorias,
      catalog.senas,
    );

    expect(cameraCategories).toHaveLength(5);
    expect(
      cameraCategories.some((entry) =>
        entry.category.nombre.toLowerCase().includes('colores'),
      ),
    ).toBe(false);
    for (const entry of cameraCategories) {
      expect(entry.signCount).toBeGreaterThan(0);
    }
  });

  test('catálogo semilla 100 % offline entrega Seña del día completa y Hero sin ceros', async () => {
    const catalog = await dictionaryRepository.loadLocalCatalog();
    expect(catalog.categorias.length).toBeGreaterThan(0);
    expect(catalog.senas.length).toBeGreaterThan(0);

    const daily = selectDailySign({
      senas: catalog.senas,
      categorias: catalog.categorias,
      referenceNow: '2026-12-16T06:35:00Z',
    });
    expect(daily).not.toBeNull();
    expect(daily?.sena.configuracion_mano.length).toBeGreaterThan(0);
    expect(daily?.sena.punto_articulacion.length).toBeGreaterThan(0);
    expect(daily?.sena.orientacion_palma.length).toBeGreaterThan(0);
    expect(daily?.sena.movimiento_trazo.length).toBeGreaterThan(0);

    const hero = resolveActiveCategoryState({
      categorias: catalog.categorias,
      senas: catalog.senas,
      stats: {
        practiceDates: [],
        totalSeconds: 0,
        signStats: {},
        lastActiveCategoryId: null,
        rachaActual: 0,
        rachaMaxima: 0,
        ultimaFechaLocal: null,
      },
    });
    expect(hero.kind).toBe('first_time');
    if (hero.kind === 'first_time') {
      expect(hero.suggestedSenaId).not.toBeNull();
      expect(hero.title).toBe('Estudia tu primera seña');
    }
  });

  test('protege contra catálogo vacío sin división por cero y evita repeticiones consecutivas', () => {
    expect(getDailySignIndex(0, '2026-12-16T12:00:00Z')).toBe(-1);
    expect(getDailySignIndex(-3, '2026-12-16T12:00:00Z')).toBe(-1);
    expect(selectDailySign({ senas: [], categorias: SAMPLE_CATEGORIES })).toBeNull();

    const day1 = selectDailySign({
      senas: SAMPLE_SIGNS,
      categorias: SAMPLE_CATEGORIES,
      referenceNow: '2026-12-15T12:00:00Z',
    });
    const day2 = selectDailySign({
      senas: SAMPLE_SIGNS,
      categorias: SAMPLE_CATEGORIES,
      referenceNow: '2026-12-16T12:00:00Z',
    });
    const day3 = selectDailySign({
      senas: SAMPLE_SIGNS,
      categorias: SAMPLE_CATEGORIES,
      referenceNow: '2026-12-17T12:00:00Z',
    });

    expect(day1?.sena.id).not.toBe(day2?.sena.id);
    expect(day2?.sena.id).not.toBe(day3?.sena.id);
  });

  test('racha UTC-6 preserva práctica de ayer hasta medianoche Nicaragua y reinicia si falta día completo', () => {
    // Última práctica: 2026-12-15 (UTC-6). En 2026-12-16 23:59 UTC-6 (= 2026-12-17 05:59 UTC) sigue vigente
    expect(
      computeStreakFromDates(['2026-12-14', '2026-12-15'], '2026-12-17T05:59:59Z'),
    ).toBe(2);
    // 1 segundo después (2026-12-17 00:00 UTC-6 = 06:00 UTC), pasa a 0 por faltar el 16 completo
    expect(
      computeStreakFromDates(['2026-12-14', '2026-12-15'], '2026-12-17T06:00:00Z'),
    ).toBe(0);
  });
});
