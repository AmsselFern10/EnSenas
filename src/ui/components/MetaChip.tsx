import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';

interface MetaChipProps {
  label: string;
}

export function MetaChip({ label }: MetaChipProps) {
  const { colors, scaleFont } = useAppTheme();

  return (
    <View style={[styles.chip, { backgroundColor: colors.chipNeutral }]}>
      <Text
        style={[
          styles.chipText,
          {
            color: colors.chipNeutralText,
            fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
          },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

interface StatusBadgeProps {
  label: string;
  tone?: 'primary' | 'secondary' | 'success' | 'warning';
  icon?: React.ReactNode;
}

export function StatusBadge({
  label,
  tone = 'secondary',
  icon,
}: StatusBadgeProps) {
  const { colors, scaleFont } = useAppTheme();

  const bgMap = {
    primary: colors.primarySoft,
    secondary: colors.secondarySoft,
    success: colors.successSoft,
    warning: colors.warningSoft,
  } as const;

  const fgMap = {
    primary: colors.primary,
    secondary: colors.secondary,
    success: colors.success,
    warning: colors.warningText,
  } as const;

  return (
    <View style={[styles.badge, { backgroundColor: bgMap[tone] }]}>
      {icon}
      <Text
        style={[
          styles.badgeText,
          {
            color: fgMap[tone],
            fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
          },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    borderRadius: RADII.chip,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    alignSelf: 'flex-start',
  },
  chipText: {
    fontFamily: FONT_FAMILY.medium,
  },
  badge: {
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
});
