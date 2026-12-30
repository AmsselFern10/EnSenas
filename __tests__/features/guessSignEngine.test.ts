import type { Sena } from '@/data/supabase/types';
import {
  buildGuessSignDeck,
  type EngineBuildConfig,
  evaluateGuessSignAnswer,
  resolveReadableSignLabel,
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
  // cat-alfabeto (4 señas en misma categoría; s1 y s2 comparten handshape)
  makeSign('s1', 'cat-alfabeto', 'LETRA A', 'Letra A', 'Puño cerrado', 1),
  makeSign('s2', 'cat-alfabeto', 'LETRA S', 'Letra S', 'Puño cerrado', 2),
  makeSign('s3', 'cat-alfabeto', 'LETRA B', 'Letra B', 'Palma extendida', 3),
  makeSign('s4', 'cat-alfabeto', 'LETRA C', 'Letra C', 'Semicírculo C', 4),
  // cat-saludos (3 señas; s5 comparte handshape 'Palma extendida' con s3)
  makeSign('s5', 'cat-saludos', 'HOLA', 'Hola', 'Palma extendida', 1, 'DINAMICA'),
  makeSign('s6', 'cat-saludos', 'GRACIAS', 'Gracias', 'Mano plana', 2, 'DINAMICA'),
  makeSign('s7', 'cat-saludos', 'POR FAVOR', 'Por favor', 'Mano circular', 3, 'DINAMICA'),
  // cat-colores (3 señas)
  makeSign('s8', 'cat-colores', 'AZUL', 'Azul', 'Oscilación A', 1, 'DINAMICA'),
  makeSign('s9', 'cat-colores', 'ROJO', 'Rojo', 'Índice en labio', 2, 'DINAMICA'),
  makeSign('s10', 'cat-colores', 'VERDE', 'Verde', 'Letra V', 3, 'DINAMICA'),
];

function createConfig(overrides: Partial<EngineBuildConfig> = {}): EngineBuildConfig {
  return {
    mode: 'ADIVINA_SENA',
    signs: CATALOG_SIGNS,
    allSigns: CATALOG_SIGNS,
    favoriteIds: [],
    filterScope: 'ALL',
    questionCount: 3,
    difficulty: 'MEDIO',
    fillWithAll: false,
    withTimer: false,
    timerSeconds: 15,
    seed: 'guess-seed-1',
    ...overrides,
  };
}

describe('Paso 6.2.1 — Motor puro ADIVINA_SENA (guessSignEngine.ts)', () => {
  test('FACIL genera 3 opciones de otra categoría y velocidad inicial 0.5×', () => {
    const result = buildGuessSignDeck(
      createConfig({
        difficulty: 'FACIL',
        questionCount: 3,
      }),
    );

    expect(result.questions).toHaveLength(3);
    for (const q of result.questions) {
      expect(q.options).toHaveLength(3);
      expect(q.defaultPlaybackRate).toBe(0.5);
      expect(q.options.some((o) => o.id === q.correctSignId)).toBe(true);

      const distractorSigns = q.options
        .filter((o) => o.id !== q.correctSignId)
        .map((o) => CATALOG_SIGNS.find((s) => s.id === o.id));
      expect(
        distractorSigns.every((s) => s && s.categoria_id !== q.targetSign.categoria_id),
      ).toBe(true);

      // Pista nunca revela la glosa ni el nombre común
      expect(q.hintData.tipoLabel.length).toBeGreaterThan(0);
      expect(q.hintData.suggestion).not.toContain(q.targetSign.glosa);
      expect(q.hintData.suggestion).not.toContain(q.targetSign.nombre_comun);
    }
  });

  test('MEDIO genera 4 opciones priorizando misma categoría y velocidad 1.0×', () => {
    const result = buildGuessSignDeck(
      createConfig({
        difficulty: 'MEDIO',
        filterScope: 'CATEGORY',
        categoryId: 'cat-alfabeto',
        questionCount: 6,
      }),
    );

    expect(result.questions).toHaveLength(6);
    expect(result.usedPoolFallback).toBe(true);
    expect(result.usedDifficultyFallback).toBe(false);
    for (const q of result.questions) {
      expect(q.options).toHaveLength(4);
      expect(q.defaultPlaybackRate).toBe(1.0);
      for (const opt of q.options) {
        const sign = CATALOG_SIGNS.find((s) => s.id === opt.id);
        expect(sign?.categoria_id).toBe('cat-alfabeto');
      }
    }
  });

  test('DIFICIL prioriza misma categoría o misma configuracion_mano y reporta fallback limpio si faltan similares', () => {
    // Pool aislado con 1 seña en cat-unica + 3 señas en otras categorías sin misma handshape
    const scarcePool: Sena[] = [
      makeSign('u1', 'cat-unica', 'UNICA', 'Única', 'Puño único', 1),
      makeSign('o1', 'cat-otra-1', 'OTRA UNO', 'Otra uno', 'Pinza', 1),
      makeSign('o2', 'cat-otra-2', 'OTRA DOS', 'Otra dos', 'Gancho', 1),
      makeSign('o3', 'cat-otra-3', 'OTRA TRES', 'Otra tres', 'Índice', 1),
    ];

    const fallbackDeck = buildGuessSignDeck(
      createConfig({
        difficulty: 'DIFICIL',
        signs: scarcePool,
        allSigns: scarcePool,
        questionCount: 3,
      }),
    );

    expect(fallbackDeck.questions).toHaveLength(3);
    expect(fallbackDeck.usedDifficultyFallback).toBe(true);
    expect(fallbackDeck.questions[0].defaultPlaybackRate).toBe(1.0);
  });

  test('no duplica targetSign en 3, 6 ni 10 rondas cuando el pool alcanza, y nunca repite consecutivo si pool < questionCount', () => {
    expect(buildGuessSignDeck(createConfig({ questionCount: 3 })).questions).toHaveLength(3);
    expect(buildGuessSignDeck(createConfig({ questionCount: 6 })).questions).toHaveLength(6);
    const deck10 = buildGuessSignDeck(
      createConfig({
        questionCount: 10,
      }),
    );
    expect(deck10.questions).toHaveLength(10);
    const unique10 = new Set(deck10.questions.map((q) => q.targetSign.id));
    expect(unique10.size).toBe(10);

    // Con filtro distinto de ALL, 10 normaliza a 3
    expect(
      buildGuessSignDeck(
        createConfig({
          filterScope: 'CATEGORY',
          categoryId: 'cat-alfabeto',
          questionCount: 10,
        }),
      ).questions,
    ).toHaveLength(3);

    // Pool menor que questionCount (4 vs 10): nunca repite el mismo targetSign dos veces seguidas
    const fourSigns = CATALOG_SIGNS.slice(0, 4);
    const smallPoolDeck = buildGuessSignDeck(
      createConfig({
        signs: fourSigns,
        allSigns: fourSigns,
        questionCount: 10,
      }),
    );
    expect(smallPoolDeck.questions).toHaveLength(10);
    for (let i = 1; i < smallPoolDeck.questions.length; i += 1) {
      expect(smallPoolDeck.questions[i].targetSign.id).not.toBe(
        smallPoolDeck.questions[i - 1].targetSign.id,
      );
    }
  });

  test('tolerancia a fallos: pool vacío, IDs duplicados, nombre faltante, etiquetas repetidas y evaluación segura', () => {
    // 1. Array vacío -> mazo vacío sin excepciones
    const emptyDeck = buildGuessSignDeck(
      createConfig({
        signs: [],
        allSigns: [],
      }),
    );
    expect(emptyDeck.questions).toEqual([]);

    // 2. Seña con nombre_comun vacío / "undefined" usa glosa de respaldo
    const malformedSign: Sena = {
      ...CATALOG_SIGNS[0],
      id: 'm1',
      glosa: 'SALUDO ESPECIAL',
      nombre_comun: '   ',
    };
    const undefinedNamedSign: Sena = {
      ...CATALOG_SIGNS[1],
      id: 'm2',
      glosa: 'BUEN DIA',
      nombre_comun: 'undefined',
    };
    expect(resolveReadableSignLabel(malformedSign)).toBe('SALUDO ESPECIAL');
    expect(resolveReadableSignLabel(undefinedNamedSign)).toBe('BUEN DIA');

    // 3. IDs duplicados y etiquetas de texto idénticas entre opciones nunca producen opciones repetidas
    const duplicatedTextPool: Sena[] = [
      makeSign('d1', 'c1', 'CASA', 'Casa', 'Techo', 1),
      makeSign('d1', 'c1', 'CASA', 'Casa', 'Techo', 1), // ID duplicado
      makeSign('d2', 'c1', 'HOGAR', 'Casa', 'Círculo', 2), // Mismo nombre_comun, glosa distinta -> desambiguado
      makeSign('d3', 'c1', 'BUS', 'Bus', 'Volante', 3),
      makeSign('d4', 'c1', 'MESA', 'Mesa', 'Plana', 4),
    ];

    const dedupedDeck = buildGuessSignDeck(
      createConfig({
        signs: duplicatedTextPool,
        allSigns: duplicatedTextPool,
        questionCount: 3,
      }),
    );
    expect(dedupedDeck.questions).toHaveLength(3);
    for (const q of dedupedDeck.questions) {
      const labels = q.options.map((o) => o.label);
      expect(new Set(labels).size).toBe(labels.length);
      expect(labels.some((l) => l.includes('undefined') || l.includes('null'))).toBe(false);
    }

    // 4. evaluateGuessSignAnswer: ACIERTO, TIMEOUT (null), corrupt ID -> FALLO, tiempoMs NaN/negativo -> 0
    const sampleQ = dedupedDeck.questions[0];
    const wrongOption = sampleQ.options.find((o) => o.id !== sampleQ.correctSignId);
    expect(wrongOption).toBeDefined();

    const win = evaluateGuessSignAnswer(sampleQ, sampleQ.correctSignId, 1450.4);
    expect(win.resultado).toBe('ACIERTO');
    expect(win.tiempoMs).toBe(1450);
    expect(win.isReviewCandidate).toBe(false);

    const timeout = evaluateGuessSignAnswer(sampleQ, null, -50);
    expect(timeout.resultado).toBe('TIMEOUT');
    expect(timeout.tiempoMs).toBe(0);
    expect(timeout.isReviewCandidate).toBe(true);

    const corruptId = evaluateGuessSignAnswer(sampleQ, 'id-inexistente-999', Number.NaN);
    expect(corruptId.resultado).toBe('FALLO');
    expect(corruptId.tiempoMs).toBe(0);
    expect(corruptId.isReviewCandidate).toBe(true);
    expect(corruptId.correctAnswerLabel).toBe(
      resolveReadableSignLabel(sampleQ.targetSign),
    );

    if (wrongOption) {
      const wrong = evaluateGuessSignAnswer(sampleQ, wrongOption.id, 900);
      expect(wrong.resultado).toBe('FALLO');
      expect(wrong.selectedAnswerLabel).toBe(wrongOption.label);
      expect(wrong.isReviewCandidate).toBe(true);
    }
  });
});
