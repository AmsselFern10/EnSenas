import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  selected: T;
  onSelect: (value: T) => void;
  variant?: 'default' | 'onHeader';
  disabled?: boolean;
}

export function SegmentedControl<T extends string>({
  options,
  selected,
  onSelect,
  variant = 'default',
  disabled = false,
}: SegmentedControlProps<T>) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();

  const containerBg =
    variant === 'onHeader' ? colors.headerGlassBg : colors.chipNeutral;
  const activeBg = colors.surface;
  const activeTextColor = colors.textPrimary;
  const inactiveTextColor =
    variant === 'onHeader' ? colors.headerSubtleText : colors.textSecondary;

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.container,
        {
          backgroundColor: containerBg,
          borderColor: variant === 'onHeader' ? colors.headerGlassBorder : colors.border,
          borderWidth: variant === 'onHeader' ? 1 : borderWidth,
        },
      ]}
    >
      {options.map((opt) => {
        const isActive = opt.value === selected;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive, disabled }}
            disabled={disabled}
            onPress={() => {
              if (!disabled && !isActive) {
                triggerSelectionHaptic();
                onSelect(opt.value);
              }
            }}
            style={[
              styles.option,
              isActive && {
                backgroundColor: activeBg,
              },
              disabled && { opacity: 0.7 },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                {
                  color: isActive ? activeTextColor : inactiveTextColor,
                  fontFamily: isActive ? FONT_FAMILY.semiBold : FONT_FAMILY.medium,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'button'),
                },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    padding: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  option: {
    flex: 1,
    minHeight: TOUCH_TARGET.segmentedHeight - 4,
    borderRadius: RADII.chip,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  label: {
    textAlign: 'center',
  },
});
