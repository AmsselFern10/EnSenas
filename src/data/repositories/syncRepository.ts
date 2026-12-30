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
import { readJsonStorage, STORAGE_KEYS } from '@/data/local/asyncStorageKeys';

function resolveDirtyOwnerMatches(ownerId: string, dirtyOwner: string | null): boolean {
  if (!dirtyOwner) return true;
  if (dirtyOwner === 'guest') return true;
  if (ownerId.startsWith('auth:')) {
    return dirtyOwner === ownerId.slice('auth:'.length);
  }
  return false;
}

export const syncRepository = {
  async getPendingQueueCount(ownerId?: string | null): Promise<number> {
    const [queue, rawFavoriteOps, preferencesDirty, dirtyOwnerRaw] =
      await Promise.all([
        getOfflineSyncQueue(),
        readJsonStorage<unknown>(STORAGE_KEYS.FAVORITES_PENDING_OPS, []),
        readJsonStorage<unknown>(STORAGE_KEYS.APP_PREFERENCES_DIRTY, false),
        readJsonStorage<unknown>(STORAGE_KEYS.APP_PREFERENCES_DIRTY_USER, null),
      ]);
    const resolvedOwner =
      ownerId === undefined ? await getActiveSessionOwnerId() : ownerId;
    const cleanOwner =
      typeof resolvedOwner === 'string' && resolvedOwner.trim().length > 0
        ? resolvedOwner.trim()
        : null;

    const pendingPracticeCount = cleanOwner
      ? queue.filter((item) => {
          const eventOwner =
            typeof item.owner_id === 'string' && item.owner_id.trim().length > 0
              ? item.owner_id.trim()
              : null;
          return eventOwner === cleanOwner || eventOwner === null;
        }).length
      : queue.length;

    const favoriteOps = Array.isArray(rawFavoriteOps) ? rawFavoriteOps : [];
    const pendingFavoriteCount = favoriteOps.filter((rawOp) => {
      if (!rawOp || typeof rawOp !== 'object' || Array.isArray(rawOp)) return false;
      const opOwner = (rawOp as { ownerId?: unknown }).ownerId;
      const cleanOpOwner =
        typeof opOwner === 'string' && opOwner.trim().length > 0
          ? opOwner.trim()
          : null;
      if (!cleanOwner) return true;
      return cleanOpOwner === cleanOwner || cleanOpOwner === null;
    }).length;

    const cleanDirtyOwner =
      typeof dirtyOwnerRaw === 'string' && dirtyOwnerRaw.trim().length > 0
        ? dirtyOwnerRaw.trim()
        : null;
    const pendingPreferencesCount =
      preferencesDirty === true &&
      (cleanOwner === null || resolveDirtyOwnerMatches(cleanOwner, cleanDirtyOwner))
        ? 1
        : 0;

    return pendingPracticeCount + pendingFavoriteCount + pendingPreferencesCount;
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
