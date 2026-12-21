import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { EtiquetaForo } from '@/data/supabase/types';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import type { ForumActionResult } from '../hooks/useForumFeed';
import {
  FORUM_BODY_MAX_LENGTH,
  FORUM_TAG_DEFINITIONS,
  FORUM_TITLE_MAX_LENGTH,
  validateThreadDraft,
} from '../utils/forumRules';

interface ForumThreadFormSheetProps {
  visible: boolean;
  mode: 'create' | 'edit';
  initialTitle?: string;
  initialBody?: string;
  initialTag?: EtiquetaForo;
  remainingEditMinutes?: number | null;
  onClose: () => void;
  onSubmit: (input: {
    titulo: string;
    cuerpo: string;
    etiqueta: EtiquetaForo;
  }) => Promise<ForumActionResult | boolean>;
}

/**
 * Hoja inferior 4.0E (`--ease-sheet`):
 * Crear nueva publicación comunitaria o editar una publicación propia dentro de
 * los primeros 15 minutos, con validación léxica pedagógica no punitiva.
 */
export const ForumThreadFormSheet = memo(function ForumThreadFormSheet({
  visible,
  mode,
  initialTitle = '',
  initialBody = '',
  initialTag = 'COMUNIDAD',
  remainingEditMinutes = null,
  onClose,
  onSubmit,
}: ForumThreadFormSheetProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();

  const [titulo, setTitulo] = useState(initialTitle);
  const [cuerpo, setCuerpo] = useState(initialBody);
  const [etiqueta, setEtiqueta] = useState<EtiquetaForo>(initialTag);
  const [showErrors, setShowErrors] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [focusedTag, setFocusedTag] = useState<EtiquetaForo | null>(null);
  const submitLockRef = useRef(false);

  useEffect(() => {
    if (visible) {
      setTitulo(initialTitle);
      setCuerpo(initialBody);
      setEtiqueta(initialTag);
      setShowErrors(false);
      setSubmitError(null);
      setConfirmDiscard(false);
      setSubmitting(false);
      submitLockRef.current = false;
    }
  }, [initialBody, initialTag, initialTitle, visible]);

  const validation = useMemo(
    () => validateThreadDraft({ titulo, cuerpo, etiqueta }),
    [cuerpo, etiqueta, titulo],
  );

  const isDirty = useMemo(
    () =>
      titulo.trim() !== initialTitle.trim() ||
      cuerpo.trim() !== initialBody.trim() ||
      etiqueta !== initialTag,
    [cuerpo, etiqueta, initialBody, initialTag, initialTitle, titulo],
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
    if (submitLockRef.current || submitting) return;
    if (mode === 'edit' && !isDirty) return;
    setShowErrors(true);
    setSubmitError(null);
    if (!validation.valid) return;

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const result = await onSubmit({
        titulo: validation.sanitizedTitle,
        cuerpo: validation.sanitizedBody,
        etiqueta,
      });
      const ok = typeof result === 'boolean' ? result : result.ok;
      if (ok) {
        setConfirmDiscard(false);
        onClose();
      } else {
        setSubmitError(
          typeof result === 'object' && result.error
            ? result.error
            : 'No pudimos guardar tu publicación. Revisa tu conexión e intenta de nuevo.',
        );
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'No pudimos guardar tu publicación. Intenta de nuevo.',
      );
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const titleLabel =
    mode === 'edit' ? 'Editar publicación' : 'Nueva publicación';
  const submitLabel = mode === 'edit' ? 'Guardar cambios' : 'Publicar en el foro';

  return (
    <BottomSheetModal
      visible={visible}
      onClose={handleRequestClose}
      title={titleLabel}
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
              label={submitLabel}
              onPress={handleConfirm}
              loading={submitting}
              disabled={mode === 'edit' && !isDirty}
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
          contentContainerStyle={styles.formScroll}
        >
          {submitError ? (
            <View accessibilityRole="alert" accessibilityLiveRegion="assertive">
              <MultichannelFeedback tone="error" message={submitError} />
            </View>
          ) : null}

          {mode === 'edit' && remainingEditMinutes !== null ? (
            <MultichannelFeedback
              tone="info"
              message={`Te quedan aproximadamente ${remainingEditMinutes} min para editar esta publicación.`}
            />
          ) : null}

          <View style={styles.fieldGroup}>
            <Text
              style={[
                styles.label,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                },
              ]}
            >
              Tema
            </Text>
            <View accessibilityRole="radiogroup" style={styles.chipsWrap}>
              {FORUM_TAG_DEFINITIONS.map((tag) => {
                const selected = etiqueta === tag.value;
                const focused = focusedTag === tag.value;
                return (
                  <Pressable
                    key={tag.value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={`${tag.label}. ${tag.description}`}
                    onFocus={() => setFocusedTag(tag.value)}
                    onBlur={() => setFocusedTag(null)}
                    onPress={() => {
                      triggerSelectionHaptic();
                      setEtiqueta(tag.value);
                    }}
                    style={({ pressed }) => [
                      styles.tagChip,
                      {
                        backgroundColor: selected
                          ? colors.primarySoft
                          : colors.chipNeutral,
                        borderColor:
                          focused || selected ? colors.primary : colors.border,
                        borderWidth:
                          focused || selected ? Math.max(borderWidth, 2) : borderWidth,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tagChipText,
                        {
                          color: selected
                            ? colors.primary
                            : colors.chipNeutralText,
                          fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                        },
                      ]}
                    >
                      {tag.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text
                nativeID="forum-thread-title-label"
                style={[
                  styles.label,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                  },
                ]}
              >
                Título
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
                {`${titulo.trim().length}/${FORUM_TITLE_MAX_LENGTH}`}
              </Text>
            </View>
            <TextInput
              accessibilityLabel="Título de la publicación"
              accessibilityLabelledBy="forum-thread-title-label"
              value={titulo}
              onChangeText={(value) => {
                setTitulo(value);
                if (submitError) setSubmitError(null);
                if (confirmDiscard) setConfirmDiscard(false);
              }}
              placeholder="Ej. ¿Cómo practican la diferencia entre HOLA y ADIÓS?"
              placeholderTextColor={colors.textSecondary}
              maxLength={FORUM_TITLE_MAX_LENGTH}
              style={[
                styles.input,
                {
                  backgroundColor: colors.background,
                  borderColor:
                    showErrors && validation.errors.titulo
                      ? colors.error
                      : colors.border,
                  borderWidth,
                  color: colors.textPrimary,
                },
              ]}
            />
            {showErrors && validation.errors.titulo ? (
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
                {validation.errors.titulo}
              </Text>
            ) : null}
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text
                nativeID="forum-thread-body-label"
                style={[
                  styles.label,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                  },
                ]}
              >
                Mensaje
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
                {`${cuerpo.trim().length}/${FORUM_BODY_MAX_LENGTH}`}
              </Text>
            </View>
            <TextInput
              accessibilityLabel="Mensaje de la publicación"
              accessibilityLabelledBy="forum-thread-body-label"
              value={cuerpo}
              onChangeText={(value) => {
                setCuerpo(value);
                if (submitError) setSubmitError(null);
                if (confirmDiscard) setConfirmDiscard(false);
              }}
              placeholder="Comparte tu duda, consejo o experiencia con respeto..."
              placeholderTextColor={colors.textSecondary}
              multiline
              textAlignVertical="top"
              maxLength={FORUM_BODY_MAX_LENGTH}
              style={[
                styles.textarea,
                {
                  backgroundColor: colors.background,
                  borderColor:
                    showErrors && validation.errors.cuerpo
                      ? colors.error
                      : colors.border,
                  borderWidth,
                  color: colors.textPrimary,
                },
              ]}
            />
            {showErrors && validation.errors.cuerpo ? (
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
                {validation.errors.cuerpo}
              </Text>
            ) : null}
          </View>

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
  formScroll: {
    gap: SPACING.md,
    paddingBottom: SPACING.xs,
  },
  fieldGroup: {
    gap: SPACING.xs + 2,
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
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  tagChip: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagChipText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  input: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontFamily: FONT_FAMILY.regular,
    fontSize: BASE_FONT_SIZES.inputMin,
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
