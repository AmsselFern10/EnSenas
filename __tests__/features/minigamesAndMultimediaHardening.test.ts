import type { MultimediaSena, Sena } from '@/data/supabase/types';
import {
  buildFingerspellingDeck,
  buildMediaFallbackChain,
  resolveStreakStatus,
} from '@/features/practice';
import { practiceRepository } from '@/data/repositories/practiceRepository';
import { syncCatalogWithTombstones } from '@/data/sync/catalogSync';
import AsyncStorage from '@react-native-async-storage/async-storage';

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
  nombreComun: string,
  orden = 1,
): Sena {
  return {
    id,
    categoria_id: categoriaId,
    glosa,
    nombre_comun: nombreComun,
    tipo: 'ESTATICA',
    definicion: null,
    contexto_uso: null,
    advertencia: null,
    configuracion_mano: 'Puño',
    punto_articulacion: 'Espacio neutro',
    orientacion_palma: 'Al frente',
    movimiento_trazo: 'Postura sostenida',
    orden_en_categoria: orden,
    soporta_camara: true,
    validada_en: null,
    activo: true,
    created_at: '2026-12-16T00:00:00Z',
    updated_at: '2026-12-16T00:00:00Z',
  };
}

function makeMedia(
  id: string,
  senaId: string,
  tipo_recurso: MultimediaSena['tipo_recurso'],
  storage_path: string,
  overrides: Partial<MultimediaSena> = {},
): MultimediaSena {
  return {
    id,
    sena_id: senaId,
    tipo_recurso,
    etiqueta: id,
    storage_path,
    duracion_ms: tipo_recurso === 'IMAGEN' ? null : 2000,
    tamano_bytes: 50000,
    es_referencial: false,
    es_principal: false,
    orden: 1,
    activo: true,
    created_at: '2026-12-16T00:00:00Z',
    updated_at: '2026-12-16T00:00:00Z',
    ...overrides,
  };
}

describe('Auditoría Minijuegos y Multimedia — regresiones Lotes 1 a 3', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.restoreAllMocks();
  });

  test('buildMediaFallbackChain respeta orden por modo y usa poster_path en cuadrículas', () => {
    const media: MultimediaSena[] = [
      makeMedia('m-vid', 's1', 'VIDEO', 's1/video.mp4', {
        es_principal: true,
        poster_path: 's1/poster.webp',
      }),
      makeMedia('m-ava', 's1', 'AVATAR', 's1/avatar.mp4', { orden: 2 }),
      makeMedia('m-img', 's1', 'IMAGEN', 's1/imagen.webp', { orden: 3 }),
    ];

    const videoChain = buildMediaFallbackChain('s1', media, 'video');
    expect(videoChain.map((c) => c.kind)).toEqual([
      'video',
      'avatar',
      'image',
      'poster',
    ]);

    const imageChain = buildMediaFallbackChain('s1', media, 'image');
    expect(imageChain.map((c) => c.kind)).toEqual(['image', 'poster']);
  });

  test('catalogSync invalida también poster_path cuando cambia o se desactiva un medio', async () => {
    const removed: string[] = [];
    const mediaId = '70000000-0000-4000-8000-000000000099';
    const baseMedia = makeMedia(mediaId, '20000000-0000-4000-8000-000000000001', 'VIDEO', 'alfabeto/x/v1.mp4', {
      poster_path: 'alfabeto/x/p1.webp',
      updated_at: '2026-12-16T00:00:00Z',
    });

    await AsyncStorage.setItem(
      '@dictionary_cache',
      JSON.stringify({
        version: '1.0.3',
        categorias: [
          {
            id: '10000000-0000-4000-8000-000000000001',
            nombre: 'Alfabeto',
            grupo: 'BASICAS',
            icono: 'abc',
            orden: 1,
            activo: true,
            created_at: '2026-12-16T00:00:00Z',
            updated_at: '2026-12-16T00:00:00Z',
          },
        ],
        senas: [makeSign('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'HOLA', 'Hola')],
        multimedia_senas: [baseMedia],
        tipos_actividad: [],
        articulos_culturales: [],
      }),
    );

    await syncCatalogWithTombstones(
      {
        fetchUpdatedSince: async () => ({
          categorias: [],
          senas: [],
          multimedia_senas: [
            {
              ...baseMedia,
              activo: false,
              updated_at: '2026-12-19T00:00:00Z',
            },
          ],
          tipos_actividad: [],
          articulos_culturales: [],
          directorio_apoyo: [],
          preguntas_frecuentes: [],
          recursos: [],
          tombstones: [],
        }),
      },
      async (paths) => {
        removed.push(...paths);
      },
    );

    expect(removed).toContain('alfabeto/x/v1.mp4');
    expect(removed).toContain('alfabeto/x/p1.webp');
  });

  test('fingerspellingEngine preserva Ñ, excluye letras de 1 carácter/dígitos y hace fallback a allSigns', () => {
    const letraN = makeSign('s-n', 'cat-abc', 'LETRA N', 'N', 1);
    const letraEnie = makeSign('s-enie', 'cat-abc', 'LETRA Ñ', 'Ñ', 2);
    const numero1 = makeSign('s-num', 'cat-num', '1', 'Uno', 1);
    const palabra = makeSign('s-pal', 'cat-fam', 'NIÑO', 'Niño', 1);

    const deck = buildFingerspellingDeck({
      mode: 'DACTILOLOGIA_ORDEN',
      signs: [letraN, letraEnie, numero1],
      allSigns: [letraN, letraEnie, numero1, palabra],
      favoriteIds: [],
      filterScope: 'CATEGORY',
      categoryId: 'cat-abc',
      questionCount: 3,
      difficulty: 'FACIL',
      fillWithAll: false,
      withTimer: false,
      timerSeconds: 20,
      seed: 'enie-check',
    });

    expect(deck.usedPoolFallback).toBe(true);
    expect(deck.questions.length).toBeGreaterThan(0);
    const first = deck.questions[0];
    expect(first.targetWord).toBe('NIÑO');
    const enieTile = first.tilePool.find((t) => t.letter === 'Ñ' && !t.isDistractor);
    const nTile = first.tilePool.find((t) => t.letter === 'N' && !t.isDistractor);
    expect(enieTile?.signId).toBe('s-enie');
    expect(nTile?.signId).toBe('s-n');
  });

  test('resolveStreakStatus devuelve actual = 0 cuando la racha está apagada', () => {
    const status = resolveStreakStatus({
      rachaActual: 4,
      rachaMaxima: 7,
      ultimaFechaLocal: '2026-12-10',
      practiceDates: ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'],
      referenceNow: '2026-12-19T18:00:00Z',
    });

    expect(status.status).toBe('apagada');
    expect(status.actual).toBe(0);
    expect(status.maxima).toBe(7);
  });

  test('practiceRepository acota duración a 7200 s y evita doble conteo post-drenado', async () => {
    const evt = {
      id: 'evt-durable-1',
      tipo_actividad: 'ADIVINA_SENA' as const,
      categoria_id: 'cat-1',
      ocurrio_en: '2026-12-19T18:00:00Z',
      duracion_segundos: 99999,
      con_temporizador: false,
      dispositivo_modelo: null,
      intentos: [
        {
          id: 'att-1',
          sena_id: 's-1',
          resultado: 'ACIERTO' as const,
          tiempo_ms: 1200,
          confianza_ia: null,
          version_modelo_id: null,
          ocurrio_en: '2026-12-19T18:00:00Z',
        },
      ],
    };

    const first = await practiceRepository.recordCompletedSession(evt);
    expect(first.totalSeconds).toBe(7200);
    expect(first.recordedSessionIds).toContain('evt-durable-1');

    // Simular que la cola ya se drenó
    await AsyncStorage.setItem('@offline_sync_queue', JSON.stringify([]));

    const second = await practiceRepository.recordCompletedSession(evt);
    expect(second.totalSeconds).toBe(7200);
    expect(second.signStats['s-1']?.aciertos).toBe(1);
  });
});
