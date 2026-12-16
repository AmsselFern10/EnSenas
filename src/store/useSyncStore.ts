import NetInfo, { type NetInfoSubscription } from '@react-native-community/netinfo';
import { create } from 'zustand';
import { syncCatalogWithTombstones } from '@/data/sync/catalogSync';
import {
  defaultSyncWorker,
  getOfflineSyncQueue,
} from '@/data/sync/syncWorker';
import { useDictionaryStore } from './useDictionaryStore';

interface SyncState {
  isOnline: boolean;
  pendingQueueCount: number;
  isSyncing: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
  refreshPendingCount: () => Promise<void>;
  syncNow: (isAuth: boolean) => Promise<void>;
  startNetworkListener: (getIsAuth: () => boolean) => () => void;
}

let activeUnsubscribe: NetInfoSubscription | null = null;

export const useSyncStore = create<SyncState>((set, get) => ({
  isOnline: false,
  pendingQueueCount: 0,
  isSyncing: false,
  lastSyncAt: null,
  lastError: null,

  refreshPendingCount: async () => {
    const queue = await getOfflineSyncQueue();
    set({ pendingQueueCount: queue.length });
  },

  syncNow: async (isAuth) => {
    if (get().isSyncing || !get().isOnline) return;
    set({ isSyncing: true, lastError: null });

    try {
      const catResult = await syncCatalogWithTombstones().catch(() => null);
      if (catResult?.updated) {
        await useDictionaryStore.getState().hydrateCatalog();
      }

      if (isAuth) {
        const res = await defaultSyncWorker.drain();
        set({ pendingQueueCount: res.remainingCount });
      } else {
        await get().refreshPendingCount();
      }

      set({
        isSyncing: false,
        lastSyncAt: new Date().toISOString(),
      });
    } catch (err) {
      set({
        isSyncing: false,
        lastError: err instanceof Error ? err.message : 'Error de sincronización.',
      });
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
