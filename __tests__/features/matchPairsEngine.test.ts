import type { Sena } from '@/data/supabase/types';
import {
  buildMatchPairsDeck,
  type EngineBuildConfig,
  evaluatePairSelection,
  getPairLabelTexts,
  type MatchCard,
  summarizeBoardAttempts,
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
  makeSign('m4', 'cat-saludos', 'HOLA', 'Hola', 'Palma extendida', 1, 'DINAMICA'),
  makeSign('m5', 'cat-saludos', 'GRACIAS', 'Gracias', 'Mano plana', 2, 'DINAMICA'),
  makeSign('m6', 'cat-saludos', 'ADIOS', 'Adiós', 'Mano abierta', 3, 'DINAMICA'),
  makeSign('m7', 'cat-numeros', 'UNO', 'Uno', 'Índice vertical', 1, 'ESTATICA'),
  makeSign('m8', 'cat-numeros', 'DOS', 'Dos', 'V extendida', 2, 'ESTATICA'),
  makeSign('m9', 'cat-familia', 'FAMILIA', 'Familia', 'Manos en círculo', 1, 'DINAMICA'),
];

function createConfig(overrides: Partial<EngineBuildConfig> = {}): EngineBuildConfig {
  return {
    mode: 'EMPAREJA_SENA',
    signs: CATALOG_SIGNS,
    allSigns: CATALOG_SIGNS,
    favoriteIds: [],
    filterScope: 'ALL',
    questionCount: 5,
    difficulty: 'MEDIO',
    fillWithAll: false,
    withTimer: false,
    timerSeconds: 15,
    seed: 'seed-match-1',
    ...overrides,
  };
}

describe('matchPairsEngine (Motor 4 — EMPAREJA_SENA)', () => {
  it('genera 2 pares (4 cartas) en FACIL y 3 pares (6 cartas) en MEDIO/DIFICIL para 5 y 10 tableros', () => {
    const easyDeck = buildMatchPairsDeck(
      createConfig({ difficulty: 'FACIL', questionCount: 5, seed: 'easy-5' }),
    );
    expect(easyDeck.questions).toHaveLength(5);
    for (const round of easyDeck.questions) {
      expect(round.pairCount).toBe(2);
      expect(round.pairs).toHaveLength(2);
      expect(round.cards).toHaveLength(4);
    }

    const mediumDeck = buildMatchPairsDeck(
      createConfig({ difficulty: 'MEDIO', questionCount: 10, seed: 'med-10' }),
    );
    expect(mediumDeck.questions).toHaveLength(10);
    for (const round of mediumDeck.questions) {
      expect(round.pairCount).toBe(3);
      expect(round.pairs).toHaveLength(3);
      expect(round.cards).toHaveLength(6);
    }

    const hardDeck = buildMatchPairsDeck(
      createConfig({ difficulty: 'DIFICIL', questionCount: 5, seed: 'hard-5' }),
    );
    expect(hardDeck.questions).toHaveLength(5);
    for (const round of hardDeck.questions) {
      expect(round.pairCount).toBe(3);
      expect(round.cards).toHaveLength(6);
    }
  });

  it('garantiza variantes exactas (media + label), mezcla real y cero etiquetas duplicadas en un tablero', () => {
    const deck = buildMatchPairsDeck(
      createConfig({ difficulty: 'MEDIO', questionCount: 5, seed: 'variants-check' }),
    );

    let hasNonInterleavedShuffle = false;
    for (const round of deck.questions) {
      const seenGlosas = new Set<string>();
      const seenLabels = new Set<string>();
      const variantsByPair = new Map<string, Set<MatchCard['variant']>>();

      for (const pair of round.pairs) {
        const g = normalizeSearchText(pair.sign.glosa);
        const lbl = normalizeSearchText(
          pair.labelTexts.secondaryName
            ? `${pair.labelTexts.glosaUpper} ${pair.labelTexts.secondaryName}`
            : pair.labelTexts.glosaUpper,
        );
        expect(seenGlosas.has(g)).toBe(false);
        expect(seenLabels.has(lbl)).toBe(false);
        seenGlosas.add(g);
        seenLabels.add(lbl);
      }

      for (const card of round.cards) {
        const set = variantsByPair.get(card.pairKey) ?? new Set<MatchCard['variant']>();
        set.add(card.variant);
        variantsByPair.set(card.pairKey, set);
      }

      expect(variantsByPair.size).toBe(round.pairCount);
      for (const variantSet of variantsByPair.values()) {
        expect(variantSet.has('media')).toBe(true);
        expect(variantSet.has('label')).toBe(true);
      }

      // Comprueba que las cartas estén mezcladas respecto al orden trivial [media, label, media, label...]
      const isTrivial = round.cards.every(
        (c, idx) =>
          c.pairKey === round.pairs[Math.floor(idx / 2)]?.pairKey &&
          c.variant === (idx % 2 === 0 ? 'media' : 'label'),
      );
      if (!isTrivial) {
        hasNonInterleavedShuffle = true;
      }
    }

    expect(hasNonInterleavedShuffle).toBe(true);
  });

  it('aplica no redundancia (Mayer) en getPairLabelTexts y respaldo cuando falta nombre', () => {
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
  });

  it('aplica reglas por dificultad (FACIL categorías distintas, DIFICIL misma mano/DINAMICA y fallback limpio)', () => {
    const easyDeck = buildMatchPairsDeck(
      createConfig({ difficulty: 'FACIL', questionCount: 5, seed: 'easy-diff-cat' }),
    );
    expect(easyDeck.usedDifficultyFallback).toBe(false);
    for (const round of easyDeck.questions) {
      const catIds = new Set(round.pairs.map((p) => p.sign.categoria_id));
      expect(catIds.size).toBe(2);
    }

    const hardDeck = buildMatchPairsDeck(
      createConfig({ difficulty: 'DIFICIL', questionCount: 5, seed: 'hard-hand' }),
    );
    expect(hardDeck.usedDifficultyFallback).toBe(false);
    for (const round of hardDeck.questions) {
      const handshapes = new Set(
        round.pairs.map((p) => normalizeSearchText(p.sign.configuracion_mano)),
      );
      const allDynamic = round.pairs.every((p) => p.sign.tipo === 'DINAMICA');
      expect(handshapes.size === 1 || allDynamic).toBe(true);
    }

    // Fallback cuando ninguna seña comparte configuracion_mano ni hay 3 dinámicas
    const heterogeneous: Sena[] = [
      makeSign('h1', 'cat-1', 'SOL', 'Sol', 'Forma A', 1, 'ESTATICA'),
      makeSign('h2', 'cat-2', 'LUNA', 'Luna', 'Forma B', 1, 'ESTATICA'),
      makeSign('h3', 'cat-3', 'MAR', 'Mar', 'Forma C', 1, 'ESTATICA'),
    ];
    const fallbackHard = buildMatchPairsDeck(
      createConfig({
        signs: heterogeneous,
        allSigns: heterogeneous,
        difficulty: 'DIFICIL',
        questionCount: 5,
        seed: 'hard-fb',
      }),
    );
    expect(fallbackHard.usedDifficultyFallback).toBe(true);
    expect(fallbackHard.questions[0]?.pairCount).toBe(3);
  });

  it('evalúa correctamente match, mismatch, same_card, same_variant e invalid', () => {
    const deck = buildMatchPairsDeck(createConfig({ questionCount: 5, seed: 'eval-pairs' }));
    const round = deck.questions[0];
    expect(round).toBeDefined();
    if (!round) return;

    const firstPair = round.pairs[0];
    const secondPair = round.pairs[1];
    const firstMedia = round.cards.find(
      (c) => c.pairKey === firstPair.pairKey && c.variant === 'media',
    );
    const firstLabel = round.cards.find(
      (c) => c.pairKey === firstPair.pairKey && c.variant === 'label',
    );
    const secondMedia = round.cards.find(
      (c) => c.pairKey === secondPair.pairKey && c.variant === 'media',
    );
    const secondLabel = round.cards.find(
      (c) => c.pairKey === secondPair.pairKey && c.variant === 'label',
    );

    expect(evaluatePairSelection(firstMedia, firstLabel)).toBe('match');
    expect(evaluatePairSelection(firstMedia, secondLabel)).toBe('mismatch');
    expect(evaluatePairSelection(firstMedia, firstMedia)).toBe('same_card');
    expect(evaluatePairSelection(firstMedia, secondMedia)).toBe('same_variant');
    expect(evaluatePairSelection(firstMedia, null)).toBe('invalid');
    expect(evaluatePairSelection(undefined, firstLabel)).toBe('invalid');
    expect(
      evaluatePairSelection(
        { ...(firstMedia as MatchCard), cardId: '' },
        firstLabel,
      ),
    ).toBe('invalid');
  });

  it('resume intentos únicos por par (ACIERTO, FALLO tras error, TIMEOUT) y normaliza tiempos inválidos', () => {
    const deck = buildMatchPairsDeck(
      createConfig({ difficulty: 'MEDIO', questionCount: 5, seed: 'sum-1' }),
    );
    const round = deck.questions[0];
    expect(round).toBeDefined();
    if (!round) return;

    const [p1, p2, p3] = round.pairs;
    const records = summarizeBoardAttempts(
      round,
      [p1.pairKey, p2.pairKey, p1.pairKey], // duplicado tolerado
      [p2.pairKey],
      true,
      -500,
    );

    expect(records).toHaveLength(3);
    const rec1 = records.find((r) => r.senaId === p1.sign.id);
    const rec2 = records.find((r) => r.senaId === p2.sign.id);
    const rec3 = records.find((r) => r.senaId === p3.sign.id);

    expect(rec1?.resultado).toBe('ACIERTO');
    expect(rec1?.isReviewCandidate).toBe(false);
    expect(rec1?.tiempoMs).toBe(0);

    expect(rec2?.resultado).toBe('FALLO');
    expect(rec2?.isReviewCandidate).toBe(true);

    expect(rec3?.resultado).toBe('TIMEOUT');
    expect(rec3?.isReviewCandidate).toBe(true);

    const nanRecords = summarizeBoardAttempts(
      round,
      [p1.pairKey, p2.pairKey, p3.pairKey],
      [],
      false,
      Number.NaN,
    );
    for (const r of nanRecords) {
      expect(r.resultado).toBe('ACIERTO');
      expect(r.tiempoMs).toBe(0);
    }
  });

  it('tolera pool vacío, IDs duplicados y degradación limpia hasta 1 par sin duplicar señas', () => {
    const emptyDeck = buildMatchPairsDeck(
      createConfig({ signs: [], allSigns: [], questionCount: 5 }),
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
        questionCount: 5,
        seed: 'single-pair',
      }),
    );
    expect(singleDeck.questions).toHaveLength(5);
    expect(singleDeck.usedPoolFallback).toBe(true);
    for (const round of singleDeck.questions) {
      expect(round.pairCount).toBe(1);
      expect(round.pairs).toHaveLength(1);
      expect(round.cards).toHaveLength(2);
    }

    const twoSignsDeck = buildMatchPairsDeck(
      createConfig({
        signs: [CATALOG_SIGNS[0], CATALOG_SIGNS[3]],
        allSigns: [CATALOG_SIGNS[0], CATALOG_SIGNS[3]],
        difficulty: 'MEDIO',
        questionCount: 5,
        seed: 'two-pairs',
      }),
    );
    expect(twoSignsDeck.usedPoolFallback).toBe(true);
    expect(twoSignsDeck.questions[0]?.pairCount).toBe(2);
    expect(twoSignsDeck.questions[0]?.cards).toHaveLength(4);
  });
});
