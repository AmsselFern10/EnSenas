import React from 'react';
import { act } from 'react';
import { createRoot } from 'test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ThemeProvider } from '@/ui/theme/ThemeProvider';
import {
  CommunityScreen,
  type CommunityPortalSectionKey,
} from '@/features/community';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';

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
    SafeAreaInsetsContext: ReactMock.createContext({
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
    }),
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
      canGoBack: jest.fn(() => true),
    },
    useFocusEffect: (callback: () => void | (() => void)) => {
      ReactMock.useEffect(callback, [callback]);
    },
    useLocalSearchParams: () => ({}),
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
    ForumGuestReadOnlyModal: (props: {
      visible: boolean;
      actionLabel?: string;
    }) =>
      ReactMock.createElement('GuestPromptMarker', {
        open: props.visible ? 'yes' : 'no',
        action: props.actionLabel ?? '',
      }),
  };
});

function collectText(node: {
  children: Array<unknown>;
}): string {
  let out = '';
  for (const child of node.children) {
    if (typeof child === 'string') {
      out += ` ${child}`;
    } else if (child && typeof child === 'object' && 'children' in child) {
      out += ` ${collectText(child as { children: Array<unknown> })}`;
    }
  }
  return out;
}

type MountedRenderer = ReturnType<typeof createRoot>;
let mountedRenderers: MountedRenderer[] = [];

async function renderScreen(section: CommunityPortalSectionKey) {
  const renderer = createRoot();
  mountedRenderers.push(renderer);
  await act(async () => {
    renderer.render(
      <ThemeProvider tema="CLARO" textScale="NORMAL" highContrast={false} hapticsEnabled={false}>
        <CommunityScreen initialSection={section} />
      </ThemeProvider>,
    );
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  return renderer;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  useSyncStore.setState({ isOnline: false, pendingQueueCount: 0 });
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
});

afterEach(async () => {
  for (const renderer of mountedRenderers) {
    await act(async () => {
      renderer.unmount();
    });
  }
  mountedRenderers = [];
});

describe('Foro 4.0 — botón + Nuevo integrado y sin nota fija de modo lectura', () => {
  test('la nota fija «Modo lectura» y el encabezado redundante ya no se renderizan', async () => {
    const renderer = await renderScreen('FORO');
    const text = collectText(renderer.container as unknown as { children: Array<unknown> });
    expect(text).not.toContain('Modo lectura');
    expect(text).not.toContain('Foro comunitario');
    expect(text).not.toContain('Dudas de señas, consejos y experiencias en LSN');
    expect(text).toContain('Nuevo');

    const formMarkers = renderer.container.queryAll(
      (node) => node.type === 'ForumFormMarker',
    );
    expect(formMarkers).toHaveLength(1);
    expect(formMarkers[0]?.props.open).toBe('no');
  });

  test('el botón + Nuevo solo aparece en Foro y está integrado en la fila superior', async () => {
    const foroRenderer = await renderScreen('FORO');
    const newButtons = foroRenderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Nueva publicación',
    );
    expect(newButtons).toHaveLength(1);
    expect(newButtons[0]?.props?.accessibilityRole).toBe('button');
    expect(newButtons[0]?.props?.accessibilityHint).toBe(
      'Abre el formulario para publicar en el foro',
    );

    const filterButtons = foroRenderer.container.queryAll(
      (node) =>
        typeof node.props?.accessibilityLabel === 'string' &&
        node.props.accessibilityLabel.startsWith('Abrir filtros'),
    );
    expect(filterButtons).toHaveLength(1);

    // El listado usa RefreshControl para recarga por gesto
    const refreshControls = foroRenderer.container.queryAll(
      (node) =>
        node.props?.refreshControl &&
        typeof node.props.refreshControl.props?.onRefresh === 'function',
    );
    expect(refreshControls.length).toBeGreaterThan(0);

    for (const section of ['CULTURA', 'MAPA', 'TUTOR_RECURSOS'] as const) {
      const renderer = await renderScreen(section);
      const fabs = renderer.container.queryAll(
        (node) => node.props?.accessibilityLabel === 'Nueva publicación',
      );
      expect(fabs).toHaveLength(0);
    }
  });

  test('invitado: al tocar el FAB se abre el aviso amable de inicio de sesión y no el formulario', async () => {
    const renderer = await renderScreen('FORO');
    const fab = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Nueva publicación',
    )[0];
    expect(fab).toBeDefined();

    const pressHandler = fab?.props?.onPress ?? fab?.props?.onClick;
    expect(typeof pressHandler).toBe('function');
    await act(async () => {
      (pressHandler as () => void)();
      await Promise.resolve();
    });

    const guestMarkers = renderer.container.queryAll(
      (node) => node.type === 'GuestPromptMarker',
    );
    const formMarkers = renderer.container.queryAll(
      (node) => node.type === 'ForumFormMarker',
    );
    expect(guestMarkers[0]?.props.open).toBe('yes');
    expect(guestMarkers[0]?.props.action).toBe('crear una publicación');
    expect(formMarkers[0]?.props.open).toBe('no');
  });

  test('cuenta iniciada: al tocar el FAB se abre la hoja 4.0E de nueva publicación', async () => {
    useSessionStore.setState({
      session: {
        mode: 'auth',
        userId: 'user-1',
        alias: 'Camila',
        email: 'camila@ejemplo.com',
      },
    });
    const renderer = await renderScreen('FORO');
    const fab = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Nueva publicación',
    )[0];
    expect(fab).toBeDefined();

    const handler = fab?.props?.onPress ?? fab?.props?.onClick;
    expect(typeof handler).toBe('function');
    await act(async () => {
      (handler as () => void)();
      await Promise.resolve();
    });

    const guestMarkers = renderer.container.queryAll(
      (node) => node.type === 'GuestPromptMarker',
    );
    const formMarkers = renderer.container.queryAll(
      (node) => node.type === 'ForumFormMarker',
    );
    expect(formMarkers[0]?.props.open).toBe('yes');
    expect(formMarkers[0]?.props.mode).toBe('create');
    expect(guestMarkers[0]?.props.open).toBe('no');
  });

  test('chips de tema únicos: Todos, Comunidad, Dudas de señas, Consejos y Experiencias; filtros en Bottom Sheet', async () => {
    const renderer = await renderScreen('FORO');
    const chips = renderer.container.queryAll(
      (node) =>
        node.props?.accessibilityRole === 'tab' &&
        typeof node.props?.accessibilityLabel === 'string' &&
        node.props.accessibilityLabel.startsWith('Filtrar por '),
    );
    const chipLabels = chips.map((node) => node.props?.accessibilityLabel);
    expect(chipLabels).toEqual([
      'Filtrar por Todos',
      'Filtrar por Comunidad',
      'Filtrar por Dudas de señas',
      'Filtrar por Consejos',
      'Filtrar por Experiencias',
    ]);
    expect(chipLabels).not.toContain('Filtrar por Me gusta');
    expect(chipLabels).not.toContain('Filtrar por Mis publicaciones');

    const filterButton = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Abrir filtros',
    )[0];
    expect(filterButton).toBeDefined();

    await act(async () => {
      const handler =
        filterButton?.props?.onPress ?? filterButton?.props?.onClick;
      (handler as () => void)();
      await Promise.resolve();
    });

    const text = collectText(renderer.container as unknown as { children: Array<unknown> });
    expect(text).toContain('Filtros del foro');
    expect(text).toContain('Ordenar por');
    expect(text).toContain('Fecha');
    expect(text).toContain('Solo con votos positivos');
    expect(text).toContain('Restablecer');
    expect(text).toContain('Ver resultados');

    const positiveFilter = renderer.container.queryAll(
      (node) =>
        node.props?.accessibilityRole === 'switch' &&
        node.props?.accessibilityLabel === 'Solo con votos positivos',
    )[0];
    expect(positiveFilter).toBeDefined();
    await act(async () => {
      const handler =
        positiveFilter?.props?.onPress ?? positiveFilter?.props?.onClick;
      (handler as () => void)();
      await Promise.resolve();
    });

    const activeFilterButton = renderer.container.queryAll(
      (node) =>
        typeof node.props?.accessibilityLabel === 'string' &&
        node.props.accessibilityLabel.includes('1 filtro activo'),
    )[0];
    expect(activeFilterButton).toBeDefined();
  });

  test('el listado usa FlatList virtualizada con configuración de rendimiento', async () => {
    const renderer = await renderScreen('FORO');
    const flatLists = renderer.container.queryAll(
      (node) =>
        typeof node.props?.initialNumToRender === 'number' &&
        typeof node.props?.maxToRenderPerBatch === 'number' &&
        typeof node.props?.windowSize === 'number',
    );
    expect(flatLists.length).toBeGreaterThan(0);
    const listProps = flatLists[0]?.props;
    expect(listProps?.initialNumToRender).toBeGreaterThanOrEqual(6);
    expect(listProps?.maxToRenderPerBatch).toBeGreaterThanOrEqual(6);
    expect(listProps?.windowSize).toBeGreaterThanOrEqual(5);
    expect(typeof listProps?.keyExtractor).toBe('function');
    expect(listProps?.keyExtractor({ id: 'hilo-demo' })).toBe('hilo-demo');
    expect(typeof listProps?.removeClippedSubviews).toBe('boolean');
    expect(typeof listProps?.onEndReached).toBe('function');
  });
});
