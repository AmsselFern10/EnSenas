import React from 'react';
import { act } from 'react';
import { createRoot } from 'test-renderer';
import { ThemeProvider } from '@/ui/theme/ThemeProvider';
import { SignCatalogCard } from '@/features/dictionary/components/SignCatalogCard';
import { SignDemoPlayer } from '@/features/dictionary/components/SignDemoPlayer';
import { buildSignMediaTabs } from '@/features/dictionary/utils/signDetailMedia';
import {
  ACTIVE_CAMERA_MODEL_CATEGORIES,
  isActiveCameraModelCategoryName,
  isCameraEnabledCategoryName,
} from '@/ai/contract';
import type { MultimediaSena, Sena } from '@/data/supabase/types';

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

function makeSign(): Sena {
  return {
    id: 's-letra-a',
    categoria_id: 'cat-alfabeto',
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

function makeMedia(
  id: string,
  tipo: MultimediaSena['tipo_recurso'],
  etiqueta: string,
  orden: number,
): MultimediaSena {
  return {
    id,
    sena_id: 's-letra-a',
    tipo_recurso: tipo,
    etiqueta,
    storage_path: `a/${id}`,
    duracion_ms: null,
    tamano_bytes: 1000,
    es_referencial: true,
    es_principal: orden === 1,
    orden,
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
  let count = record.props && predicate(record.props) ? 1 : 0;
  const rawChildren = record.children;
  const children = Array.isArray(rawChildren)
    ? rawChildren
    : rawChildren !== undefined && rawChildren !== null
      ? [rawChildren]
      : [];
  for (const child of children) count += countNodes(child, predicate);
  return count;
}

async function flushAsync(times = 6): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await Promise.resolve();
  }
}

describe('Lote 4 — Diccionario completo y coherencia de cámara', () => {
  const mounted: ReturnType<typeof createRoot>[] = [];

  afterEach(async () => {
    await act(async () => {
      for (const renderer of mounted) renderer.unmount();
      await flushAsync();
    });
    mounted.length = 0;
  });

  test('SignCatalogCard elimina el prefijo GLOSA: y permite 2 líneas', async () => {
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
          <SignCatalogCard
            sena={makeSign()}
            isFavorite={false}
            onPress={jest.fn()}
            onToggleFavorite={jest.fn()}
          />
        </ThemeProvider>,
      );
      await flushAsync();
    });

    const text = collectText(
      renderer.container as unknown as { children?: unknown },
    );
    expect(text).toContain('LETRA A');
    expect(text).not.toContain('GLOSA:');
    const twoLineTexts = countNodes(
      renderer.container as unknown as { children?: unknown },
      (props) => props.numberOfLines === 2 && props.children === 'LETRA A',
    );
    expect(twoLineTexts).toBeGreaterThan(0);
  });

  test('buildSignMediaTabs deduplica etiquetas repetidas con sufijo incremental', () => {
    const tabs = buildSignMediaTabs('s-letra-a', [
      makeMedia('m1', 'VIDEO', 'Video 1', 1),
      makeMedia('m2', 'VIDEO', 'Video 1', 2),
      makeMedia('m3', 'VIDEO', 'Video 2', 3),
      makeMedia('m4', 'IMAGEN', 'Imagen 1', 4),
      makeMedia('m5', 'IMAGEN', 'Imagen 1', 5),
    ]);
    expect(tabs.map((t) => t.label)).toEqual([
      'Video 1',
      'Video 2',
      'Video 3',
      'Imagen 1',
      'Imagen 2',
    ]);
  });

  test('SignDemoPlayer en imagen oculta controles de video y deja solo Ampliar', async () => {
    const renderer = createRoot();
    mounted.push(renderer);
    const media = makeMedia('m-img', 'IMAGEN', 'Imagen 1', 1);
    await act(async () => {
      renderer.render(
        <ThemeProvider
          tema="CLARO"
          textScale="NORMAL"
          highContrast={false}
          hapticsEnabled={false}
          soundEffectsEnabled={false}
        >
          <SignDemoPlayer
            sena={makeSign()}
            activeTab={{
              id: 'm-img',
              kind: 'image',
              label: 'Imagen 1',
              media,
            }}
            resolvedUri="file:///cache/imagen.webp"
            mediaStatus="ready"
            player={null}
            isFullscreen={false}
            playbackSpeed={1.0}
            isPlaying={false}
            onTogglePlayPause={jest.fn()}
            onChangeSpeed={jest.fn()}
            onOpenFullscreen={jest.fn()}
          />
        </ThemeProvider>,
      );
      await flushAsync();
    });

    const text = collectText(
      renderer.container as unknown as { children?: unknown },
    );
    expect(text).not.toContain('1.0x');
    expect(text).not.toContain('0.5x');
    const enlarge = countNodes(
      renderer.container as unknown as { children?: unknown },
      (props) => props.accessibilityLabel === 'Ampliar a pantalla completa',
    );
    expect(enlarge).toBeGreaterThan(0);
    const play = countNodes(
      renderer.container as unknown as { children?: unknown },
      (props) =>
        props.accessibilityLabel === 'Reproducir demostración' ||
        props.accessibilityLabel === 'Pausar demostración',
    );
    expect(play).toBe(0);
  });

  test('coherencia de cámara separa categorías objetivo de categorías con modelo IA activo', () => {
    expect([...ACTIVE_CAMERA_MODEL_CATEGORIES]).toEqual(['Alfabeto', 'Números']);
    expect(isActiveCameraModelCategoryName('Alfabeto')).toBe(true);
    expect(isActiveCameraModelCategoryName('numeros')).toBe(true);
    expect(isActiveCameraModelCategoryName('Familia y personas')).toBe(false);
    expect(isActiveCameraModelCategoryName('Estados de ánimo')).toBe(false);
    expect(isActiveCameraModelCategoryName('Saludos y normas de cortesía')).toBe(false);
    // Siguen siendo categorías objetivo oficiales de cámara (5) para el catálogo.
    expect(isCameraEnabledCategoryName('Familia y personas')).toBe(true);
    expect(isCameraEnabledCategoryName('Saludos y normas de cortesía')).toBe(true);
  });
});
