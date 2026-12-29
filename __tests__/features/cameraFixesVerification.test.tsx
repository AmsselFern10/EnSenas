import React from 'react';
import { act } from 'react';
import { createRoot } from 'test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/ui/theme/ThemeProvider';
import { CameraCategorySheet } from '@/features/practice/components/CameraCategorySheet';
import { CameraHudOverlay } from '@/features/practice/components/CameraHudOverlay';
import { ConfidenceProgressBar } from '@/features/practice/components/ConfidenceProgressBar';
import type { Categoria } from '@/data/supabase/types';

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

function makeCategory(overrides: Partial<Categoria> & Pick<Categoria, 'id' | 'nombre' | 'orden'>): Categoria {
  return {
    grupo: 'BASICAS',
    icono: 'hand',
    activo: true,
    created_at: '2026-12-16T00:00:00Z',
    updated_at: '2026-12-16T00:00:00Z',
    ...overrides,
  };
}

function collectText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const record = node as { children?: unknown };
  const children = Array.isArray(record.children)
    ? record.children
    : record.children === undefined || record.children === null
      ? []
      : [record.children];
  let out = '';
  for (const child of children) {
    if (typeof child === 'string' || typeof child === 'number') {
      out += ` ${String(child)}`;
    } else {
      out += ` ${collectText(child)}`;
    }
  }
  return out;
}

function findNodes(
  node: unknown,
  predicate: (props: Record<string, unknown>) => boolean,
): Array<Record<string, unknown>> {
  if (!node || typeof node !== 'object') return [];
  const record = node as {
    props?: Record<string, unknown>;
    children?: unknown;
  };
  const found: Array<Record<string, unknown>> =
    record.props && predicate(record.props) ? [record.props] : [];
  const children = Array.isArray(record.children)
    ? record.children
    : record.children === undefined || record.children === null
      ? []
      : [record.children];
  for (const child of children) {
    found.push(...findNodes(child, predicate));
  }
  return found;
}

async function flushAsync(times = 4): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await Promise.resolve();
  }
}

describe('Correcciones cámara — estados de carga y categorías con modelo activo', () => {
  const mounted: ReturnType<typeof createRoot>[] = [];

  afterEach(async () => {
    await act(async () => {
      for (const renderer of mounted) renderer.unmount();
      await flushAsync();
    });
    mounted.length = 0;
  });

  async function renderWithTheme(element: React.ReactElement) {
    const renderer = createRoot();
    mounted.push(renderer);
    await act(async () => {
      renderer.render(
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 390, height: 844 },
            insets: { top: 44, left: 0, right: 0, bottom: 34 },
          }}
        >
          <ThemeProvider
            tema="CLARO"
            textScale="NORMAL"
            highContrast={false}
            hapticsEnabled={false}
            soundEffectsEnabled={false}
          >
            {element}
          </ThemeProvider>
        </SafeAreaProvider>,
      );
      await flushAsync();
    });
    return renderer;
  }

  test('ConfidenceProgressBar informa carga y error en lugar de pedir la mano antes de tiempo', async () => {
    const loading = await renderWithTheme(
      <ConfidenceProgressBar
        engineState="SIN_MANO"
        activeGlosa=""
        confidence={0}
        progress={0}
        modelsStatus="loading"
      />,
    );
    expect(collectText(loading.container)).toContain(
      'Preparando modelos de reconocimiento…',
    );
    expect(collectText(loading.container)).not.toContain(
      'Coloca tu mano frente a la cámara',
    );

    const errored = await renderWithTheme(
      <ConfidenceProgressBar
        engineState="SIN_MANO"
        activeGlosa=""
        confidence={0}
        progress={0}
        modelsStatus="error"
      />,
    );
    expect(collectText(errored.container)).toContain(
      'Reconocimiento no disponible',
    );
  });

  test('CameraCategorySheet ordena Alfabeto y Números primero y marca el resto como Próximamente deshabilitado', async () => {
    const onSelect = jest.fn();
    const renderer = await renderWithTheme(
      <CameraCategorySheet
        visible
        onClose={jest.fn()}
        onSelectCategory={onSelect}
        categories={[
          {
            category: makeCategory({
              id: 'cat-saludos',
              nombre: 'Saludos y normas de cortesía',
              grupo: 'INTERACCION',
              orden: 1,
            }),
            signCount: 19,
          },
          {
            category: makeCategory({
              id: 'cat-alf',
              nombre: 'Alfabeto',
              orden: 2,
            }),
            signCount: 30,
          },
          {
            category: makeCategory({
              id: 'cat-num',
              nombre: 'Números',
              orden: 3,
            }),
            signCount: 31,
          },
        ]}
      />,
    );

    const text = collectText(renderer.container);
    expect(text).toContain('Próximamente');
    expect(text.indexOf('Alfabeto')).toBeLessThan(
      text.indexOf('Saludos y normas de cortesía'),
    );
    expect(text.indexOf('Números')).toBeLessThan(
      text.indexOf('Saludos y normas de cortesía'),
    );

    const disabledBtns = findNodes(
      renderer.container,
      (props) =>
        props.accessibilityRole === 'button' &&
        typeof props.accessibilityLabel === 'string' &&
        props.accessibilityLabel.includes('Saludos y normas de cortesía'),
    );
    expect(disabledBtns).toHaveLength(1);
    expect(disabledBtns[0].accessibilityState).toEqual({ disabled: true });
    expect(disabledBtns[0].onPress).toBeUndefined();
  });

  test('CameraHudOverlay expone toggle local de puntos sobre la mano sin depender de la guía global', async () => {
    const onToggle = jest.fn();
    const rendererOn = await renderWithTheme(
      <CameraHudOverlay
        title="ALFABETO"
        subtitle="Práctica libre"
        landmarksEnabled
        onBack={jest.fn()}
        onToggleLandmarks={onToggle}
      />,
    );

    const hideBtn = findNodes(
      rendererOn.container,
      (props) => props.accessibilityLabel === 'Ocultar puntos sobre la mano',
    );
    expect(hideBtn).toHaveLength(1);
    expect(hideBtn[0].accessibilityState).toMatchObject({ selected: true });
    await act(async () => {
      const handler = hideBtn[0].onPress ?? hideBtn[0].onClick;
      expect(typeof handler).toBe('function');
      (handler as () => void)();
    });
    expect(onToggle).toHaveBeenCalledTimes(1);

    const rendererOff = await renderWithTheme(
      <CameraHudOverlay
        title="ALFABETO"
        subtitle="Práctica libre"
        landmarksEnabled={false}
        onBack={jest.fn()}
        onToggleLandmarks={jest.fn()}
      />,
    );
    const showBtn = findNodes(
      rendererOff.container,
      (props) => props.accessibilityLabel === 'Mostrar puntos sobre la mano',
    );
    expect(showBtn).toHaveLength(1);
    expect(showBtn[0].accessibilityState).toMatchObject({ selected: false });
  });
});
