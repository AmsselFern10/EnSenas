import React from 'react';
import { act } from 'react';
import { View } from 'react-native';
import { createRoot } from 'test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  communityRepository,
  FORUM_PAGE_SIZE,
  type ForumThreadsPageResult,
  type ForumThreadView,
} from '@/data/repositories/communityRepository';
import {
  useForumFeed,
  type ForumFeedController,
} from '@/features/community/hooks/useForumFeed';
import { FORUM_SEARCH_DEBOUNCE_MS } from '@/features/community';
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

jest.mock('expo-router', () => {
  const ReactMock = require('react');
  return {
    useFocusEffect: (callback: () => void | (() => void)) => {
      ReactMock.useEffect(callback, [callback]);
    },
  };
});

function makeThread(overrides: Partial<ForumThreadView> = {}): ForumThreadView {
  return {
    id: 'hilo-1',
    usuario_id: 'user-1',
    titulo: 'Duda sobre la seña BUENOS DÍAS',
    cuerpo: '¿Cómo colocan la mano al iniciar el saludo en LSN?',
    etiqueta: 'DUDAS_SENAS',
    votos_count: 2,
    respuestas_count: 1,
    estado: 'ACTIVO',
    created_at: '2026-12-17T10:00:00.000Z',
    updated_at: '2026-12-17T10:00:00.000Z',
    autor_alias: 'Sofía',
    ...overrides,
  };
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flushAsync(times = 12): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await Promise.resolve();
  }
}

type MountedRenderer = ReturnType<typeof createRoot>;
const mountedRenderers: MountedRenderer[] = [];

async function renderFeedHarness() {
  const renderer = createRoot();
  mountedRenderers.push(renderer);
  let latest: ForumFeedController | null = null;

  function Probe() {
    latest = useForumFeed(true);
    return <View />;
  }

  await act(async () => {
    renderer.render(<Probe />);
    await flushAsync();
  });

  return {
    renderer,
    getLatest: (): ForumFeedController => {
      if (!latest) {
        throw new Error('El hook no se renderizó');
      }
      return latest;
    },
  };
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.restoreAllMocks();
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
  jest.useRealTimers();
  for (const renderer of mountedRenderers) {
    await act(async () => {
      renderer.unmount();
    });
  }
  mountedRenderers.length = 0;
  jest.restoreAllMocks();
});

describe('Foro — carga cache-first y paginación', () => {
  test('muestra @forum_recent_cache sin spinner y luego refresca en segundo plano', async () => {
    useSyncStore.setState({ isOnline: true });
    const cached = makeThread({ id: 'cached-1', titulo: 'Guardada en caché' });
    const fresh = makeThread({
      id: 'fresh-1',
      titulo: 'Nueva desde la red',
      created_at: '2026-12-17T11:00:00.000Z',
    });

    jest
      .spyOn(communityRepository, 'loadCachedForumThreads')
      .mockResolvedValue([cached]);
    jest
      .spyOn(communityRepository, 'fetchUserInteractions')
      .mockResolvedValue({ userVotes: {}, reportedTargets: {} });
    const deferred = createDeferred<ForumThreadsPageResult>();
    const fetchSpy = jest
      .spyOn(communityRepository, 'fetchForumThreads')
      .mockReturnValue(deferred.promise);

    const { getLatest } = await renderFeedHarness();

    // Antes de que responda la red ya hay contenido cacheado visible sin loading.
    expect(getLatest().loading).toBe(false);
    expect(getLatest().threads.map((t) => t.id)).toContain('cached-1');
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.objectContaining({ offset: 0, limit: FORUM_PAGE_SIZE }),
    );

    await act(async () => {
      deferred.resolve({
        threads: [fresh],
        fromCache: false,
        hasMore: false,
      });
      await flushAsync();
    });

    expect(getLatest().threads.map((t) => t.id)).toContain('fresh-1');
    expect(getLatest().threads.map((t) => t.id)).toContain('cached-1');
    expect(getLatest().fromCache).toBe(false);
  });

  test('pagina de 20 en 20, evita duplicados y bloquea solicitudes concurrentes', async () => {
    useSyncStore.setState({ isOnline: true });
    const pageOneThreads = Array.from({ length: FORUM_PAGE_SIZE }, (_, index) =>
      makeThread({
        id: `p-${index + 1}`,
        titulo: `Publicación ${index + 1}`,
        created_at: new Date(
          Date.UTC(2026, 11, 17, 12, 0, 60 - index),
        ).toISOString(),
      }),
    );
    const pageTwoThreads = [
      makeThread({ id: 'p-20', titulo: 'Duplicado de borde' }),
      makeThread({ id: 'p-21', titulo: 'Publicación 21' }),
      makeThread({ id: 'p-22', titulo: 'Publicación 22' }),
      makeThread({ id: 'p-23', titulo: 'Publicación 23' }),
      makeThread({ id: 'p-24', titulo: 'Publicación 24' }),
    ];

    jest
      .spyOn(communityRepository, 'loadCachedForumThreads')
      .mockResolvedValue([]);
    jest
      .spyOn(communityRepository, 'fetchUserInteractions')
      .mockResolvedValue({ userVotes: {}, reportedTargets: {} });

    const pageTwoDeferred = createDeferred<ForumThreadsPageResult>();
    const fetchSpy = jest
      .spyOn(communityRepository, 'fetchForumThreads')
      .mockImplementation(async (options) => {
        if ((options?.offset ?? 0) === 0) {
          return {
            threads: pageOneThreads,
            fromCache: false,
            hasMore: true,
          };
        }
        return pageTwoDeferred.promise;
      });

    const { getLatest } = await renderFeedHarness();
    expect(getLatest().threads).toHaveLength(FORUM_PAGE_SIZE);
    expect(getLatest().hasMore).toBe(true);

    let pendingMore: Promise<void> = Promise.resolve();
    act(() => {
      pendingMore = getLatest().loadMore();
      void getLatest().loadMore();
    });

    await act(async () => {
      await flushAsync();
    });

    const offsetCalls = fetchSpy.mock.calls.filter(
      ([options]) => (options?.offset ?? 0) === FORUM_PAGE_SIZE,
    );
    expect(offsetCalls).toHaveLength(1);
    expect(getLatest().isFetchingMore).toBe(true);

    await act(async () => {
      pageTwoDeferred.resolve({
        threads: pageTwoThreads,
        fromCache: false,
        hasMore: false,
      });
      await pendingMore;
      await flushAsync();
    });

    const ids = getLatest().threads.map((t) => t.id);
    expect(ids).toHaveLength(24);
    expect(new Set(ids).size).toBe(24);
    expect(ids).toContain('p-24');
    expect(getLatest().hasMore).toBe(false);
    expect(getLatest().isFetchingMore).toBe(false);

    await act(async () => {
      await getLatest().loadMore();
      await flushAsync();
    });
    const totalOffsetCalls = fetchSpy.mock.calls.filter(
      ([options]) => (options?.offset ?? 0) === FORUM_PAGE_SIZE,
    );
    expect(totalOffsetCalls).toHaveLength(1);
  });
});

describe('Foro — búsqueda con debounce y voto optimista', () => {
  test('retrasa el filtrado de búsqueda 200–250 ms y limpia el temporizador al desmontar', async () => {
    jest.useFakeTimers();
    const threads = [
      makeThread({
        id: 't-saludo',
        titulo: 'Saludo inicial',
        cuerpo: 'Cómo decir buenos días.',
        etiqueta: 'CONSEJOS',
      }),
      makeThread({
        id: 't-numero',
        titulo: 'Número cinco',
        cuerpo: 'Configuración de mano para cinco.',
        etiqueta: 'DUDAS_SENAS',
        created_at: '2026-12-17T09:00:00.000Z',
      }),
    ];

    jest
      .spyOn(communityRepository, 'loadCachedForumThreads')
      .mockResolvedValue(threads);
    jest
      .spyOn(communityRepository, 'fetchUserInteractions')
      .mockResolvedValue({ userVotes: {}, reportedTargets: {} });
    jest
      .spyOn(communityRepository, 'fetchForumThreads')
      .mockResolvedValue({
        threads,
        fromCache: true,
        hasMore: false,
      });

    const { renderer, getLatest } = await renderFeedHarness();
    expect(getLatest().threads).toHaveLength(2);

    act(() => {
      getLatest().setSearchQuery('numero');
    });
    expect(getLatest().searchQuery).toBe('numero');
    expect(getLatest().debouncedSearchQuery).toBe('');
    expect(getLatest().threads).toHaveLength(2);

    act(() => {
      jest.advanceTimersByTime(FORUM_SEARCH_DEBOUNCE_MS);
    });
    expect(getLatest().debouncedSearchQuery).toBe('numero');
    expect(getLatest().threads.map((t) => t.id)).toEqual(['t-numero']);

    act(() => {
      getLatest().setSearchQuery('saludo');
    });
    await act(async () => {
      renderer.unmount();
    });
    // Quitar el renderer de la lista para no desmontarlo dos veces
    const index = mountedRenderers.indexOf(renderer);
    if (index >= 0) mountedRenderers.splice(index, 1);
    act(() => {
      jest.advanceTimersByTime(FORUM_SEARCH_DEBOUNCE_MS * 2);
    });
  });

  test('actualiza voto de forma optimista y revierte con aviso si falla la red', async () => {
    useSessionStore.setState({
      session: {
        mode: 'auth',
        userId: 'user-1',
        alias: 'Camila',
        email: 'camila@ejemplo.com',
      },
    });
    const thread = makeThread({ id: 'hilo-1', votos_count: 2 });
    jest
      .spyOn(communityRepository, 'loadCachedForumThreads')
      .mockResolvedValue([thread]);
    jest
      .spyOn(communityRepository, 'fetchUserInteractions')
      .mockResolvedValue({ userVotes: {}, reportedTargets: {} });
    jest
      .spyOn(communityRepository, 'fetchForumThreads')
      .mockResolvedValue({
        threads: [thread],
        fromCache: true,
        hasMore: false,
      });

    const voteDeferred = createDeferred<{
      nextVote: 'UP' | 'DOWN' | null;
      nextCount: number;
    }>();
    const castSpy = jest
      .spyOn(communityRepository, 'castVote')
      .mockReturnValue(voteDeferred.promise);

    const { getLatest } = await renderFeedHarness();
    expect(getLatest().threads[0]?.votos_count).toBe(2);

    let votePromise: Promise<void> = Promise.resolve();
    act(() => {
      votePromise = getLatest().toggleVote('hilo-1', 'UP');
    });

    expect(getLatest().userVotes['hilo-1']).toBe('UP');
    expect(getLatest().threads[0]?.votos_count).toBe(3);
    expect(castSpy).toHaveBeenCalledWith('user-1', { hiloId: 'hilo-1' }, 'UP');

    await act(async () => {
      voteDeferred.reject(new Error('Sin conexión'));
      await votePromise;
      await flushAsync();
    });

    expect(getLatest().userVotes['hilo-1']).toBeUndefined();
    expect(getLatest().threads[0]?.votos_count).toBe(2);
    expect(getLatest().bannerNotice?.tone).toBe('error');
    expect(getLatest().bannerNotice?.message).toContain('restauró');
  });
});
