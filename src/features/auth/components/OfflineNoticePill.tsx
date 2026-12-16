import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { WifiSlash } from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';

interface OfflineNoticePillProps {
  message: string;
}

export function OfflineNoticePill({ message }: OfflineNoticePillProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();

  return (
    <View
      accessibilityRole="text"
      style={[
        styles.pill,
        {
          backgroundColor: colors.chipNeutral,
          borderColor: colors.border,
          borderWidth,
        },
      ]}
    >
      <WifiSlash size={15} color={colors.chipNeutralText} weight="bold" />
      <Text
        style={[
          styles.text,
          {
            color: colors.chipNeutralText,
            fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
          },
        ]}
      >
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.card,
  },
  text: {
    fontFamily: FONT_FAMILY.medium,
    flexShrink: 1,
    textAlign: 'center',
  },
});
