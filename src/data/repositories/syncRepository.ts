import {
  type CatalogDeltaResult,
  syncCatalogWithTombstones,
} from '@/data/sync/catalogSync';
import {
  defaultSyncWorker,
  type DrainQueueResult,
  getOfflineSyncQueue,
} from '@/data/sync/syncWorker';

export const syncRepository = {
  async getPendingQueueCount(): Promise<number> {
    const queue = await getOfflineSyncQueue();
    return queue.length;
  },

  async syncCatalog(): Promise<CatalogDeltaResult | null> {
    return syncCatalogWithTombstones().catch(() => null);
  },

  async drainPracticeQueue(): Promise<DrainQueueResult> {
    return defaultSyncWorker.drain();
  },
};
