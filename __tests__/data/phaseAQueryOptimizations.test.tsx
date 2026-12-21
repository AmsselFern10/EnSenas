import React from 'react';
import { act } from 'react';
import { View } from 'react-native';
import { createRoot } from 'test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  communityRepository,
  DIRECTORY_SELECT,
  FORUM_COMMENT_BASE_SELECT,
  FORUM_COMMENT_SELECT,
  FORUM_THREAD_INSERT_SELECT,
  FORUM_THREAD_SELECT,
} from '@/data/repositories/communityRepository';
import { syncRepository } from '@/data/repositories/syncRepository';
import {
  QueryTimeoutError,
  withQueryTimeout,
} from '@/data/supabase/queryTimeout';
import { CATALOG_SELECTS } from '@/data/sync/catalogSync';
import {
  type ForumThreadDetailController,
  useForumThreadDetail,
} from '@/features/community/hooks/useForumThreadDetail';
import { useSessionStore } from '@/store/useSessionStore';
import { CATALOG_SYNC_TTL_MS, useSyncStore } from '@/store/useSyncStore';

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

async function flushAsync(times = 10): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await Promise.resolve();
  }
}

describe('Fase A — Optimizaciones de consultas, TTL y prevención de bucles', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.restoreAllMocks();
    useSyncStore.setState({
      isOnline: true,
      isSyncing: false,
      lastCatalogSyncAt: null,
      lastSyncAt: null,
      pendingQueueCount: 0,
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
  });

  test('ninguna constante de SELECT usa comodín *', () => {
    for (const [table, selectList] of Object.entries(CATALOG_SELECTS)) {
      expect(selectList).not.toContain('*');
      expect(selectList.trim().length).toBeGreaterThan(0);
      expect(table.length).toBeGreaterThan(0);
    }

    for (const selectList of [
      FORUM_THREAD_SELECT,
      FORUM_THREAD_INSERT_SELECT,
      FORUM_COMMENT_BASE_SELECT,
      FORUM_COMMENT_SELECT,
      DIRECTORY_SELECT,
    ]) {
      expect(selectList).not.toContain('*');
    }
    expect(FORUM_COMMENT_SELECT).toContain('autor:perfiles(alias)');
  });

  test('withQueryTimeout resuelve a tiempo y rechaza con QueryTimeoutError al vencer', async () => {
    jest.useFakeTimers();
    try {
      await expect(
        withQueryTimeout(Promise.resolve('ok'), 500),
      ).resolves.toBe('ok');

      const never = new Promise<string>(() => {});
      const pending = withQueryTimeout(never, 500, 'Timeout de prueba');
      jest.advanceTimersByTime(500);
      await expect(pending).rejects.toBeInstanceOf(QueryTimeoutError);
      await expect(pending).rejects.toThrow('Timeout de prueba');
    } finally {
      jest.useRealTimers();
    }
  });

  test('useSyncStore aplica TTL al catálogo pero siempre drena la cola de práctica', async () => {
    const syncCatalogSpy = jest
      .spyOn(syncRepository, 'syncCatalog')
      .mockResolvedValue({
        updated: false,
        appliedCount: 0,
        removedMediaCount: 0,
        ultimaSync: '2026-12-18T00:00:00Z',
      });
    const drainSpy = jest
      .spyOn(syncRepository, 'drainPracticeQueue')
      .mockResolvedValue({
        syncedCount: 1,
        quarantinedCount: 0,
        remainingCount: 0,
        stoppedByNetworkOrAuth: false,
      });

    await useSyncStore.getState().syncNow(true);
    expect(syncCatalogSpy).toHaveBeenCalledTimes(1);
    expect(drainSpy).toHaveBeenCalledTimes(1);

    // Segunda sincronización inmediata: omite catálogo por TTL, pero drena cola
    await useSyncStore.getState().syncNow(true);
    expect(syncCatalogSpy).toHaveBeenCalledTimes(1);
    expect(drainSpy).toHaveBeenCalledTimes(2);

    // Forzar catálogo explícitamente sí lo vuelve a consultar
    await useSyncStore.getState().syncNow(true, { forceCatalog: true });
    expect(syncCatalogSpy).toHaveBeenCalledTimes(2);
    expect(drainSpy).toHaveBeenCalledTimes(3);

    // Expirar TTL manualmente
    useSyncStore.setState({
      lastCatalogSyncAt: Date.now() - CATALOG_SYNC_TTL_MS - 1000,
    });
    await useSyncStore.getState().syncNow(true);
    expect(syncCatalogSpy).toHaveBeenCalledTimes(3);
  });

  test('useForumThreadDetail consulta una sola vez al cargar un hilo (sin bucle por dependencia thread)', async () => {
    const detailSpy = jest
      .spyOn(communityRepository, 'fetchThreadDetail')
      .mockResolvedValue({
        thread: {
          id: 'hilo-loop-test',
          usuario_id: 'user-1',
          titulo: 'Prueba sin bucle infinito',
          cuerpo: 'Verificando que thread no dispare recargas continuas.',
          etiqueta: 'COMUNIDAD',
          votos_count: 1,
          respuestas_count: 0,
          estado: 'ACTIVO',
          created_at: '2026-12-18T10:00:00.000Z',
          updated_at: '2026-12-18T10:00:00.000Z',
          autor_alias: 'Sofía',
        },
        comments: [],
        userVotes: {},
        reportedTargets: {},
        fromCache: false,
      });

    const renderer = createRoot();
    let latest: ForumThreadDetailController | null = null;

    function Probe() {
      latest = useForumThreadDetail('hilo-loop-test');
      return <View />;
    }

    try {
      await act(async () => {
        renderer.render(<Probe />);
        await flushAsync(20);
      });

      expect(latest).not.toBeNull();
      expect(detailSpy).toHaveBeenCalledTimes(1);
      expect(latest!.thread?.id).toBe('hilo-loop-test');
    } finally {
      await act(async () => {
        renderer.unmount();
      });
    }
  });
});
