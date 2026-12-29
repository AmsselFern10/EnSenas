import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PaperPlaneTilt, WifiSlash, X } from 'phosphor-react-native';
import type { ForumCommentView } from '@/data/repositories/communityRepository';
import { IconButton } from '@/ui/components/IconButton';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import {
  checkPedagogicalLexicon,
  FORUM_COMMENT_MAX_LENGTH,
} from '../utils/forumRules';

export interface ForumReplyDockProps {
  isAuthenticated: boolean;
  isOnline: boolean;
  replyTarget: ForumCommentView | null;
  submitting: boolean;
  onCancelReply: () => void;
  onRequireGuestAuth: () => void;
  onSubmitText: (text: string) => Promise<boolean>;
}

/**
 * Barra inferior de respuesta con estado de borrador aislado (`draft`) para
 * que teclear nunca re-renderice la lista virtualizada de comentarios.
 */
export const ForumReplyDock = memo(function ForumReplyDock({
  isAuthenticated,
  isOnline,
  replyTarget,
  submitting,
  onCancelReply,
  onRequireGuestAuth,
  onSubmitText,
}: ForumReplyDockProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [draft, setDraft] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const prevReplyTargetIdRef = useRef<string | null>(null);

  useEffect(() => {
    const nextId = replyTarget?.id ?? null;
    if (nextId && nextId !== prevReplyTargetIdRef.current && isAuthenticated) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
      prevReplyTargetIdRef.current = nextId;
      return () => clearTimeout(timer);
    }
    prevReplyTargetIdRef.current = nextId;
    return undefined;
  }, [isAuthenticated, replyTarget?.id]);

  const pedagogicalNotice = useMemo(
    () => checkPedagogicalLexicon(draft),
    [draft],
  );

  const canSend =
    isAuthenticated && isOnline && !submitting && draft.trim().length > 0;

  const handleSend = useCallback(async () => {
    if (!isAuthenticated) {
      triggerSelectionHaptic();
      onRequireGuestAuth();
      return;
    }
    if (!isOnline || submitting || draft.trim().length === 0) {
      return;
    }
    triggerSelectionHaptic();
    const ok = await onSubmitText(draft);
    if (ok) {
      setDraft('');
    }
  }, [
    draft,
    isAuthenticated,
    isOnline,
    onRequireGuestAuth,
    onSubmitText,
    submitting,
    triggerSelectionHaptic,
  ]);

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
            onPress={() => {
              triggerSelectionHaptic();
              onCancelReply();
            }}
          >
            <X size={16} color={colors.secondary} weight="bold" />
          </IconButton>
        </View>
      ) : null}

      {!isOnline && isAuthenticated ? (
        <View style={styles.offlineHintRow}>
          <WifiSlash size={14} color={colors.textSecondary} weight="bold" />
          <Text
            style={[
              styles.offlineHintText,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            Sin conexión. Tu borrador se conservará hasta que vuelva la red.
          </Text>
        </View>
      ) : null}

      {pedagogicalNotice ? (
        <MultichannelFeedback tone="info" message={pedagogicalNotice} />
      ) : null}

      <View style={styles.replyInputRow}>
        <TextInput
          ref={inputRef}
          accessibilityLabel={
            replyTarget
              ? `Responder a ${replyTarget.autor_alias ?? 'comentario'}`
              : 'Escribir comentario en el hilo'
          }
          value={draft}
          onChangeText={setDraft}
          onFocus={() => {
            setInputFocused(true);
            if (!isAuthenticated) {
              onRequireGuestAuth();
            }
          }}
          onBlur={() => setInputFocused(false)}
          placeholder={
            isAuthenticated
              ? replyTarget
                ? 'Escribe tu respuesta...'
                : 'Escribe un comentario respetuoso...'
              : 'Inicia sesión para comentar...'
          }
          placeholderTextColor={colors.textSecondary}
          maxFontSizeMultiplier={1.35}
          maxLength={FORUM_COMMENT_MAX_LENGTH}
          multiline
          style={[
            styles.replyInput,
            {
              backgroundColor: colors.background,
              borderColor: inputFocused ? colors.primary : colors.border,
              borderWidth: inputFocused ? Math.max(borderWidth, 2) : borderWidth,
              color: colors.textPrimary,
            },
          ]}
        />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Enviar comentario"
          accessibilityState={{ disabled: !canSend && isAuthenticated }}
          disabled={isAuthenticated && !canSend}
          onPress={() => {
            void handleSend();
          }}
          style={({ pressed }) => [
            styles.sendBtn,
            {
              backgroundColor:
                canSend || !isAuthenticated
                  ? colors.primary
                  : colors.chipNeutral,
              opacity: submitting ? 0.6 : pressed ? 0.8 : 1,
            },
          ]}
        >
          {submitting ? (
            <ActivityIndicator size="small" color={colors.onPrimary} />
          ) : (
            <PaperPlaneTilt
              size={20}
              color={
                canSend || !isAuthenticated
                  ? colors.onPrimary
                  : colors.textSecondary
              }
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
  offlineHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  offlineHintText: {
    flex: 1,
    fontFamily: FONT_FAMILY.medium,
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
