import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ForumCommentView } from '@/data/repositories/communityRepository';
import type { TipoVoto } from '@/data/supabase/types';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import type { ForumCommentNode } from '../utils/forumRules';
import { ForumCommentCard } from './ForumCommentCard';

export interface ForumCommentBranchProps {
  node: ForumCommentNode<ForumCommentView>;
  threadIsActive: boolean;
  commentVotes: Record<string, TipoVoto>;
  onReply: (comment: ForumCommentView) => void;
  onVote: (commentId: string, vote: TipoVoto) => void;
  onOpenMenu: (comment: ForumCommentView, isReply: boolean) => void;
}

/**
 * Rama de comentario nivel 1 + respuestas nivel 2 con línea guía vertical
 * continua para diferenciar con claridad la jerarquía sin bordes pesados.
 */
export const ForumCommentBranch = memo(function ForumCommentBranch({
  node,
  threadIsActive,
  commentVotes,
  onReply,
  onVote,
  onOpenMenu,
}: ForumCommentBranchProps) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.commentBranch}>
      <ForumCommentCard
        comment={node.comment}
        isReply={false}
        canAcceptReply={threadIsActive && node.comment.estado === 'ACTIVO'}
        activeVote={commentVotes[node.comment.id] ?? null}
        onReply={onReply}
        onVote={onVote}
        onOpenMenu={onOpenMenu}
      />

      {node.replies.length > 0 ? (
        <View
          style={[
            styles.repliesRail,
            { borderLeftColor: colors.secondaryBorder },
          ]}
        >
          {node.replies.map((reply) => (
            <ForumCommentCard
              key={reply.id}
              comment={reply}
              isReply
              canAcceptReply={false}
              activeVote={commentVotes[reply.id] ?? null}
              onVote={onVote}
              onOpenMenu={onOpenMenu}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
});

export interface ForumThreadCommentsSectionProps {
  visibleCommentCount: number;
  commentTree: readonly ForumCommentNode<ForumCommentView>[];
  threadIsActive: boolean;
  commentVotes: Record<string, TipoVoto>;
  hasMoreComments: boolean;
  loadingMoreComments: boolean;
  onReply: (comment: ForumCommentView) => void;
  onVote: (commentId: string, vote: TipoVoto) => void;
  onOpenMenu: (comment: ForumCommentView, isReply: boolean) => void;
  onLoadMore: () => void;
}

export const ForumThreadCommentsSection = memo(function ForumThreadCommentsSection({
  visibleCommentCount,
  commentTree,
  threadIsActive,
  commentVotes,
  hasMoreComments,
  loadingMoreComments,
  onReply,
  onVote,
  onOpenMenu,
  onLoadMore,
}: ForumThreadCommentsSectionProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();

  return (
    <>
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
          {`Comentarios (${visibleCommentCount})`}
        </Text>
      </View>

      {commentTree.length === 0 ? (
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
      ) : (
        <View style={styles.commentsList}>
          {commentTree.map((node) => (
            <ForumCommentBranch
              key={node.comment.id}
              node={node}
              threadIsActive={threadIsActive}
              commentVotes={commentVotes}
              onReply={onReply}
              onVote={onVote}
              onOpenMenu={onOpenMenu}
            />
          ))}

          {hasMoreComments ? (
            <View style={styles.loadMoreCommentsRow}>
              <SecondaryButton
                label={
                  loadingMoreComments
                    ? 'Cargando comentarios...'
                    : 'Cargar más comentarios'
                }
                onPress={onLoadMore}
                disabled={loadingMoreComments}
              />
            </View>
          ) : null}
        </View>
      )}
    </>
  );
});

const styles = StyleSheet.create({
  commentsHeader: {
    paddingTop: SPACING.xs,
  },
  commentsTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  emptyCommentsCard: {
    borderRadius: RADII.card,
    padding: SPACING.lg,
    alignItems: 'center',
  },
  stateText: {
    textAlign: 'center',
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  commentsList: {
    gap: SPACING.md,
  },
  commentBranch: {
    gap: SPACING.sm,
  },
  repliesRail: {
    marginLeft: SPACING.md,
    paddingLeft: SPACING.sm,
    borderLeftWidth: 2,
    gap: SPACING.sm,
  },
  loadMoreCommentsRow: {
    marginTop: SPACING.xs,
  },
});
