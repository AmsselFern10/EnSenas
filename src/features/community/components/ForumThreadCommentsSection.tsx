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

export interface ForumThreadCommentsSectionProps {
  visibleCommentCount: number;
  commentTree: readonly ForumCommentNode<ForumCommentView>[];
  threadIsActive: boolean;
  currentUserId: string | null;
  isAuthenticated: boolean;
  commentVotes: Record<string, TipoVoto>;
  reportedComments: Record<string, boolean>;
  hasMoreComments: boolean;
  loadingMoreComments: boolean;
  onReply: (comment: ForumCommentView) => void;
  onVote: (commentId: string, vote: TipoVoto) => void;
  onRequestEdit: (comment: ForumCommentView) => void;
  onRequestDelete: (comment: ForumCommentView) => void;
  onRequestReport: (comment: ForumCommentView, isReply: boolean) => void;
  onLoadMore: () => void;
}

export const ForumThreadCommentsSection = memo(function ForumThreadCommentsSection({
  visibleCommentCount,
  commentTree,
  threadIsActive,
  currentUserId,
  isAuthenticated,
  commentVotes,
  reportedComments,
  hasMoreComments,
  loadingMoreComments,
  onReply,
  onVote,
  onRequestEdit,
  onRequestDelete,
  onRequestReport,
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
            <View key={node.comment.id} style={styles.commentBranch}>
              <ForumCommentCard
                comment={node.comment}
                isReply={false}
                currentUserId={currentUserId}
                isAuthenticated={isAuthenticated}
                canAcceptReply={
                  threadIsActive && node.comment.estado === 'ACTIVO'
                }
                activeVote={commentVotes[node.comment.id] ?? null}
                alreadyReported={Boolean(reportedComments[node.comment.id])}
                onReply={onReply}
                onVote={onVote}
                onRequestEdit={onRequestEdit}
                onRequestDelete={onRequestDelete}
                onRequestReport={(c) => onRequestReport(c, false)}
              />

              {node.replies.map((reply) => (
                <ForumCommentCard
                  key={reply.id}
                  comment={reply}
                  isReply
                  currentUserId={currentUserId}
                  isAuthenticated={isAuthenticated}
                  canAcceptReply={false}
                  activeVote={commentVotes[reply.id] ?? null}
                  alreadyReported={Boolean(reportedComments[reply.id])}
                  onVote={onVote}
                  onRequestEdit={onRequestEdit}
                  onRequestDelete={onRequestDelete}
                  onRequestReport={(c) => onRequestReport(c, true)}
                />
              ))}
            </View>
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
  loadMoreCommentsRow: {
    marginTop: SPACING.xs,
  },
});
