import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  communityRepository,
  FORUM_PAGE_SIZE,
  type ForumThreadCursor,
  type ForumThreadView,
} from '@/data/repositories/communityRepository';
import type { EtiquetaForo, MotivoReporte, TipoVoto } from '@/data/supabase/types';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';
import {
  applyVoteTransition,
  buildForumSearchIndex,
  canDeleteForumContent,
  canEditForumContent,
  canReportForumContent,
  createDebouncedScheduler,
  type DebouncedScheduler,
  filterForumThreads,
  FORUM_DEFAULT_AUTHOR_ALIAS,
  FORUM_SEARCH_DEBOUNCE_MS,
  FORUM_SEARCH_QUERY_MAX_LENGTH,
  type ForumDateRangeFilter,
  type ForumSortOrder,
  type ForumTagFilter,
  resolveManaguaDateRangeBounds,
  sanitizeSearchQueryInput,
  validateReportDetail,
  validateThreadDraft,
} from '../utils/forumRules';

import {
  type ForumActionResult,
  type ForumBannerNotice,
  type ForumCreateThreadResult,
  type ForumFeedController,
  type ForumInteractionsSnapshot,
  getForumFeedDirtyAt,
  mapInteractionsToState,
  mergeUniqueThreads,
  subscribeForumThreadPatches,
} from './forumFeedTypes';

export type {
  ForumActionResult,
  ForumBannerNotice,
  ForumCreateThreadResult,
  ForumFeedController,
};

const FORUM_FOCUS_TTL_MS = 30_000;

export function useForumFeed(enabled: boolean = true): ForumFeedController {
  const session = useSessionStore((s) => s.session);
  const isOnline = useSyncStore((s) => s.isOnline);

  const isAuthenticated = session?.mode === 'auth' && Boolean(session.userId);
  const currentUserId = isAuthenticated ? session.userId : null;
  const currentAlias = session?.alias?.trim() || FORUM_DEFAULT_AUTHOR_ALIAS;

  const [rawThreads, setRawThreads] = useState<ForumThreadView[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [isFetchingMore, setIsFetchingMore] = useState<boolean>(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [fromCache, setFromCache] = useState<boolean>(false);
  const [tagFilter, setTagFilter] = useState<ForumTagFilter>('ALL');
  const [sortOrder, setSortOrder] = useState<ForumSortOrder>('RECIENTES');
  const [dateFilter, setDateFilter] = useState<ForumDateRangeFilter>('ALL');
  const [onlyPositiveVotes, setOnlyPositiveVotes] = useState<boolean>(false);
  const [searchQuery, setSearchQueryState] = useState<string>('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState<string>('');
  const [userVotes, setUserVotes] = useState<Record<string, TipoVoto>>({});
  const [reportedThreads, setReportedThreads] = useState<Record<string, boolean>>({});
  const [bannerNotice, setBannerNotice] = useState<ForumBannerNotice | null>(null);

  const mountedRef = useRef(true);
  const rawThreadsRef = useRef<ForumThreadView[]>(rawThreads);
  rawThreadsRef.current = rawThreads;
  const userVotesRef = useRef<Record<string, TipoVoto>>(userVotes);
  userVotesRef.current = userVotes;
  const reportedThreadsRef = useRef<Record<string, boolean>>(reportedThreads);
  reportedThreadsRef.current = reportedThreads;
  const fromCacheRef = useRef<boolean>(fromCache);
  fromCacheRef.current = fromCache;
  const hasCachedContentRef = useRef<boolean>(false);

  const requestSeqRef = useRef(0);
  const moreRequestSeqRef = useRef(0);
  const refreshInFlightRef = useRef(false);
  const isFetchingMoreRef = useRef(false);
  const hasMoreRef = useRef(false);
  const nextOffsetRef = useRef(0);
  const nextCursorRef = useRef<ForumThreadCursor | null>(null);
  const lastFetchedMsRef = useRef<number>(0);
  const lastQuerySignatureRef = useRef<string>('');
  const writeLockRef = useRef(false);
  const voteLocksRef = useRef<Set<string>>(new Set());
  const searchSchedulerRef = useRef<DebouncedScheduler<string> | null>(null);

  if (searchSchedulerRef.current === null) {
    searchSchedulerRef.current = createDebouncedScheduler<string>(
      FORUM_SEARCH_DEBOUNCE_MS,
      (value) => {
        if (mountedRef.current) {
          setDebouncedSearchQuery(value);
        }
      },
    );
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      searchSchedulerRef.current?.cancel();
      voteLocksRef.current.clear();
    };
  }, []);

  // Sincronización instantánea desde Detalle sin recargar todo el foro
  useEffect(() => {
    return subscribeForumThreadPatches((event) => {
      if (!mountedRef.current) return;
      switch (event.kind) {
        case 'upsert':
          setRawThreads((prev) => {
            const exists = prev.some((item) => item.id === event.thread.id);
            return exists
              ? prev.map((item) =>
                  item.id === event.thread.id
                    ? { ...item, ...event.thread }
                    : item,
                )
              : [event.thread, ...prev];
          });
          break;
        case 'delete':
          setRawThreads((prev) =>
            prev.filter((item) => item.id !== event.hiloId),
          );
          setUserVotes((prev) => {
            if (!(event.hiloId in prev)) return prev;
            const next = { ...prev };
            delete next[event.hiloId];
            return next;
          });
          setReportedThreads((prev) => {
            if (!(event.hiloId in prev)) return prev;
            const next = { ...prev };
            delete next[event.hiloId];
            return next;
          });
          break;
        case 'vote':
          setUserVotes((prev) => {
            const next = { ...prev };
            if (event.nextVote) {
              next[event.hiloId] = event.nextVote;
            } else {
              delete next[event.hiloId];
            }
            return next;
          });
          setRawThreads((prev) =>
            prev.map((item) =>
              item.id === event.hiloId
                ? { ...item, votos_count: event.nextCount }
                : item,
            ),
          );
          break;
        case 'comment_delta':
          setRawThreads((prev) =>
            prev.map((item) =>
              item.id === event.hiloId
                ? {
                    ...item,
                    respuestas_count: Math.max(
                      0,
                      (item.respuestas_count ?? 0) + event.delta,
                    ),
                  }
                : item,
            ),
          );
          break;
        case 'comment_count':
          setRawThreads((prev) =>
            prev.map((item) =>
              item.id === event.hiloId
                ? { ...item, respuestas_count: Math.max(0, event.count) }
                : item,
            ),
          );
          break;
        case 'report':
          setReportedThreads((prev) => ({ ...prev, [event.hiloId]: true }));
          if (event.becameHidden) {
            setRawThreads((prev) =>
              prev.map((item) =>
                item.id === event.hiloId
                  ? { ...item, estado: 'OCULTO_PREVENTIVO' }
                  : item,
              ),
            );
          }
          break;
      }
    });
  }, []);

  const hasActiveServerQuery = useMemo(
    () =>
      tagFilter !== 'ALL' ||
      sortOrder !== 'RECIENTES' ||
      dateFilter !== 'ALL' ||
      onlyPositiveVotes ||
      sanitizeSearchQueryInput(debouncedSearchQuery).length >= 2,
    [dateFilter, debouncedSearchQuery, onlyPositiveVotes, sortOrder, tagFilter],
  );

  const querySignature = useMemo(
    () =>
      [
        tagFilter,
        sortOrder,
        dateFilter,
        onlyPositiveVotes ? '1' : '0',
        sanitizeSearchQueryInput(debouncedSearchQuery),
        currentUserId ?? 'guest',
      ].join('|'),
    [currentUserId, dateFilter, debouncedSearchQuery, onlyPositiveVotes, sortOrder, tagFilter],
  );

  const applyInteractions = useCallback(
    (interactions: ForumInteractionsSnapshot, merge: boolean = false) => {
      const { nextVotes, nextReports } = mapInteractionsToState(interactions);
      if (merge) {
        setUserVotes((prev) => ({ ...prev, ...nextVotes }));
        setReportedThreads((prev) => ({ ...prev, ...nextReports }));
      } else {
        setUserVotes(nextVotes);
        setReportedThreads(nextReports);
      }
    },
    [],
  );

  const buildQueryPayload = useCallback(() => {
    const cleanQuery = sanitizeSearchQueryInput(debouncedSearchQuery);
    const bounds = resolveManaguaDateRangeBounds(dateFilter);
    const categoryTag: EtiquetaForo | undefined =
      tagFilter === 'COMUNIDAD' ||
      tagFilter === 'DUDAS_SENAS' ||
      tagFilter === 'CONSEJOS' ||
      tagFilter === 'EXPERIENCIAS'
        ? tagFilter
        : undefined;

    return {
      query: cleanQuery.length >= 2 ? cleanQuery : undefined,
      tagFilter: categoryTag,
      onlyMyPosts: tagFilter === 'MY_POSTS',
      onlyLiked: tagFilter === 'LIKED',
      onlyPositiveVotes,
      dateFromIso: bounds.fromIso,
      dateToIso: bounds.toIso,
      sortOrder,
      viewerUserId: currentUserId,
    };
  }, [currentUserId, dateFilter, debouncedSearchQuery, onlyPositiveVotes, sortOrder, tagFilter]);

  /**
   * Hidrata primero desde `@forum_recent_cache` y `@forum_interactions_cache`
   * (100 % local, cero red) para pintar contenido sin spinner bloqueante.
   */
  const hydrateFromCache = useCallback(async () => {
    if (!mountedRef.current) return;
    try {
      const [cachedThreads, interactions] = await Promise.all([
        communityRepository.loadCachedForumThreads(),
        communityRepository.loadCachedUserInteractions(currentUserId),
      ]);
      if (!mountedRef.current) return;

      if (cachedThreads.length > 0) {
        hasCachedContentRef.current = true;
        setRawThreads((prev) => {
          if (prev.length === 0) return cachedThreads;
          const prevIds = new Set(prev.map((item) => item.id));
          const missing = cachedThreads.filter((item) => !prevIds.has(item.id));
          return missing.length > 0 ? [...prev, ...missing] : prev;
        });
        setLoading(false);
        if (!isOnline) {
          setFromCache(true);
        }
      }
      applyInteractions(interactions);
    } catch {
      // Si la caché falla, la actualización de red sigue su curso.
    }
  }, [applyInteractions, currentUserId, isOnline]);

  const loadFeed = useCallback(
    async (isPullRefresh: boolean = false, force: boolean = false) => {
      const now = Date.now();
      const dirtyAfterFetch = getForumFeedDirtyAt() > lastFetchedMsRef.current;
      if (
        !isPullRefresh &&
        !force &&
        !dirtyAfterFetch &&
        lastQuerySignatureRef.current === querySignature &&
        lastFetchedMsRef.current > 0 &&
        now - lastFetchedMsRef.current < FORUM_FOCUS_TTL_MS &&
        rawThreadsRef.current.length > 0
      ) {
        return;
      }

      if (refreshInFlightRef.current && !force) return;
      refreshInFlightRef.current = true;
      const requestId = ++requestSeqRef.current;
      ++moreRequestSeqRef.current;
      isFetchingMoreRef.current = false;
      setIsFetchingMore(false);

      if (isPullRefresh) {
        setRefreshing(true);
      } else if (
        rawThreadsRef.current.length === 0 &&
        !hasCachedContentRef.current
      ) {
        setLoading(true);
      }

      const payload = buildQueryPayload();

      try {
        const page = await communityRepository.fetchForumThreads({
          offset: 0,
          limit: FORUM_PAGE_SIZE,
          skipNetwork: !isOnline,
          ...payload,
        });

        if (!mountedRef.current || requestId !== requestSeqRef.current) return;

        let interactions: ForumInteractionsSnapshot;
        if (page.userVotes !== undefined && page.reportedTargets !== undefined) {
          interactions = {
            userVotes: page.userVotes,
            reportedTargets: page.reportedTargets,
          };
        } else {
          const visibleIds = page.threads.map((item) => item.id);
          interactions =
            currentUserId && !page.fromCache && isOnline && visibleIds.length > 0
              ? await communityRepository.fetchUserInteractions(currentUserId, {
                  threadIds: visibleIds,
                })
              : await communityRepository.loadCachedUserInteractions(currentUserId);
        }

        if (!mountedRef.current || requestId !== requestSeqRef.current) return;

        const replaceList = isPullRefresh || hasActiveServerQuery || !page.fromCache;
        if (replaceList) {
          setRawThreads(page.threads);
        } else {
          setRawThreads((prev) => {
            if (prev.length === 0) return page.threads;
            const pageById = new Map(page.threads.map((item) => [item.id, item]));
            const existingIds = new Set(prev.map((item) => item.id));
            const refreshedExisting = prev.map(
              (item) => pageById.get(item.id) ?? item,
            );
            const fresh = page.threads.filter((item) => !existingIds.has(item.id));
            return [...fresh, ...refreshedExisting];
          });
        }

        lastFetchedMsRef.current = Date.now();
        lastQuerySignatureRef.current = querySignature;
        nextOffsetRef.current = page.threads.length;
        nextCursorRef.current = page.nextCursor ?? null;
        const canLoadMore = !page.fromCache && (page.hasMore ?? page.threads.length >= FORUM_PAGE_SIZE);
        hasMoreRef.current = canLoadMore;
        setHasMore(canLoadMore);
        setFromCache(page.fromCache || !isOnline);
        applyInteractions(interactions, hasActiveServerQuery);
      } catch {
        if (!mountedRef.current || requestId !== requestSeqRef.current) return;
        setFromCache(true);
        setHasMore(false);
        hasMoreRef.current = false;
        setBannerNotice({
          tone: 'info',
          message: 'Mostrando las conversaciones guardadas en tu teléfono.',
        });
      } finally {
        if (requestId === requestSeqRef.current) {
          refreshInFlightRef.current = false;
        }
        if (mountedRef.current && requestId === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [
      applyInteractions,
      buildQueryPayload,
      currentUserId,
      hasActiveServerQuery,
      isOnline,
      querySignature,
    ],
  );

  const bootstrapFeed = useCallback(async () => {
    if (!enabled) return;
    await hydrateFromCache();
    await loadFeed(false, false);
  }, [enabled, hydrateFromCache, loadFeed]);

  useFocusEffect(
    useCallback(() => {
      void bootstrapFeed();
    }, [bootstrapFeed]),
  );

  const hasMountedQueryRef = useRef(false);
  useEffect(() => {
    if (!enabled) return;
    if (!hasMountedQueryRef.current) {
      hasMountedQueryRef.current = true;
      return;
    }
    void loadFeed(false, true);
  }, [enabled, isOnline, loadFeed, querySignature]);

  useEffect(() => {
    if (!enabled) return;
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void loadFeed(false, false);
      }
    });
    return () => subscription.remove();
  }, [enabled, loadFeed]);

  const loadMore = useCallback(async () => {
    if (!enabled) return;
    if (isFetchingMoreRef.current || !hasMoreRef.current) return;
    if (fromCacheRef.current || !isOnline) {
      setHasMore(false);
      hasMoreRef.current = false;
      return;
    }

    const requestId = ++moreRequestSeqRef.current;
    const offset = nextOffsetRef.current;
    const cursor = nextCursorRef.current;
    isFetchingMoreRef.current = true;
    setIsFetchingMore(true);
    setLoadMoreError(null);

    try {
      const page = await communityRepository.fetchForumThreads({
        offset,
        limit: FORUM_PAGE_SIZE,
        cursor,
        ...buildQueryPayload(),
      });
      if (!mountedRef.current || requestId !== moreRequestSeqRef.current) return;

      if (page.fromCache) {
        setFromCache(true);
        setLoadMoreError('No pudimos cargar más publicaciones sin conexión.');
        return;
      }

      if (page.userVotes && page.reportedTargets) {
        applyInteractions(
          {
            userVotes: page.userVotes,
            reportedTargets: page.reportedTargets,
          },
          true,
        );
      }

      nextOffsetRef.current = offset + page.threads.length;
      nextCursorRef.current = page.nextCursor ?? nextCursorRef.current;
      setRawThreads((prev) => mergeUniqueThreads(prev, page.threads));

      const stillHasMore =
        page.threads.length > 0 &&
        (page.hasMore ?? page.threads.length >= FORUM_PAGE_SIZE);
      hasMoreRef.current = stillHasMore;
      setHasMore(stillHasMore);
    } catch {
      if (mountedRef.current && requestId === moreRequestSeqRef.current) {
        setLoadMoreError('No pudimos cargar más publicaciones. Intenta de nuevo.');
      }
    } finally {
      if (requestId === moreRequestSeqRef.current) {
        isFetchingMoreRef.current = false;
        if (mountedRef.current) {
          setIsFetchingMore(false);
        }
      }
    }
  }, [applyInteractions, buildQueryPayload, enabled, isOnline]);

  const searchIndex = useMemo(
    () => buildForumSearchIndex(rawThreads),
    [rawThreads],
  );

  const allVisibleThreads = useMemo(
    () =>
      filterForumThreads({
        threads: rawThreads,
        tagFilter: 'ALL',
        query: '',
        viewerUserId: currentUserId,
      }),
    [currentUserId, rawThreads],
  );

  const filteredThreads = useMemo(
    () =>
      filterForumThreads({
        threads: rawThreads,
        tagFilter,
        query: debouncedSearchQuery,
        viewerUserId: currentUserId,
        userVotes,
        searchIndex,
        sortOrder,
        dateRange: dateFilter,
        onlyPositiveVotes,
      }),
    [
      currentUserId,
      dateFilter,
      debouncedSearchQuery,
      onlyPositiveVotes,
      rawThreads,
      searchIndex,
      sortOrder,
      tagFilter,
      userVotes,
    ],
  );

  const setSearchQuery = useCallback((query: string) => {
    const clean = query.slice(0, FORUM_SEARCH_QUERY_MAX_LENGTH);
    setSearchQueryState(clean);
    searchSchedulerRef.current?.schedule(clean);
  }, []);

  const clearFilters = useCallback(() => {
    searchSchedulerRef.current?.cancel();
    setTagFilter('ALL');
    setSortOrder('RECIENTES');
    setDateFilter('ALL');
    setOnlyPositiveVotes(false);
    setSearchQueryState('');
    setDebouncedSearchQuery('');
  }, []);

  const resolveFullThreadForEdit = useCallback(
    async (hiloId: string): Promise<ForumThreadView | null> => {
      const local = rawThreadsRef.current.find((t) => t.id === hiloId) ?? null;
      if (local && local.hasFullBody !== false && !local.extracto) {
        return local;
      }
      if (local && local.hasFullBody === true) {
        return local;
      }
      if (!isOnline) return local;
      try {
        const detail = await communityRepository.fetchThreadDetail(hiloId, currentUserId);
        if (detail.thread) {
          if (mountedRef.current) {
            setRawThreads((prev) =>
              prev.map((item) => (item.id === hiloId ? detail.thread! : item)),
            );
          }
          return detail.thread;
        }
      } catch {
        // Degrada al contenido disponible en memoria
      }
      return local;
    },
    [currentUserId, isOnline],
  );

  const clearBannerNotice = useCallback(() => {
    setBannerNotice(null);
  }, []);

  const createThread = useCallback(
    async (input: {
      titulo: string;
      cuerpo: string;
      etiqueta: EtiquetaForo;
    }): Promise<ForumCreateThreadResult> => {
      if (writeLockRef.current) {
        return { ok: false, error: 'Espera un momento mientras se guarda la acción anterior.' };
      }
      if (!isAuthenticated || !currentUserId) {
        const message = 'Inicia sesión con tu cuenta para publicar en el foro.';
        setBannerNotice({ tone: 'info', message });
        return { ok: false, error: message };
      }
      if (!isOnline) {
        const message = 'Necesitas conexión a internet para publicar en el foro.';
        setBannerNotice({ tone: 'warning', message });
        return { ok: false, error: message };
      }

      const validation = validateThreadDraft(input);
      if (!validation.valid) {
        const firstError =
          validation.errors.titulo ??
          validation.errors.cuerpo ??
          validation.errors.etiqueta ??
          'Revisa los campos antes de publicar.';
        return { ok: false, error: firstError };
      }

      writeLockRef.current = true;
      try {
        const created = await communityRepository.createThread(
          currentUserId,
          validation.sanitizedTitle,
          validation.sanitizedBody,
          input.etiqueta,
          currentAlias,
        );
        if (!mountedRef.current) return { ok: true, thread: created };
        setRawThreads((prev) => [
          created,
          ...prev.filter((item) => item.id !== created.id),
        ]);
        setBannerNotice({
          tone: 'success',
          message: 'Tu publicación ya está visible en el foro.',
        });
        return { ok: true, thread: created };
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'No pudimos guardar tu publicación. Inténtalo de nuevo.';
        return { ok: false, error: message };
      } finally {
        writeLockRef.current = false;
      }
    },
    [currentAlias, currentUserId, isAuthenticated, isOnline],
  );

  const editThread = useCallback(
    async (
      hiloId: string,
      input: { titulo: string; cuerpo: string; etiqueta: EtiquetaForo },
    ): Promise<ForumActionResult> => {
      if (writeLockRef.current) {
        return { ok: false, error: 'Espera un momento mientras se guarda la acción anterior.' };
      }
      if (!isOnline) {
        const message = 'Necesitas conexión a internet para editar tu publicación.';
        setBannerNotice({ tone: 'warning', message });
        return { ok: false, error: message };
      }
      const target = rawThreadsRef.current.find((t) => t.id === hiloId);
      if (!target) {
        return { ok: false, error: 'No encontramos esa publicación.' };
      }

      const eligibility = canEditForumContent({
        authorId: target.usuario_id,
        currentUserId,
        isAuthenticated,
        estado: target.estado,
        createdAt: target.created_at,
      });
      if (!eligibility.allowed) {
        return { ok: false, error: eligibility.message };
      }

      const validation = validateThreadDraft(input);
      if (!validation.valid) {
        const firstError =
          validation.errors.titulo ??
          validation.errors.cuerpo ??
          validation.errors.etiqueta ??
          'Revisa los campos antes de guardar.';
        return { ok: false, error: firstError };
      }

      writeLockRef.current = true;
      try {
        const updated = await communityRepository.editOwnThread(
          currentUserId!,
          hiloId,
          {
            titulo: validation.sanitizedTitle,
            cuerpo: validation.sanitizedBody,
            etiqueta: input.etiqueta,
          },
        );
        if (!mountedRef.current) return { ok: true };
        setRawThreads((prev) =>
          prev.map((item) => (item.id === hiloId ? updated : item)),
        );
        setBannerNotice({
          tone: 'success',
          message: 'Publicación actualizada.',
        });
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'No pudimos actualizar la publicación.';
        return { ok: false, error: message };
      } finally {
        writeLockRef.current = false;
      }
    },
    [currentUserId, isAuthenticated, isOnline],
  );

  const deleteThread = useCallback(
    async (hiloId: string): Promise<ForumActionResult> => {
      if (writeLockRef.current) {
        return { ok: false, error: 'Espera un momento mientras se guarda la acción anterior.' };
      }
      if (!isOnline) {
        const message = 'Necesitas conexión a internet para eliminar tu publicación.';
        setBannerNotice({ tone: 'warning', message });
        return { ok: false, error: message };
      }
      const target = rawThreadsRef.current.find((t) => t.id === hiloId);
      const eligibility = canDeleteForumContent({
        authorId: target?.usuario_id,
        currentUserId,
        isAuthenticated,
        estado: target?.estado,
      });
      if (!eligibility.allowed) {
        return { ok: false, error: eligibility.message };
      }

      writeLockRef.current = true;
      try {
        await communityRepository.deleteOwnThread(hiloId, currentUserId ?? undefined);
        if (!mountedRef.current) return { ok: true };
        setRawThreads((prev) => prev.filter((item) => item.id !== hiloId));
        setUserVotes((prev) => {
          if (!(hiloId in prev)) return prev;
          const next = { ...prev };
          delete next[hiloId];
          return next;
        });
        setReportedThreads((prev) => {
          if (!(hiloId in prev)) return prev;
          const next = { ...prev };
          delete next[hiloId];
          return next;
        });
        setBannerNotice({
          tone: 'info',
          message: 'Tu publicación fue eliminada del foro.',
        });
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'No pudimos eliminar la publicación en este momento.';
        return { ok: false, error: message };
      } finally {
        writeLockRef.current = false;
      }
    },
    [currentUserId, isAuthenticated, isOnline],
  );

  const toggleVote = useCallback(
    async (hiloId: string, tipoVoto: TipoVoto) => {
      if (!isAuthenticated || !currentUserId) return;
      if (!isOnline) {
        setBannerNotice({
          tone: 'info',
          message: 'Necesitas conexión a internet para votar.',
        });
        return;
      }
      if (voteLocksRef.current.has(hiloId)) return;

      const target = rawThreadsRef.current.find((t) => t.id === hiloId);
      if (!target || target.estado !== 'ACTIVO') return;

      const prevVote = userVotesRef.current[hiloId] ?? null;
      const prevCount = target.votos_count;
      const optimistic = applyVoteTransition(prevVote, tipoVoto, prevCount);

      voteLocksRef.current.add(hiloId);

      setUserVotes((prev) => {
        const next = { ...prev };
        if (optimistic.nextVote) {
          next[hiloId] = optimistic.nextVote;
        } else {
          delete next[hiloId];
        }
        return next;
      });
      setRawThreads((prev) =>
        prev.map((item) =>
          item.id === hiloId ? { ...item, votos_count: optimistic.nextCount } : item,
        ),
      );

      try {
        const confirmed = await communityRepository.castVote(
          currentUserId,
          { hiloId },
          tipoVoto,
        );
        if (!mountedRef.current) return;
        setUserVotes((prev) => {
          const next = { ...prev };
          if (confirmed.nextVote) {
            next[hiloId] = confirmed.nextVote;
          } else {
            delete next[hiloId];
          }
          return next;
        });
        setRawThreads((prev) =>
          prev.map((item) =>
            item.id === hiloId
              ? { ...item, votos_count: confirmed.nextCount }
              : item,
          ),
        );
      } catch (err) {
        if (!mountedRef.current) return;
        setUserVotes((prev) => {
          const reverted = { ...prev };
          if (prevVote) {
            reverted[hiloId] = prevVote;
          } else {
            delete reverted[hiloId];
          }
          return reverted;
        });
        setRawThreads((prev) =>
          prev.map((item) =>
            item.id === hiloId ? { ...item, votos_count: prevCount } : item,
          ),
        );
        const detail =
          err instanceof Error && err.message.trim().length > 0
            ? ` ${err.message.trim()}`
            : '';
        setBannerNotice({
          tone: 'error',
          message: `No pudimos guardar tu voto. Se restauró el estado anterior.${detail}`,
        });
      } finally {
        voteLocksRef.current.delete(hiloId);
      }
    },
    [currentUserId, isAuthenticated, isOnline],
  );

  const reportThread = useCallback(
    async (
      hiloId: string,
      motivo: MotivoReporte,
      detalle?: string | null,
    ): Promise<ForumActionResult> => {
      if (writeLockRef.current) {
        return { ok: false, error: 'Espera un momento mientras se guarda la acción anterior.' };
      }
      if (!isOnline) {
        const message = 'Necesitas conexión a internet para reportar contenido.';
        setBannerNotice({ tone: 'warning', message });
        return { ok: false, error: message };
      }
      const target = rawThreadsRef.current.find((t) => t.id === hiloId);
      if (!target) {
        return { ok: false, error: 'No encontramos esa publicación.' };
      }

      const existingReporterIds =
        reportedThreadsRef.current[hiloId] && currentUserId
          ? [currentUserId]
          : [];
      const eligibility = canReportForumContent({
        authorId: target.usuario_id,
        reporterUserId: currentUserId,
        isAuthenticated,
        estado: target.estado,
        existingReporterIds,
      });

      if (!eligibility.allowed) {
        return { ok: false, error: eligibility.message };
      }

      const detailValidation = validateReportDetail(motivo, detalle);
      if (!detailValidation.valid) {
        return {
          ok: false,
          error: detailValidation.error ?? 'Describe brevemente el motivo.',
        };
      }

      writeLockRef.current = true;
      try {
        const result = await communityRepository.reportContent(
          currentUserId!,
          { hiloId, autorId: target.usuario_id },
          motivo,
          detailValidation.sanitizedDetail,
        );
        if (!mountedRef.current) return { ok: true };
        setReportedThreads((prev) => ({ ...prev, [hiloId]: true }));
        if (result.becamePreventivelyHidden) {
          setRawThreads((prev) =>
            prev.map((item) =>
              item.id === hiloId
                ? { ...item, estado: 'OCULTO_PREVENTIVO' }
                : item,
            ),
          );
        }
        setBannerNotice({
          tone: 'info',
          message: result.message,
        });
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'No pudimos enviar tu reporte en este momento.';
        if (mountedRef.current && message.toLowerCase().includes('ya enviaste')) {
          setReportedThreads((prev) => ({ ...prev, [hiloId]: true }));
        }
        return { ok: false, error: message };
      } finally {
        writeLockRef.current = false;
      }
    },
    [currentUserId, isAuthenticated, isOnline],
  );

  const refresh = useCallback(
    (isPullRefresh?: boolean) => {
      setLoadMoreError(null);
      return loadFeed(Boolean(isPullRefresh), true);
    },
    [loadFeed],
  );

  const retryLoadMore = useCallback(() => {
    setLoadMoreError(null);
    return loadMore();
  }, [loadMore]);

  return {
    threads: filteredThreads,
    allVisibleCount: allVisibleThreads.length,
    loading,
    refreshing,
    isFetchingMore,
    loadMoreError,
    hasMore,
    fromCache,
    isOnline,
    isAuthenticated,
    currentUserId,
    currentAlias,
    tagFilter,
    sortOrder,
    dateFilter,
    onlyPositiveVotes,
    searchQuery,
    debouncedSearchQuery,
    userVotes,
    reportedThreads,
    bannerNotice,
    setTagFilter,
    setSortOrder,
    setDateFilter,
    setOnlyPositiveVotes,
    setSearchQuery,
    clearFilters,
    clearBannerNotice,
    refresh,
    loadMore,
    retryLoadMore,
    resolveFullThreadForEdit,
    createThread,
    editThread,
    deleteThread,
    toggleVote,
    reportThread,
  };
}

