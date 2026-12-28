import React from 'react';
import { act } from 'react';
import { createRoot } from 'test-renderer';
import { ThemeProvider } from '@/ui/theme/ThemeProvider';
import { TargetSignPanel } from '@/features/practice/components/TargetSignPanel';
import type { TargetSessionSnapshot } from '@/ai/targetSignSession';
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

jest.mock('@/data/repositories/dictionaryRepository', () => ({
  dictionaryRepository: {
    resolveMediaUri: jest.fn(async () => null),
    resolvePosterUri: jest.fn(async () => null),
  },
}));

function makeSign(): Sena {
  return {
    id: 's-1',
    categoria_id: 'cat-1',
    glosa: 'LETRA A',
    nombre_comun: 'Letra A',
    tipo: 'ESTATICA',
    definicion: null,
    contexto_uso: null,
    advertencia: null,
    configuracion_mano: 'Puño cerrado',
    punto_articulacion: 'Espacio neutro',
    orientacion_palma: 'Al frente',
    movimiento_trazo: 'Postura sostenida',
    orden_en_categoria: 1,
    soporta_camara: true,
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

function countNodes(
  node: unknown,
  predicate: (props: Record<string, unknown>) => boolean,
): number {
  if (!node || typeof node !== 'object') return 0;
  const record = node as {
    props?: Record<string, unknown>;
    children?: unknown[] | unknown;
  };
  let count =
    record.props && predicate(record.props) ? 1 : 0;
  const rawChildren = record.children;
  const children = Array.isArray(rawChildren)
    ? rawChildren
    : rawChildren !== undefined && rawChildren !== null
      ? [rawChildren]
      : [];
  for (const child of children) {
    count += countNodes(child, predicate);
  }
  return count;
}

async function flushAsync(times = 6): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await Promise.resolve();
  }
}

const COMPLETED: TargetSessionSnapshot = {
  reps: 3,
  goal: 3,
  completed: true,
  confusedWith: null,
  feedback: {
    kind: 'complete',
    tone: 'good',
    message: '¡Listo! 3 de 3',
    tip: null,
  },
};

const PREPARING: TargetSessionSnapshot = {
  reps: 0,
  goal: 3,
  completed: false,
  confusedWith: null,
  feedback: {
    kind: 'waiting_hand',
    tone: 'neutral',
    message: 'Preparando cámara…',
    tip: null,
  },
};

describe('Lote 3 — TargetSignPanel (cierre 3 de 3, referencia y estado preparado)', () => {
  const mounted: ReturnType<typeof createRoot>[] = [];

  afterEach(async () => {
    await act(async () => {
      for (const renderer of mounted) renderer.unmount();
      await flushAsync();
    });
    mounted.length = 0;
  });

  async function renderPanel(
    snapshot: TargetSessionSnapshot,
    extra?: {
      referenceOpen?: boolean;
      onNextSign?: () => void;
      onPracticeAgain?: () => void;
      nextActionLabel?: string;
    },
  ) {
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
          <TargetSignPanel
            snapshot={snapshot}
            glosa="LETRA A"
            sign={makeSign()}
            multimedia={[]}
            wifiOnly={false}
            referenceOpen={extra?.referenceOpen ?? false}
            onToggleReference={jest.fn()}
            onNextSign={extra?.onNextSign}
            onPracticeAgain={extra?.onPracticeAgain}
            nextActionLabel={extra?.nextActionLabel}
          />
        </ThemeProvider>,
      );
      await flushAsync();
    });
    return renderer;
  }

  test('al completar 3 de 3 muestra CTA primario y «Practicar de nuevo»', async () => {
    const renderer = await renderPanel(COMPLETED, {
      onNextSign: jest.fn(),
      onPracticeAgain: jest.fn(),
      nextActionLabel: 'Siguiente seña',
    });

    const text = collectText(
      renderer.container as unknown as { children?: unknown },
    );
    expect(text).toContain('¡Listo! 3 de 3');
    expect(text).toContain('Siguiente seña');
    expect(text).toContain('Practicar de nuevo');
  });

  test('mientras carga muestra 0 de 3 y «Preparando cámara…» sin CTAs de cierre', async () => {
    const renderer = await renderPanel(PREPARING);
    const text = collectText(
      renderer.container as unknown as { children?: unknown },
    );
    expect(text).toContain('0 de 3');
    expect(text).toContain('Preparando cámara');
    expect(text).not.toContain('Practicar de nuevo');
  });

  test('la referencia desplegada se renderiza dentro de un ScrollView acotado', async () => {
    const renderer = await renderPanel(PREPARING, { referenceOpen: true });
    const text = collectText(
      renderer.container as unknown as { children?: unknown },
    );
    expect(text).toContain('Configuración de la mano');
    expect(text).toContain('Puño cerrado');
    const nestedScrolls = countNodes(
      renderer.container as unknown as { children?: unknown },
      (props) => props.nestedScrollEnabled === true,
    );
    expect(nestedScrolls).toBeGreaterThan(0);
  });
});
