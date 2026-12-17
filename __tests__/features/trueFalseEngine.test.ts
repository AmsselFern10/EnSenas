import type { Sena } from '@/data/supabase/types';
import {
  buildTrueFalseDeck,
  type EngineBuildConfig,
  evaluateTrueFalseAnswer,
  getClaimDisplayTexts,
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
  makeSign('s1', 'cat-alfabeto', 'A', 'A', 'Puño cerrado', 1, 'ESTATICA'),
  makeSign('s2', 'cat-alfabeto', 'S', 'Letra S', 'Puño cerrado', 2, 'ESTATICA'),
  makeSign('s3', 'cat-alfabeto', 'B', 'Letra B', 'Palma extendida', 3, 'ESTATICA'),
  makeSign('s4', 'cat-alfabeto', 'J', 'Letra J', 'Meñique curvo', 4, 'DINAMICA'),
  makeSign('s5', 'cat-saludos', 'HOLA', 'Hola', 'Palma extendida', 1, 'DINAMICA'),
  makeSign('s6', 'cat-saludos', 'GRACIAS', 'Gracias', 'Mano plana', 2, 'DINAMICA'),
  makeSign('s7', 'cat-saludos', 'CORTESIA', 'Norma de cortesía', 'Mano abierta', 3, 'DINAMICA'),
  makeSign('s8', 'cat-numeros', 'UNO', 'Uno', 'Índice vertical', 1, 'ESTATICA'),
  makeSign('s9', 'cat-numeros', 'DOS', 'Dos', 'V extendida', 2, 'ESTATICA'),
  makeSign('s10', 'cat-familia', 'FAMILIA', 'Familia', 'Manos en círculo', 1, 'DINAMICA'),
];

function createConfig(overrides: Partial<EngineBuildConfig> = {}): EngineBuildConfig {
  return {
    mode: 'VERDADERO_FALSO',
    signs: CATALOG_SIGNS,
    allSigns: CATALOG_SIGNS,
    favoriteIds: [],
    filterScope: 'ALL',
    questionCount: 3,
    difficulty: 'MEDIO',
    fillWithAll: false,
    withTimer: false,
    timerSeconds: 15,
    seed: 'seed-vf-1',
    ...overrides,
  };
}

function maxConsecutiveTruthRun(values: readonly boolean[]): number {
  let maxRun = 0;
  let currentRun = 0;
  let prev: boolean | null = null;
  for (const val of values) {
    if (prev === val) {
      currentRun += 1;
    } else {
      currentRun = 1;
      prev = val;
    }
    if (currentRun > maxRun) {
      maxRun = currentRun;
    }
  }
  return maxRun;
}

describe('trueFalseEngine (Motor 3 — VERDADERO_FALSO)', () => {
  it('mantiene balance V/F (~50%), evita rachas largas y evita repetir señas consecutivas en 3, 6 y 10 rondas', () => {
    const deck3 = buildTrueFalseDeck(
      createConfig({ questionCount: 3, seed: 'balance-3' }),
    );
    expect(deck3.questions).toHaveLength(3);
    const true3 = deck3.questions.filter((q) => q.isMatch).length;
    expect(true3 === 1 || true3 === 2).toBe(true);

    const deck6 = buildTrueFalseDeck(
      createConfig({ questionCount: 6, seed: 'balance-6' }),
    );
    expect(deck6.questions).toHaveLength(6);
    expect(deck6.questions.filter((q) => q.isMatch)).toHaveLength(3);
    expect(maxConsecutiveTruthRun(deck6.questions.map((q) => q.isMatch))).toBeLessThanOrEqual(2);

    const deck10 = buildTrueFalseDeck(
      createConfig({ questionCount: 10, seed: 'balance-10' }),
    );
    expect(deck10.questions).toHaveLength(10);
    const true10 = deck10.questions.filter((q) => q.isMatch).length;
    expect(true10).toBe(5);
    expect(maxConsecutiveTruthRun(deck10.questions.map((q) => q.isMatch))).toBeLessThanOrEqual(2);

    for (let i = 1; i < deck10.questions.length; i += 1) {
      expect(deck10.questions[i].shownSign.id).not.toBe(
        deck10.questions[i - 1].shownSign.id,
      );
    }
  });

  it('garantiza glosa distinta en afirmaciones falsas y no filtra la respuesta en hintData', () => {
    const deck = buildTrueFalseDeck(
      createConfig({ questionCount: 10, difficulty: 'MEDIO', seed: 'distinct-false' }),
    );

    for (const q of deck.questions) {
      const shownGlosa = normalizeSearchText(q.shownSign.glosa);
      const claimGlosa = normalizeSearchText(q.displayedGlosa);

      if (q.isMatch) {
        expect(claimGlosa).toBe(shownGlosa);
      } else {
        expect(claimGlosa).not.toBe(shownGlosa);
      }

      const hintText = normalizeSearchText(
        `${q.hintData.tipoLabel} ${q.hintData.suggestion}`,
      );
      expect(hintText).not.toContain('verdadero');
      expect(hintText).not.toContain('falso');
      expect(hintText).not.toContain('falsa');
      if (shownGlosa.length > 2) {
        const escapedGlosa = shownGlosa.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        expect(hintText).not.toMatch(new RegExp(`\\b${escapedGlosa}\\b`, 'i'));
      }
    }
  });

  it('aplica reglas por dificultad (FACIL otra categoría + 0.5x, MEDIO misma categoría, DIFICIL similar + fallback)', () => {
    const easyDeck = buildTrueFalseDeck(
      createConfig({ difficulty: 'FACIL', questionCount: 10, seed: 'easy-vf' }),
    );
    const signCatByGlosa = new Map(
      CATALOG_SIGNS.map((s) => [normalizeSearchText(s.glosa), s.categoria_id]),
    );

    for (const q of easyDeck.questions) {
      expect(q.defaultPlaybackRate).toBe(0.5);
      if (!q.isMatch) {
        const falseCat = signCatByGlosa.get(normalizeSearchText(q.displayedGlosa));
        expect(falseCat).not.toBe(q.shownSign.categoria_id);
      }
    }

    const mediumDeck = buildTrueFalseDeck(
      createConfig({
        difficulty: 'MEDIO',
        filterScope: 'CATEGORY',
        categoryId: 'cat-alfabeto',
        questionCount: 6,
        seed: 'med-vf',
      }),
    );
    expect(mediumDeck.questions).toHaveLength(6);
    for (const q of mediumDeck.questions) {
      expect(q.defaultPlaybackRate).toBe(1.0);
      if (!q.isMatch) {
        const falseCat = signCatByGlosa.get(normalizeSearchText(q.displayedGlosa));
        expect(falseCat).toBe('cat-alfabeto');
      }
    }

    // DIFICIL: misma configuracion_mano o mismo tipo, priorizando misma categoría
    const similarUniverse: Sena[] = [
      makeSign('d1', 'cat-a', 'UNO', 'Uno', 'Puño cerrado', 1, 'ESTATICA'),
      makeSign('d2', 'cat-a', 'DOS', 'Dos', 'Puño cerrado', 2, 'ESTATICA'),
      makeSign('d3', 'cat-b', 'HOLA', 'Hola', 'Palma abierta', 1, 'DINAMICA'),
    ];
    const hardDeck = buildTrueFalseDeck(
      createConfig({
        signs: [similarUniverse[0], similarUniverse[1]],
        allSigns: similarUniverse,
        difficulty: 'DIFICIL',
        questionCount: 3,
        seed: 'hard-sim',
      }),
    );
    expect(hardDeck.usedDifficultyFallback).toBe(false);
    for (const q of hardDeck.questions) {
      expect(q.defaultPlaybackRate).toBe(1.0);
      if (!q.isMatch) {
        expect(['UNO', 'DOS']).toContain(q.displayedGlosa);
      }
    }

    // Fallback cuando no hay ninguna seña con misma configuracion_mano ni mismo tipo
    const noSimilarFallbackUniverse: Sena[] = [
      makeSign('u1', 'cat-1', 'SOL', 'Sol', 'Forma única X', 1, 'ESTATICA'),
      makeSign('u2', 'cat-2', 'AGUA', 'Agua', 'Forma única Y', 1, 'DINAMICA'),
    ];
    const fallbackHardDeck = buildTrueFalseDeck(
      createConfig({
        signs: noSimilarFallbackUniverse,
        allSigns: noSimilarFallbackUniverse,
        difficulty: 'DIFICIL',
        questionCount: 3,
        seed: 'hard-fallback',
      }),
    );
    expect(fallbackHardDeck.usedDifficultyFallback).toBe(true);
    expect(fallbackHardDeck.questions).toHaveLength(3);
  });

  it('aplica principio de no redundancia (Mayer) en getClaimDisplayTexts y respaldo si falta nombre', () => {
    const redundantLetter = makeSign('m1', 'cat-1', 'A', 'A', 'Puño', 1);
    expect(getClaimDisplayTexts(redundantLetter)).toEqual({
      glosaUpper: 'A',
      secondaryName: null,
    });

    const redundantAccent = makeSign('m2', 'cat-1', 'NINO', 'niño', 'Mano', 2);
    expect(getClaimDisplayTexts(redundantAccent)).toEqual({
      glosaUpper: 'NINO',
      secondaryName: null,
    });

    const informative = makeSign('m3', 'cat-1', 'CORTESIA', 'Norma de cortesía', 'Mano', 3);
    expect(getClaimDisplayTexts(informative)).toEqual({
      glosaUpper: 'CORTESIA',
      secondaryName: 'Norma de cortesía',
    });

    const missingName = {
      ...informative,
      nombre_comun: '',
    };
    expect(getClaimDisplayTexts(missingName)).toEqual({
      glosaUpper: 'CORTESIA',
      secondaryName: null,
    });
  });

  it('tolera fallos de datos (pool vacío, IDs duplicados, 1 sola seña) y evalúa ACIERTO / FALLO / TIMEOUT con glosa real', () => {
    const emptyDeck = buildTrueFalseDeck(
      createConfig({ signs: [], allSigns: [], questionCount: 3 }),
    );
    expect(emptyDeck.questions).toHaveLength(0);

    const dupAndInvalid: Sena[] = [
      CATALOG_SIGNS[0],
      CATALOG_SIGNS[0],
      { ...CATALOG_SIGNS[1], id: '   ' },
      { ...CATALOG_SIGNS[2], glosa: '' },
    ];
    // Con una única seña válida, degrada limpiamente a isMatch: true sin inventar falsas iguales
    const singleSignDeck = buildTrueFalseDeck(
      createConfig({
        signs: dupAndInvalid,
        allSigns: dupAndInvalid,
        questionCount: 3,
        seed: 'single-sign',
      }),
    );
    expect(singleSignDeck.questions).toHaveLength(3);
    expect(singleSignDeck.usedPoolFallback).toBe(true);
    for (const q of singleSignDeck.questions) {
      expect(q.isMatch).toBe(true);
      expect(normalizeSearchText(q.displayedGlosa)).toBe(
        normalizeSearchText(q.shownSign.glosa),
      );
    }

    const evalDeck = buildTrueFalseDeck(
      createConfig({ questionCount: 10, seed: 'eval-vf' }),
    );
    const trueQuestion = evalDeck.questions.find((q) => q.isMatch);
    const falseQuestion = evalDeck.questions.find((q) => !q.isMatch);
    expect(trueQuestion).toBeDefined();
    expect(falseQuestion).toBeDefined();

    if (trueQuestion && falseQuestion) {
      const okRes = evaluateTrueFalseAnswer(trueQuestion, true, 1200);
      expect(okRes.resultado).toBe('ACIERTO');
      expect(okRes.selectedAnswerLabel).toBe('Verdadero');
      expect(okRes.isReviewCandidate).toBe(false);

      const wrongFalseRes = evaluateTrueFalseAnswer(falseQuestion, true, -250);
      expect(wrongFalseRes.resultado).toBe('FALLO');
      expect(wrongFalseRes.tiempoMs).toBe(0);
      expect(wrongFalseRes.isReviewCandidate).toBe(true);
      expect(wrongFalseRes.correctAnswerLabel).toContain('Falsa');
      expect(wrongFalseRes.correctAnswerLabel).toContain(
        falseQuestion.actualClaim.glosaUpper,
      );

      const timeoutRes = evaluateTrueFalseAnswer(falseQuestion, null, Number.NaN);
      expect(timeoutRes.resultado).toBe('TIMEOUT');
      expect(timeoutRes.tiempoMs).toBe(0);
      expect(timeoutRes.isReviewCandidate).toBe(true);
      expect(timeoutRes.correctAnswerLabel).toContain(
        falseQuestion.actualClaim.glosaUpper,
      );
    }
  });
});
