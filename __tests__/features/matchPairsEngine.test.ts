import type { Sena } from '@/data/supabase/types';
import {
  buildMatchPairsDeck,
  type EngineBuildConfig,
  evaluatePairSelection,
  getPairLabelTexts,
  type MatchCard,
  type QuestionCount,
  summarizeBoardAttempts,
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
  makeSign('m1', 'cat-alfabeto', 'A', 'A', 'Puño cerrado', 1, 'ESTATICA'),
  makeSign('m2', 'cat-alfabeto', 'S', 'Letra S', 'Puño cerrado', 2, 'ESTATICA'),
  makeSign('m3', 'cat-alfabeto', 'E', 'Letra E', 'Puño cerrado', 3, 'ESTATICA'),
  makeSign('m4', 'cat-alfabeto', 'M', 'Letra M', 'Puño cerrado', 4, 'ESTATICA'),
  makeSign('m5', 'cat-saludos', 'HOLA', 'Hola', 'Palma extendida', 1, 'DINAMICA'),
  makeSign('m6', 'cat-saludos', 'GRACIAS', 'Gracias', 'Mano plana', 2, 'DINAMICA'),
  makeSign('m7', 'cat-saludos', 'ADIOS', 'Adiós', 'Mano abierta', 3, 'DINAMICA'),
  makeSign('m8', 'cat-numeros', 'UNO', 'Uno', 'Índice vertical', 1, 'ESTATICA'),
  makeSign('m9', 'cat-numeros', 'DOS', 'Dos', 'V extendida', 2, 'ESTATICA'),
  makeSign('m10', 'cat-familia', 'FAMILIA', 'Familia', 'Manos en círculo', 1, 'DINAMICA'),
];

function createConfig(overrides: Partial<EngineBuildConfig> = {}): EngineBuildConfig {
  return {
    mode: 'EMPAREJA_SENA',
    signs: CATALOG_SIGNS,
    allSigns: CATALOG_SIGNS,
    favoriteIds: [],
    filterScope: 'ALL',
    questionCount: 3,
    difficulty: 'MEDIO',
    fillWithAll: false,
    withTimer: false,
    timerSeconds: 15,
    seed: 'seed-match-1',
    ...overrides,
  };
}

describe('matchPairsEngine (Motor 4 — EMPAREJA_SENA)', () => {
  it('genera exactamente 3, 6 o 10 rondas y normaliza 10 fuera de ALL', () => {
    expect(buildMatchPairsDeck(createConfig({ questionCount: 3 })).questions).toHaveLength(3);
    expect(buildMatchPairsDeck(createConfig({ questionCount: 6 })).questions).toHaveLength(6);
    expect(buildMatchPairsDeck(createConfig({ questionCount: 10 })).questions).toHaveLength(10);
    expect(
      buildMatchPairsDeck(
        createConfig({
          filterScope: 'CATEGORY',
          categoryId: 'cat-alfabeto',
          questionCount: 10,
        }),
      ).questions,
    ).toHaveLength(3);
    expect(
      buildMatchPairsDeck(createConfig({ questionCount: 12 as QuestionCount })).questions,
    ).toHaveLength(10);
  });

  it('FACIL usa 3 pares (6 cartas) siempre en roundType media-label priorizando categorías distintas', () => {
    const easyDeck = buildMatchPairsDeck(
      createConfig({ difficulty: 'FACIL', questionCount: 3, seed: 'easy-3' }),
    );
    expect(easyDeck.questions).toHaveLength(3);
    expect(easyDeck.usedDifficultyFallback).toBe(false);

    for (const round of easyDeck.questions) {
      expect(round.roundType).toBe('media-label');
      expect(round.pairCount).toBe(3);
      expect(round.pairs).toHaveLength(3);
      expect(round.cards).toHaveLength(6);

      const catIds = new Set(round.pairs.map((p) => p.sign.categoria_id));
      expect(catIds.size).toBe(3);

      const variantsByPair = new Map<string, Set<MatchCard['variant']>>();
      for (const card of round.cards) {
        const set = variantsByPair.get(card.pairKey) ?? new Set<MatchCard['variant']>();
        set.add(card.variant);
        variantsByPair.set(card.pairKey, set);
      }
      for (const set of variantsByPair.values()) {
        expect(set.has('media')).toBe(true);
        expect(set.has('label')).toBe(true);
      }
    }
  });

  it('MEDIO usa 3 pares (6 cartas) e intercala rondas media-label y media-media', () => {
    const mediumDeck = buildMatchPairsDeck(
      createConfig({ difficulty: 'MEDIO', questionCount: 10, seed: 'med-10' }),
    );
    expect(mediumDeck.questions).toHaveLength(10);

    mediumDeck.questions.forEach((round, idx) => {
      const expectedType = idx % 2 === 0 ? 'media-label' : 'media-media';
      expect(round.roundType).toBe(expectedType);
      expect(round.pairCount).toBe(3);
      expect(round.pairs).toHaveLength(3);
      expect(round.cards).toHaveLength(6);

      if (expectedType === 'media-media') {
        for (const card of round.cards) {
          expect(card.variant).toBe('media');
        }
        for (const pair of round.pairs) {
          const ids = round.cards
            .filter((c) => c.pairKey === pair.pairKey)
            .map((c) => c.cardId);
          expect(ids).toHaveLength(2);
          expect(ids[0]).not.toBe(ids[1]);
          expect(ids).toContain(`${round.roundId}-${pair.pairKey}-a`);
          expect(ids).toContain(`${round.roundId}-${pair.pairKey}-b`);
        }
      }
    });
  });

  it('DIFICIL usa 4 pares (8 cartas) por defecto o 5 parametrizado, intercalado, con degradación limpia si < 4 señas', () => {
    const hardDeck = buildMatchPairsDeck(
      createConfig({ difficulty: 'DIFICIL', questionCount: 3, seed: 'hard-4' }),
    );
    expect(hardDeck.questions).toHaveLength(3);
    expect(hardDeck.usedDifficultyFallback).toBe(false);

    hardDeck.questions.forEach((round, idx) => {
      expect(round.roundType).toBe(idx % 2 === 0 ? 'media-label' : 'media-media');
      expect(round.pairCount).toBe(4);
      expect(round.pairs).toHaveLength(4);
      expect(round.cards).toHaveLength(8);
    });

    const hardFiveDeck = buildMatchPairsDeck(
      createConfig({ difficulty: 'DIFICIL', questionCount: 3, seed: 'hard-5' }),
      { hardPairCount: 5 },
    );
    for (const round of hardFiveDeck.questions) {
      expect(round.pairCount).toBe(5);
      expect(round.cards).toHaveLength(10);
    }

    // Degradación limpia cuando hay menos de 4 señas en Difícil
    const shortPool = CATALOG_SIGNS.slice(0, 2);
    const degradedHard = buildMatchPairsDeck(
      createConfig({
        signs: shortPool,
        allSigns: shortPool,
        difficulty: 'DIFICIL',
        questionCount: 3,
        seed: 'hard-short',
      }),
    );
    expect(degradedHard.usedPoolFallback).toBe(true);
    expect(degradedHard.questions).toHaveLength(3);
    for (const round of degradedHard.questions) {
      expect(round.pairCount).toBe(2);
      expect(round.cards).toHaveLength(4);
    }
  });

  it('evalúa correctamente media-label y media-media en evaluatePairSelection (sin same_variant en media-media)', () => {
    const deck = buildMatchPairsDeck(
      createConfig({ difficulty: 'MEDIO', questionCount: 3, seed: 'eval-both' }),
    );
    const labelRound = deck.questions[0];
    const mediaRound = deck.questions[1];

    expect(labelRound?.roundType).toBe('media-label');
    expect(mediaRound?.roundType).toBe('media-media');

    if (!labelRound || !mediaRound) return;

    const lPair1 = labelRound.pairs[0];
    const lPair2 = labelRound.pairs[1];
    const lMedia1 = labelRound.cards.find(
      (c) => c.pairKey === lPair1.pairKey && c.variant === 'media',
    );
    const lLabel1 = labelRound.cards.find(
      (c) => c.pairKey === lPair1.pairKey && c.variant === 'label',
    );
    const lMedia2 = labelRound.cards.find(
      (c) => c.pairKey === lPair2.pairKey && c.variant === 'media',
    );
    const lLabel2 = labelRound.cards.find(
      (c) => c.pairKey === lPair2.pairKey && c.variant === 'label',
    );

    expect(evaluatePairSelection(lMedia1, lLabel1, 'media-label')).toBe('match');
    expect(evaluatePairSelection(lMedia1, lLabel2, 'media-label')).toBe('mismatch');
    expect(evaluatePairSelection(lMedia1, lMedia1, 'media-label')).toBe('same_card');
    expect(evaluatePairSelection(lMedia1, lMedia2, 'media-label')).toBe('same_variant');

    const mPair1 = mediaRound.pairs[0];
    const mPair2 = mediaRound.pairs[1];
    const mCard1A = mediaRound.cards.find(
      (c) => c.cardId === `${mediaRound.roundId}-${mPair1.pairKey}-a`,
    );
    const mCard1B = mediaRound.cards.find(
      (c) => c.cardId === `${mediaRound.roundId}-${mPair1.pairKey}-b`,
    );
    const mCard2A = mediaRound.cards.find(
      (c) => c.cardId === `${mediaRound.roundId}-${mPair2.pairKey}-a`,
    );

    // En media-media ambas cartas tienen variant === 'media': NO devuelve 'same_variant'
    expect(evaluatePairSelection(mCard1A, mCard1B, 'media-media')).toBe('match');
    expect(evaluatePairSelection(mCard1A, mCard2A, 'media-media')).toBe('mismatch');
    expect(evaluatePairSelection(mCard1A, mCard1A, 'media-media')).toBe('same_card');
    expect(evaluatePairSelection(mCard1A, null, 'media-media')).toBe('invalid');
    expect(evaluatePairSelection(undefined, mCard1B, 'media-media')).toBe('invalid');
    expect(
      evaluatePairSelection(
        { ...(mCard1A as MatchCard), cardId: '' },
        mCard1B,
        'media-media',
      ),
    ).toBe('invalid');
  });

  it('aplica no redundancia (Mayer), resume intentos únicos por par y tolera pool vacío o de 1 seña', () => {
    const sameSign = makeSign('x1', 'cat-1', 'HOLA', 'Hola', 'Palma', 1);
    expect(getPairLabelTexts(sameSign)).toEqual({
      glosaUpper: 'HOLA',
      secondaryName: null,
    });

    const informative = makeSign('x2', 'cat-1', 'BUS', 'Bus / Autobús', 'Volante', 2);
    expect(getPairLabelTexts(informative)).toEqual({
      glosaUpper: 'BUS',
      secondaryName: 'Bus / Autobús',
    });

    const missingName = { ...informative, nombre_comun: '' };
    expect(getPairLabelTexts(missingName)).toEqual({
      glosaUpper: 'BUS',
      secondaryName: null,
    });

    const emptyDeck = buildMatchPairsDeck(
      createConfig({ signs: [], allSigns: [], questionCount: 3 }),
    );
    expect(emptyDeck.questions).toHaveLength(0);

    const oneSignPool: Sena[] = [
      CATALOG_SIGNS[0],
      CATALOG_SIGNS[0],
      { ...CATALOG_SIGNS[1], id: '  ' },
    ];
    const singleDeck = buildMatchPairsDeck(
      createConfig({
        signs: oneSignPool,
        allSigns: oneSignPool,
        difficulty: 'MEDIO',
        questionCount: 3,
        seed: 'single-pair',
      }),
    );
    expect(singleDeck.questions).toHaveLength(3);
    expect(singleDeck.usedPoolFallback).toBe(true);
    expect(singleDeck.questions[0]?.pairCount).toBe(1);
    expect(singleDeck.questions[0]?.cards).toHaveLength(2);

    const deck = buildMatchPairsDeck(
      createConfig({ difficulty: 'MEDIO', questionCount: 3, seed: 'sum-check' }),
    );
    const round = deck.questions[0];
    expect(round).toBeDefined();
    if (!round) return;

    const [p1, p2, p3] = round.pairs;
    const records = summarizeBoardAttempts(
      round,
      [p1.pairKey, p2.pairKey, p1.pairKey],
      [p2.pairKey],
      true,
      -500,
    );

    expect(records).toHaveLength(3);
    expect(records.find((r) => r.senaId === p1.sign.id)?.resultado).toBe('ACIERTO');
    expect(records.find((r) => r.senaId === p2.sign.id)?.resultado).toBe('FALLO');
    expect(records.find((r) => r.senaId === p3.sign.id)?.resultado).toBe('TIMEOUT');
    for (const r of records) {
      expect(r.tiempoMs).toBe(0);
    }
  });
});
