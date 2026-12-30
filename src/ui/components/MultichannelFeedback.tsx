import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { CheckCircle, Info, Warning, WarningCircle } from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';

export type FeedbackTone = 'success' | 'warning' | 'error' | 'info';

interface MultichannelFeedbackProps {
  tone: FeedbackTone;
  message: string;
  title?: string;
  style?: StyleProp<ViewStyle>;
}

export function MultichannelFeedback({
  tone,
  message,
  title,
  style,
}: MultichannelFeedbackProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();

  const palette = {
    success: {
      bg: colors.successSoft,
      fg: colors.success,
      border: colors.success,
      Icon: CheckCircle,
    },
    warning: {
      bg: colors.warningSoft,
      fg: colors.warningText,
      border: colors.warning,
      Icon: Warning,
    },
    error: {
      bg: colors.errorSoft,
      fg: colors.errorText,
      border: colors.error,
      Icon: WarningCircle,
    },
    info: {
      bg: colors.secondarySoft,
      fg: colors.secondary,
      border: colors.secondary,
      Icon: Info,
    },
  }[tone];

  const Icon = palette.Icon;

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        styles.container,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderWidth,
        },
        style,
      ]}
    >
      <Icon size={20} color={palette.fg} weight="fill" style={styles.icon} />
      <View style={styles.textWrap}>
        {title ? (
          <Text
            style={[
              styles.title,
              {
                color: palette.fg,
                fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
              },
            ]}
          >
            {title}
          </Text>
        ) : null}
        <Text
          style={[
            styles.message,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
            },
          ]}
        >
          {message}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: RADII.button,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  icon: {
    marginTop: 2,
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
  },
  message: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
});
