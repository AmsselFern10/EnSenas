import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ArrowBendDownRight,
  DotsThree,
  EyeSlash,
} from 'phosphor-react-native';
import type { ForumCommentView } from '@/data/repositories/communityRepository';
import type { TipoVoto } from '@/data/supabase/types';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  FORUM_DEFAULT_AUTHOR_ALIAS,
  formatForumRelativeTime,
  wasForumContentEdited,
} from '../utils/forumRules';
import { ForumVotePill } from './ForumVotePill';

export interface ForumCommentCardProps {
  comment: ForumCommentView;
  isReply: boolean;
  canAcceptReply: boolean;
  activeVote: TipoVoto | null;
  onReply?: (comment: ForumCommentView) => void;
  onVote: (commentId: string, tipoVoto: TipoVoto) => void;
  onOpenMenu: (comment: ForumCommentView, isReply: boolean) => void;
}

export const ForumCommentCard = memo(function ForumCommentCard({
  comment,
  isReply,
  canAcceptReply,
  activeVote,
  onReply,
  onVote,
  onOpenMenu,
}: ForumCommentCardProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();

  const isHiddenPreventive = comment.estado === 'OCULTO_PREVENTIVO';
  const isEdited = wasForumContentEdited(comment.created_at, comment.updated_at);
  const relativeTime = formatForumRelativeTime(comment.created_at);
  const authorAlias = comment.autor_alias ?? FORUM_DEFAULT_AUTHOR_ALIAS;

  return (
    <View
      style={[
        styles.commentCard,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth,
        },
        isReply && styles.replyCard,
      ]}
    >
      <View style={styles.commentMetaRow}>
        <View style={styles.commentMetaLeft}>
          <Text
            numberOfLines={1}
            style={[
              styles.commentAuthor,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              },
            ]}
          >
            {authorAlias}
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
            {`· ${relativeTime}${isEdited ? ' · editado' : ''}`}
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

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Opciones de ${isReply ? 'la respuesta' : 'el comentario'} de ${authorAlias}`}
          hitSlop={4}
          onPress={() => {
            triggerSelectionHaptic();
            onOpenMenu(comment, isReply);
          }}
          style={({ pressed }) => [
            styles.menuBtn,
            { opacity: pressed ? 0.65 : 1 },
          ]}
        >
          <DotsThree size={22} color={colors.textSecondary} weight="bold" />
        </Pressable>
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

        {!isReply && canAcceptReply && onReply ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Responder a ${authorAlias}`}
            onPress={() => {
              triggerSelectionHaptic();
              onReply(comment);
            }}
            style={({ pressed }) => [
              styles.replyActionBtn,
              { opacity: pressed ? 0.68 : 1 },
            ]}
          >
            <ArrowBendDownRight
              size={16}
              color={colors.secondary}
              weight="bold"
            />
            <Text
              style={[
                styles.replyActionText,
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
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  commentCard: {
    borderRadius: RADII.card,
    paddingLeft: SPACING.md,
    paddingRight: SPACING.xs,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.sm + 2,
    gap: SPACING.xs,
  },
  replyCard: {
    borderRadius: RADII.button,
  },
  commentMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  commentMetaLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  commentAuthor: {
    fontFamily: FONT_FAMILY.bold,
    flexShrink: 1,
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
  menuBtn: {
    width: TOUCH_TARGET.minSize,
    height: TOUCH_TARGET.minSize,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentBody: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
    paddingRight: SPACING.md - SPACING.xs,
  },
  commentFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    flexWrap: 'wrap',
    gap: SPACING.md,
    paddingTop: SPACING.xs,
    paddingRight: SPACING.md - SPACING.xs,
  },
  replyActionBtn: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  replyActionText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
});
