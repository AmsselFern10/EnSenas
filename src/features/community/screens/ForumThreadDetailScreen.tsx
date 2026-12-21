import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { type Href, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  ChatCircle,
  Flag,
  PencilSimple,
  Trash,
  WifiSlash,
} from 'phosphor-react-native';
import { buildAuthAccessHref } from '@/features/auth';
import type { ForumCommentView } from '@/data/repositories/communityRepository';
import type { EtiquetaForo, MotivoReporte, TipoVoto } from '@/data/supabase/types';
import { CurvedHeader } from '@/ui/components/CurvedHeader';
import { IconButton } from '@/ui/components/IconButton';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { ForumThreadCommentsSection } from '../components/ForumThreadCommentsSection';
import { ForumCommentEditSheet } from '../components/ForumCommentEditSheet';
import { ForumConfirmModal } from '../components/ForumConfirmModal';
import { ForumGuestReadOnlyModal } from '../components/ForumGuestReadOnlyModal';
import { ForumReplyDock } from '../components/ForumReplyDock';
import { ForumReportModal } from '../components/ForumReportModal';
import { ForumThreadFormSheet } from '../components/ForumThreadFormSheet';
import { ForumVotePill } from '../components/ForumVotePill';
import type { ForumActionResult } from '../hooks/useForumFeed';
import { useForumThreadDetail } from '../hooks/useForumThreadDetail';
import {
  canEditForumContent,
  checkPedagogicalLexicon,
  formatForumRelativeTime,
  getForumTagLabel,
  wasForumContentEdited,
} from '../utils/forumRules';

export interface ForumThreadDetailScreenProps {
  threadId: string;
}

/**
 * Pantalla 4.2 — Detalle de Hilo del Foro Comunitario:
 * - Cabecera curva compacta (20 dp) con retorno seguro.
 * - Publicación principal con votos, reporte, edición limitada a 15 min y borrado propio.
 * - Árbol de comentarios de máximo 2 niveles y barra de respuesta accesible.
 */
export function ForumThreadDetailScreen({
  threadId,
}: ForumThreadDetailScreenProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const maxContentWidth =
    windowWidth >= 600 || windowWidth > windowHeight ? 720 : 460;

  const detail = useForumThreadDetail(threadId);

  const [replyText, setReplyText] = useState('');
  const [replyTarget, setReplyTarget] = useState<ForumCommentView | null>(null);
  const [submittingReply, setSubmittingReply] = useState(false);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);
  const replyLockRef = useRef(false);

  const [guestModalAction, setGuestModalAction] = useState<string | null>(null);
  const [editingThreadOpen, setEditingThreadOpen] = useState(false);
  const [editingComment, setEditingComment] = useState<ForumCommentView | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    { kind: 'thread' } | { kind: 'comment'; comment: ForumCommentView } | null
  >(null);
  const [reportTarget, setReportTarget] = useState<
    { kind: 'thread' } | { kind: 'comment'; comment: ForumCommentView } | null
  >(null);

  const pedagogicalNotice = useMemo(
    () => checkPedagogicalLexicon(replyText),
    [replyText],
  );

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

  const handleSendReply = useCallback(async () => {
    if (replyLockRef.current || submittingReply) return;
    if (!requireAuthOrPrompt('responder en este hilo')) return;

    replyLockRef.current = true;
    setSubmittingReply(true);
    try {
      const result = await detail.addComment(replyText, replyTarget?.id ?? null);
      if (result.ok) {
        setReplyText('');
        setReplyTarget(null);
        setInlineNotice(null);
      }
    } finally {
      replyLockRef.current = false;
      setSubmittingReply(false);
    }
  }, [detail, replyTarget?.id, replyText, requireAuthOrPrompt, submittingReply]);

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

  const handleRequestEditThread = useCallback(() => {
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
      void detail.editThread({
        titulo: detail.visibleThread.titulo,
        cuerpo: detail.visibleThread.cuerpo,
        etiqueta: detail.visibleThread.etiqueta,
      });
      return;
    }
    setEditingThreadOpen(true);
  }, [detail, requireAuthOrPrompt]);

  const handleRequestEditComment = useCallback(
    (comment: ForumCommentView) => {
      if (!requireAuthOrPrompt('editar tu comentario')) return;
      const check = canEditForumContent({
        authorId: comment.usuario_id,
        currentUserId: detail.currentUserId,
        isAuthenticated: detail.isAuthenticated,
        estado: comment.estado,
        createdAt: comment.created_at,
      });
      if (!check.allowed) {
        void detail.editComment(comment.id, comment.contenido);
        return;
      }
      setEditingComment(comment);
    },
    [detail, requireAuthOrPrompt],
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
  const isThreadAuthor = Boolean(
    thread && detail.currentUserId && thread.usuario_id === detail.currentUserId,
  );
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

  return (
    <SafeAreaView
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
            <Text
              numberOfLines={1}
              style={[
                styles.headerSubtitle,
                {
                  color: colors.headerSubtleText,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {thread ? getForumTagLabel(thread.etiqueta) : 'Foro comunitario'}
            </Text>
          </View>
        </View>
      </CurvedHeader>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flexContainer}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}
        >
          <View style={[styles.body, { maxWidth: maxContentWidth }]}>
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

            {detail.bannerNotice ? (
              <MultichannelFeedback
                tone={detail.bannerNotice.tone}
                message={detail.bannerNotice.message}
              />
            ) : inlineNotice ? (
              <MultichannelFeedback tone="warning" message={inlineNotice} />
            ) : null}

            {detail.loading ? (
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
            ) : !thread || detail.threadDeleted ? (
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
                      fontSize: scaleFont(BASE_FONT_SIZES.rowTitle + 1, 'rowTitle'),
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
            ) : (
              <>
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
                  <View style={styles.postMetaRow}>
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

                    <Text
                      style={[
                        styles.postAuthorMeta,
                        {
                          color: colors.textSecondary,
                          fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                        },
                      ]}
                    >
                      {`${thread.autor_alias ?? 'Aprendiz EnSeñas'} · ${formatForumRelativeTime(thread.created_at)}${wasForumContentEdited(thread.created_at, thread.updated_at) ? ' · editado' : ''}`}
                    </Text>
                  </View>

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

                  <View
                    style={[styles.divider, { backgroundColor: colors.border }]}
                  />

                  <View style={styles.postActionsRow}>
                    <ForumVotePill
                      count={thread.votos_count}
                      activeVote={detail.threadVote}
                      disabled={thread.estado !== 'ACTIVO'}
                      onVote={handleVoteThread}
                    />

                    <View style={styles.postSecondaryActions}>
                      {isThreadAuthor ? (
                        <>
                          {threadEditCheck?.allowed ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Editar publicación"
                              onPress={() => {
                                triggerSelectionHaptic();
                                handleRequestEditThread();
                              }}
                              style={({ pressed }) => [
                                styles.smallActionBtn,
                                {
                                  backgroundColor: colors.primarySoft,
                                  borderColor: colors.primary,
                                  borderWidth,
                                  opacity: pressed ? 0.78 : 1,
                                },
                              ]}
                            >
                              <PencilSimple
                                size={16}
                                color={colors.primary}
                                weight="bold"
                              />
                              <Text
                                style={[
                                  styles.smallActionText,
                                  {
                                    color: colors.primary,
                                    fontSize: scaleFont(
                                      BASE_FONT_SIZES.label + 1,
                                      'label',
                                    ),
                                  },
                                ]}
                              >
                                Editar
                              </Text>
                            </Pressable>
                          ) : threadEditCheck?.reason === 'WINDOW_EXPIRED' ? (
                            <Text
                              style={[
                                styles.expiredLabel,
                                {
                                  color: colors.textSecondary,
                                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                                },
                              ]}
                            >
                              Edición cerrada (15 min)
                            </Text>
                          ) : null}

                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Eliminar publicación"
                            onPress={() => {
                              triggerSelectionHaptic();
                              setDeleteTarget({ kind: 'thread' });
                            }}
                            style={({ pressed }) => [
                              styles.smallActionBtn,
                              {
                                backgroundColor: colors.errorSoft,
                                borderColor: colors.error,
                                borderWidth,
                                opacity: pressed ? 0.78 : 1,
                              },
                            ]}
                          >
                            <Trash size={16} color={colors.error} weight="bold" />
                            <Text
                              style={[
                                styles.smallActionText,
                                {
                                  color: colors.error,
                                  fontSize: scaleFont(
                                    BASE_FONT_SIZES.label + 1,
                                    'label',
                                  ),
                                },
                              ]}
                            >
                              Eliminar
                            </Text>
                          </Pressable>
                        </>
                      ) : thread.estado === 'ACTIVO' ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={
                            detail.threadReported
                              ? 'Publicación reportada'
                              : 'Reportar publicación'
                          }
                          onPress={() => {
                            triggerSelectionHaptic();
                            if (!requireAuthOrPrompt('reportar esta publicación')) {
                              return;
                            }
                            if (detail.threadReported) {
                              setInlineNotice(
                                'Ya enviaste un reporte para esta publicación. Gracias por ayudar a cuidar el espacio.',
                              );
                              return;
                            }
                            setInlineNotice(null);
                            setReportTarget({ kind: 'thread' });
                          }}
                          style={({ pressed }) => [
                            styles.smallActionBtn,
                            {
                              backgroundColor: detail.threadReported
                                ? colors.warningSoft
                                : colors.chipNeutral,
                              borderColor: detail.threadReported
                                ? colors.warning
                                : colors.border,
                              borderWidth,
                              opacity: pressed ? 0.78 : 1,
                            },
                          ]}
                        >
                          <Flag
                            size={16}
                            color={
                              detail.threadReported
                                ? colors.warningText
                                : colors.textSecondary
                            }
                            weight={detail.threadReported ? 'fill' : 'regular'}
                          />
                          <Text
                            style={[
                              styles.smallActionText,
                              {
                                color: detail.threadReported
                                  ? colors.warningText
                                  : colors.textSecondary,
                                fontSize: scaleFont(
                                  BASE_FONT_SIZES.label + 1,
                                  'label',
                                ),
                              },
                            ]}
                          >
                            {detail.threadReported ? 'Reportado' : 'Reportar'}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                </View>

                <ForumThreadCommentsSection
                  visibleCommentCount={detail.visibleCommentCount}
                  commentTree={detail.commentTree}
                  threadIsActive={thread.estado === 'ACTIVO'}
                  currentUserId={detail.currentUserId}
                  isAuthenticated={detail.isAuthenticated}
                  commentVotes={detail.commentVotes}
                  reportedComments={detail.reportedComments}
                  hasMoreComments={detail.hasMoreComments}
                  loadingMoreComments={detail.loadingMoreComments}
                  onReply={handleRequestReplyToComment}
                  onVote={handleVoteComment}
                  onRequestEdit={handleRequestEditComment}
                  onRequestDelete={(c) =>
                    setDeleteTarget({ kind: 'comment', comment: c })
                  }
                  onRequestReport={(c, isReply) => {
                    const action = isReply
                      ? 'reportar esta respuesta'
                      : 'reportar este comentario';
                    if (!requireAuthOrPrompt(action)) {
                      return;
                    }
                    if (detail.reportedComments[c.id]) {
                      setInlineNotice(
                        isReply
                          ? 'Ya enviaste un reporte para esta respuesta. Gracias por ayudar a cuidar el espacio.'
                          : 'Ya enviaste un reporte para este comentario. Gracias por ayudar a cuidar el espacio.',
                      );
                      return;
                    }
                    setInlineNotice(null);
                    setReportTarget({ kind: 'comment', comment: c });
                  }}
                  onLoadMore={() => {
                    void detail.loadMoreComments();
                  }}
                />
              </>
            )}
          </View>
        </ScrollView>

        {thread && thread.estado === 'ACTIVO' ? (
          <ForumReplyDock
            isAuthenticated={detail.isAuthenticated}
            replyText={replyText}
            replyTarget={replyTarget}
            pedagogicalNotice={pedagogicalNotice}
            submitting={submittingReply}
            onChangeText={setReplyText}
            onCancelReply={() => setReplyTarget(null)}
            onRequireGuestAuth={() => setGuestModalAction('escribir un comentario')}
            onSubmit={handleSendReply}
          />
        ) : null}
      </KeyboardAvoidingView>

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
  headerSubtitle: {
    fontFamily: FONT_FAMILY.medium,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: SPACING.xxl,
  },
  body: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    gap: SPACING.md,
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
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  postMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.xs + 2,
  },
  tagPill: {
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 3,
  },
  tagPillText: {
    fontFamily: FONT_FAMILY.bold,
  },
  postAuthorMeta: {
    flexShrink: 1,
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
  },
  postActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  postSecondaryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  expiredLabel: {
    fontFamily: FONT_FAMILY.medium,
  },
  commentsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
    paddingTop: SPACING.xs,
  },
  commentsTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  emptyCommentsCard: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.lg,
    alignItems: 'center',
  },
  commentsList: {
    gap: SPACING.md,
  },
  commentBranch: {
    gap: SPACING.sm,
  },
  loadMoreCommentsRow: {
    paddingTop: SPACING.xs,
    alignItems: 'center',
  },
  smallActionBtn: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  smallActionText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
});

