import React from 'react';
import { act } from 'react';
import { createRoot } from 'test-renderer';
import { ThemeProvider } from '@/ui/theme/ThemeProvider';
import { FingerspellingBoard } from '@/features/practice/components/boards/FingerspellingBoard';
import { buildFingerspellingDeck } from '@/features/practice/engines/fingerspellingEngine';
import type { Sena } from '@/data/supabase/types';

jest.mock('react-native-reanimated', () => {
  const ReactMock = require('react');
  const { View, Text, Pressable } = require('react-native');
  const useStableSharedValue = (initial: unknown) => {
    const ref = ReactMock.useRef(null);
    if (!ref.current) {
      ref.current = {
        value: initial,
        get: () => ref.current.value,
        set: (next: unknown) => {
          ref.current.value = next;
        },
      };
    }
    return ref.current;
  };
  return {
    __esModule: true,
    default: {
      View,
      Text,
      createAnimatedComponent: (Component: unknown) => Component,
    },
    View,
    Text,
    Pressable,
    Easing: {
      bezier: () => (value: unknown) => value,
      out: (fn: unknown) => fn,
      inOut: (fn: unknown) => fn,
      cubic: (value: unknown) => value,
    },
    useReducedMotion: () => false,
    useSharedValue: useStableSharedValue,
    useAnimatedStyle: (fn: () => unknown) => fn(),
    withTiming: (value: unknown) => value,
    withDelay: (_delay: unknown, next: unknown) => next,
    withSequence: (...values: unknown[]) => values[values.length - 1],
  };
});

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => { }),
    removeItem: jest.fn(async () => { }),
  },
}));

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: jest.fn(() => jest.fn()),
    fetch: jest.fn(async () => ({
      isConnected: false,
      isInternetReachable: false,
      type: 'none',
    })),
  },
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

function makeSign(id: string, glosa: string, nombreComun: string): Sena {
  return {
    id,
    categoria_id: 'cat-1',
    glosa,
    nombre_comun: nombreComun,
    tipo: 'ESTATICA',
    definicion: null,
    contexto_uso: null,
    advertencia: null,
    configuracion_mano: 'Mano abierta',
    punto_articulacion: 'Espacio neutro',
    orientacion_palma: 'Al frente',
    movimiento_trazo: 'Postura sostenida',
    orden_en_categoria: 1,
    soporta_camara: false,
    validada_en: null,
    activo: true,
    created_at: '2026-12-16T00:00:00Z',
    updated_at: '2026-12-16T00:00:00Z',
  };
}

function collectText(node: { children?: unknown }): string {
  const children = Array.isArray(node.children)
    ? node.children
    : node.children === undefined || node.children === null
      ? []
      : [node.children];
  let out = '';
  for (const child of children) {
    if (typeof child === 'string' || typeof child === 'number') {
      out += ` ${String(child)}`;
    } else if (child && typeof child === 'object' && 'children' in child) {
      out += ` ${collectText(child as { children?: unknown })}`;
    }
  }
  return out;
}

async function flushAsync(times = 8): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await Promise.resolve();
  }
}

function buildQuestion(sign: Sena, difficulty: 'FACIL' | 'DIFICIL') {
  const deck = buildFingerspellingDeck({
    mode: 'DACTILOLOGIA_ORDEN',
    signs: [sign],
    allSigns: [sign],
    favoriteIds: [],
    filterScope: 'ALL',
    questionCount: 3,
    difficulty,
    fillWithAll: false,
    withTimer: false,
    timerSeconds: 20,
    seed: 'prompt-consistency',
  });
  return deck.questions[0];
}

describe('FingerspellingBoard - palabra mostrada coherente con la evaluada', () => {
  const mounted: ReturnType<typeof createRoot>[] = [];

  afterEach(async () => {
    await act(async () => {
      for (const renderer of mounted) {
        renderer.unmount();
      }
      await flushAsync();
    });
    mounted.length = 0;
  });

  async function renderBoard(sign: Sena, difficulty: 'FACIL' | 'DIFICIL') {
    const question = buildQuestion(sign, difficulty);
    const renderer = createRoot();
    mounted.push(renderer);
    await act(async () => {
      renderer.render(
        <ThemeProvider
          tema="CLARO"
          textScale="NORMAL"
          highContrast={false}
          hapticsEnabled={false}
          soundEffectsEnabled={false}
        >
          <FingerspellingBoard
            question={question}
            isFeedbackPhase={false}
            outcome={null}
            onSubmitAnswer={jest.fn()}
          />
        </ThemeProvider>,
      );
      await flushAsync();
    });
    return { question, renderer };
  }

  test('muestra MANOABIERTA (glosa normalizada) y no el nombre común con aclaración', async () => {
    const sign = makeSign(
      's-mano',
      'MANO ABIERTA',
      'Mano abierta (base)',
    );
    const { question, renderer } = await renderBoard(sign, 'DIFICIL');

    expect(question.targetWord).toBe('MANOABIERTA');
    const text = collectText(
      renderer.container as unknown as { children?: unknown },
    );
    expect(text).toContain('MANOABIERTA');
    expect(text).not.toContain('Mano abierta (base)');
  });

  test('muestra BUS (glosa normalizada) y no el nombre común compuesto', async () => {
    const sign = makeSign('s-bus', 'BUS', 'Bus / Autobús');
    const { question, renderer } = await renderBoard(sign, 'FACIL');

    expect(question.targetWord).toBe('BUS');
    const text = collectText(
      renderer.container as unknown as { children?: unknown },
    );
    expect(text).toContain('BUS');
    expect(text).not.toContain('Bus / Autobús');
  });
});
