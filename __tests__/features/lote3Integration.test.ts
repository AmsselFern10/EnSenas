import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  buildResultsCorrectItems,
  buildResultsReviewItems,
  getCameraEligibleCategories,
  resolveCameraAccess,
} from '@/features/practice';
import {
  buildCategoryMinigameHref,
  buildSignDetailHref,
  resolveSignSiblings,
} from '@/features/dictionary';
import { isCameraEnabledCategoryName } from '@/ai/contract';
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

function makeCategory(
  id: string,
  nombre: string,
  activo = true,
): Categoria {
  return {
    id,
    nombre,
    grupo: 'BASICAS',
    icono: 'hand',
    orden: 1,
    activo,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  } as unknown as Categoria;
}

function makeSign(
  id: string,
  categoriaId: string,
  overrides: Partial<Sena> = {},
): Sena {
  return {
    id,
    categoria_id: categoriaId,
    glosa: `SENA ${id}`,
    nombre_comun: `Sena ${id}`,
    tipo: 'ESTATICA',
    definicion: null,
    contexto_uso: null,
    advertencia: null,
    validada_en: null,
    configuracion_mano: 'Mano abierta',
    punto_articulacion: 'Pecho',
    orientacion_palma: 'Adentro',
    movimiento_trazo: 'Ninguno',
    soporta_camara: true,
    orden_en_categoria: 1,
    activo: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  } as unknown as Sena;
}

describe('Lote 3 — Cámara oficial, enlaces Diccionario→Minijuegos y resumen', () => {
  const alphabet = makeCategory('cat-alf', 'Alfabeto');
  const numbers = makeCategory('cat-num', 'Números');
  const colors = makeCategory('cat-col', 'Colores');
  const alphabetSign = makeSign('s-a', 'cat-alf');
  const numberSign = makeSign('s-n', 'cat-num');
  const colorCameraSign = makeSign('s-c', 'cat-col');
  const nonCameraNumberSign = makeSign('s-n2', 'cat-num', {
    soporta_camara: false,
  });

  test('solo permite las 5 categorías oficiales (sin distinguir tildes) y exige soporta_camara === true', () => {
    expect(isCameraEnabledCategoryName('Alfabeto')).toBe(true);
    expect(isCameraEnabledCategoryName('Numeros')).toBe(true);
    expect(isCameraEnabledCategoryName('saludos y normas de cortesia')).toBe(
      true,
    );
    expect(isCameraEnabledCategoryName('Colores')).toBe(false);

    const eligible = getCameraEligibleCategories(
      [alphabet, numbers, colors],
      [alphabetSign, numberSign, colorCameraSign],
    );
    expect(eligible.map((entry) => entry.category.id)).toEqual([
      'cat-alf',
      'cat-num',
    ]);
    expect(eligible.map((entry) => entry.category.id)).not.toContain('cat-col');

    const accessBlockedCategory = resolveCameraAccess({
      mode: 'category',
      categoryId: 'cat-col',
      categorias: [alphabet, numbers, colors],
      senas: [alphabetSign, numberSign, colorCameraSign],
      hydrated: true,
    });
    expect(accessBlockedCategory.allowed).toBe(false);
    if (!accessBlockedCategory.allowed) {
      expect(accessBlockedCategory.reason).toBe('category_not_enabled');
    }

    const accessBlockedSign = resolveCameraAccess({
      mode: 'sign',
      senaId: nonCameraNumberSign.id,
      categorias: [alphabet, numbers, colors],
      senas: [alphabetSign, numberSign, nonCameraNumberSign],
      hydrated: true,
    });
    expect(accessBlockedSign.allowed).toBe(false);
    if (!accessBlockedSign.allowed) {
      expect(accessBlockedSign.reason).toBe('sign_not_enabled');
    }

    const accessAllowed = resolveCameraAccess({
      mode: 'sign',
      senaId: alphabetSign.id,
      categorias: [alphabet, numbers, colors],
      senas: [alphabetSign, numberSign, colorCameraSign],
      hydrated: true,
    });
    expect(accessAllowed.allowed).toBe(true);
    if (accessAllowed.allowed) {
      expect(accessAllowed.category.id).toBe('cat-alf');
      expect(accessAllowed.sign?.id).toBe('s-a');
    }

    const spellingAllowed = resolveCameraAccess({
      mode: 'spelling',
      categorias: [alphabet, numbers],
      senas: [alphabetSign, numberSign],
      hydrated: true,
    });
    expect(spellingAllowed.allowed).toBe(true);

    const loading = resolveCameraAccess({
      mode: 'category',
      categoryId: 'cat-alf',
      categorias: [],
      senas: [],
      hydrated: false,
    });
    expect(loading.allowed).toBe(false);
    if (!loading.allowed) {
      expect(loading.reason).toBe('loading');
    }
  });

  test('Resultados separa señas para repasar y señas acertadas, y respeta categoría de cámara', () => {
    const attempts = [
      {
        senaId: 's-a',
        glosa: 'SENA s-a',
        resultado: 'FALLO' as const,
        tiempoMs: 1000,
        correctAnswerLabel: 'Sena s-a',
        isReviewCandidate: true,
      },
      {
        senaId: 's-n',
        glosa: 'SENA s-n',
        resultado: 'ACIERTO' as const,
        tiempoMs: 900,
        correctAnswerLabel: 'Sena s-n',
        isReviewCandidate: false,
      },
      {
        senaId: 's-c',
        glosa: 'SENA s-c',
        resultado: 'FALLO' as const,
        tiempoMs: 1200,
        correctAnswerLabel: 'Sena s-c',
        isReviewCandidate: true,
      },
    ];
    const senas = [alphabetSign, numberSign, colorCameraSign];
    const categorias = [alphabet, numbers, colors];

    const review = buildResultsReviewItems(attempts, senas, categorias);
    expect(review.map((item) => item.senaId)).toEqual(['s-a', 's-c']);
    expect(review.find((item) => item.senaId === 's-a')?.supportsCamera).toBe(
      true,
    );
    expect(review.find((item) => item.senaId === 's-c')?.supportsCamera).toBe(
      false,
    );

    const correct = buildResultsCorrectItems(attempts, senas, categorias);
    expect(correct.map((item) => item.senaId)).toEqual(['s-n']);
    expect(correct[0]?.supportsCamera).toBe(true);
  });

  test('Diccionario conserva contexto de lista filtrada y ofrece CTA preconfigurado a Minijuegos', () => {
    expect(
      buildSignDetailHref('s-1', {
        group: 'FAVORITAS',
        query: 'hola',
        categoryId: 'cat-a',
      }),
    ).toBe('/dictionary/sign/s-1?group=FAVORITAS&q=hola&categoryId=cat-a');
    expect(buildSignDetailHref('s-1', { group: 'TODAS' })).toBe(
      '/dictionary/sign/s-1',
    );

    const minigameHref = buildCategoryMinigameHref('cat-a');
    expect(minigameHref.startsWith('/practice/game?')).toBe(true);
    const query = new URLSearchParams(minigameHref.split('?')[1]);
    expect(query.get('gameMode')).toBe('ADIVINA_SENA');
    expect(query.get('filterScope')).toBe('CATEGORY');
    expect(query.get('categoryId')).toBe('cat-a');
    expect(query.get('fillWithAll')).toBe('true');

    const crossCategoryPool = [alphabetSign, numberSign, colorCameraSign];
    const siblings = resolveSignSiblings(
      numberSign,
      [alphabetSign, numberSign, colorCameraSign],
      crossCategoryPool.slice(0, 2),
    );
    expect(siblings).toEqual({
      prevSignId: 's-a',
      nextSignId: null,
      currentIndex: 2,
      totalCount: 2,
    });
    // Sin contexto mantiene el comportamiento por categoría.
    const categorySiblings = resolveSignSiblings(numberSign, [
      alphabetSign,
      numberSign,
    ]);
    expect(categorySiblings.totalCount).toBe(1);
  });
});
