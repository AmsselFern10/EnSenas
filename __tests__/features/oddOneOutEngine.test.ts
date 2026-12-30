import type { Sena } from '@/data/supabase/types';
import {
  buildOddOneOutDeck,
  type EngineBuildConfig,
  evaluateOddOneOutAnswer,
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
  nombreComun: string,
  handshape: string,
  orden: number,
  tipo: Sena['tipo'] = 'ESTATICA',
  palm: string = 'Palma al frente',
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
    orientacion_palma: palm,
    movimiento_trazo: tipo === 'ESTATICA' ? 'Postura sostenida' : 'Arco suave',
    orden_en_categoria: orden,
    soporta_camara: true,
    validada_en: null,
    activo: true,
    created_at: '2026-12-16T00:00:00Z',
    updated_at: '2026-12-16T00:00:00Z',
  };
}

const CATALOG_SIGNS: Sena[] = [
  makeSign('a1', 'cat-alfabeto', 'A', 'A', 'Puño cerrado', 1, 'ESTATICA'),
  makeSign('a2', 'cat-alfabeto', 'S', 'Letra S', 'Puño cerrado', 2, 'ESTATICA'),
  makeSign('a3', 'cat-alfabeto', 'E', 'Letra E', 'Puño cerrado', 3, 'ESTATICA'),
  makeSign('a6', 'cat-alfabeto', 'M', 'Letra M', 'Puño cerrado', 4, 'ESTATICA'),
  makeSign('a4', 'cat-alfabeto', 'B', 'Letra B', 'Palma extendida', 5, 'ESTATICA'),
  makeSign('a5', 'cat-alfabeto', 'J', 'Letra J', 'Meñique curvo', 6, 'DINAMICA'),
  makeSign('b1', 'cat-saludos', 'HOLA', 'Hola', 'Palma extendida', 1, 'DINAMICA'),
  makeSign('b2', 'cat-saludos', 'GRACIAS', 'Gracias', 'Mano plana', 2, 'DINAMICA'),
  makeSign('b3', 'cat-saludos', 'CORTESIA', 'Norma de cortesía', 'Mano abierta', 3, 'DINAMICA'),
  makeSign('c1', 'cat-numeros', 'UNO', 'Uno', 'Índice vertical', 1, 'ESTATICA'),
  makeSign('c2', 'cat-numeros', 'DOS', 'Dos', 'V extendida', 2, 'ESTATICA'),
  makeSign('c3', 'cat-numeros', 'TRES', 'Tres', 'Tres dedos', 3, 'ESTATICA'),
];

const SIGN_BY_ID = new Map(CATALOG_SIGNS.map((sign) => [sign.id, sign]));

function createConfig(overrides: Partial<EngineBuildConfig> = {}): EngineBuildConfig {
  return {
    mode: 'SELECCIONA_DIFERENTE',
    signs: CATALOG_SIGNS,
    allSigns: CATALOG_SIGNS,
    favoriteIds: [],
    filterScope: 'ALL',
    questionCount: 3,
    difficulty: 'MEDIO',
    fillWithAll: false,
    withTimer: false,
    timerSeconds: 15,
    seed: 'odd-seed-1',
    ...overrides,
  };
}

function normalize(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

describe('oddOneOutEngine (Motor 5 — SELECCIONA_DIFERENTE)', () => {
  test('genera exactamente 3, 6 o 10 preguntas y normaliza 10 fuera de Todas a 3', () => {
    expect(
      buildOddOneOutDeck(createConfig({ questionCount: 3 })).questions,
    ).toHaveLength(3);
    expect(
      buildOddOneOutDeck(createConfig({ questionCount: 6 })).questions,
    ).toHaveLength(6);
    expect(
      buildOddOneOutDeck(createConfig({ questionCount: 10 })).questions,
    ).toHaveLength(10);
    expect(
      buildOddOneOutDeck(
        createConfig({
          filterScope: 'CATEGORY',
          categoryId: 'cat-alfabeto',
          questionCount: 10,
        }),
      ).questions,
    ).toHaveLength(3);

    const deck = buildOddOneOutDeck(
      createConfig({ questionCount: 3, difficulty: 'MEDIO', seed: 'shape-check' }),
    );

    for (const question of deck.questions) {
      expect(question.options).toHaveLength(4);
      const optionIds = question.options.map((opt) => opt.id);
      expect(new Set(optionIds).size).toBe(4);
      expect(question.baseGroupIds).toHaveLength(3);
      expect(new Set(question.baseGroupIds).size).toBe(3);

      expect(optionIds).toContain(question.intruderSignId);
      expect(question.baseGroupIds).not.toContain(question.intruderSignId);
      for (const baseId of question.baseGroupIds) {
        expect(optionIds).toContain(baseId);
      }

      const intruderOption = question.options.find(
        (opt) => opt.id === question.intruderSignId,
      );
      expect(intruderOption).toBeDefined();
      expect(question.criterionSummary.trim().length).toBeGreaterThan(0);

      // La pista es neutra: no revela el ID de la seña ni usa lenguaje técnico
      const hintText = normalize(
        `${question.hintData.title} ${question.hintData.suggestion}`,
      );
      expect(hintText.length).toBeGreaterThan(0);
      expect(hintText).not.toContain(question.intruderSignId.toLowerCase());
      expect(hintText).not.toMatch(/intrus|fallback|timeout|feedback|hub/);
      expect(intruderOption?.revealLabel.length).toBeGreaterThan(0);
      expect(question.questionId.length).toBeGreaterThan(0);
    }

    expect(deck.usedDifficultyFallback).toBe(false);
    expect(deck.usedPoolFallback).toBe(false);
  });

  test('filterScope CATEGORY: en FACIL y MEDIO las 3 base pertenecen a categoryId y la intrusa es de otra categoría', () => {
    for (const difficulty of ['FACIL', 'MEDIO'] as const) {
      const deck = buildOddOneOutDeck(
        createConfig({
          difficulty,
          filterScope: 'CATEGORY',
          categoryId: 'cat-alfabeto',
          seed: `category-${difficulty}`,
        }),
      );
      expect(deck.questions).toHaveLength(3);
      expect(deck.usedDifficultyFallback).toBe(false);
      expect(deck.usedPoolFallback).toBe(false);

      for (const question of deck.questions) {
        // 3 señas base de la categoría filtrada
        for (const baseId of question.baseGroupIds) {
          expect(SIGN_BY_ID.get(baseId)?.categoria_id).toBe('cat-alfabeto');
        }
        // 1 intrusa de otra categoría del catálogo
        const intruder = SIGN_BY_ID.get(question.intruderSignId);
        expect(intruder).toBeDefined();
        expect(intruder?.categoria_id).not.toBe('cat-alfabeto');
        expect(question.baseGroupIds).toHaveLength(3);
        expect(question.options).toHaveLength(4);
        expect(question.criterionKind).toBe('CATEGORY');
      }
    }
  });

  test('FACIL prioriza 3 base del mismo tipo e intrusa de otra categoría y distinto tipo; si no existe, usa otra categoría', () => {
    const deck = buildOddOneOutDeck(
      createConfig({
        difficulty: 'FACIL',
        filterScope: 'CATEGORY',
        categoryId: 'cat-alfabeto',
        seed: 'easy-type',
      }),
    );

    for (const question of deck.questions) {
      const baseSigns = question.baseGroupIds.map((id) => SIGN_BY_ID.get(id));
      const intruder = SIGN_BY_ID.get(question.intruderSignId);
      const baseTypes = new Set(baseSigns.map((sign) => sign?.tipo));

      expect(baseTypes.size).toBe(1);
      expect(intruder?.tipo).not.toBe(baseSigns[0]?.tipo);
      expect(intruder?.categoria_id).not.toBe(baseSigns[0]?.categoria_id);
    }

    const sameTypeCatalog: Sena[] = [
      makeSign('x1', 'cat-x', 'UNO', 'Uno', 'Índice', 1, 'ESTATICA'),
      makeSign('x2', 'cat-x', 'DOS', 'Dos', 'V', 2, 'ESTATICA'),
      makeSign('x3', 'cat-x', 'TRES', 'Tres', 'Tres dedos', 3, 'ESTATICA'),
      makeSign('y1', 'cat-y', 'CUATRO', 'Cuatro', 'Cuatro dedos', 1, 'ESTATICA'),
      makeSign('y2', 'cat-y', 'CINCO', 'Cinco', 'Mano abierta', 2, 'ESTATICA'),
    ];
    const fallbackDeck = buildOddOneOutDeck(
      createConfig({
        difficulty: 'FACIL',
        signs: sameTypeCatalog,
        allSigns: sameTypeCatalog,
        seed: 'easy-same-type',
      }),
    );

    expect(fallbackDeck.questions).toHaveLength(3);
    expect(fallbackDeck.usedDifficultyFallback).toBe(false);
    expect(fallbackDeck.usedPoolFallback).toBe(false);
    for (const question of fallbackDeck.questions) {
      const intruder = sameTypeCatalog.find((sign) => sign.id === question.intruderSignId);
      const baseSigns = question.baseGroupIds.map((id) =>
        sameTypeCatalog.find((sign) => sign.id === id),
      );
      expect(intruder?.categoria_id).not.toBe(baseSigns[0]?.categoria_id);
      expect(question.criterionKind).toBe('CATEGORY');
    }
  });

  test('DIFICIL: arma 6 opciones (4 base misma categoría/mano + 2 intrusas distinta configuracion_mano u orientacion_palma) sin duplicar IDs ni glosas', () => {
    const deck = buildOddOneOutDeck(
      createConfig({
        difficulty: 'DIFICIL',
        filterScope: 'CATEGORY',
        categoryId: 'cat-alfabeto',
        seed: 'hard-handshape',
      }),
    );

    expect(deck.questions).toHaveLength(3);
    expect(deck.usedDifficultyFallback).toBe(false);
    expect(deck.usedPoolFallback).toBe(false);

    for (const question of deck.questions) {
      expect(question.options).toHaveLength(6);
      expect(question.baseGroupIds).toHaveLength(4);
      expect(question.intruderSignIds).toHaveLength(2);
      expect(question.intruderSignIds).toContain(question.intruderSignId);

      const optionIds = question.options.map((opt) => opt.id);
      const optionGlosas = question.options.map((opt) => normalize(opt.sign.glosa));
      expect(new Set(optionIds).size).toBe(6);
      expect(new Set(optionGlosas).size).toBe(6);

      const baseSigns = question.baseGroupIds.map((id) => SIGN_BY_ID.get(id));
      const intruders = question.intruderSignIds.map((id) => SIGN_BY_ID.get(id));
      const baseCategories = new Set(baseSigns.map((sign) => sign?.categoria_id));
      const baseHandshapes = new Set(
        baseSigns.map((sign) => normalize(sign?.configuracion_mano ?? '')),
      );

      expect(baseCategories.size).toBe(1);
      expect(baseHandshapes.size).toBe(1);
      expect(baseSigns[0]?.categoria_id).toBe('cat-alfabeto');

      for (const intruder of intruders) {
        expect(intruder?.categoria_id).toBe(baseSigns[0]?.categoria_id);
        const sameHandshape =
          normalize(intruder?.configuracion_mano ?? '') ===
          normalize(baseSigns[0]?.configuracion_mano ?? '');
        const samePalm =
          normalize(intruder?.orientacion_palma ?? '') ===
          normalize(baseSigns[0]?.orientacion_palma ?? '');
        expect(sameHandshape && samePalm).toBe(false);
      }
      expect(question.usedDifficultyFallback).toBe(false);
    }
  });

  test('DIFICIL degrada limpiamente a 4 opciones (3+1) con usedDifficultyFallback: true cuando no alcanza para 4+2', () => {
    const fourOnlyCatalog: Sena[] = [
      makeSign('d1', 'cat-d', 'A', 'A', 'Puño cerrado', 1),
      makeSign('d2', 'cat-d', 'S', 'S', 'Puño cerrado', 2),
      makeSign('d3', 'cat-d', 'E', 'E', 'Puño cerrado', 3),
      makeSign('d4', 'cat-d', 'B', 'B', 'Palma extendida', 4),
    ];

    const deck = buildOddOneOutDeck(
      createConfig({
        difficulty: 'DIFICIL',
        filterScope: 'CATEGORY',
        categoryId: 'cat-d',
        signs: fourOnlyCatalog,
        allSigns: fourOnlyCatalog,
        seed: 'hard-4-fallback',
      }),
    );

    expect(deck.questions).toHaveLength(3);
    expect(deck.usedDifficultyFallback).toBe(true);
    for (const question of deck.questions) {
      expect(question.options).toHaveLength(4);
      expect(question.baseGroupIds).toHaveLength(3);
      expect(question.intruderSignIds).toHaveLength(1);
      expect(question.usedDifficultyFallback).toBe(true);
    }
  });

  test('DIFICIL degrada limpiamente a MEDIO (usedDifficultyFallback: true) cuando faltan señas similares', () => {
    const hardUnavailableCatalog: Sena[] = [
      makeSign('h1', 'cat-x', 'UNO', 'Uno', 'Índice', 1),
      makeSign('h2', 'cat-x', 'DOS', 'Dos', 'V', 2),
      makeSign('h3', 'cat-x', 'TRES', 'Tres', 'Tres dedos', 3),
      makeSign('h4', 'cat-y', 'HOLA', 'Hola', 'Palma', 1, 'DINAMICA'),
      makeSign('h5', 'cat-y', 'ADIOS', 'Adiós', 'Mano plana', 2, 'DINAMICA'),
      makeSign('h6', 'cat-y', 'GRACIAS', 'Gracias', 'Puño', 3, 'DINAMICA'),
    ];

    const deck = buildOddOneOutDeck(
      createConfig({
        difficulty: 'DIFICIL',
        signs: hardUnavailableCatalog,
        allSigns: hardUnavailableCatalog,
        seed: 'hard-fallback',
      }),
    );

    expect(deck.questions).toHaveLength(3);
    expect(deck.usedDifficultyFallback).toBe(true);
    expect(deck.usedPoolFallback).toBe(false);

    for (const question of deck.questions) {
      expect(question.usedDifficultyFallback).toBe(true);
      expect(question.usedPoolFallback).toBe(false);
      expect(question.options).toHaveLength(4);
      expect(question.criterionKind).toBe('CATEGORY');

      const baseSigns = question.baseGroupIds.map((id) =>
        hardUnavailableCatalog.find((sign) => sign.id === id),
      );
      const intruder = hardUnavailableCatalog.find(
        (sign) => sign.id === question.intruderSignId,
      );
      expect(new Set(baseSigns.map((sign) => sign?.categoria_id)).size).toBe(1);
      expect(intruder?.categoria_id).not.toBe(baseSigns[0]?.categoria_id);
    }
  });

  test('degrada con usedPoolFallback ante pool insuficiente o de una sola categoría sin lanzar excepciones', () => {
    const singleCategoryCatalog: Sena[] = [
      makeSign('p1', 'cat-unica', 'A', 'A', 'Puño cerrado', 1),
      makeSign('p2', 'cat-unica', 'S', 'Letra S', 'Puño cerrado', 2),
      makeSign('p3', 'cat-unica', 'E', 'Letra E', 'Palma extendida', 3),
      makeSign('p4', 'cat-unica', 'B', 'Letra B', 'Palma extendida', 4),
    ];

    const deck = buildOddOneOutDeck(
      createConfig({
        difficulty: 'MEDIO',
        signs: singleCategoryCatalog,
        allSigns: singleCategoryCatalog,
        seed: 'single-category',
      }),
    );

    expect(deck.questions).toHaveLength(3);
    expect(deck.usedPoolFallback).toBe(true);
    for (const question of deck.questions) {
      expect(question.usedPoolFallback).toBe(true);
      expect(question.options).toHaveLength(4);
      expect(new Set(question.options.map((opt) => opt.id)).size).toBe(4);
      expect(question.baseGroupIds).toHaveLength(3);
      expect(question.criterionSummary.trim().length).toBeGreaterThan(0);
    }

    const smallCategoryCatalog: Sena[] = [
      makeSign('k1', 'cat-pequena', 'A', 'A', 'Puño cerrado', 1),
      makeSign('k2', 'cat-pequena', 'S', 'Letra S', 'Puño cerrado', 2),
      makeSign('q1', 'cat-otra', 'HOLA', 'Hola', 'Palma', 1, 'DINAMICA'),
      makeSign('q2', 'cat-otra', 'ADIOS', 'Adiós', 'Mano plana', 2, 'DINAMICA'),
      makeSign('q3', 'cat-otra', 'GRACIAS', 'Gracias', 'Puño', 3, 'DINAMICA'),
    ];

    const categoryShortage = buildOddOneOutDeck(
      createConfig({
        difficulty: 'MEDIO',
        filterScope: 'CATEGORY',
        categoryId: 'cat-pequena',
        signs: smallCategoryCatalog,
        allSigns: smallCategoryCatalog,
        seed: 'category-shortage',
      }),
    );

    expect(categoryShortage.questions.length).toBeGreaterThan(0);
    expect(categoryShortage.usedPoolFallback).toBe(true);
    for (const question of categoryShortage.questions) {
      expect(question.options).toHaveLength(4);
      expect(new Set(question.options.map((opt) => opt.id)).size).toBe(4);
    }
  });

  test('tolera datos incompletos: arreglos vacíos, IDs duplicados o vacíos y falta de nombre legible', () => {
    const emptyDeck = buildOddOneOutDeck(
      createConfig({ signs: [], allSigns: [], seed: 'empty' }),
    );
    expect(emptyDeck.questions).toEqual([]);
    expect(emptyDeck.usedPoolFallback).toBe(true);

    const messySigns: Sena[] = [
      ...CATALOG_SIGNS,
      CATALOG_SIGNS[0],
      { ...CATALOG_SIGNS[1], id: '   ' },
      { ...CATALOG_SIGNS[2], activo: false },
    ];
    const messyDeck = buildOddOneOutDeck(
      createConfig({ signs: messySigns, allSigns: messySigns, seed: 'messy' }),
    );
    expect(messyDeck.questions).toHaveLength(3);
    for (const question of messyDeck.questions) {
      expect(question.options).toHaveLength(4);
      const ids = question.options.map((opt) => opt.id);
      expect(new Set(ids).size).toBe(4);
      for (const id of ids) {
        expect(id.trim().length).toBeGreaterThan(0);
      }
    }

    const noNameCatalog: Sena[] = [
      makeSign('n1', 'cat-a', 'A', '', 'Puño', 1),
      makeSign('n2', 'cat-a', 'S', 'Letra S', 'Puño', 2),
      makeSign('n3', 'cat-a', 'E', 'Letra E', 'Puño', 3),
      makeSign('n4', 'cat-b', 'HOLA', '', 'Palma', 1, 'DINAMICA'),
    ];
    const noNameDeck = buildOddOneOutDeck(
      createConfig({
        difficulty: 'MEDIO',
        filterScope: 'CATEGORY',
        categoryId: 'cat-a',
        signs: noNameCatalog,
        allSigns: noNameCatalog,
        seed: 'no-name',
      }),
    );
    expect(noNameDeck.questions).toHaveLength(3);
    for (const question of noNameDeck.questions) {
      const intruderOption = question.options.find(
        (opt) => opt.id === question.intruderSignId,
      );
      expect(intruderOption?.id).toBe('n4');
      expect(intruderOption?.revealLabel).toBe('HOLA');
    }
  });

  test('evita repetir consecutivamente la misma intrusa y no la duplica mientras el pool alcanza', () => {
    const deck = buildOddOneOutDeck(
      createConfig({
        difficulty: 'MEDIO',
        questionCount: 3,
        seed: 'variety-seed',
      }),
    );
    expect(deck.questions).toHaveLength(3);

    const intruderIds = deck.questions.map((question) => question.intruderSignId);
    for (let i = 1; i < intruderIds.length; i += 1) {
      expect(intruderIds[i]).not.toBe(intruderIds[i - 1]);
    }
    expect(new Set(intruderIds).size).toBe(3);
  });

  test('evalúa ACIERTO, FALLO y TIMEOUT con tolerancia a selecciones corruptas y tiempos inválidos', () => {
    const deck = buildOddOneOutDeck(
      createConfig({ difficulty: 'MEDIO', seed: 'evaluate-seed' }),
    );
    const question = deck.questions[0];
    const intruderOption = question.options.find(
      (opt) => opt.id === question.intruderSignId,
    );
    const baseOption = question.options.find(
      (opt) => opt.id !== question.intruderSignId,
    );
    expect(intruderOption).toBeDefined();
    expect(baseOption).toBeDefined();

    const correct = evaluateOddOneOutAnswer(
      question,
      question.intruderSignId,
      1234.6,
    );
    expect(correct.resultado).toBe('ACIERTO');
    expect(correct.tiempoMs).toBe(1235);
    expect(correct.isReviewCandidate).toBe(false);
    expect(correct.senaId).toBe(question.intruderSignId);
    expect(correct.selectedAnswerLabel).toBe(intruderOption?.revealLabel);
    expect(correct.correctAnswerLabel).toContain(intruderOption?.revealLabel ?? '');
    expect(correct.correctAnswerLabel).toContain(question.criterionSummary);

    const wrong = evaluateOddOneOutAnswer(
      question,
      baseOption?.id ?? '',
      800,
    );
    expect(wrong.resultado).toBe('FALLO');
    expect(wrong.tiempoMs).toBe(800);
    expect(wrong.isReviewCandidate).toBe(true);
    expect(wrong.selectedAnswerLabel).toBe(baseOption?.revealLabel);
    expect(wrong.correctAnswerLabel).toContain(intruderOption?.revealLabel ?? '');
    expect(wrong.correctAnswerLabel).toContain(question.criterionSummary);

    const corrupt = evaluateOddOneOutAnswer(
      question,
      'id-inexistente-corrupto',
      50,
    );
    expect(corrupt.resultado).toBe('FALLO');
    expect(corrupt.isReviewCandidate).toBe(true);
    expect(corrupt.selectedAnswerLabel).toBeUndefined();
    expect(corrupt.correctAnswerLabel).toContain(intruderOption?.revealLabel ?? '');

    for (const timeoutSelection of [null, '', '   ']) {
      const timeout = evaluateOddOneOutAnswer(
        question,
        timeoutSelection,
        250,
      );
      expect(timeout.resultado).toBe('TIMEOUT');
      expect(timeout.isReviewCandidate).toBe(true);
      expect(timeout.selectedAnswerLabel).toBeUndefined();
      expect(timeout.correctAnswerLabel).toContain(intruderOption?.revealLabel ?? '');
    }

    expect(evaluateOddOneOutAnswer(question, question.intruderSignId, -10).tiempoMs).toBe(0);
    expect(evaluateOddOneOutAnswer(question, question.intruderSignId, Number.NaN).tiempoMs).toBe(0);
    expect(
      evaluateOddOneOutAnswer(question, question.intruderSignId, Number.POSITIVE_INFINITY)
        .tiempoMs,
    ).toBe(0);

    // En DIFICIL (6 opciones, 2 intrusas), cualquiera de las dos intrusas cuenta como ACIERTO
    const hardDeck = buildOddOneOutDeck(
      createConfig({
        difficulty: 'DIFICIL',
        filterScope: 'CATEGORY',
        categoryId: 'cat-alfabeto',
        seed: 'hard-eval',
      }),
    );
    const hardQuestion = hardDeck.questions[0];
    expect(hardQuestion.intruderSignIds).toHaveLength(2);
    for (const intruderId of hardQuestion.intruderSignIds) {
      const hit = evaluateOddOneOutAnswer(hardQuestion, intruderId, 950);
      expect(hit.resultado).toBe('ACIERTO');
      expect(hit.isReviewCandidate).toBe(false);
    }
    const hardMiss = evaluateOddOneOutAnswer(
      hardQuestion,
      hardQuestion.baseGroupIds[0],
      950,
    );
    expect(hardMiss.resultado).toBe('FALLO');
    expect(hardMiss.isReviewCandidate).toBe(true);
    const hardTimeout = evaluateOddOneOutAnswer(hardQuestion, null, 950);
    expect(hardTimeout.resultado).toBe('TIMEOUT');
    expect(hardTimeout.isReviewCandidate).toBe(true);
  });
});
