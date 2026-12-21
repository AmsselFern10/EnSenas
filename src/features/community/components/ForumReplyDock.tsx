import React, { memo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PaperPlaneTilt, X } from 'phosphor-react-native';
import type { ForumCommentView } from '@/data/repositories/communityRepository';
import { IconButton } from '@/ui/components/IconButton';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import { FORUM_COMMENT_MAX_LENGTH } from '../utils/forumRules';

export interface ForumReplyDockProps {
  isAuthenticated: boolean;
  replyText: string;
  replyTarget: ForumCommentView | null;
  pedagogicalNotice: string | null;
  submitting: boolean;
  onChangeText: (value: string) => void;
  onCancelReply: () => void;
  onRequireGuestAuth: () => void;
  onSubmit: () => void;
}

export const ForumReplyDock = memo(function ForumReplyDock({
  isAuthenticated,
  replyText,
  replyTarget,
  pedagogicalNotice,
  submitting,
  onChangeText,
  onCancelReply,
  onRequireGuestAuth,
  onSubmit,
}: ForumReplyDockProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();

  return (
    <View
      style={[
        styles.replyDock,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: borderWidth,
        },
      ]}
    >
      {replyTarget ? (
        <View
          accessibilityLiveRegion="polite"
          style={[
            styles.replyingBanner,
            {
              backgroundColor: colors.secondarySoft,
              borderColor: colors.secondaryBorder,
              borderWidth,
            },
          ]}
        >
          <Text
            numberOfLines={1}
            style={[
              styles.replyingText,
              {
                color: colors.secondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              },
            ]}
          >
            {`Respondiendo a ${replyTarget.autor_alias ?? 'comentario'}`}
          </Text>
          <IconButton
            accessibilityLabel="Cancelar respuesta"
            onPress={onCancelReply}
          >
            <X size={16} color={colors.secondary} weight="bold" />
          </IconButton>
        </View>
      ) : null}

      {pedagogicalNotice ? (
        <MultichannelFeedback tone="info" message={pedagogicalNotice} />
      ) : null}

      <View style={styles.replyInputRow}>
        <TextInput
          accessibilityLabel={
            replyTarget
              ? `Responder a ${replyTarget.autor_alias ?? 'comentario'}`
              : 'Escribir comentario en el hilo'
          }
          value={replyText}
          onChangeText={onChangeText}
          onFocus={() => {
            if (!isAuthenticated) {
              onRequireGuestAuth();
            }
          }}
          placeholder={
            isAuthenticated
              ? replyTarget
                ? 'Escribe tu respuesta (máx. 2 niveles)...'
                : 'Escribe un comentario respetuoso...'
              : 'Inicia sesión para comentar en el foro...'
          }
          placeholderTextColor={colors.textSecondary}
          maxLength={FORUM_COMMENT_MAX_LENGTH}
          multiline
          style={[
            styles.replyInput,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderWidth,
              color: colors.textPrimary,
            },
          ]}
        />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Enviar comentario"
          disabled={submitting}
          onPress={onSubmit}
          style={({ pressed }) => [
            styles.sendBtn,
            {
              backgroundColor: colors.primary,
              opacity: submitting ? 0.5 : pressed ? 0.8 : 1,
            },
          ]}
        >
          {submitting ? (
            <ActivityIndicator size="small" color={colors.onPrimary} />
          ) : (
            <PaperPlaneTilt
              size={20}
              color={colors.onPrimary}
              weight="fill"
            />
          )}
        </Pressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  replyDock: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    gap: SPACING.xs + 2,
  },
  replyingBanner: {
    borderRadius: RADII.button,
    paddingLeft: SPACING.md,
    paddingRight: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  replyingText: {
    flex: 1,
    fontFamily: FONT_FAMILY.semiBold,
  },
  replyInputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.sm,
  },
  replyInput: {
    flex: 1,
    minHeight: TOUCH_TARGET.minSize,
    maxHeight: 110,
    borderRadius: RADII.button,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontFamily: FONT_FAMILY.regular,
    fontSize: BASE_FONT_SIZES.inputMin,
  },
  sendBtn: {
    width: TOUCH_TARGET.minSize,
    height: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
