import React, { memo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  LINE_HEIGHTS,
} from '@/ui/tokens/typography';

interface SettingsSectionCardProps {
  title: string;
  icon: React.ReactNode;
  iconBackgroundColor: string;
  children: React.ReactNode;
  onLayout?: (event: LayoutChangeEvent) => void;
}

export const SettingsSectionCard = memo(function SettingsSectionCard({
  title,
  icon,
  iconBackgroundColor,
  children,
  onLayout,
}: SettingsSectionCardProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();

  return (
    <View style={styles.section} onLayout={onLayout}>
      <View style={styles.headerRow}>
        <View
          style={[styles.iconCircle, { backgroundColor: iconBackgroundColor }]}
        >
          {icon}
        </View>
        <Text maxFontSizeMultiplier={1.35}
          accessibilityRole="header"
          style={[
            styles.title,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
            },
          ]}
        >
          {title}
        </Text>
      </View>

      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  section: {
    gap: SPACING.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  card: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
});
