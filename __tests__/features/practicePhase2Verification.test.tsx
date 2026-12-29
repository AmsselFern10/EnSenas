import React from 'react';
import { act } from 'react';
import { createRoot } from 'test-renderer';
import {
  isLsnDynamicLetter,
  LSN_ALPHABET_KEYS,
  resolveLsnAlphabetTokenFromSign,
} from '@/ui/components/LsnAlphabetVector';
import { ThemeProvider } from '@/ui/theme/ThemeProvider';
import { GamePlaybackProvider } from '@/features/practice/hooks/GamePlaybackContext';
import { evaluatePreGamePool } from '@/features/practice/utils/preGameConfig';
import { VisualOptionCard } from '@/features/practice/components/boards/ReverseAssociationOptionCard';
import {
  GameTimerPill,
  type GameTimerPillHandle,
} from '@/features/practice/components/GameTimerPill';
import type { Categoria, Sena } from '@/data/supabase/types';

jest.mock('react-native-svg', () => {
  const ReactMock = require('react');
  const { View } = require('react-native');
  const stub = (props: Record<string, unknown>) => ReactMock.createElement(View, props);
  return {
    __esModule: true,
    default: stub,
    Svg: stub,
    Path: stub,
    G: stub,
    Circle: stub,
    Rect: stub,
    Line: stub,
    Polyline: stub,
    Polygon: stub,
    Ellipse: stub,
    Defs: stub,
    ClipPath: stub,
    LinearGradient: stub,
    Stop: stub,
  };
});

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
    setItem: jest.fn(async () => {}),
    removeItem: jest.fn(async () => {}),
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

function makeSign(
  id: string,
  categoriaId: string,
  glosa: string,
  nombreComun: string,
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

function findPressablePropsByLabel(
  node: unknown,
  label: string,
): Record<string, unknown> | null {
  if (!node || typeof node !== 'object') return null;
  const record = node as { props?: Record<string, unknown>; children?: unknown[] };
  if (
    record.props?.accessibilityLabel === label &&
    (typeof record.props?.onPress === 'function' ||
      typeof record.props?.onClick === 'function' ||
      typeof record.props?.onResponderRelease === 'function')
  ) {
    return record.props;
  }
  const children = Array.isArray(record.children) ? record.children : [];
  for (const child of children) {
    const found = findPressablePropsByLabel(child, label);
    if (found) return found;
  }
  return null;
}

function findNodePropsByLabel(
  node: unknown,
  label: string,
): Record<string, unknown> | null {
  if (!node || typeof node !== 'object') return null;
  const record = node as { props?: Record<string, unknown>; children?: unknown[] };
  if (record.props?.accessibilityLabel === label) {
    return record.props;
  }
  const children = Array.isArray(record.children) ? record.children : [];
  for (const child of children) {
    const found = findNodePropsByLabel(child, label);
    if (found) return found;
  }
  return null;
}

describe('Fase 2 — Vectores LSN, lupa sin selección, pre-partida y reloj aislado', () => {
  test('cobertura 30/30 del alfabeto LSN y las 8 letras dinámicas marcadas', () => {
    expect(LSN_ALPHABET_KEYS).toHaveLength(30);
    const dynamic = LSN_ALPHABET_KEYS.filter((k) => isLsnDynamicLetter(k));
    expect(dynamic).toEqual(['CH', 'J', 'LL', 'Ñ', 'RR', 'S', 'X', 'Z']);

    expect(
      resolveLsnAlphabetTokenFromSign({ glosa: 'LETRA ENE', nombre_comun: 'Letra Ñ (Eñe)' }),
    ).toBe('Ñ');
    expect(
      resolveLsnAlphabetTokenFromSign({ glosa: 'LETRA CH', nombre_comun: 'Letra CH' }),
    ).toBe('CH');
    expect(
      resolveLsnAlphabetTokenFromSign({ glosa: 'LETRA LL', nombre_comun: 'Letra LL' }),
    ).toBe('LL');
    expect(
      resolveLsnAlphabetTokenFromSign({ glosa: 'LETRA RR', nombre_comun: 'Letra RR' }),
    ).toBe('RR');
    // Palabras reales con Ñ jamás deben confundirse con la letra Ñ
    expect(
      resolveLsnAlphabetTokenFromSign({ glosa: 'NIÑO', nombre_comun: 'Niño' }),
    ).toBeNull();
  });

  test('evaluatePreGamePool excluye letras del alfabeto en DACTILOLOGIA_ORDEN', () => {
    const categories: Categoria[] = [
      {
        id: 'cat-abc',
        nombre: 'Alfabeto',
        grupo: 'BASICAS',
        icono: 'abc',
        orden: 1,
        activo: true,
        created_at: '2026-12-16T00:00:00Z',
        updated_at: '2026-12-16T00:00:00Z',
      },
      {
        id: 'cat-sal',
        nombre: 'Saludos',
        grupo: 'BASICAS',
        icono: 'wave',
        orden: 2,
        activo: true,
        created_at: '2026-12-16T00:00:00Z',
        updated_at: '2026-12-16T00:00:00Z',
      },
    ];
    const signs: Sena[] = [
      makeSign('s-a', 'cat-abc', 'LETRA A', 'Letra A'),
      makeSign('s-ch', 'cat-abc', 'LETRA CH', 'Letra CH'),
      makeSign('s-hola', 'cat-sal', 'HOLA', 'Hola'),
    ];

    const alphaEval = evaluatePreGamePool({
      mode: 'DACTILOLOGIA_ORDEN',
      filterScope: 'CATEGORY',
      categoryId: 'cat-abc',
      senas: signs,
      categorias: categories,
      favorites: [],
    });

    expect(alphaEval.availableCount).toBe(0);
    expect(alphaEval.isInsufficient).toBe(true);
    expect(alphaEval.canFillWithAll).toBe(true);
  });

  test('lupa en ReverseAssociationOptionCard abre vista ampliada SIN disparar onPressCard', async () => {
    const onPressCard = jest.fn();
    const onPreviewSign = jest.fn();
    const sign = makeSign('s-opt-1', 'cat-sal', 'HOLA', 'Hola');
    const renderer = createRoot();

    await act(async () => {
      renderer.render(
        <ThemeProvider tema="CLARO" textScale="NORMAL" highContrast={false} hapticsEnabled={false} soundEffectsEnabled={false}>
          <GamePlaybackProvider paused={false} multimedia={[]}>
            <VisualOptionCard
              option={{ id: sign.id, sign, revealLabel: 'Hola', isCorrect: true }}
              optionIndex={0}
              totalOptions={4}
              questionIndex={0}
              cardWidth={160}
              cardHeight={180}
              cardTier="wide"
              isFeedbackPhase={false}
              isSelected={false}
              isInspected={false}
              outcome={null}
              onPressCard={onPressCard}
              onPreviewSign={onPreviewSign}
            />
          </GamePlaybackProvider>
        </ThemeProvider>,
      );
      await Promise.resolve();
    });

    const zoomProps =
      findPressablePropsByLabel(
        renderer.container,
        'Ampliar vista de la opción 1',
      ) ??
      findNodePropsByLabel(
        renderer.container,
        'Ampliar vista de la opción 1',
      );
    expect(zoomProps).not.toBeNull();
    await act(async () => {
      if (typeof zoomProps?.onPress === 'function') {
        (zoomProps.onPress as () => void)();
      } else if (typeof zoomProps?.onClick === 'function') {
        (zoomProps.onClick as () => void)();
      } else if (typeof zoomProps?.onResponderRelease === 'function') {
        (zoomProps.onResponderRelease as (e: unknown) => void)({
          nativeEvent: { locationX: 10, locationY: 10, timestamp: Date.now() },
        });
      }
    });

    expect(onPreviewSign).toHaveBeenCalledTimes(1);
    expect(onPreviewSign).toHaveBeenCalledWith(sign, 1);
    expect(onPressCard).not.toHaveBeenCalled();

    await act(async () => {
      renderer.unmount();
    });
  });

  test('GameTimerPill expone handle imperativo y aísla los ticks de 1 s del resto de la pantalla', async () => {
    const { AppState } = require('react-native');
    const prevDescriptor = Object.getOwnPropertyDescriptor(AppState, 'currentState');
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      writable: true,
      value: 'active',
    });
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
    const onTimeout = jest.fn();
    const ref = React.createRef<GameTimerPillHandle>();
    const siblingRenderCount = jest.fn();
    const Sibling = React.memo(() => {
      siblingRenderCount();
      return null;
    });

    const renderer = createRoot();
    try {
      await act(async () => {
        renderer.render(
          <ThemeProvider tema="CLARO" textScale="NORMAL" highContrast={false} hapticsEnabled={false} soundEffectsEnabled={false}>
            <Sibling />
            <GameTimerPill
              ref={ref}
              enabled
              totalSeconds={3}
              paused={false}
              roundKey="r1"
              onTimeout={onTimeout}
            />
          </ThemeProvider>,
        );
      });

      expect(siblingRenderCount).toHaveBeenCalledTimes(1);

      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(siblingRenderCount).toHaveBeenCalledTimes(1);
      expect(typeof ref.current?.getElapsedMs()).toBe('number');

      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(siblingRenderCount).toHaveBeenCalledTimes(1);

      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      await act(async () => {
        await Promise.resolve();
      });
      expect(siblingRenderCount).toHaveBeenCalledTimes(1);
      expect(onTimeout).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => {
        renderer.unmount();
      });
      jest.useRealTimers();
      if (prevDescriptor) {
        Object.defineProperty(AppState, 'currentState', prevDescriptor);
      } else {
        delete AppState.currentState;
      }
    }
  });
});
