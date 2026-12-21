import React, { memo, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Trash } from 'phosphor-react-native';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import type { ForumActionResult } from '../hooks/useForumFeed';

interface ForumConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: () => Promise<ForumActionResult | boolean>;
}

export const ForumConfirmModal = memo(function ForumConfirmModal({
  visible,
  title,
  message,
  confirmLabel = 'Eliminar',
  onClose,
  onConfirm,
}: ForumConfirmModalProps) {
  const { colors, scaleFont } = useAppTheme();
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const lockRef = useRef(false);

  useEffect(() => {
    if (visible) {
      setLoading(false);
      setErrorMessage(null);
      lockRef.current = false;
    }
  }, [visible]);

  const handleConfirm = async () => {
    if (lockRef.current || loading) return;
    lockRef.current = true;
    setErrorMessage(null);
    setLoading(true);
    try {
      const result = await onConfirm();
      const ok = typeof result === 'boolean' ? result : result.ok;
      if (ok) {
        onClose();
      } else {
        setErrorMessage(
          typeof result === 'object' && result.error
            ? result.error
            : 'No pudimos completar esta acción en este momento. Intenta de nuevo.',
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'No pudimos completar esta acción en este momento.',
      );
    } finally {
      lockRef.current = false;
      setLoading(false);
    }
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title={title}
      footer={
        <View style={styles.footerActions}>
          <PrimaryButton
            label={confirmLabel}
            onPress={handleConfirm}
            loading={loading}
            icon={<Trash size={18} color={colors.onPrimary} weight="bold" />}
          />
          <SecondaryButton
            label="Cancelar"
            onPress={onClose}
            disabled={loading}
          />
        </View>
      }
    >
      <View style={styles.body}>
        {errorMessage ? (
          <View accessibilityRole="alert" accessibilityLiveRegion="assertive">
            <MultichannelFeedback tone="error" message={errorMessage} />
          </View>
        ) : null}
        <Text
          accessibilityLiveRegion="polite"
          style={[
            styles.message,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
            },
          ]}
        >
          {message}
        </Text>
      </View>
    </BottomSheetModal>
  );
});

const styles = StyleSheet.create({
  body: {
    gap: SPACING.sm + 2,
  },
  message: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  footerActions: {
    gap: SPACING.sm,
  },
});
