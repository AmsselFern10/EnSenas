import React, { memo, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CheckCircle, Info, WarningCircle, X } from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import type { ForumBannerNotice } from '../hooks/forumFeedTypes';

export interface ForumToastProps {
  notice: ForumBannerNotice | null;
  onDismiss: () => void;
  durationMs?: number;
}

/**
 * Aviso breve autodescartable (toast discreto de 2.8 s) que no empuja el
 * listado ni provoca saltos bruscos de maquetación.
 */
export const ForumToast = memo(function ForumToast({
  notice,
  onDismiss,
  durationMs = 2800,
}: ForumToastProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();

  useEffect(() => {
    if (!notice) return;
    const isPersistent = notice.tone === 'error';
    if (isPersistent) return;
    const timer = setTimeout(() => {
      onDismiss();
    }, durationMs);
    return () => clearTimeout(timer);
  }, [durationMs, notice, onDismiss]);

  if (!notice) return null;

  const palette = (() => {
    switch (notice.tone) {
      case 'success':
        return {
          bg: colors.successSoft,
          border: colors.success,
          iconColor: colors.success,
          icon: <CheckCircle size={18} color={colors.success} weight="fill" />,
        };
      case 'warning':
        return {
          bg: colors.warningSoft,
          border: colors.warning,
          iconColor: colors.warningText,
          icon: <WarningCircle size={18} color={colors.warningText} weight="fill" />,
        };
      case 'error':
        return {
          bg: colors.errorSoft,
          border: colors.error,
          iconColor: colors.error,
          icon: <WarningCircle size={18} color={colors.error} weight="fill" />,
        };
      case 'info':
      default:
        return {
          bg: colors.surface,
          border: colors.border,
          iconColor: colors.primary,
          icon: <Info size={18} color={colors.primary} weight="fill" />,
        };
    }
  })();

  return (
    <View
      pointerEvents="box-none"
      style={styles.overlayWrap}
    >
      <View
        accessibilityRole={notice.tone === 'error' ? 'alert' : 'status'}
        accessibilityLiveRegion={notice.tone === 'error' ? 'assertive' : 'polite'}
        style={[
          styles.toast,
          {
            backgroundColor: palette.bg,
            borderColor: palette.border,
            borderWidth,
          },
        ]}
      >
        {palette.icon}
        <Text
          numberOfLines={3}
          style={[
            styles.message,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
            },
          ]}
        >
          {notice.message}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar aviso"
          hitSlop={8}
          onPress={onDismiss}
          style={({ pressed }) => [
            styles.closeBtn,
            { opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <X size={16} color={colors.textSecondary} weight="bold" />
        </Pressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  overlayWrap: {
    position: 'absolute',
    left: SPACING.lg,
    right: SPACING.lg,
    bottom: SPACING.md,
    zIndex: 30,
    alignItems: 'center',
  },
  toast: {
    width: '100%',
    maxWidth: 520,
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    paddingLeft: SPACING.md,
    paddingRight: SPACING.xs,
    paddingVertical: SPACING.xs + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  message: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.compact,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
