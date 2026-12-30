import React from 'react';
import { act } from 'react';
import { StyleSheet, type TextStyle } from 'react-native';
import { createRoot } from 'test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { communityRepository } from '@/data/repositories/communityRepository';
import type { ArticuloCultural } from '@/data/supabase/types';
import {
  CulturalQuizRunner,
  CulturalSectionScreen,
  CULTURE_BASE_SECTIONS,
} from '@/features/community';
import { ThemeProvider } from '@/ui/theme/ThemeProvider';
import { usePracticeStore } from '@/store/usePracticeStore';
import { useSessionStore } from '@/store/useSessionStore';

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

jest.mock('react-native-safe-area-context', () => {
  const ReactMock = require('react');
  const SafeWrapper = ({
    children,
    ...rest
  }: {
    children?: React.ReactNode;
  }) => ReactMock.createElement('View', rest, children);
  return {
    SafeAreaView: SafeWrapper,
    SafeAreaProvider: SafeWrapper,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => false),
  },
  useFocusEffect: (callback: () => void | (() => void)) => {
    const ReactMock = require('react');
    ReactMock.useEffect(callback, [callback]);
  },
}));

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

function getText(renderer: ReturnType<typeof createRoot>): string {
  return collectText(renderer.container as unknown as { children?: unknown });
}

function pressNode(node: { props?: Record<string, unknown> } | undefined) {
  const handler = node?.props?.onPress ?? node?.props?.onClick;
  expect(typeof handler).toBe('function');
  (handler as () => void)();
}

async function flushAsync(times = 16): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await Promise.resolve();
  }
}

type MountedRenderer = ReturnType<typeof createRoot>;
const mountedRenderers: MountedRenderer[] = [];

async function renderElement(element: React.ReactNode) {
  const renderer = createRoot();
  mountedRenderers.push(renderer);
  await act(async () => {
    renderer.render(
      <ThemeProvider
        tema="CLARO"
        textScale="EXTRA_GRANDE"
        highContrast={false}
        hapticsEnabled={false}
        soundEffectsEnabled={false}
      >
        {element}
      </ThemeProvider>,
    );
    await flushAsync();
  });
  return renderer;
}

function flattenTextStyle(style: unknown): TextStyle {
  if (Array.isArray(style)) {
    return Object.assign({}, ...style.map((item) => flattenTextStyle(item))) as TextStyle;
  }
  if (style && typeof style === 'object') {
    return StyleSheet.flatten(style as TextStyle) ?? {};
  }
  return {};
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  useSessionStore.setState({
    session: {
      mode: 'guest',
      userId: 'guest-1',
      alias: 'Aprendiz invitado',
      email: null,
    },
    hydrated: true,
    onboardingSeen: true,
    loading: false,
    migrating: false,
    error: null,
  });
  usePracticeStore.setState({ culturalQuizProgress: {}, hydrated: true });
});

afterEach(async () => {
  for (const renderer of mountedRenderers) {
    await act(async () => {
      renderer.unmount();
    });
  }
  mountedRenderers.length = 0;
  jest.restoreAllMocks();
});

describe('Quiz cultural UI — acción única y reducer', () => {
  test('oculta Siguiente hasta responder, guarda una vez y muestra enlace al apartado', async () => {
    const bank = CULTURE_BASE_SECTIONS[0]?.quizBank ?? [];
    const onSaveResult = jest.fn(async () => {});
    const onReadRelated = jest.fn();
    const onExitRequest = jest.fn();
    const renderer = await renderElement(
      <CulturalQuizRunner
        sectionSlug="historia-del-lsn"
        sectionTitle="Título duplicado del encabezado"
        quizBank={bank}
        onSaveResult={onSaveResult}
        onReadRelated={onReadRelated}
        onExitRequest={onExitRequest}
      />,
    );

    expect(getText(renderer)).not.toContain('Siguiente pregunta');
    expect(getText(renderer)).not.toContain('Ver resultado');
    expect(getText(renderer)).not.toContain('Título duplicado del encabezado');

    for (let step = 0; step < 5; step += 1) {
      const option = renderer.container.queryAll(
        (node) =>
          typeof node.props?.accessibilityLabel === 'string' &&
          node.props.accessibilityLabel.startsWith('Opción 1:'),
      )[0];
      expect(option).toBeDefined();
      await act(async () => {
        pressNode(option);
        await flushAsync();
      });
      const nextButton = renderer.container.queryAll(
        (node) =>
          node.props?.accessibilityLabel === 'Siguiente pregunta' ||
          node.props?.accessibilityLabel === 'Ver resultado',
      )[0];
      expect(nextButton).toBeDefined();
      await act(async () => {
        pressNode(nextButton);
        await flushAsync();
      });
    }

    expect(onSaveResult).toHaveBeenCalledTimes(1);
    expect(onSaveResult).toHaveBeenCalledWith(
      'historia-del-lsn',
      expect.any(Number),
      5,
    );
    expect(getText(renderer)).toContain('Nuevo intento (5 preguntas)');
    const related = renderer.container.queryAll(
      (node) =>
        node.props?.accessibilityLabel === 'Volver al artículo',
    )[0];
    expect(related).toBeDefined();
    await act(async () => {
      pressNode(related);
      await flushAsync();
    });
    expect(onReadRelated).toHaveBeenCalledTimes(1);
  });

  test('el enunciado escala lineHeight proporcionalmente en texto EXTRA_GRANDE', async () => {
    const bank = CULTURE_BASE_SECTIONS[0]?.quizBank ?? [];
    const renderer = await renderElement(
      <CulturalQuizRunner
        sectionSlug="historia-del-lsn"
        quizBank={bank}
        onExitRequest={jest.fn()}
      />,
    );
    const promptText = getText(renderer);
    expect(promptText).toContain('Pregunta 1 de');
    const textNodes = renderer.container.queryAll(
      (node) =>
        typeof node.type === 'string' &&
        node.type === 'Text' &&
        Array.isArray(node.props?.style),
    );
    expect(textNodes.length).toBeGreaterThan(0);
    for (const node of textNodes) {
      const style = flattenTextStyle(node.props?.style);
      if (typeof style.fontSize === 'number' && typeof style.lineHeight === 'number') {
        expect(style.lineHeight).toBeGreaterThanOrEqual(style.fontSize * 1.3);
      }
    }
  });
});

describe('Cultura 4.1 UI — lector unificado y footer fijo del quiz', () => {
  test('los 6 apartados muestran Puntos clave y Comenzar quiz sin aviso de ampliación', async () => {
    jest
      .spyOn(communityRepository, 'loadOfflineCommunityContent')
      .mockResolvedValue({
        articulos: [],
        directorio: [],
        faq: [],
        recursos: [],
      });

    const slugs = [
      'historia-del-lsn',
      'leyes',
      'conceptos-y-terminologia-sorda',
      'como-funciona-el-lsn',
      'decalogo-de-convivencia',
      'mitos-aclaraciones-y-curiosidades',
    ];
    for (const slug of slugs) {
      const renderer = await renderElement(
        <CulturalSectionScreen slug={slug} />,
      );
      await act(async () => {
        await flushAsync();
      });
      const text = getText(renderer);
      expect(text).toContain('Puntos clave');
      expect(text).toContain('Comenzar quiz');
      expect(text).toContain('Quiz · 5 preguntas');
      expect(text).not.toContain('Estamos ampliando este apartado');
      const quizButtons = renderer.container.queryAll(
        (node) => node.props?.accessibilityLabel === 'Comenzar quiz',
      );
      expect(quizButtons.length).toBeGreaterThan(0);
    }
  });

  test('Historia integra hitos dentro del resumen y el footer refleja el estado completado', async () => {
    jest
      .spyOn(communityRepository, 'loadOfflineCommunityContent')
      .mockResolvedValue({
        articulos: [],
        directorio: [],
        faq: [],
        recursos: [],
      });
    const historyRenderer = await renderElement(
      <CulturalSectionScreen slug="historia-del-lsn" />,
    );
    await act(async () => {
      await flushAsync();
    });
    const historyText = getText(historyRenderer);
    expect(historyText).toContain('2009');
    expect(historyText).toContain('Ley N.° 675');

    usePracticeStore.setState({
      culturalQuizProgress: {
        leyes: { score: 2, total: 3, completedAt: '2026-12-18T12:00:00Z' },
      },
      hydrated: true,
    });
    const leyesRenderer = await renderElement(
      <CulturalSectionScreen slug="leyes" />,
    );
    await act(async () => {
      await flushAsync();
    });
    expect(getText(leyesRenderer)).toContain('Último intento · 2 de 3');
    expect(
      leyesRenderer.container.queryAll(
        (node) => node.props?.accessibilityLabel === 'Repetir quiz',
      ).length,
    ).toBeGreaterThan(0);
  });
});

describe('Cultura 4.1 UI — portada, línea de tiempo y lectura proporcional', () => {
  test('renderiza portada https validada, timeline 1977–1986–2009 y párrafos legibles', async () => {
    const article: ArticuloCultural = {
      id: 'art-historia',
      slug: 'historia-del-lsn',
      tipo: 'HISTORIA',
      titulo: 'Historia del LSN',
      subtitulo: 'Un recorrido por sus orígenes',
      cuerpo_markdown:
        '## Orígenes\n\nEl LSN nació de la interacción cotidiana entre estudiantes Sordos.\n\n- Primer punto de apoyo',
      portada_path: 'https://cdn.ejemplo.com/historia.jpg',
      fuente_referencia: 'ANSNIC',
      quiz_jsonb: [],
      revisado_en: null,
      orden: 1,
      activo: true,
      created_at: '2026-12-15T00:00:00Z',
      updated_at: '2026-12-15T00:00:00Z',
    };
    jest
      .spyOn(communityRepository, 'loadOfflineCommunityContent')
      .mockResolvedValue({
        articulos: [article],
        directorio: [],
        faq: [],
        recursos: [],
      });

    const renderer = await renderElement(
      <CulturalSectionScreen slug="historia-del-lsn" />,
    );
    await act(async () => {
      await flushAsync();
    });
    const text = getText(renderer);
    expect(text).toContain('Historia del LSN');
    expect(text).toContain('1977');
    expect(text).toContain('1986');
    expect(text).toContain('2009');
    expect(text).toContain('Lectura de');
    expect(text).toContain('Ver artículo completo');
    expect(text).not.toContain('Estamos ampliando este apartado');

    const coverImages = renderer.container.queryAll(
      (node) =>
        node.props?.source &&
        typeof node.props.source === 'object' &&
        node.props.source.uri === 'https://cdn.ejemplo.com/historia.jpg',
    );
    expect(coverImages.length).toBeGreaterThan(0);

    const fullButton = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Ver artículo completo',
    )[0];
    expect(fullButton).toBeDefined();
    await act(async () => {
      pressNode(fullButton);
      await flushAsync();
    });

    const fullText = getText(renderer);
    expect(fullText).toContain('Volver a vista interactiva');
    expect(fullText).toContain('El LSN nació de la interacción');

    const paragraphNode = renderer.container.queryAll(
      (node) =>
        typeof node.type === 'string' &&
        node.type === 'Text' &&
        typeof node.props?.children === 'string' &&
        node.props.children.includes('El LSN nació de la interacción'),
    )[0];
    expect(paragraphNode).toBeDefined();
    const style = flattenTextStyle(paragraphNode?.props?.style);
    expect(style.fontSize).toBeGreaterThan(14);
    expect(style.lineHeight).toBeGreaterThanOrEqual((style.fontSize ?? 0) * 1.45);
    expect(router.replace).not.toHaveBeenCalled();
  });
});
