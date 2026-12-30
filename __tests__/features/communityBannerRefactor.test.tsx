import React from 'react';
import { act } from 'react';
import { StyleSheet } from 'react-native';
import { createRoot } from 'test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { communityRepository } from '@/data/repositories/communityRepository';
import type { ArticuloCultural } from '@/data/supabase/types';
import { CommunityScreen, type CommunityPortalSectionKey } from '@/features/community';
import { DictionaryHeader } from '@/features/dictionary';
import { PracticeHeader } from '@/features/practice/components/PracticeHeader';
import { CommunityPortalSelector } from '@/features/community';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';
import { CurvedTabBanner, TAB_BANNER_MIN_HEIGHT } from '@/ui/components/CurvedTabBanner';
import { ThemeProvider } from '@/ui/theme/ThemeProvider';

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
    SafeAreaInsetsContext: ReactMock.createContext({ top: 0, bottom: 0, left: 0, right: 0 }),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

jest.mock('expo-router', () => {
  const ReactMock = require('react');
  return {
    router: {
      push: jest.fn(),
      replace: jest.fn(),
      back: jest.fn(),
      canGoBack: jest.fn(() => false),
    },
    useFocusEffect: (callback: () => void | (() => void)) => {
      ReactMock.useEffect(callback, [callback]);
    },
  };
});

jest.mock('@/features/community/components/ForumThreadFormSheet', () => {
  const ReactMock = require('react');
  return {
    ForumThreadFormSheet: (props: { visible: boolean; mode: string }) =>
      ReactMock.createElement('ForumFormMarker', {
        open: props.visible ? 'yes' : 'no',
        mode: props.mode,
      }),
  };
});

jest.mock('@/features/community/components/ForumGuestReadOnlyModal', () => {
  const ReactMock = require('react');
  return {
    ForumGuestReadOnlyModal: (props: { visible: boolean }) =>
      ReactMock.createElement('GuestPromptMarker', {
        open: props.visible ? 'yes' : 'no',
      }),
  };
});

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

async function flushAsync(times = 14): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await Promise.resolve();
  }
}

type MountedRenderer = ReturnType<typeof createRoot>;
const mountedRenderers: MountedRenderer[] = [];

async function renderElement(
  element: React.ReactNode,
  textScale: 'NORMAL' | 'EXTRA_GRANDE' = 'NORMAL',
) {
  const renderer = createRoot();
  mountedRenderers.push(renderer);
  await act(async () => {
    renderer.render(
      <ThemeProvider
        tema="CLARO"
        textScale={textScale}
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

function hasMinHeightStyle(
  renderer: ReturnType<typeof createRoot>,
  minHeight: number,
): boolean {
  const nodes = renderer.container.queryAll((node) => node.props?.style);
  return nodes.some((node) => {
    const flat = StyleSheet.flatten(node.props.style) as
      | { minHeight?: number }
      | undefined;
    return flat?.minHeight === minHeight;
  });
}

function makeDynamicArticle(index: number): ArticuloCultural {
  return {
    id: `art-extra-${index}`,
    slug: `tema-extra-${index}`,
    tipo: 'CONVIVENCIA',
    titulo: `Tema extra ${index}`,
    subtitulo: 'Contenido adicional de prueba',
    cuerpo_markdown: `## Tema ${index}\n\nTexto de apoyo para el apartado extra.`,
    portada_path: null,
    fuente_referencia: 'Prueba',
    quiz_jsonb: [],
    revisado_en: null,
    orden: index,
    activo: true,
    created_at: '2026-12-18T00:00:00Z',
    updated_at: '2026-12-18T00:00:00Z',
  };
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  useSyncStore.setState({
    isOnline: false,
    pendingQueueCount: 0,
    isSyncing: false,
    lastSyncAt: null,
    lastCatalogSyncAt: null,
    lastError: null,
  });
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
  jest
    .spyOn(communityRepository, 'loadOfflineCommunityContent')
    .mockResolvedValue({
      articulos: [],
      directorio: [],
      faq: [],
      recursos: [],
    });
  jest
    .spyOn(communityRepository, 'loadCachedDirectoryEntries')
    .mockResolvedValue([]);
  jest
    .spyOn(communityRepository, 'refreshDirectoryEntries')
    .mockResolvedValue({ entries: [], fromCache: true });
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

describe('Banner unificado CurvedTabBanner', () => {
  test('Diccionario y Practicar comparten el mismo minHeight base de 144 dp', async () => {
    expect(TAB_BANNER_MIN_HEIGHT).toBe(144);

    const dictionaryRenderer = await renderElement(
      <DictionaryHeader
        title="Diccionario LSN"
        subtitle="4 categorías · 20 señas"
        searchQuery=""
        onChangeSearch={jest.fn()}
      />,
    );
    expect(hasMinHeightStyle(dictionaryRenderer, TAB_BANNER_MIN_HEIGHT)).toBe(true);
    const dictionaryText = getText(dictionaryRenderer);
    expect(dictionaryText).toContain('Diccionario LSN');
    expect(dictionaryText).toContain('4 categorías · 20 señas');

    const practiceRenderer = await renderElement(
      <PracticeHeader
        selectedSegment="ACTIVITIES"
        onSelectSegment={jest.fn()}
        streakDays={0}
        isOnline
        onStreakPress={jest.fn()}
      />,
    );
    expect(hasMinHeightStyle(practiceRenderer, TAB_BANNER_MIN_HEIGHT)).toBe(true);
    const practiceText = getText(practiceRenderer);
    expect(practiceText).toContain('Practicar');
    expect(practiceText).toContain('Sin racha hoy');
  });

  test('CurvedTabBanner conserva minHeight en modo completo y reduce a barra compacta', async () => {
    const fullRenderer = await renderElement(
      <CurvedTabBanner row1={<></>} row2={<></>} />,
    );
    expect(hasMinHeightStyle(fullRenderer, TAB_BANNER_MIN_HEIGHT)).toBe(true);

    const compactRenderer = await renderElement(
      <CurvedTabBanner compact row1={<></>} row2={<></>} />,
    );
    expect(hasMinHeightStyle(compactRenderer, TAB_BANNER_MIN_HEIGHT)).toBe(false);
  });

  test('selector de Comunidad muestra las 4 pestañas con Ayuda y sin recorte', async () => {
    const renderer = await renderElement(
      <CommunityPortalSelector selected="CULTURA" onSelect={jest.fn()} />,
    );
    const tabs = renderer.container.queryAll(
      (node) => node.props?.accessibilityRole === 'tab',
    );
    expect(tabs).toHaveLength(4);
    const labels = tabs.map((node) => node.props?.accessibilityLabel);
    expect(labels).toEqual([
      'Cultura, sección activa',
      'Foro',
      'Mapa',
      'Ayuda',
    ]);

    // En texto EXTRA_GRANDE se usa ScrollView horizontal como respaldo.
    const extraRenderer = await renderElement(
      <CommunityPortalSelector selected="CULTURA" onSelect={jest.fn()} />,
      'EXTRA_GRANDE',
    );
    const extraTabs = extraRenderer.container.queryAll(
      (node) => node.props?.accessibilityRole === 'tab',
    );
    expect(extraTabs).toHaveLength(4);
    expect(
      extraTabs.map((node) => node.props?.accessibilityLabel),
    ).toContain('Ayuda');
  });
});

describe('Comunidad — banner compacto unificado y filtros de Cultura', () => {
  test('Cultura, Foro, Mapa y Ayuda comparten el banner compacto sin cabecera duplicada', async () => {
    for (const section of [
      'CULTURA',
      'FORO',
      'MAPA',
      'TUTOR_RECURSOS',
    ] as const) {
      const renderer = await renderElement(
        <CommunityScreen initialSection={section as CommunityPortalSectionKey} />,
      );
      const titleNodes = renderer.container.queryAll(
        (node) =>
          node.props?.accessibilityRole === 'header' &&
          node.props?.children === 'Comunidad',
      );
      expect(titleNodes).toHaveLength(0);
    }
  });

  test('el índice de Cultura oculta el puntaje del quiz y respeta respiro inferior', async () => {
    const { usePracticeStore } = require('@/store/usePracticeStore');
    usePracticeStore.setState({
      culturalQuizProgress: {
        'historia-del-lsn': {
          score: 2,
          total: 3,
          completedAt: '2026-12-20T10:00:00Z',
        },
        leyes: {
          score: 5,
          total: 5,
          completedAt: '2026-12-25T10:00:00Z',
        },
      },
      hydrated: true,
    });

    const renderer = await renderElement(
      <CommunityScreen initialSection="CULTURA" />,
    );
    const text = getText(renderer);
    expect(text).toContain('Historia del LSN');
    expect(text).not.toContain('Quiz: 2 de 3');
    expect(text).not.toContain('Quiz: 5 de 5');

    const scrollView = renderer.container.queryAll(
      (node) => node.props?.contentContainerStyle !== undefined,
    )[0];
    const paddingBottom = (
      StyleSheet.flatten(scrollView?.props?.contentContainerStyle) as
        | { paddingBottom?: number }
        | undefined
    )?.paddingBottom;
    expect(paddingBottom).toBeGreaterThanOrEqual(60);
  });

  test('oculta los filtros de Cultura con ≤ 6 apartados y los muestra con > 6', async () => {
    const renderer = await renderElement(
      <CommunityScreen initialSection="CULTURA" />,
    );
    expect(
      renderer.container.queryAll(
        (node) => node.props?.accessibilityLabel === 'Filtrar cultura por Todos',
      ),
    ).toHaveLength(0);

    (
      communityRepository.loadOfflineCommunityContent as jest.Mock
    ).mockResolvedValue({
      articulos: [1, 2, 3, 4].map(makeDynamicArticle),
      directorio: [],
      faq: [],
      recursos: [],
    });

    const manyRenderer = await renderElement(
      <CommunityScreen initialSection="CULTURA" />,
    );
    await act(async () => {
      await flushAsync();
    });
    const filterTabs = manyRenderer.container.queryAll(
      (node) =>
        typeof node.props?.accessibilityLabel === 'string' &&
        node.props.accessibilityLabel.startsWith('Filtrar cultura por '),
    );
    expect(filterTabs.map((node) => node.props.accessibilityLabel)).toEqual([
      'Filtrar cultura por Todos',
      'Filtrar cultura por Historia',
      'Filtrar cultura por Marco legal',
      'Filtrar cultura por Conceptos',
      'Filtrar cultura por Convivencia',
      'Filtrar cultura por Mitos y realidades',
    ]);
  });

  test('ningún contenedor de sección usa accessibilityLiveRegion', async () => {
    const renderer = await renderElement(
      <CommunityScreen initialSection="CULTURA" />,
    );

    const liveRegions = renderer.container.queryAll(
      (node) => node.props?.accessibilityLiveRegion === 'polite',
    );
    const containerLiveRegions = liveRegions.filter((node) => {
      const flat = StyleSheet.flatten(node.props?.style) as
        | { flex?: number; paddingHorizontal?: number }
        | undefined;
      return flat?.flex === 1 || flat?.paddingHorizontal === 16;
    });
    expect(containerLiveRegions).toHaveLength(0);
  });
});
