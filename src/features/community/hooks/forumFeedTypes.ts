import type { ForumThreadView } from '@/data/repositories/communityRepository';
import type { EtiquetaForo, MotivoReporte, TipoVoto } from '@/data/supabase/types';
import type {
  ForumDateRangeFilter,
  ForumSortOrder,
  ForumTagFilter,
} from '../utils/forumRules';

export interface ForumBannerNotice {
  tone: 'success' | 'info' | 'warning' | 'error';
  message: string;
}

export interface ForumActionResult {
  ok: boolean;
  error?: string;
}

export interface ForumCreateThreadResult extends ForumActionResult {
  thread?: ForumThreadView;
}

export interface ForumFeedController {
  threads: ForumThreadView[];
  allVisibleCount: number;
  loading: boolean;
  refreshing: boolean;
  isFetchingMore: boolean;
  loadMoreError: string | null;
  hasMore: boolean;
  fromCache: boolean;
  isOnline: boolean;
  isAuthenticated: boolean;
  currentUserId: string | null;
  currentAlias: string;
  tagFilter: ForumTagFilter;
  sortOrder: ForumSortOrder;
  dateFilter: ForumDateRangeFilter;
  onlyPositiveVotes: boolean;
  searchQuery: string;
  debouncedSearchQuery: string;
  userVotes: Record<string, TipoVoto>;
  reportedThreads: Record<string, boolean>;
  bannerNotice: ForumBannerNotice | null;
  setTagFilter: (tag: ForumTagFilter) => void;
  setSortOrder: (sort: ForumSortOrder) => void;
  setDateFilter: (range: ForumDateRangeFilter) => void;
  setOnlyPositiveVotes: (value: boolean) => void;
  setSearchQuery: (query: string) => void;
  clearFilters: () => void;
  clearBannerNotice: () => void;
  refresh: (isPullRefresh?: boolean) => Promise<void>;
  loadMore: () => Promise<void>;
  retryLoadMore: () => Promise<void>;
  resolveFullThreadForEdit: (hiloId: string) => Promise<ForumThreadView | null>;
  createThread: (input: {
    titulo: string;
    cuerpo: string;
    etiqueta: EtiquetaForo;
  }) => Promise<ForumCreateThreadResult>;
  editThread: (
    hiloId: string,
    input: { titulo: string; cuerpo: string; etiqueta: EtiquetaForo },
  ) => Promise<ForumActionResult>;
  deleteThread: (hiloId: string) => Promise<ForumActionResult>;
  toggleVote: (hiloId: string, tipoVoto: TipoVoto) => Promise<void>;
  reportThread: (
    hiloId: string,
    motivo: MotivoReporte,
    detalle?: string | null,
  ) => Promise<ForumActionResult>;
}

export interface ForumInteractionsSnapshot {
  userVotes: Record<string, TipoVoto>;
  reportedTargets: Record<string, boolean>;
}

export function mapInteractionsToState(interactions: ForumInteractionsSnapshot): {
  nextVotes: Record<string, TipoVoto>;
  nextReports: Record<string, boolean>;
} {
  const nextVotes: Record<string, TipoVoto> = {};
  for (const [key, vote] of Object.entries(interactions.userVotes)) {
    if (key.startsWith('thread:')) {
      nextVotes[key.slice('thread:'.length)] = vote;
    }
  }
  const nextReports: Record<string, boolean> = {};
  for (const [key, reported] of Object.entries(interactions.reportedTargets)) {
    if (reported && key.startsWith('thread:')) {
      nextReports[key.slice('thread:'.length)] = true;
    }
  }
  return { nextVotes, nextReports };
}

export function mergeUniqueThreads(
  base: readonly ForumThreadView[],
  incoming: readonly ForumThreadView[],
): ForumThreadView[] {
  if (incoming.length === 0) return base.slice();
  if (base.length === 0) return incoming.slice();
  const existingIds = new Set(base.map((item) => item.id));
  const fresh = incoming.filter((item) => !existingIds.has(item.id));
  return fresh.length > 0 ? [...base, ...fresh] : base.slice();
}

let forumFeedDirtyAt = 0;

/**
 * Marca el feed del foro como desactualizado tras una mutación en el detalle,
 * para omitir el TTL de foco al volver a la lista.
 */
export function markForumFeedDirty(): void {
  forumFeedDirtyAt = Date.now();
}

export function getForumFeedDirtyAt(): number {
  return forumFeedDirtyAt;
}

export type ForumThreadPatchEvent =
  | { kind: 'upsert'; thread: ForumThreadView }
  | { kind: 'delete'; hiloId: string }
  | { kind: 'vote'; hiloId: string; nextVote: TipoVoto | null; nextCount: number }
  | { kind: 'comment_delta'; hiloId: string; delta: number }
  | { kind: 'comment_count'; hiloId: string; count: number }
  | { kind: 'report'; hiloId: string; becameHidden: boolean };

type ForumPatchListener = (event: ForumThreadPatchEvent) => void;
const forumPatchListeners = new Set<ForumPatchListener>();

export function publishForumThreadPatch(event: ForumThreadPatchEvent): void {
  for (const listener of forumPatchListeners) {
    listener(event);
  }
}

export function subscribeForumThreadPatches(
  listener: ForumPatchListener,
): () => void {
  forumPatchListeners.add(listener);
  return () => {
    forumPatchListeners.delete(listener);
  };
}
