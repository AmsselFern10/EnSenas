import NetInfo, { type NetInfoSubscription } from '@react-native-community/netinfo';
import { create } from 'zustand';
import {
  getActiveSessionOwnerId,
  getSessionEpoch,
  notifySessionNeedsReauth,
} from '@/data/local/sessionContext';
import { authRepository } from '@/data/repositories/authRepository';
import { dictionaryRepository } from '@/data/repositories/dictionaryRepository';
import { profileRepository } from '@/data/repositories/profileRepository';
import { syncRepository } from '@/data/repositories/syncRepository';
import { refreshPracticeSummaryFromSync } from './sessionBridge';
import { useDictionaryStore } from './useDictionaryStore';

export const CATALOG_SYNC_TTL_MS = 15 * 60 * 1000;

export interface SyncNowOptions {
  forceCatalog?: boolean;
}

interface SyncState {
  isOnline: boolean;
  pendingQueueCount: number;
  isSyncing: boolean;
  lastSyncAt: string | null;
  lastCatalogSyncAt: number | null;
  lastError: string | null;
  refreshPendingCount: () => Promise<void>;
  syncNow: (isAuth: boolean, options?: SyncNowOptions) => Promise<void>;
  cancelAndReset: () => void;
  startNetworkListener: (getIsAuth: () => boolean) => () => void;
}

let activeUnsubscribe: NetInfoSubscription | null = null;
let activeSyncOwner: string | null = null;

export const useSyncStore = create<SyncState>((set, get) => ({
  isOnline: false,
  pendingQueueCount: 0,
  isSyncing: false,
  lastSyncAt: null,
  lastCatalogSyncAt: null,
  lastError: null,

  refreshPendingCount: async () => {
    const epoch = getSessionEpoch();
    const ownerId = await getActiveSessionOwnerId();
    const count = await syncRepository.getPendingQueueCount(ownerId);
    if (epoch !== getSessionEpoch()) return;
    set({ pendingQueueCount: count });
  },

  cancelAndReset: () => {
    activeSyncOwner = null;
    syncRepository.cancelPendingWork();
    set({
      isSyncing: false,
      pendingQueueCount: 0,
      lastSyncAt: null,
      lastError: null,
    });
  },

  syncNow: async (isAuth, options) => {
    if (!get().isOnline) return;
    const ownerId = await getActiveSessionOwnerId();
    if (get().isSyncing) {
      if (activeSyncOwner && activeSyncOwner !== ownerId) {
        // La sesión cambió mientras una sincronización anterior seguía activa.
        syncRepository.cancelPendingWork();
        set({ isSyncing: false });
      } else {
        return;
      }
    }

    const startEpoch = getSessionEpoch();
    const isStale = () =>
      getSessionEpoch() !== startEpoch || activeSyncOwner !== ownerId;

    activeSyncOwner = ownerId;
    set({ isSyncing: true, lastError: null });

    try {
      const nowMs = Date.now();
      const lastCatMs = get().lastCatalogSyncAt;
      const shouldSyncCatalog =
        Boolean(options?.forceCatalog) ||
        lastCatMs === null ||
        nowMs - lastCatMs >= CATALOG_SYNC_TTL_MS;

      if (shouldSyncCatalog) {
        const catResult = await syncRepository.syncCatalog();
        if (isStale()) return;
        if (catResult !== null) {
          set({ lastCatalogSyncAt: nowMs });
          if (catResult.updated) {
            await useDictionaryStore.getState().hydrateCatalog();
            if (isStale()) return;
          }
        }
      }

      if (isAuth) {
        const res = await syncRepository.drainPracticeQueue(ownerId);
        if (isStale()) return;
        if (res.authExpired || res.stoppedByNetworkOrAuth) {
          set({
            pendingQueueCount: res.remainingCount,
            isSyncing: false,
            lastError: res.authExpired
              ? 'Tu sesión expiró. Vuelve a iniciar sesión para continuar la sincronización.'
              : 'La sincronización se detuvo por un problema de conexión. Se reintentará al recuperar la red.',
          });
          return;
        }
        set({ pendingQueueCount: res.remainingCount });
        if (res.syncedCount > 0) {
          void refreshPracticeSummaryFromSync(true).catch(() => {});
        }
        await profileRepository.syncPendingPreferences().catch(() => false);
        if (isStale()) return;
        const syncedFavorites = await dictionaryRepository
          .syncFavoritesIfAuthenticated()
          .catch(() => null);
        if (isStale()) return;
        if (syncedFavorites) {
          useDictionaryStore.setState({ favorites: syncedFavorites });
        }
        // Si la cola estaba vacía, verificar en segundo plano que el JWT siga vigente
        // (evita expiración silenciosa tras arranque en modo avión).
        if (res.syncedCount === 0 && res.remainingCount === 0) {
          const refreshed = await authRepository
            .refreshAuthStatusOfflineSafe()
            .catch(() => null);
          if (isStale()) return;
          if (refreshed?.needsReauth) {
            notifySessionNeedsReauth();
          }
        }
      } else {
        await get().refreshPendingCount();
      }

      if (isStale()) return;
      set({
        isSyncing: false,
        lastSyncAt: new Date(nowMs).toISOString(),
      });
    } catch (err) {
      if (isStale()) return;
      set({
        isSyncing: false,
        lastError: err instanceof Error ? err.message : 'Error de sincronización.',
      });
    } finally {
      if (activeSyncOwner === ownerId) {
        activeSyncOwner = null;
      }
    }
  },

  startNetworkListener: (getIsAuth) => {
    if (activeUnsubscribe) {
      activeUnsubscribe();
      activeUnsubscribe = null;
    }

    activeUnsubscribe = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      const wasOnline = get().isOnline;
      set({ isOnline: online });

      if (online && !wasOnline) {
        void get().syncNow(getIsAuth());
      }
    });

    void NetInfo.fetch()
      .then((state) => {
        const online = Boolean(state.isConnected && state.isInternetReachable !== false);
        const wasOnline = get().isOnline;
        set({ isOnline: online });
        if (online && !wasOnline) {
          void get().syncNow(getIsAuth());
        }
      })
      .catch(() => {});

    return () => {
      activeUnsubscribe?.();
      activeUnsubscribe = null;
    };
  },
}));
