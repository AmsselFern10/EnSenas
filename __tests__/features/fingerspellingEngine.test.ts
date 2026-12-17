import type { Sena } from '@/data/supabase/types';
import {
  buildFingerspellingDeck,
  type EngineBuildConfig,
  evaluateFingerspellingAnswer,
  normalizeFingerspellingWord,
  validateLetterPlacement,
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
  orden: number,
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

const CATALOG_SIGNS: Sena[] = [
  makeSign('f1', 'cat-saludos', 'HOLA', 'Hola', 1),
  makeSign('f2', 'cat-numeros', 'UNO', 'Uno', 1),
  makeSign('f3', 'cat-tiempo', 'HOY', 'Hoy / Ahora', 1),
  makeSign('f4', 'cat-lugares', 'CASA', 'Casa', 1),
  makeSign('f5', 'cat-colores', 'AZUL', 'Azul', 1),
  makeSign('f6', 'cat-emociones', 'FELIZ', 'Feliz', 1),
  makeSign('f7', 'cat-saludos', 'ADIÓS', 'Adiós', 2),
  makeSign('f8', 'cat-familia', 'NIÑO', 'Niño', 1),
  makeSign('f9', 'cat-saludos', 'CORTESÍA', 'Cortesía', 3),
  makeSign('f10', 'cat-aula', 'APRENDER', 'Estudiar', 1),
  makeSign('f11', 'cat-familia', 'FAMILIA', 'Familia', 2),
  makeSign('f12', 'cat-saludos', 'GRACIAS', 'Gracias', 4),
];

function createConfig(overrides: Partial<EngineBuildConfig> = {}): EngineBuildConfig {
  return {
    mode: 'DACTILOLOGIA_ORDEN',
    signs: CATALOG_SIGNS,
    allSigns: CATALOG_SIGNS,
    favoriteIds: [],
    filterScope: 'ALL',
    questionCount: 3,
    difficulty: 'MEDIO',
    fillWithAll: false,
    withTimer: false,
    timerSeconds: 15,
    seed: 'seed-spell-1',
    ...overrides,
  };
}

describe('fingerspellingEngine (Motor 6 — DACTILOLOGIA_ORDEN)', () => {
  it('genera 0 distractoras en FACIL, 2 en MEDIO y 3–4 en DIFICIL para 3, 6 y 10 rondas sin repetición consecutiva', () => {
    const easyDeck = buildFingerspellingDeck(
      createConfig({ difficulty: 'FACIL', questionCount: 3, seed: 'easy-spell' }),
    );
    expect(easyDeck.questions).toHaveLength(3);
    expect(easyDeck.usedDifficultyFallback).toBe(false);
    for (const q of easyDeck.questions) {
      expect(q.targetWord.length).toBeGreaterThanOrEqual(3);
      expect(q.targetWord.length).toBeLessThanOrEqual(4);
      const distractors = q.tilePool.filter((t) => t.isDistractor);
      expect(distractors).toHaveLength(0);
      expect(q.tilePool).toHaveLength(q.expectedSequence.length);
    }

    const mediumDeck = buildFingerspellingDeck(
      createConfig({ difficulty: 'MEDIO', questionCount: 6, seed: 'med-spell' }),
    );
    expect(mediumDeck.questions).toHaveLength(6);
    expect(mediumDeck.usedDifficultyFallback).toBe(false);
    for (const q of mediumDeck.questions) {
      const distractors = q.tilePool.filter((t) => t.isDistractor);
      expect(distractors).toHaveLength(2);
      expect(q.tilePool).toHaveLength(q.expectedSequence.length + 2);
    }

    const hardDeck = buildFingerspellingDeck(
      createConfig({ difficulty: 'DIFICIL', questionCount: 10, seed: 'hard-spell' }),
    );
    expect(hardDeck.questions).toHaveLength(10);
    for (const q of hardDeck.questions) {
      const distractors = q.tilePool.filter((t) => t.isDistractor);
      expect(distractors.length === 3 || distractors.length === 4).toBe(true);
    }

    for (let i = 1; i < easyDeck.questions.length; i += 1) {
      expect(easyDeck.questions[i].targetWord).not.toBe(
        easyDeck.questions[i - 1].targetWord,
      );
    }
  });

  it('normaliza tildes, espacios y guiones preservando Ñ y valida colocación segura de fichas', () => {
    expect(normalizeFingerspellingWord('Cortesía')).toBe('CORTESIA');
    expect(normalizeFingerspellingWord('Niño')).toBe('NIÑO');
    expect(normalizeFingerspellingWord('Mano-Abierta  ')).toBe('MANOABIERTA');
    expect(normalizeFingerspellingWord('Bus / Autobús')).toBe('BUS');

    const deck = buildFingerspellingDeck(
      createConfig({ difficulty: 'MEDIO', questionCount: 3, seed: 'validate-tiles' }),
    );
    const q = deck.questions[0];
    expect(q).toBeDefined();
    if (!q) return;

    const firstTile = q.tilePool[0];
    const okPlacement = validateLetterPlacement(q, [], firstTile);
    expect(okPlacement.valid).toBe(true);
    expect(okPlacement.nextLetters).toEqual([firstTile.letter]);

    const dupPlacement = validateLetterPlacement(q, [firstTile], firstTile);
    expect(dupPlacement.valid).toBe(false);
    expect(dupPlacement.reason).toBe('already_placed');

    const fullPlaced = q.expectedSequence.map((_, idx) => q.tilePool[idx]);
    const fullCheck = validateLetterPlacement(
      q,
      fullPlaced,
      q.tilePool[q.expectedSequence.length],
    );
    expect(fullCheck.valid).toBe(false);
    expect(fullCheck.reason).toBe('slot_full');

    const invalidCheck = validateLetterPlacement(q, [], {
      tileId: 'inexistente',
      letter: 'Z',
      isDistractor: false,
    });
    expect(invalidCheck.valid).toBe(false);
    expect(invalidCheck.reason).toBe('invalid_tile');
  });

  it('aplica fallback limpio ante pool corto, pool vacío o palabras fuera de longitud ideal', () => {
    const emptyDeck = buildFingerspellingDeck(
      createConfig({ signs: [], allSigns: [], questionCount: 3 }),
    );
    expect(emptyDeck.questions).toHaveLength(0);

    // En DIFICIL con solo una palabra de 3 letras, hace fallback limpio sin bloquear
    const shortWordOnly = [makeSign('only-1', 'cat-1', 'UNO', 'Uno', 1)];
    const fallbackHard = buildFingerspellingDeck(
      createConfig({
        signs: shortWordOnly,
        allSigns: shortWordOnly,
        difficulty: 'DIFICIL',
        questionCount: 3,
        seed: 'fallback-hard',
      }),
    );
    expect(fallbackHard.usedDifficultyFallback).toBe(true);
    expect(fallbackHard.questions).toHaveLength(3);
    expect(fallbackHard.questions[0]?.targetWord).toBe('UNO');
    expect(
      fallbackHard.questions[0]?.tilePool.filter((t) => t.isDistractor).length,
    ).toBeGreaterThanOrEqual(3);
  });

  it('evalúa correctamente ACIERTO, FALLO y TIMEOUT y acota tiempoMs inválido a 0', () => {
    const deck = buildFingerspellingDeck(
      createConfig({ difficulty: 'MEDIO', questionCount: 3, seed: 'eval-spell' }),
    );
    const q = deck.questions[0];
    expect(q).toBeDefined();
    if (!q) return;

    const ok = evaluateFingerspellingAnswer(
      q,
      q.expectedSequence.map((ch) => ch.toLowerCase()),
      1850,
    );
    expect(ok.resultado).toBe('ACIERTO');
    expect(ok.correctAnswerLabel).toBe(q.targetWord);
    expect(ok.isReviewCandidate).toBe(false);
    expect(ok.tiempoMs).toBe(1850);

    const wrongOrder = q.expectedSequence.slice().reverse();
    if (wrongOrder.join('') !== q.expectedSequence.join('')) {
      const fail = evaluateFingerspellingAnswer(q, wrongOrder, -120);
      expect(fail.resultado).toBe('FALLO');
      expect(fail.tiempoMs).toBe(0);
      expect(fail.isReviewCandidate).toBe(true);
      expect(fail.correctAnswerLabel).toBe(q.targetWord);
    }

    const shortFail = evaluateFingerspellingAnswer(
      q,
      q.expectedSequence.slice(0, 1),
      400,
    );
    expect(shortFail.resultado).toBe('FALLO');
    expect(shortFail.isReviewCandidate).toBe(true);

    const timeout = evaluateFingerspellingAnswer(q, null, Number.NaN);
    expect(timeout.resultado).toBe('TIMEOUT');
    expect(timeout.tiempoMs).toBe(0);
    expect(timeout.isReviewCandidate).toBe(true);
    expect(timeout.correctAnswerLabel).toBe(q.targetWord);
  });
});
