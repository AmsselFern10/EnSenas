import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  communityRepository,
  FORUM_COMMENT_PAGE_SIZE,
  type ForumCommentCursor,
  type ForumCommentView,
  type ForumThreadView,
} from '@/data/repositories/communityRepository';
import type { EtiquetaForo, MotivoReporte, TipoVoto } from '@/data/supabase/types';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';
import {
  applyVoteTransition,
  buildCommentTree,
  canDeleteForumContent,
  canEditForumContent,
  canReplyToComment,
  canReportForumContent,
  type ForumCommentNode,
  isContentVisibleToViewer,
  validateCommentDraft,
  validateReportDetail,
  validateThreadDraft,
} from '../utils/forumRules';
import type { ForumActionResult, ForumBannerNotice } from './useForumFeed';

export interface ForumThreadDetailController {
  thread: ForumThreadView | null;
  visibleThread: ForumThreadView | null;
  commentTree: ForumCommentNode<ForumCommentView>[];
  visibleCommentCount: number;
  loading: boolean;
  fromCache: boolean;
  isOnline: boolean;
  isAuthenticated: boolean;
  currentUserId: string | null;
  threadVote: TipoVoto | null;
  commentVotes: Record<string, TipoVoto>;
  threadReported: boolean;
  reportedComments: Record<string, boolean>;
  hasMoreComments: boolean;
  loadingMoreComments: boolean;
  bannerNotice: ForumBannerNotice | null;
  threadDeleted: boolean;
  clearBannerNotice: () => void;
  refresh: () => Promise<void>;
  loadMoreComments: () => Promise<void>;
  addComment: (
    contenido: string,
    parentCommentId?: string | null,
  ) => Promise<ForumActionResult>;
  editThread: (input: {
    titulo: string;
    cuerpo: string;
    etiqueta: EtiquetaForo;
  }) => Promise<ForumActionResult>;
  editComment: (
    comentarioId: string,
    contenido: string,
  ) => Promise<ForumActionResult>;
  deleteThread: () => Promise<ForumActionResult>;
  deleteComment: (comentarioId: string) => Promise<ForumActionResult>;
  toggleThreadVote: (tipoVoto: TipoVoto) => Promise<void>;
  toggleCommentVote: (comentarioId: string, tipoVoto: TipoVoto) => Promise<void>;
  reportThread: (
    motivo: MotivoReporte,
    detalle?: string | null,
  ) => Promise<ForumActionResult>;
  reportComment: (
    comentarioId: string,
    motivo: MotivoReporte,
    detalle?: string | null,
  ) => Promise<ForumActionResult>;
}

export function useForumThreadDetail(
  threadId: string,
): ForumThreadDetailController {
  const cleanThreadId = typeof threadId === 'string' ? threadId.trim() : '';
  const session = useSessionStore((s) => s.session);
  const isOnline = useSyncStore((s) => s.isOnline);

  const isAuthenticated = session?.mode === 'auth' && Boolean(session.userId);
  const currentUserId = isAuthenticated ? session.userId : null;
  const currentAlias = session?.alias?.trim() || 'Aprendiz EnSeñas';

  const [thread, setThread] = useState<ForumThreadView | null>(null);
  const [comments, setComments] = useState<ForumCommentView[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [fromCache, setFromCache] = useState<boolean>(false);
  const [threadVote, setThreadVote] = useState<TipoVoto | null>(null);
  const [commentVotes, setCommentVotes] = useState<Record<string, TipoVoto>>({});
  const [threadReported, setThreadReported] = useState<boolean>(false);
  const [reportedComments, setReportedComments] = useState<Record<string, boolean>>({});
  const [hasMoreComments, setHasMoreComments] = useState<boolean>(false);
  const [loadingMoreComments, setLoadingMoreComments] = useState<boolean>(false);
  const [bannerNotice, setBannerNotice] = useState<ForumBannerNotice | null>(null);
  const [threadDeleted, setThreadDeleted] = useState<boolean>(false);

  const mountedRef = useRef(true);
  const hasLoadedThreadRef = useRef(false);
  const requestSeqRef = useRef(0);
  const commentsCursorRef = useRef<ForumCommentCursor | null>(null);
  const loadingMoreCommentsRef = useRef(false);
  const writeLockRef = useRef(false);
  const voteLocksRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    hasLoadedThreadRef.current = false;
    commentsCursorRef.current = null;
    setHasMoreComments(false);
  }, [cleanThreadId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      voteLocksRef.current.clear();
    };
  }, []);

  const loadDetail = useCallback(async () => {
    const requestId = ++requestSeqRef.current;
    if (!cleanThreadId) {
      setThread(null);
      setComments([]);
      setLoading(false);
      setFromCache(true);
      return;
    }

    if (!hasLoadedThreadRef.current) {
      setLoading(true);
    }
    try {
      const detail = await communityRepository.fetchThreadDetail(
        cleanThreadId,
        currentUserId,
      );
      if (!mountedRef.current || requestId !== requestSeqRef.current) return;

      const nextCommentVotes: Record<string, TipoVoto> = {};
      for (const [key, vote] of Object.entries(detail.userVotes)) {
        if (key.startsWith('comment:')) {
          nextCommentVotes[key.slice('comment:'.length)] = vote;
        }
      }
      const nextReportedComments: Record<string, boolean> = {};
      for (const [key, reported] of Object.entries(detail.reportedTargets)) {
        if (reported && key.startsWith('comment:')) {
          nextReportedComments[key.slice('comment:'.length)] = true;
        }
      }

      hasLoadedThreadRef.current = Boolean(detail.thread);
      setThread(detail.thread);
      setComments(detail.comments);
      const lastComment = detail.comments[detail.comments.length - 1];
      commentsCursorRef.current = lastComment
        ? { createdAt: lastComment.created_at, id: lastComment.id }
        : null;
      setHasMoreComments(!detail.fromCache && detail.comments.length >= 100);
      setThreadVote(detail.userVotes[`thread:${cleanThreadId}`] ?? null);
      setCommentVotes(nextCommentVotes);
      setThreadReported(Boolean(detail.reportedTargets[`thread:${cleanThreadId}`]));
      setReportedComments(nextReportedComments);
      setFromCache(detail.fromCache || !isOnline);
    } catch {
      if (!mountedRef.current || requestId !== requestSeqRef.current) return;
      setFromCache(true);
      setBannerNotice({
        tone: 'info',
        message: 'Mostrando los datos guardados en tu teléfono.',
      });
    } finally {
      if (mountedRef.current && requestId === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [cleanThreadId, currentUserId, isOnline]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void loadDetail();
      }
    });
    return () => subscription.remove();
  }, [loadDetail]);

  const visibleThread = useMemo(() => {
    if (!thread) return null;
    return isContentVisibleToViewer(thread, currentUserId) ? thread : null;
  }, [currentUserId, thread]);

  const commentTree = useMemo(
    () => buildCommentTree(comments, currentUserId),
    [comments, currentUserId],
  );

  const visibleCommentCount = useMemo(
    () =>
      commentTree.reduce(
        (total, node) => total + 1 + node.replies.length,
        0,
      ),
    [commentTree],
  );

  const clearBannerNotice = useCallback(() => {
    setBannerNotice(null);
  }, []);

  const loadMoreComments = useCallback(async () => {
    if (!cleanThreadId || !isOnline || loadingMoreCommentsRef.current || !commentsCursorRef.current) {
      return;
    }
    loadingMoreCommentsRef.current = true;
    setLoadingMoreComments(true);
    try {
      const page = await communityRepository.fetchThreadCommentsPage(cleanThreadId, {
        limit: FORUM_COMMENT_PAGE_SIZE,
        afterCursor: commentsCursorRef.current,
      });
      if (!mountedRef.current) return;
      if (page.comments.length > 0) {
        setComments((prev) => {
          const seen = new Set(prev.map((item) => item.id));
          const fresh = page.comments.filter((item) => !seen.has(item.id));
          return fresh.length > 0 ? [...prev, ...fresh] : prev;
        });
        if (currentUserId) {
          const extraInteractions = await communityRepository.fetchUserInteractions(
            currentUserId,
            { commentIds: page.comments.map((c) => c.id) },
          );
          if (mountedRef.current) {
            setCommentVotes((prev) => {
              const next = { ...prev };
              for (const [key, vote] of Object.entries(extraInteractions.userVotes)) {
                if (key.startsWith('comment:')) {
                  next[key.slice('comment:'.length)] = vote;
                }
              }
              return next;
            });
            setReportedComments((prev) => {
              const next = { ...prev };
              for (const [key, reported] of Object.entries(extraInteractions.reportedTargets)) {
                if (reported && key.startsWith('comment:')) {
                  next[key.slice('comment:'.length)] = true;
                }
              }
              return next;
            });
          }
        }
      }
      commentsCursorRef.current = page.nextCursor;
      setHasMoreComments(page.hasMore);
    } catch {
      if (mountedRef.current) {
        setBannerNotice({
          tone: 'info',
          message: 'No pudimos cargar más comentarios en este momento.',
        });
      }
    } finally {
      loadingMoreCommentsRef.current = false;
      if (mountedRef.current) {
        setLoadingMoreComments(false);
      }
    }
  }, [cleanThreadId, currentUserId, isOnline]);

  const addComment = useCallback(
    async (
      contenido: string,
      parentCommentId: string | null = null,
    ): Promise<ForumActionResult> => {
      if (writeLockRef.current) {
        return { ok: false, error: 'Espera un momento mientras se guarda la acción anterior.' };
      }
      if (!isAuthenticated || !currentUserId) {
        const message = 'Inicia sesión con tu cuenta para escribir comentarios.';
        setBannerNotice({ tone: 'info', message });
        return { ok: false, error: message };
      }

      const parentComment = parentCommentId
        ? comments.find((c) => c.id === parentCommentId) ?? null
        : null;
      const replyCheck = canReplyToComment({
        thread,
        parentComment,
      });
      if (!replyCheck.allowed) {
        setBannerNotice({ tone: 'warning', message: replyCheck.message });
        return { ok: false, error: replyCheck.message };
      }

      const validation = validateCommentDraft(contenido);
      if (!validation.valid) {
        const message = validation.error ?? 'Escribe un comentario antes de enviar.';
        setBannerNotice({ tone: 'warning', message });
        return { ok: false, error: message };
      }

      writeLockRef.current = true;
      try {
        const created = await communityRepository.createComment(
          currentUserId,
          cleanThreadId,
          validation.sanitizedContent,
          parentCommentId,
          currentAlias,
        );
        if (!mountedRef.current) return { ok: true };
        setComments((prev) => [
          ...prev.filter((c) => c.id !== created.id),
          created,
        ]);
        setThread((prev) =>
          prev
            ? { ...prev, respuestas_count: (prev.respuestas_count ?? 0) + 1 }
            : prev,
        );
        setBannerNotice({
          tone: 'success',
          message: parentCommentId ? 'Respuesta publicada.' : 'Comentario publicado.',
        });
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'No pudimos enviar tu comentario en este momento.';
        if (mountedRef.current) {
          setBannerNotice({ tone: 'error', message });
        }
        return { ok: false, error: message };
      } finally {
        writeLockRef.current = false;
      }
    },
    [cleanThreadId, comments, currentAlias, currentUserId, isAuthenticated, thread],
  );

  const editThread = useCallback(
    async (input: {
      titulo: string;
      cuerpo: string;
      etiqueta: EtiquetaForo;
    }): Promise<ForumActionResult> => {
      if (writeLockRef.current || !thread) {
        return { ok: false, error: 'Espera un momento antes de guardar los cambios.' };
      }
      const eligibility = canEditForumContent({
        authorId: thread.usuario_id,
        currentUserId,
        isAuthenticated,
        estado: thread.estado,
        createdAt: thread.created_at,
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
          thread.id,
          {
            titulo: validation.sanitizedTitle,
            cuerpo: validation.sanitizedBody,
            etiqueta: input.etiqueta,
          },
        );
        if (!mountedRef.current) return { ok: true };
        setThread(updated);
        setBannerNotice({ tone: 'success', message: 'Publicación actualizada.' });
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
    [currentUserId, isAuthenticated, thread],
  );

  const editComment = useCallback(
    async (comentarioId: string, contenido: string): Promise<ForumActionResult> => {
      if (writeLockRef.current) {
        return { ok: false, error: 'Espera un momento antes de guardar los cambios.' };
      }
      const target = comments.find((c) => c.id === comentarioId);
      if (!target) {
        return { ok: false, error: 'No encontramos ese comentario.' };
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

      const validation = validateCommentDraft(contenido);
      if (!validation.valid) {
        return {
          ok: false,
          error: validation.error ?? 'Revisa tu comentario antes de guardar.',
        };
      }

      writeLockRef.current = true;
      try {
        const updated = await communityRepository.editOwnComment(
          currentUserId!,
          cleanThreadId,
          comentarioId,
          validation.sanitizedContent,
        );
        if (!mountedRef.current) return { ok: true };
        setComments((prev) =>
          prev.map((item) => (item.id === comentarioId ? updated : item)),
        );
        setBannerNotice({ tone: 'success', message: 'Comentario actualizado.' });
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'No pudimos actualizar tu comentario.';
        return { ok: false, error: message };
      } finally {
        writeLockRef.current = false;
      }
    },
    [cleanThreadId, comments, currentUserId, isAuthenticated],
  );

  const deleteThread = useCallback(async (): Promise<ForumActionResult> => {
    if (writeLockRef.current || !thread) {
      return { ok: false, error: 'Espera un momento antes de eliminar.' };
    }
    const eligibility = canDeleteForumContent({
      authorId: thread.usuario_id,
      currentUserId,
      isAuthenticated,
      estado: thread.estado,
    });
    if (!eligibility.allowed) {
      return { ok: false, error: eligibility.message };
    }

    writeLockRef.current = true;
    try {
      await communityRepository.deleteOwnThread(thread.id, currentUserId ?? undefined);
      if (!mountedRef.current) return { ok: true };
      setThreadDeleted(true);
      setThread((prev) => (prev ? { ...prev, estado: 'ELIMINADO' } : prev));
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
  }, [currentUserId, isAuthenticated, thread]);

  const deleteComment = useCallback(
    async (comentarioId: string): Promise<ForumActionResult> => {
      if (writeLockRef.current) {
        return { ok: false, error: 'Espera un momento antes de eliminar.' };
      }
      const target = comments.find((c) => c.id === comentarioId);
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
        await communityRepository.deleteOwnComment(
          comentarioId,
          cleanThreadId,
          currentUserId ?? undefined,
        );
        if (!mountedRef.current) return { ok: true };
        setComments((prev) => {
          const next = prev.map((c) =>
            c.id === comentarioId || c.comentario_padre_id === comentarioId
              ? { ...c, estado: 'ELIMINADO' as const }
              : c,
          );
          const activeCount = next.filter((c) => c.estado === 'ACTIVO').length;
          setThread((curr) => (curr ? { ...curr, respuestas_count: activeCount } : curr));
          return next;
        });
        setBannerNotice({
          tone: 'info',
          message: 'Tu comentario fue eliminado.',
        });
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'No pudimos eliminar el comentario en este momento.';
        return { ok: false, error: message };
      } finally {
        writeLockRef.current = false;
      }
    },
    [cleanThreadId, comments, currentUserId, isAuthenticated],
  );

  const toggleThreadVote = useCallback(
    async (tipoVoto: TipoVoto) => {
      if (!thread || thread.estado !== 'ACTIVO') return;
      if (!isAuthenticated || !currentUserId) return;
      const lockKey = `thread:${thread.id}`;
      if (voteLocksRef.current.has(lockKey)) return;

      const prevVote = threadVote;
      const prevCount = thread.votos_count;
      const optimistic = applyVoteTransition(prevVote, tipoVoto, prevCount);

      voteLocksRef.current.add(lockKey);
      setThreadVote(optimistic.nextVote);
      setThread((prev) =>
        prev ? { ...prev, votos_count: optimistic.nextCount } : prev,
      );

      try {
        const confirmed = await communityRepository.castVote(
          currentUserId,
          { hiloId: thread.id },
          tipoVoto,
        );
        if (!mountedRef.current) return;
        setThreadVote(confirmed.nextVote);
        setThread((prev) =>
          prev ? { ...prev, votos_count: confirmed.nextCount } : prev,
        );
      } catch (err) {
        if (!mountedRef.current) return;
        setThreadVote(prevVote);
        setThread((prev) => (prev ? { ...prev, votos_count: prevCount } : prev));
        setBannerNotice({
          tone: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'No pudimos registrar tu voto en este momento.',
        });
      } finally {
        voteLocksRef.current.delete(lockKey);
      }
    },
    [currentUserId, isAuthenticated, thread, threadVote],
  );

  const toggleCommentVote = useCallback(
    async (comentarioId: string, tipoVoto: TipoVoto) => {
      if (!isAuthenticated || !currentUserId) return;
      const lockKey = `comment:${comentarioId}`;
      if (voteLocksRef.current.has(lockKey)) return;

      const target = comments.find((c) => c.id === comentarioId);
      if (!target || target.estado !== 'ACTIVO') return;

      const prevVote = commentVotes[comentarioId] ?? null;
      const prevCount = target.votos_count;
      const optimistic = applyVoteTransition(prevVote, tipoVoto, prevCount);

      voteLocksRef.current.add(lockKey);
      setCommentVotes((prev) => {
        const next = { ...prev };
        if (optimistic.nextVote) {
          next[comentarioId] = optimistic.nextVote;
        } else {
          delete next[comentarioId];
        }
        return next;
      });
      setComments((prev) =>
        prev.map((c) =>
          c.id === comentarioId ? { ...c, votos_count: optimistic.nextCount } : c,
        ),
      );

      try {
        const confirmed = await communityRepository.castVote(
          currentUserId,
          { comentarioId },
          tipoVoto,
        );
        if (!mountedRef.current) return;
        setCommentVotes((prev) => {
          const next = { ...prev };
          if (confirmed.nextVote) {
            next[comentarioId] = confirmed.nextVote;
          } else {
            delete next[comentarioId];
          }
          return next;
        });
        setComments((prev) =>
          prev.map((c) =>
            c.id === comentarioId ? { ...c, votos_count: confirmed.nextCount } : c,
          ),
        );
      } catch (err) {
        if (!mountedRef.current) return;
        setCommentVotes((prev) => {
          const reverted = { ...prev };
          if (prevVote) {
            reverted[comentarioId] = prevVote;
          } else {
            delete reverted[comentarioId];
          }
          return reverted;
        });
        setComments((prev) =>
          prev.map((c) =>
            c.id === comentarioId ? { ...c, votos_count: prevCount } : c,
          ),
        );
        setBannerNotice({
          tone: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'No pudimos registrar tu voto en este momento.',
        });
      } finally {
        voteLocksRef.current.delete(lockKey);
      }
    },
    [commentVotes, comments, currentUserId, isAuthenticated],
  );

  const reportThread = useCallback(
    async (
      motivo: MotivoReporte,
      detalle?: string | null,
    ): Promise<ForumActionResult> => {
      if (writeLockRef.current || !thread) {
        return { ok: false, error: 'Espera un momento antes de enviar el reporte.' };
      }
      const existingReporterIds =
        threadReported && currentUserId ? [currentUserId] : [];
      const eligibility = canReportForumContent({
        authorId: thread.usuario_id,
        reporterUserId: currentUserId,
        isAuthenticated,
        estado: thread.estado,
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
          { hiloId: thread.id, autorId: thread.usuario_id },
          motivo,
          detailValidation.sanitizedDetail,
        );
        if (!mountedRef.current) return { ok: true };
        setThreadReported(true);
        if (result.becamePreventivelyHidden) {
          setThread((prev) =>
            prev ? { ...prev, estado: 'OCULTO_PREVENTIVO' } : prev,
          );
        }
        setBannerNotice({ tone: 'info', message: result.message });
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'No pudimos enviar tu reporte en este momento.';
        if (mountedRef.current && message.toLowerCase().includes('ya enviaste')) {
          setThreadReported(true);
        }
        return { ok: false, error: message };
      } finally {
        writeLockRef.current = false;
      }
    },
    [currentUserId, isAuthenticated, thread, threadReported],
  );

  const reportComment = useCallback(
    async (
      comentarioId: string,
      motivo: MotivoReporte,
      detalle?: string | null,
    ): Promise<ForumActionResult> => {
      if (writeLockRef.current) {
        return { ok: false, error: 'Espera un momento antes de enviar el reporte.' };
      }
      const target = comments.find((c) => c.id === comentarioId);
      if (!target) {
        return { ok: false, error: 'No encontramos ese comentario.' };
      }

      const existingReporterIds =
        reportedComments[comentarioId] && currentUserId ? [currentUserId] : [];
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
          { comentarioId, autorId: target.usuario_id },
          motivo,
          detailValidation.sanitizedDetail,
        );
        if (!mountedRef.current) return { ok: true };
        setReportedComments((prev) => ({ ...prev, [comentarioId]: true }));
        if (result.becamePreventivelyHidden) {
          setComments((prev) =>
            prev.map((c) =>
              c.id === comentarioId
                ? { ...c, estado: 'OCULTO_PREVENTIVO' }
                : c,
            ),
          );
        }
        setBannerNotice({ tone: 'info', message: result.message });
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'No pudimos enviar tu reporte en este momento.';
        if (mountedRef.current && message.toLowerCase().includes('ya enviaste')) {
          setReportedComments((prev) => ({ ...prev, [comentarioId]: true }));
        }
        return { ok: false, error: message };
      } finally {
        writeLockRef.current = false;
      }
    },
    [comments, currentUserId, isAuthenticated, reportedComments],
  );

  return {
    thread,
    visibleThread,
    commentTree,
    visibleCommentCount,
    loading,
    fromCache,
    isOnline,
    isAuthenticated,
    currentUserId,
    threadVote,
    commentVotes,
    threadReported,
    reportedComments,
    hasMoreComments,
    loadingMoreComments,
    bannerNotice,
    threadDeleted,
    clearBannerNotice,
    refresh: loadDetail,
    loadMoreComments,
    addComment,
    editThread,
    editComment,
    deleteThread,
    deleteComment,
    toggleThreadVote,
    toggleCommentVote,
    reportThread,
    reportComment,
  };
}
