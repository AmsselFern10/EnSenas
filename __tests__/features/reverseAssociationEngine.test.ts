import type { Sena } from '@/data/supabase/types';
import {
  buildReverseAssociationDeck,
  type EngineBuildConfig,
  evaluateReverseAssociationAnswer,
  getStimulusDisplayTexts,
} from '@/features/practice';
import { normalizeSearchText } from '@/utils/text';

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
  handshape: string,
  orden: number,
  tipo: Sena['tipo'] = 'ESTATICA',
): Sena {
  return {
    id,
    categoria_id: categoriaId,
    glosa,
    nombre_comun: nombreComun,
    tipo,
    definicion: null,
    contexto_uso: null,
    advertencia: null,
    configuracion_mano: handshape,
    punto_articulacion: 'Espacio neutro',
    orientacion_palma: 'Palma al frente',
    movimiento_trazo: 'Postura sostenida',
    orden_en_categoria: orden,
    soporta_camara: true,
    validada_en: null,
    activo: true,
    created_at: '2026-12-16T00:00:00Z',
    updated_at: '2026-12-16T00:00:00Z',
  };
}

const CATALOG_SIGNS: Sena[] = [
  makeSign('s1', 'cat-alfabeto', 'LETRA A', 'Letra A', 'Puño cerrado', 1),
  makeSign('s2', 'cat-alfabeto', 'LETRA S', 'Letra S', 'Puño cerrado', 2),
  makeSign('s3', 'cat-alfabeto', 'LETRA B', 'Letra B', 'Palma extendida', 3),
  makeSign('s4', 'cat-alfabeto', 'LETRA C', 'Letra C', 'Semicírculo C', 4),
  makeSign('s5', 'cat-saludos', 'HOLA', 'Hola', 'Palma extendida', 1, 'DINAMICA'),
  makeSign('s6', 'cat-saludos', 'GRACIAS', 'Gracias', 'Mano plana', 2, 'DINAMICA'),
  makeSign('s7', 'cat-saludos', 'CORTESIA', 'Norma de cortesía', 'Mano abierta', 3, 'DINAMICA'),
  makeSign('s8', 'cat-transporte', 'BUS', 'Bus / Autobús', 'Volante', 1, 'DINAMICA'),
  makeSign('s9', 'cat-colores', 'AZUL', 'Azul', 'Oscilación A', 1, 'DINAMICA'),
  makeSign('s10', 'cat-colores', 'ROJO', 'Rojo', 'Índice en labio', 2, 'DINAMICA'),
];

function createConfig(overrides: Partial<EngineBuildConfig> = {}): EngineBuildConfig {
  return {
    mode: 'ASOCIACION_INVERSA',
    signs: CATALOG_SIGNS,
    allSigns: CATALOG_SIGNS,
    favoriteIds: [],
    filterScope: 'ALL',
    questionCount: 3,
    difficulty: 'MEDIO',
    fillWithAll: false,
    withTimer: false,
    timerSeconds: 15,
    seed: 'reverse-seed-1',
    ...overrides,
  };
}

describe('Paso 6.2.2 — Motor puro ASOCIACION_INVERSA (reverseAssociationEngine.ts)', () => {
  test('getStimulusDisplayTexts aplica principio de no redundancia (Mayer) y respaldo en glosa', () => {
    expect(
      getStimulusDisplayTexts(makeSign('t1', 'c1', 'A', 'A', 'Puño', 1)),
    ).toEqual({
      glosaUpper: 'A',
      secondaryName: null,
    });

    expect(
      getStimulusDisplayTexts(makeSign('t2', 'c1', 'HOLA', 'Hola', 'Palma', 2)),
    ).toEqual({
      glosaUpper: 'HOLA',
      secondaryName: null,
    });

    expect(
      getStimulusDisplayTexts(
        makeSign('t3', 'c1', 'CORTESÍA', 'cortesia', 'Palma', 3),
      ),
    ).toEqual({
      glosaUpper: 'CORTESÍA',
      secondaryName: null,
    });

    expect(
      getStimulusDisplayTexts(
        makeSign('t4', 'c1', 'BUS', 'Bus / Autobús', 'Volante', 4),
      ),
    ).toEqual({
      glosaUpper: 'BUS',
      secondaryName: 'Bus / Autobús',
    });

    expect(
      getStimulusDisplayTexts(makeSign('t5', 'c1', 'GRACIAS', '   ', 'Mano', 5)),
    ).toEqual({
      glosaUpper: 'GRACIAS',
      secondaryName: null,
    });
  });

  test('genera 3 opciones en FACIL (otra categoría) y 4 en MEDIO (misma categoría), con id y glosa únicos', () => {
    const easyDeck = buildReverseAssociationDeck(
      createConfig({ difficulty: 'FACIL', questionCount: 3 }),
    );
    expect(easyDeck.questions).toHaveLength(3);
    for (const q of easyDeck.questions) {
      expect(q.options).toHaveLength(3);
      expect(q.options.filter((o) => o.isCorrect)).toHaveLength(1);
      const ids = q.options.map((o) => o.id);
      const normGlosas = q.options.map((o) => normalizeSearchText(o.sign.glosa));
      expect(new Set(ids).size).toBe(3);
      expect(new Set(normGlosas).size).toBe(3);

      const distractors = q.options.filter((o) => !o.isCorrect);
      expect(
        distractors.every((d) => d.sign.categoria_id !== q.targetSign.categoria_id),
      ).toBe(true);

      // La pista nunca revela glosa ni nombre de la seña
      expect(q.hintData.suggestion).not.toContain(q.targetSign.glosa);
      expect(q.hintData.suggestion).not.toContain(q.targetSign.nombre_comun);
    }

    const mediumDeck = buildReverseAssociationDeck(
      createConfig({
        difficulty: 'MEDIO',
        filterScope: 'CATEGORY',
        categoryId: 'cat-alfabeto',
        questionCount: 6,
      }),
    );
    expect(mediumDeck.questions).toHaveLength(6);
    expect(mediumDeck.usedDifficultyFallback).toBe(false);
    for (const q of mediumDeck.questions) {
      expect(q.options).toHaveLength(4);
      expect(q.options.every((o) => o.sign.categoria_id === 'cat-alfabeto')).toBe(
        true,
      );
    }
  });

  test('DIFICIL prioriza misma categoría o configuracion_mano y reporta fallback limpio si faltan similares', () => {
    const scarce: Sena[] = [
      makeSign('u1', 'cat-u1', 'UNICA', 'Única', 'Puño único', 1),
      makeSign('u2', 'cat-u2', 'OTRA A', 'Otra A', 'Pinza', 1),
      makeSign('u3', 'cat-u3', 'OTRA B', 'Otra B', 'Gancho', 1),
      makeSign('u4', 'cat-u4', 'OTRA C', 'Otra C', 'Índice', 1),
    ];

    const deck = buildReverseAssociationDeck(
      createConfig({
        difficulty: 'DIFICIL',
        signs: scarce,
        allSigns: scarce,
        questionCount: 3,
      }),
    );
    expect(deck.questions).toHaveLength(3);
    expect(deck.usedDifficultyFallback).toBe(true);
  });

  test('no repite targetSign consecutivamente incluso cuando pool < questionCount', () => {
    const small = CATALOG_SIGNS.slice(0, 4);
    const deck = buildReverseAssociationDeck(
      createConfig({
        signs: small,
        allSigns: small,
        questionCount: 10,
      }),
    );
    expect(deck.questions).toHaveLength(10);
    for (let i = 1; i < deck.questions.length; i += 1) {
      expect(deck.questions[i].targetSign.id).not.toBe(
        deck.questions[i - 1].targetSign.id,
      );
    }
  });

  test('tolerancia a fallos: pool vacío, IDs/glosas duplicadas, pool corto (usedPoolFallback) y evaluación segura', () => {
    expect(
      buildReverseAssociationDeck(createConfig({ signs: [], allSigns: [] }))
        .questions,
    ).toEqual([]);

    // Pool menor al número de opciones requerido en MEDIO (solo 2 señas) -> usedPoolFallback true
    const twoSigns = CATALOG_SIGNS.slice(0, 2);
    const shortDeck = buildReverseAssociationDeck(
      createConfig({
        difficulty: 'MEDIO',
        signs: twoSigns,
        allSigns: twoSigns,
        questionCount: 3,
      }),
    );
    expect(shortDeck.questions).toHaveLength(3);
    expect(shortDeck.usedPoolFallback).toBe(true);
    expect(shortDeck.questions[0].options).toHaveLength(2);

    // IDs duplicados y dos distractores con misma glosa normalizada ("hola" vs "Hola")
    const duplicatedSigns: Sena[] = [
      makeSign('d1', 'c1', 'CASA', 'Casa', 'Techo', 1),
      makeSign('d1', 'c1', 'CASA', 'Casa', 'Techo', 1),
      makeSign('d2', 'c1', 'HOLA', 'Hola', 'Palma', 2),
      makeSign('d3', 'c1', 'Hola', 'Saludo Hola', 'Palma', 3),
      makeSign('d4', 'c1', 'BUS', 'Bus', 'Volante', 4),
      makeSign('d5', 'c1', 'AZUL', 'Azul', 'Oscilación', 5),
    ];

    const dedupedDeck = buildReverseAssociationDeck(
      createConfig({
        signs: duplicatedSigns,
        allSigns: duplicatedSigns,
        questionCount: 3,
      }),
    );
    for (const q of dedupedDeck.questions) {
      const normGlosas = q.options.map((o) => normalizeSearchText(o.sign.glosa));
      expect(new Set(normGlosas).size).toBe(q.options.length);
    }

    const q0 = dedupedDeck.questions[0];
    const wrongOpt = q0.options.find((o) => !o.isCorrect);

    const win = evaluateReverseAssociationAnswer(q0, q0.correctSignId, 1120.7);
    expect(win.resultado).toBe('ACIERTO');
    expect(win.tiempoMs).toBe(1121);
    expect(win.isReviewCandidate).toBe(false);

    const timeout = evaluateReverseAssociationAnswer(q0, null, -20);
    expect(timeout.resultado).toBe('TIMEOUT');
    expect(timeout.tiempoMs).toBe(0);
    expect(timeout.isReviewCandidate).toBe(true);

    const corrupt = evaluateReverseAssociationAnswer(
      q0,
      'id-corrupto-xyz',
      Number.NaN,
    );
    expect(corrupt.resultado).toBe('FALLO');
    expect(corrupt.tiempoMs).toBe(0);
    expect(corrupt.isReviewCandidate).toBe(true);

    if (wrongOpt) {
      const wrong = evaluateReverseAssociationAnswer(q0, wrongOpt.id, 750);
      expect(wrong.resultado).toBe('FALLO');
      expect(wrong.selectedAnswerLabel).toBe(wrongOpt.revealLabel);
      expect(wrong.isReviewCandidate).toBe(true);
    }
  });
});
