import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  type ListRenderItemInfo,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { type Href, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  ChatCircle,
  DotsThree,
  WifiSlash,
} from 'phosphor-react-native';
import { buildAuthAccessHref } from '@/features/auth';
import type { ForumCommentView } from '@/data/repositories/communityRepository';
import type { EtiquetaForo, MotivoReporte, TipoVoto } from '@/data/supabase/types';
import { CurvedHeader } from '@/ui/components/CurvedHeader';
import { IconButton } from '@/ui/components/IconButton';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAndroidKeyboardInset } from '@/ui/hooks/useAndroidKeyboardInset';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  ForumActionMenuSheet,
  type ForumActionMenuTarget,
} from '../components/ForumActionMenuSheet';
import { ForumCommentBranch } from '../components/ForumThreadCommentsSection';
import { ForumCommentEditSheet } from '../components/ForumCommentEditSheet';
import { ForumConfirmModal } from '../components/ForumConfirmModal';
import { ForumGuestReadOnlyModal } from '../components/ForumGuestReadOnlyModal';
import { ForumReplyDock } from '../components/ForumReplyDock';
import { ForumReportModal } from '../components/ForumReportModal';
import { ForumThreadFormSheet } from '../components/ForumThreadFormSheet';
import { ForumToast } from '../components/ForumToast';
import { ForumVotePill } from '../components/ForumVotePill';
import type {
  ForumActionResult,
  ForumBannerNotice,
} from '../hooks/forumFeedTypes';
import { useForumThreadDetail } from '../hooks/useForumThreadDetail';
import {
  canEditForumContent,
  FORUM_DEFAULT_AUTHOR_ALIAS,
  formatForumRelativeTime,
  type ForumCommentNode,
  getForumTagLabel,
  wasForumContentEdited,
} from '../utils/forumRules';

export interface ForumThreadDetailScreenProps {
  threadId: string;
}

/**
 * Pantalla 4.2 — Detalle de Hilo del Foro Comunitario:
 * - Cabecera curva compacta (20 dp) sin etiqueta duplicada.
 * - Publicación principal limpia con menú contextual `•••` y votos planos.
 * - Lista virtualizada `FlatList` de comentarios (máx. 2 niveles) con línea
 *   guía vertical continua y barra de respuesta con estado aislado.
 */
export function ForumThreadDetailScreen({
  threadId,
}: ForumThreadDetailScreenProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // En Android con edgeToEdge y barra de navegación de 3 botones (ej. Samsung),
  // restar `insets.bottom` deja la barra de respuesta debajo de la barra de
  // sugerencias del teclado; usamos `bottomInset: 0` igual que en TutorChatView.
  const { keyboardBottomInset, onContainerLayout } = useAndroidKeyboardInset({
    bottomInset: 0,
  });
  // Unused import guard: insets kept only if referenced elsewhere
  void insets;
  const maxContentWidth =
    windowWidth >= 600 || windowWidth > windowHeight ? 720 : 460;

  const detail = useForumThreadDetail(threadId);

  const [replyTarget, setReplyTarget] = useState<ForumCommentView | null>(null);
  const [submittingReply, setSubmittingReply] = useState(false);
  const [localToast, setLocalToast] = useState<ForumBannerNotice | null>(null);
  const replyLockRef = useRef(false);

  const [guestModalAction, setGuestModalAction] = useState<string | null>(null);
  const [menuTarget, setMenuTarget] = useState<ForumActionMenuTarget | null>(null);
  const [editingThreadOpen, setEditingThreadOpen] = useState(false);
  const [editingComment, setEditingComment] = useState<ForumCommentView | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    { kind: 'thread' } | { kind: 'comment'; comment: ForumCommentView } | null
  >(null);
  const [reportTarget, setReportTarget] = useState<
    { kind: 'thread' } | { kind: 'comment'; comment: ForumCommentView } | null
  >(null);

  const commentById = useMemo(() => {
    const map = new Map<string, ForumCommentView>();
    for (const node of detail.commentTree) {
      map.set(node.comment.id, node.comment);
      for (const reply of node.replies) {
        map.set(reply.id, reply);
      }
    }
    return map;
  }, [detail.commentTree]);

  const activeToast = detail.bannerNotice ?? localToast;

  const handleDismissToast = useCallback(() => {
    if (detail.bannerNotice) {
      detail.clearBannerNotice();
    }
    setLocalToast(null);
  }, [detail]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/community?section=foro' as Href);
    }
  }, []);

  const requireAuthOrPrompt = useCallback(
    (actionLabel: string): boolean => {
      if (detail.isAuthenticated && detail.currentUserId) {
        return true;
      }
      setGuestModalAction(actionLabel);
      return false;
    },
    [detail.currentUserId, detail.isAuthenticated],
  );

  const handleSendReply = useCallback(
    async (text: string): Promise<boolean> => {
      if (replyLockRef.current || submittingReply) return false;
      if (!requireAuthOrPrompt('responder en este hilo')) return false;

      replyLockRef.current = true;
      setSubmittingReply(true);
      try {
        const result = await detail.addComment(text, replyTarget?.id ?? null);
        if (result.ok) {
          setReplyTarget(null);
          setLocalToast(null);
          return true;
        }
        return false;
      } finally {
        replyLockRef.current = false;
        setSubmittingReply(false);
      }
    },
    [detail, replyTarget?.id, requireAuthOrPrompt, submittingReply],
  );

  const handleVoteThread = useCallback(
    (tipoVoto: TipoVoto) => {
      if (!requireAuthOrPrompt('votar en esta publicación')) return;
      void detail.toggleThreadVote(tipoVoto);
    },
    [detail, requireAuthOrPrompt],
  );

  const handleVoteComment = useCallback(
    (commentId: string, tipoVoto: TipoVoto) => {
      if (!requireAuthOrPrompt('votar en los comentarios')) return;
      void detail.toggleCommentVote(commentId, tipoVoto);
    },
    [detail, requireAuthOrPrompt],
  );

  const handleRequestReplyToComment = useCallback(
    (comment: ForumCommentView) => {
      if (!requireAuthOrPrompt('responder a un comentario')) return;
      setReplyTarget(comment);
    },
    [requireAuthOrPrompt],
  );

  const handleOpenThreadMenu = useCallback(() => {
    if (!detail.visibleThread) return;
    setMenuTarget({
      kind: 'thread',
      id: detail.visibleThread.id,
      usuario_id: detail.visibleThread.usuario_id,
      estado: detail.visibleThread.estado,
      created_at: detail.visibleThread.created_at,
      alreadyReported: detail.threadReported,
    });
  }, [detail.threadReported, detail.visibleThread]);

  const handleOpenCommentMenu = useCallback(
    (comment: ForumCommentView, isReply: boolean) => {
      setMenuTarget({
        kind: isReply ? 'reply' : 'comment',
        id: comment.id,
        usuario_id: comment.usuario_id,
        estado: comment.estado,
        created_at: comment.created_at,
        alreadyReported: Boolean(detail.reportedComments[comment.id]),
      });
    },
    [detail.reportedComments],
  );

  const handleMenuEdit = useCallback(
    (target: ForumActionMenuTarget) => {
      if (target.kind === 'thread') {
        if (!detail.visibleThread) return;
        if (!requireAuthOrPrompt('editar tu publicación')) return;
        const check = canEditForumContent({
          authorId: detail.visibleThread.usuario_id,
          currentUserId: detail.currentUserId,
          isAuthenticated: detail.isAuthenticated,
          estado: detail.visibleThread.estado,
          createdAt: detail.visibleThread.created_at,
        });
        if (!check.allowed) {
          setLocalToast({
            tone: 'warning',
            message: 'La ventana de 15 minutos para editar ya venció.',
          });
          return;
        }
        setEditingThreadOpen(true);
        return;
      }

      const comment = commentById.get(target.id);
      if (!comment) return;
      if (!requireAuthOrPrompt('editar tu comentario')) return;
      const check = canEditForumContent({
        authorId: comment.usuario_id,
        currentUserId: detail.currentUserId,
        isAuthenticated: detail.isAuthenticated,
        estado: comment.estado,
        createdAt: comment.created_at,
      });
      if (!check.allowed) {
        setLocalToast({
          tone: 'warning',
          message: 'La ventana de 15 minutos para editar ya venció.',
        });
        return;
      }
      setEditingComment(comment);
    },
    [commentById, detail.currentUserId, detail.isAuthenticated, detail.visibleThread, requireAuthOrPrompt],
  );

  const handleMenuDelete = useCallback(
    (target: ForumActionMenuTarget) => {
      if (target.kind === 'thread') {
        setDeleteTarget({ kind: 'thread' });
        return;
      }
      const comment = commentById.get(target.id);
      if (!comment) return;
      setDeleteTarget({ kind: 'comment', comment });
    },
    [commentById],
  );

  const handleMenuReport = useCallback(
    (target: ForumActionMenuTarget) => {
      const actionLabel =
        target.kind === 'thread'
          ? 'reportar esta publicación'
          : target.kind === 'reply'
            ? 'reportar esta respuesta'
            : 'reportar este comentario';
      if (!requireAuthOrPrompt(actionLabel)) return;
      if (target.alreadyReported) {
        setLocalToast({
          tone: 'info',
          message:
            'Ya enviaste un reporte para este contenido. Gracias por ayudar a cuidar el espacio.',
        });
        return;
      }
      if (target.kind === 'thread') {
        setReportTarget({ kind: 'thread' });
        return;
      }
      const comment = commentById.get(target.id);
      if (!comment) return;
      setReportTarget({ kind: 'comment', comment });
    },
    [commentById, requireAuthOrPrompt],
  );

  const handleConfirmDelete = useCallback(async (): Promise<ForumActionResult> => {
    if (!deleteTarget) {
      return { ok: false, error: 'No encontramos el contenido a eliminar.' };
    }
    if (deleteTarget.kind === 'thread') {
      const result = await detail.deleteThread();
      if (result.ok) {
        handleBack();
      }
      return result;
    }
    return detail.deleteComment(deleteTarget.comment.id);
  }, [deleteTarget, detail, handleBack]);

  const handleSubmitReport = useCallback(
    async (
      motivo: MotivoReporte,
      detalle?: string | null,
    ): Promise<ForumActionResult> => {
      if (!reportTarget) {
        return { ok: false, error: 'No encontramos el contenido a reportar.' };
      }
      if (reportTarget.kind === 'thread') {
        return detail.reportThread(motivo, detalle);
      }
      return detail.reportComment(reportTarget.comment.id, motivo, detalle);
    },
    [detail, reportTarget],
  );

  const thread = detail.visibleThread;
  const threadEditCheck = thread
    ? canEditForumContent({
        authorId: thread.usuario_id,
        currentUserId: detail.currentUserId,
        isAuthenticated: detail.isAuthenticated,
        estado: thread.estado,
        createdAt: thread.created_at,
      })
    : null;
  const commentEditCheck = editingComment
    ? canEditForumContent({
        authorId: editingComment.usuario_id,
        currentUserId: detail.currentUserId,
        isAuthenticated: detail.isAuthenticated,
        estado: editingComment.estado,
        createdAt: editingComment.created_at,
      })
    : null;

  const keyExtractor = useCallback(
    (item: ForumCommentNode<ForumCommentView>) => item.comment.id,
    [],
  );

  const renderCommentBranch = useCallback(
    ({ item }: ListRenderItemInfo<ForumCommentNode<ForumCommentView>>) => (
      <View style={[styles.listRowWrap, { maxWidth: maxContentWidth }]}>
        <ForumCommentBranch
          node={item}
          threadIsActive={thread?.estado === 'ACTIVO'}
          commentVotes={detail.commentVotes}
          onReply={handleRequestReplyToComment}
          onVote={handleVoteComment}
          onOpenMenu={handleOpenCommentMenu}
        />
      </View>
    ),
    [
      detail.commentVotes,
      handleOpenCommentMenu,
      handleRequestReplyToComment,
      handleVoteComment,
      maxContentWidth,
      thread?.estado,
    ],
  );

  const listHeader = useMemo(() => {
    if (!thread) return undefined;
    const isEdited = wasForumContentEdited(thread.created_at, thread.updated_at);
    const authorAlias = thread.autor_alias ?? FORUM_DEFAULT_AUTHOR_ALIAS;

    return (
      <View style={[styles.listHeaderWrap, { maxWidth: maxContentWidth }]}>
        {detail.fromCache ? (
          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.offlineStrip,
              {
                backgroundColor: colors.secondarySoft,
                borderColor: colors.secondaryBorder,
                borderWidth,
              },
            ]}
          >
            <WifiSlash size={18} color={colors.secondary} weight="bold" />
            <Text
              style={[
                styles.offlineText,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              Sin conexión. Estás viendo los datos guardados en tu teléfono.
            </Text>
          </View>
        ) : null}

        <View
          style={[
            styles.mainPostCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth,
            },
          ]}
        >
          <View style={styles.postHeaderRow}>
            <View
              style={[
                styles.tagPill,
                {
                  backgroundColor: colors.secondarySoft,
                  borderColor: colors.secondaryBorder,
                  borderWidth,
                },
              ]}
            >
              <Text
                style={[
                  styles.tagPillText,
                  {
                    color: colors.secondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                  },
                ]}
              >
                {getForumTagLabel(thread.etiqueta)}
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Opciones de la publicación ${thread.titulo}`}
              hitSlop={4}
              onPress={() => {
                triggerSelectionHaptic();
                handleOpenThreadMenu();
              }}
              style={({ pressed }) => [
                styles.menuBtn,
                { opacity: pressed ? 0.65 : 1 },
              ]}
            >
              <DotsThree size={24} color={colors.textSecondary} weight="bold" />
            </Pressable>
          </View>

          <Text
            style={[
              styles.postAuthorMeta,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              },
            ]}
          >
            {`${authorAlias} · ${formatForumRelativeTime(thread.created_at)}${isEdited ? ' · editado' : ''}`}
          </Text>

          {thread.estado === 'OCULTO_PREVENTIVO' ? (
            <MultichannelFeedback
              tone="warning"
              message="Esta publicación alcanzó reportes preventivos y solo tú puedes verla mientras se revisa."
            />
          ) : null}

          <Text
            accessibilityRole="header"
            style={[
              styles.postTitle,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.h1Onboarding, 'h1'),
              },
            ]}
          >
            {thread.titulo}
          </Text>

          <Text
            selectable
            style={[
              styles.postBody,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
              },
            ]}
          >
            {thread.cuerpo}
          </Text>

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          <View style={styles.postFooterRow}>
            <ForumVotePill
              count={thread.votos_count}
              activeVote={detail.threadVote}
              disabled={thread.estado !== 'ACTIVO'}
              onVote={handleVoteThread}
            />

            <View style={styles.commentStat}>
              <ChatCircle size={18} color={colors.textSecondary} weight="regular" />
              <Text
                style={[
                  styles.commentStatText,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {`${detail.visibleCommentCount}`}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.commentsHeader}>
          <Text
            style={[
              styles.commentsTitle,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.body + 1, 'rowTitle'),
              },
            ]}
          >
            {`Comentarios (${detail.visibleCommentCount})`}
          </Text>
        </View>
      </View>
    );
  }, [
    borderWidth,
    colors,
    detail.fromCache,
    detail.threadVote,
    detail.visibleCommentCount,
    handleOpenThreadMenu,
    handleVoteThread,
    maxContentWidth,
    scaleFont,
    thread,
    triggerSelectionHaptic,
  ]);

  const listEmpty = useMemo(
    () => (
      <View style={[styles.listRowWrap, { maxWidth: maxContentWidth }]}>
        <View
          style={[
            styles.emptyCommentsCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth,
            },
          ]}
        >
          <Text
            style={[
              styles.stateText,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
              },
            ]}
          >
            Aún no hay comentarios. ¡Comparte el primero con respeto!
          </Text>
        </View>
      </View>
    ),
    [borderWidth, colors, maxContentWidth, scaleFont],
  );

  const listFooter = useMemo(() => {
    if (!detail.hasMoreComments) return undefined;
    return (
      <View style={[styles.listFooterWrap, { maxWidth: maxContentWidth }]}>
        <SecondaryButton
          label={
            detail.loadingMoreComments
              ? 'Cargando comentarios...'
              : 'Cargar más comentarios'
          }
          onPress={() => {
            void detail.loadMoreComments();
          }}
          disabled={detail.loadingMoreComments}
        />
      </View>
    );
  }, [detail, maxContentWidth]);

  return (
    <SafeAreaView
      onLayout={onContainerLayout}
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['bottom', 'left', 'right']}
    >
      <StatusBar style="light" />

      <CurvedHeader radius="detail">
        <View style={styles.headerRow}>
          <IconButton
            accessibilityLabel="Volver al foro"
            onPress={handleBack}
            style={styles.backButton}
          >
            <ArrowLeft size={22} color={colors.onHeader} weight="bold" />
          </IconButton>

          <View style={styles.headerTextCol}>
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              style={[
                styles.headerTitle,
                {
                  color: colors.onHeader,
                  fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                },
              ]}
            >
              Detalle del hilo
            </Text>
          </View>
        </View>
      </CurvedHeader>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.flexContainer,
          keyboardBottomInset > 0 ? { paddingBottom: keyboardBottomInset } : null,
        ]}
      >
        <View style={styles.flexContainer}>
          {detail.loading ? (
            <View style={[styles.stateOuter, { maxWidth: maxContentWidth }]}>
              <View
                style={[
                  styles.stateCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderWidth,
                  },
                ]}
              >
                <ActivityIndicator size="small" color={colors.primary} />
                <Text
                  style={[
                    styles.stateText,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                    },
                  ]}
                >
                  Abriendo conversación...
                </Text>
              </View>
            </View>
          ) : !thread || detail.threadDeleted ? (
            <View style={[styles.stateOuter, { maxWidth: maxContentWidth }]}>
              <View
                accessibilityLiveRegion="polite"
                style={[
                  styles.stateCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderWidth,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.stateTitle,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(
                        BASE_FONT_SIZES.rowTitle + 1,
                        'rowTitle',
                      ),
                    },
                  ]}
                >
                  Publicación no disponible
                </Text>
                <Text
                  style={[
                    styles.stateText,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                    },
                  ]}
                >
                  Esta publicación fue eliminada o está en revisión y no puede mostrarse ahora.
                </Text>
                <SecondaryButton label="Volver al foro" onPress={handleBack} />
              </View>
            </View>
          ) : (
            <FlatList
              data={detail.commentTree}
              keyExtractor={keyExtractor}
              renderItem={renderCommentBranch}
              ListHeaderComponent={listHeader}
              ListEmptyComponent={listEmpty}
              ListFooterComponent={listFooter}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              initialNumToRender={6}
              maxToRenderPerBatch={6}
              windowSize={5}
              removeClippedSubviews={false}
              contentContainerStyle={styles.listContent}
            />
          )}

          <ForumToast notice={activeToast} onDismiss={handleDismissToast} />
        </View>

        {thread && thread.estado === 'ACTIVO' ? (
          <ForumReplyDock
            isAuthenticated={detail.isAuthenticated}
            isOnline={detail.isOnline}
            replyTarget={replyTarget}
            submitting={submittingReply}
            onCancelReply={() => setReplyTarget(null)}
            onRequireGuestAuth={() => setGuestModalAction('escribir un comentario')}
            onSubmitText={handleSendReply}
          />
        ) : null}
      </KeyboardAvoidingView>

      <ForumActionMenuSheet
        target={menuTarget}
        currentUserId={detail.currentUserId}
        isAuthenticated={detail.isAuthenticated}
        onClose={() => setMenuTarget(null)}
        onEdit={handleMenuEdit}
        onDelete={handleMenuDelete}
        onReport={handleMenuReport}
      />

      {thread ? (
        <ForumThreadFormSheet
          visible={editingThreadOpen}
          mode="edit"
          initialTitle={thread.titulo}
          initialBody={thread.cuerpo}
          initialTag={thread.etiqueta as EtiquetaForo}
          remainingEditMinutes={
            threadEditCheck && threadEditCheck.allowed
              ? threadEditCheck.remainingMinutes
              : null
          }
          onClose={() => setEditingThreadOpen(false)}
          onSubmit={detail.editThread}
        />
      ) : null}

      <ForumCommentEditSheet
        visible={editingComment !== null}
        initialContent={editingComment?.contenido ?? ''}
        remainingEditMinutes={
          commentEditCheck && commentEditCheck.allowed
            ? commentEditCheck.remainingMinutes
            : null
        }
        onClose={() => setEditingComment(null)}
        onSubmit={async (contenido) => {
          if (!editingComment) return false;
          return detail.editComment(editingComment.id, contenido);
        }}
      />

      <ForumConfirmModal
        visible={deleteTarget !== null}
        title={
          deleteTarget?.kind === 'thread'
            ? 'Eliminar publicación'
            : 'Eliminar comentario'
        }
        message={
          deleteTarget?.kind === 'thread'
            ? '¿Deseas eliminar esta publicación? Ya no aparecerá en el foro y esta acción no se puede deshacer.'
            : '¿Deseas eliminar este comentario? Se retirará del hilo y esta acción no se puede deshacer.'
        }
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <ForumReportModal
        visible={reportTarget !== null}
        targetTypeLabel={
          reportTarget?.kind === 'thread' ? 'publicación' : 'comentario'
        }
        onClose={() => setReportTarget(null)}
        onSubmitReport={handleSubmitReport}
      />

      <ForumGuestReadOnlyModal
        visible={guestModalAction !== null}
        actionLabel={guestModalAction ?? undefined}
        onClose={() => setGuestModalAction(null)}
        onGoToAccess={() => {
          setGuestModalAction(null);
          router.push(
            buildAuthAccessHref(
              `/community/thread/${encodeURIComponent(threadId)}`,
            ) as Href,
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  flexContainer: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  backButton: {
    marginLeft: -SPACING.xs,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  listContent: {
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xxl,
    gap: SPACING.md,
  },
  listHeaderWrap: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    gap: SPACING.md,
  },
  listRowWrap: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
  },
  listFooterWrap: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
  },
  stateOuter: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
  },
  offlineStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  offlineText: {
    flex: 1,
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.body,
  },
  stateCard: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.md,
  },
  emptyCommentsCard: {
    borderRadius: RADII.card,
    padding: SPACING.lg,
    alignItems: 'center',
  },
  stateTitle: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
  },
  stateText: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
    textAlign: 'center',
  },
  mainPostCard: {
    borderRadius: RADII.cardLarge,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
    gap: SPACING.sm,
  },
  postHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  tagPill: {
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 3,
  },
  tagPillText: {
    fontFamily: FONT_FAMILY.bold,
  },
  menuBtn: {
    width: TOUCH_TARGET.minSize,
    height: TOUCH_TARGET.minSize,
    marginRight: -SPACING.sm,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  postAuthorMeta: {
    fontFamily: FONT_FAMILY.medium,
  },
  postTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  postBody: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.relaxed,
  },
  divider: {
    height: 1,
    marginTop: SPACING.xs,
  },
  postFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingTop: SPACING.xs,
  },
  commentStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.xs,
  },
  commentStatText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontVariant: ['tabular-nums'],
  },
  commentsHeader: {
    paddingTop: SPACING.xs,
  },
  commentsTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
});

