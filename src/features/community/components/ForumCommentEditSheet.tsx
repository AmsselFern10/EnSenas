import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import type { ForumActionResult } from '../hooks/useForumFeed';
import {
  FORUM_COMMENT_MAX_LENGTH,
  validateCommentDraft,
} from '../utils/forumRules';

interface ForumCommentEditSheetProps {
  visible: boolean;
  initialContent: string;
  remainingEditMinutes?: number | null;
  onClose: () => void;
  onSubmit: (contenido: string) => Promise<ForumActionResult | boolean>;
}

export const ForumCommentEditSheet = memo(function ForumCommentEditSheet({
  visible,
  initialContent,
  remainingEditMinutes = null,
  onClose,
  onSubmit,
}: ForumCommentEditSheetProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const [content, setContent] = useState(initialContent);
  const [showError, setShowError] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const lockRef = useRef(false);

  useEffect(() => {
    if (visible) {
      setContent(initialContent);
      setShowError(false);
      setSubmitError(null);
      setConfirmDiscard(false);
      setSubmitting(false);
      lockRef.current = false;
    }
  }, [initialContent, visible]);

  const validation = useMemo(() => validateCommentDraft(content), [content]);
  const isDirty = useMemo(
    () => content.trim() !== initialContent.trim(),
    [content, initialContent],
  );

  const handleRequestClose = () => {
    if (submitting) return;
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  const handleConfirm = async () => {
    if (lockRef.current || submitting || !isDirty) return;
    setShowError(true);
    setSubmitError(null);
    if (!validation.valid) return;

    lockRef.current = true;
    setSubmitting(true);
    try {
      const result = await onSubmit(validation.sanitizedContent);
      const ok = typeof result === 'boolean' ? result : result.ok;
      if (ok) {
        setConfirmDiscard(false);
        onClose();
      } else {
        setSubmitError(
          typeof result === 'object' && result.error
            ? result.error
            : 'No pudimos guardar los cambios de tu comentario. Intenta de nuevo.',
        );
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'No pudimos guardar los cambios de tu comentario.',
      );
    } finally {
      lockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={handleRequestClose}
      title="Editar comentario"
      scrollable={false}
      footer={
        confirmDiscard ? (
          <View style={styles.footerActions}>
            <MultichannelFeedback
              tone="warning"
              message="Tienes cambios sin guardar. ¿Deseas descartarlos?"
            />
            <PrimaryButton
              label="Seguir editando"
              onPress={() => setConfirmDiscard(false)}
            />
            <SecondaryButton
              label="Descartar cambios"
              onPress={() => {
                setConfirmDiscard(false);
                onClose();
              }}
            />
          </View>
        ) : (
          <View style={styles.footerActions}>
            <PrimaryButton
              label="Guardar cambios"
              onPress={handleConfirm}
              loading={submitting}
              disabled={!isDirty}
            />
            <SecondaryButton
              label="Cancelar"
              onPress={handleRequestClose}
              disabled={submitting}
            />
          </View>
        )
      }
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardWrap}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          {submitError ? (
            <View accessibilityRole="alert" accessibilityLiveRegion="assertive">
              <MultichannelFeedback tone="error" message={submitError} />
            </View>
          ) : null}

          {remainingEditMinutes !== null ? (
            <MultichannelFeedback
              tone="info"
              message={`Te quedan aproximadamente ${remainingEditMinutes} min para editar este comentario.`}
            />
          ) : null}

          <View style={styles.labelRow}>
            <Text
              nativeID="forum-comment-edit-label"
              style={[
                styles.label,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                },
              ]}
            >
              Tu comentario
            </Text>
            <Text
              style={[
                styles.counterText,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {`${content.trim().length}/${FORUM_COMMENT_MAX_LENGTH}`}
            </Text>
          </View>

          <TextInput
            accessibilityLabel="Editar comentario"
            accessibilityLabelledBy="forum-comment-edit-label"
            value={content}
            onChangeText={(value) => {
              setContent(value);
              if (submitError) setSubmitError(null);
              if (confirmDiscard) setConfirmDiscard(false);
            }}
            placeholder="Actualiza tu comentario..."
            placeholderTextColor={colors.textSecondary}
            multiline
            textAlignVertical="top"
            maxLength={FORUM_COMMENT_MAX_LENGTH}
            style={[
              styles.textarea,
              {
                backgroundColor: colors.background,
                borderColor:
                  showError && validation.error ? colors.error : colors.border,
                borderWidth,
                color: colors.textPrimary,
              },
            ]}
          />

          {showError && validation.error ? (
            <Text
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={[
                styles.errorText,
                {
                  color: colors.error,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              {validation.error}
            </Text>
          ) : null}

          {validation.pedagogicalNotice ? (
            <MultichannelFeedback
              tone="info"
              message={validation.pedagogicalNotice}
            />
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </BottomSheetModal>
  );
});

const styles = StyleSheet.create({
  keyboardWrap: {
    flexShrink: 1,
  },
  content: {
    gap: SPACING.sm + 2,
    paddingBottom: SPACING.xs,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  label: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  counterText: {
    fontFamily: FONT_FAMILY.regular,
    fontVariant: ['tabular-nums'],
  },
  textarea: {
    minHeight: 112,
    borderRadius: RADII.button,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    fontFamily: FONT_FAMILY.regular,
    fontSize: BASE_FONT_SIZES.inputMin,
    lineHeight: LINE_HEIGHTS.body,
  },
  errorText: {
    fontFamily: FONT_FAMILY.medium,
  },
  footerActions: {
    gap: SPACING.sm,
  },
});
