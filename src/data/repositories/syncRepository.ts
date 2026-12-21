import {
  type CatalogDeltaResult,
  syncCatalogWithTombstones,
} from '@/data/sync/catalogSync';
import {
  adoptOfflineQueueOwner,
  defaultSyncWorker,
  type DrainQueueResult,
  getOfflineSyncQueue,
} from '@/data/sync/syncWorker';
import { getActiveSessionOwnerId } from '@/data/local/sessionContext';

export const syncRepository = {
  async getPendingQueueCount(ownerId?: string | null): Promise<number> {
    const queue = await getOfflineSyncQueue();
    const resolvedOwner =
      ownerId === undefined ? await getActiveSessionOwnerId() : ownerId;
    const cleanOwner =
      typeof resolvedOwner === 'string' && resolvedOwner.trim().length > 0
        ? resolvedOwner.trim()
        : null;
    if (!cleanOwner) return queue.length;
    return queue.filter((item) => {
      const eventOwner =
        typeof item.owner_id === 'string' && item.owner_id.trim().length > 0
          ? item.owner_id.trim()
          : null;
      return eventOwner === cleanOwner || eventOwner === null;
    }).length;
  },

  async syncCatalog(): Promise<CatalogDeltaResult | null> {
    return syncCatalogWithTombstones().catch(() => null);
  },

  async drainPracticeQueue(ownerId?: string | null): Promise<DrainQueueResult> {
    const resolvedOwner =
      ownerId === undefined ? await getActiveSessionOwnerId() : ownerId;
    return defaultSyncWorker.drain(resolvedOwner);
  },

  async adoptPracticeQueueOwner(
    fromOwnerId: string | null | undefined,
    toOwnerId: string,
  ): Promise<number> {
    return adoptOfflineQueueOwner(fromOwnerId, toOwnerId);
  },

  cancelPendingWork(): void {
    defaultSyncWorker.cancelPending();
  },
};
