import AsyncStorage from '@react-native-async-storage/async-storage';
import * as supabaseClientModule from '@/data/supabase/client';
import {
  practiceRepository,
  sanitizeLocalPracticeStats,
} from '@/data/repositories/practiceRepository';
import { computeLocalProfileMetrics } from '@/features/profile/utils/profileMetrics';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { usePracticeStore } from '@/store/usePracticeStore';
import { buildActiveSenaIdSet } from '@/utils/dictionary';
import type { Categoria, Sena } from '@/data/supabase/types';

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
      getAllKeys: jest.fn(async () => Object.keys(store)),
      clear: jest.fn(async () => {
        store = {};
      }),
    },
  };
});

jest.mock('@/data/supabase/client', () => {
  const state: { supabase: unknown } = { supabase: null };
  return {
    __esModule: true,
    __state: state,
    get supabase() {
      return state.supabase;
    },
    get isSupabaseConfigured() {
      return Boolean(state.supabase);
    },
  };
});

function setFakeSupabase(rpc: jest.Mock): void {
  const clientModule = supabaseClientModule as unknown as {
    __state: { supabase: unknown };
  };
  clientModule.__state.supabase = { rpc };
}

function makeCategory(id: string, activo: boolean): Categoria {
  return {
    id,
    nombre: `Categoría ${id}`,
    descripcion: null,
    grupo: 'BASICAS',
    orden: 1,
    icono: 'hand',
    activo,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  } as unknown as Categoria;
}

function makeSign(id: string, categoriaId: string, activo: boolean): Sena {
  return {
    id,
    categoria_id: categoriaId,
    glosa: `Sena ${id}`,
    nombre_comun: `Sena ${id}`,
    definicion: null,
    contexto_uso: null,
    advertencia: null,
    configuracion_mano: 'MANO_DERECHA',
    punto_articulacion: null,
    movimiento: null,
    movimiento_trazo: null,
    orientacion_palma: null,
    expresion_facial: null,
    validada_en: null,
    tipo: 'PALABRA',
    soporta_camara: true,
    orden_en_categoria: 1,
    activo,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  } as unknown as Sena;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  const clientModule = supabaseClientModule as unknown as {
    __state: { supabase: unknown };
  };
  clientModule.__state.supabase = null;
  useDictionaryStore.setState({
    categorias: [],
    senas: [],
    hydrated: false,
  });
  usePracticeStore.setState({
    stats: sanitizeLocalPracticeStats({}),
    summary: {
      senas_practicadas: 0,
      senas_dominadas: 0,
      racha_actual: 0,
      tiempo_total_segundos: 0,
    },
    failedSignIds: [],
    culturalQuizProgress: {},
    hydrated: false,
  });
});

describe('Integridad de resumen y progreso local (Lote 2)', () => {
  test('excluye señas y categorías inactivas de métricas locales', () => {
    const stats = sanitizeLocalPracticeStats({
      practiceDates: ['2026-12-18'],
      totalSeconds: 90,
      signStats: {
        activa: { aciertos: 5, aciertosCamara: 1, fallos: 0 },
        inactiva: { aciertos: 5, aciertosCamara: 1, fallos: 0 },
        categoriaInactiva: { aciertos: 5, aciertosCamara: 1, fallos: 0 },
      },
      rachaActual: 1,
      rachaMaxima: 1,
      ultimaFechaLocal: '2026-12-18',
    });
    const activeIds = buildActiveSenaIdSet(
      [makeCategory('cat-on', true), makeCategory('cat-off', false)],
      [
        makeSign('activa', 'cat-on', true),
        makeSign('inactiva', 'cat-on', false),
        makeSign('categoriaInactiva', 'cat-off', true),
      ],
    );

    const summary = practiceRepository.computeLocalSummary(stats, activeIds);
    expect(summary.senas_practicadas).toBe(1);
    expect(summary.senas_dominadas).toBe(1);

    const metrics = computeLocalProfileMetrics(
      stats,
      '2026-12-19T18:00:00Z',
      activeIds,
    );
    expect(metrics.masteredSigns).toBe(1);
  });

  test('refreshSummary del store aplica el catálogo activo cargado', async () => {
    await AsyncStorage.setItem(
      '@practice_stats',
      JSON.stringify({
        practiceDates: ['2026-12-18'],
        totalSeconds: 60,
        signStats: {
          activa: { aciertos: 4, aciertosCamara: 1, fallos: 0 },
          inactiva: { aciertos: 4, aciertosCamara: 1, fallos: 0 },
        },
        rachaActual: 1,
        rachaMaxima: 1,
        ultimaFechaLocal: '2026-12-18',
      }),
    );
    useDictionaryStore.setState({
      categorias: [makeCategory('cat-on', true)],
      senas: [
        makeSign('activa', 'cat-on', true),
        makeSign('inactiva', 'cat-on', false),
      ],
      hydrated: true,
    });

    await usePracticeStore.getState().refreshSummary(false);
    expect(usePracticeStore.getState().summary.senas_dominadas).toBe(1);
    expect(usePracticeStore.getState().summary.senas_practicadas).toBe(1);
  });

  test('fetchProfileSummary usa la nube como fuente autoritativa y no Math.max', async () => {
    await AsyncStorage.setItem(
      '@practice_stats',
      JSON.stringify({
        practiceDates: ['2026-12-18'],
        totalSeconds: 500,
        signStats: {
          s1: { aciertos: 9, fallos: 0 },
          s2: { aciertos: 9, fallos: 0 },
        },
        rachaActual: 9,
        rachaMaxima: 9,
        ultimaFechaLocal: '2026-12-18',
      }),
    );
    const rpc: jest.Mock = jest.fn(async () => ({
      data: [
        {
          senas_practicadas: 1,
          senas_dominadas: 0,
          racha_actual: 2,
          tiempo_total_segundos: 40,
        },
      ],
      error: null,
    }));
    setFakeSupabase(rpc);

    const remoteSummary = await practiceRepository.fetchProfileSummary(true);
    expect(rpc).toHaveBeenCalledWith('resumen_perfil');
    expect(remoteSummary).toEqual({
      senas_practicadas: 1,
      senas_dominadas: 0,
      racha_actual: 2,
      tiempo_total_segundos: 40,
    });

    rpc.mockResolvedValueOnce({
      data: null,
      error: { message: 'network down' },
    });
    const fallback = await practiceRepository.fetchProfileSummary(true);
    // Fallback local: refleja los datos locales sin inventar una mezcla.
    expect(fallback.senas_dominadas).toBe(2);
    expect(fallback.tiempo_total_segundos).toBe(500);
  });
});
