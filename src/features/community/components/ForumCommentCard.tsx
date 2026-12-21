import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ArrowBendDownRight,
  EyeSlash,
  Flag,
  PencilSimple,
  Trash,
} from 'phosphor-react-native';
import type { ForumCommentView } from '@/data/repositories/communityRepository';
import type { TipoVoto } from '@/data/supabase/types';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  canEditForumContent,
  formatForumRelativeTime,
  wasForumContentEdited,
} from '../utils/forumRules';
import { ForumVotePill } from './ForumVotePill';

export interface ForumCommentCardProps {
  comment: ForumCommentView;
  isReply: boolean;
  currentUserId: string | null;
  isAuthenticated: boolean;
  canAcceptReply: boolean;
  activeVote: TipoVoto | null;
  alreadyReported: boolean;
  onReply?: (comment: ForumCommentView) => void;
  onVote: (commentId: string, tipoVoto: TipoVoto) => void;
  onRequestEdit: (comment: ForumCommentView) => void;
  onRequestDelete: (comment: ForumCommentView) => void;
  onRequestReport: (comment: ForumCommentView) => void;
}

export const ForumCommentCard = memo(function ForumCommentCard({
  comment,
  isReply,
  currentUserId,
  isAuthenticated,
  canAcceptReply,
  activeVote,
  alreadyReported,
  onReply,
  onVote,
  onRequestEdit,
  onRequestDelete,
  onRequestReport,
}: ForumCommentCardProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();

  const isAuthor = Boolean(currentUserId && comment.usuario_id === currentUserId);
  const isHiddenPreventive = comment.estado === 'OCULTO_PREVENTIVO';
  const editCheck = canEditForumContent({
    authorId: comment.usuario_id,
    currentUserId,
    isAuthenticated,
    estado: comment.estado,
    createdAt: comment.created_at,
  });
  const isEdited = wasForumContentEdited(comment.created_at, comment.updated_at);
  const relativeTime = formatForumRelativeTime(comment.created_at);

  return (
    <View
      style={[
        styles.commentCard,
        isReply && [
          styles.replyCommentCard,
          { borderLeftColor: colors.secondaryBorder },
        ],
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth,
        },
      ]}
    >
      <View style={styles.commentMetaRow}>
        <Text
          style={[
            styles.commentAuthor,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
            },
          ]}
        >
          {comment.autor_alias ?? 'Aprendiz EnSeñas'}
        </Text>
        <Text
          style={[
            styles.commentTime,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
            },
          ]}
        >
          {`${relativeTime}${isEdited ? ' · editado' : ''}`}
        </Text>
        {isHiddenPreventive ? (
          <View
            style={[
              styles.hiddenPill,
              {
                backgroundColor: colors.warningSoft,
                borderColor: colors.warning,
                borderWidth,
              },
            ]}
          >
            <EyeSlash size={12} color={colors.warningText} weight="bold" />
            <Text
              style={[
                styles.hiddenText,
                {
                  color: colors.warningText,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              En revisión
            </Text>
          </View>
        ) : null}
      </View>

      <Text
        selectable
        style={[
          styles.commentBody,
          {
            color: colors.textPrimary,
            fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
          },
        ]}
      >
        {comment.contenido}
      </Text>

      <View style={styles.commentFooter}>
        <ForumVotePill
          count={comment.votos_count}
          activeVote={activeVote}
          disabled={isHiddenPreventive}
          onVote={(tipo) => onVote(comment.id, tipo)}
        />

        <View style={styles.commentActions}>
          {!isReply && canAcceptReply && onReply ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Responder a ${comment.autor_alias ?? 'este comentario'}`}
              onPress={() => {
                triggerSelectionHaptic();
                onReply(comment);
              }}
              style={({ pressed }) => [
                styles.smallActionBtn,
                {
                  backgroundColor: colors.secondarySoft,
                  borderColor: colors.secondaryBorder,
                  borderWidth,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <ArrowBendDownRight
                size={16}
                color={colors.secondary}
                weight="bold"
              />
              <Text
                style={[
                  styles.smallActionText,
                  {
                    color: colors.secondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                Responder
              </Text>
            </Pressable>
          ) : null}

          {isAuthor ? (
            <>
              {editCheck.allowed ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Editar comentario"
                  onPress={() => {
                    triggerSelectionHaptic();
                    onRequestEdit(comment);
                  }}
                  style={({ pressed }) => [
                    styles.iconOnlyBtn,
                    {
                      backgroundColor: colors.primarySoft,
                      borderColor: colors.primary,
                      borderWidth,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}
                >
                  <PencilSimple size={16} color={colors.primary} weight="bold" />
                </Pressable>
              ) : null}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Eliminar comentario"
                onPress={() => {
                  triggerSelectionHaptic();
                  onRequestDelete(comment);
                }}
                style={({ pressed }) => [
                  styles.iconOnlyBtn,
                  {
                    backgroundColor: colors.errorSoft,
                    borderColor: colors.error,
                    borderWidth,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <Trash size={16} color={colors.error} weight="bold" />
              </Pressable>
            </>
          ) : !isHiddenPreventive ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                alreadyReported ? 'Comentario reportado' : 'Reportar comentario'
              }
              onPress={() => {
                triggerSelectionHaptic();
                onRequestReport(comment);
              }}
              style={({ pressed }) => [
                styles.iconOnlyBtn,
                {
                  backgroundColor: alreadyReported
                    ? colors.warningSoft
                    : colors.chipNeutral,
                  borderColor: alreadyReported ? colors.warning : colors.border,
                  borderWidth,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Flag
                size={16}
                color={alreadyReported ? colors.warningText : colors.textSecondary}
                weight={alreadyReported ? 'fill' : 'regular'}
              />
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  commentCard: {
    borderRadius: RADII.card,
    padding: SPACING.md,
    gap: SPACING.xs + 2,
  },
  replyCommentCard: {
    marginLeft: SPACING.md,
    borderLeftWidth: 3,
  },
  commentMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.xs + 2,
  },
  commentAuthor: {
    fontFamily: FONT_FAMILY.bold,
  },
  commentTime: {
    fontFamily: FONT_FAMILY.regular,
  },
  hiddenPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
  },
  hiddenText: {
    fontFamily: FONT_FAMILY.bold,
  },
  commentBody: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  commentActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.xs + 2,
  },
  commentFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    paddingTop: SPACING.xs,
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
  iconOnlyBtn: {
    minWidth: TOUCH_TARGET.minSize,
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
