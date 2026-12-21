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
import { CheckCircle, Flag } from 'phosphor-react-native';
import type { MotivoReporte } from '@/data/supabase/types';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import type { ForumActionResult } from '../hooks/useForumFeed';
import {
  FORUM_REPORT_DETAIL_MAX_LENGTH,
  FORUM_REPORT_REASONS,
  validateReportDetail,
} from '../utils/forumRules';

interface ForumReportModalProps {
  visible: boolean;
  targetTypeLabel: string;
  onClose: () => void;
  onSubmitReport: (
    motivo: MotivoReporte,
    detalle?: string | null,
  ) => Promise<ForumActionResult | boolean>;
}

export const ForumReportModal = memo(function ForumReportModal({
  visible,
  targetTypeLabel,
  onClose,
  onSubmitReport,
}: ForumReportModalProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [selectedReason, setSelectedReason] =
    useState<MotivoReporte>('LENGUAJE_OFENSIVO');
  const [detail, setDetail] = useState('');
  const [showError, setShowError] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [focusedReason, setFocusedReason] = useState<MotivoReporte | null>(null);
  const submitLockRef = useRef(false);

  useEffect(() => {
    if (visible) {
      setSelectedReason('LENGUAJE_OFENSIVO');
      setDetail('');
      setShowError(false);
      setSubmitError(null);
      setSubmitting(false);
      submitLockRef.current = false;
    }
  }, [visible]);

  const detailValidation = useMemo(
    () => validateReportDetail(selectedReason, detail),
    [detail, selectedReason],
  );

  const handleConfirm = async () => {
    if (submitLockRef.current || submitting) return;
    setShowError(true);
    setSubmitError(null);
    if (!detailValidation.valid) return;

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const result = await onSubmitReport(
        selectedReason,
        detailValidation.sanitizedDetail,
      );
      const ok = typeof result === 'boolean' ? result : result.ok;
      if (ok) {
        onClose();
      } else {
        setSubmitError(
          typeof result === 'object' && result.error
            ? result.error
            : 'No pudimos enviar tu reporte en este momento. Intenta de nuevo.',
        );
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'No pudimos enviar tu reporte en este momento.',
      );
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title={`Reportar ${targetTypeLabel}`}
      scrollable={false}
      footer={
        <View style={styles.footerActions}>
          <PrimaryButton
            label="Enviar reporte"
            onPress={handleConfirm}
            loading={submitting}
            icon={<Flag size={18} color={colors.onPrimary} weight="bold" />}
          />
          <SecondaryButton
            label="Cancelar"
            onPress={onClose}
            disabled={submitting}
          />
        </View>
      }
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardWrap}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}
        >
          {submitError ? (
            <View accessibilityRole="alert" accessibilityLiveRegion="assertive">
              <MultichannelFeedback tone="error" message={submitError} />
            </View>
          ) : null}

          <Text
            style={[
              styles.lead,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
              },
            ]}
          >
            Elige el motivo que mejor describe la situación. Si 3 personas distintas reportan este contenido, se oculta automáticamente para revisión.
          </Text>

          <View accessibilityRole="radiogroup" style={styles.optionsList}>
            {FORUM_REPORT_REASONS.map((reason) => {
              const selected = selectedReason === reason.value;
              const focused = focusedReason === reason.value;
              return (
                <Pressable
                  key={reason.value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${reason.label}. ${reason.helper}`}
                  onFocus={() => setFocusedReason(reason.value)}
                  onBlur={() => setFocusedReason(null)}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setSelectedReason(reason.value);
                    if (submitError) setSubmitError(null);
                  }}
                  style={({ pressed }) => [
                    styles.optionCard,
                    {
                      backgroundColor: selected
                        ? colors.primarySoft
                        : colors.background,
                      borderColor: focused || selected ? colors.primary : colors.border,
                      borderWidth:
                        focused || selected ? Math.max(borderWidth, 2) : borderWidth,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <View style={styles.optionTextCol}>
                    <Text
                      style={[
                        styles.optionTitle,
                        {
                          color: colors.textPrimary,
                          fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                        },
                      ]}
                    >
                      {reason.label}
                    </Text>
                    <Text
                      style={[
                        styles.optionHelper,
                        {
                          color: colors.textSecondary,
                          fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                        },
                      ]}
                    >
                      {reason.helper}
                    </Text>
                  </View>
                  {selected ? (
                    <CheckCircle size={20} color={colors.primary} weight="fill" />
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          {selectedReason === 'OTRO' ? (
            <View style={styles.detailGroup}>
              <View style={styles.detailLabelRow}>
                <Text
                  nativeID="forum-report-detail-label"
                  style={[
                    styles.detailLabel,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                    },
                  ]}
                >
                  Cuéntanos brevemente qué ocurrió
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
                  {`${detail.trim().length}/${FORUM_REPORT_DETAIL_MAX_LENGTH}`}
                </Text>
              </View>
              <TextInput
                accessibilityLabel="Detalle del motivo del reporte"
                accessibilityLabelledBy="forum-report-detail-label"
                value={detail}
                onChangeText={(value) => {
                  setDetail(value);
                  if (submitError) setSubmitError(null);
                }}
                placeholder="Describe el problema con respeto (mínimo 5 caracteres)..."
                placeholderTextColor={colors.textSecondary}
                multiline
                textAlignVertical="top"
                maxLength={FORUM_REPORT_DETAIL_MAX_LENGTH}
                style={[
                  styles.detailInput,
                  {
                    backgroundColor: colors.background,
                    borderColor:
                      showError && detailValidation.error
                        ? colors.error
                        : colors.border,
                    borderWidth,
                    color: colors.textPrimary,
                  },
                ]}
              />
              {showError && detailValidation.error ? (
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
                  {detailValidation.error}
                </Text>
              ) : null}
            </View>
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
  scrollContent: {
    gap: SPACING.md,
    paddingBottom: SPACING.xs,
  },
  lead: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  optionsList: {
    gap: SPACING.sm,
  },
  optionCard: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  optionTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  optionTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    lineHeight: LINE_HEIGHTS.body,
  },
  optionHelper: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.compact,
  },
  detailGroup: {
    gap: SPACING.xs + 2,
  },
  detailLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  detailLabel: {
    flex: 1,
    fontFamily: FONT_FAMILY.semiBold,
  },
  counterText: {
    fontFamily: FONT_FAMILY.regular,
    fontVariant: ['tabular-nums'],
  },
  detailInput: {
    minHeight: 88,
    borderRadius: RADII.button,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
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
