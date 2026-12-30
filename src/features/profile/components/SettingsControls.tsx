import React, { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';

export interface SettingSwitchRowProps {
  title: string;
  help: string;
  value: boolean;
  onToggle: (nextValue: boolean) => void;
  disabled?: boolean;
}

export const SettingSwitchRow = memo(function SettingSwitchRow({
  title,
  help,
  value,
  onToggle,
  disabled = false,
}: SettingSwitchRowProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const [focused, setFocused] = useState(false);

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={`${title}. ${help}`}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={() => {
        if (disabled) return;
        triggerSelectionHaptic();
        onToggle(!value);
      }}
      style={({ pressed }) => [
        styles.switchRow,
        {
          borderColor: focused ? colors.primary : 'transparent',
          borderWidth: Math.max(borderWidth, 2),
          opacity: disabled ? 0.6 : pressed ? 0.82 : 1,
        },
      ]}
    >
      <View style={styles.textCol}>
        <Text
          maxFontSizeMultiplier={1.2}
          style={[
            styles.title,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
            },
          ]}
        >
          {title}
        </Text>
        <Text
          maxFontSizeMultiplier={1.2}
          style={[
            styles.help,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
            },
          ]}
        >
          {help}
        </Text>
      </View>

      <View
        style={[
          styles.track,
          {
            backgroundColor: value ? colors.primary : colors.chipNeutral,
            borderColor: value ? colors.primary : colors.border,
            borderWidth,
          },
        ]}
      >
        <View
          style={[
            styles.knob,
            {
              backgroundColor: value ? colors.onPrimary : colors.surface,
              borderColor: value ? colors.primary : colors.border,
              transform: [{ translateX: value ? 20 : 0 }],
            },
          ]}
        />
      </View>
    </Pressable>
  );
});

export interface SettingOptionItem {
  value: string;
  label: string;
  sublabel?: string;
}

export interface SettingOptionGroupProps {
  options: readonly SettingOptionItem[];
  selected: string;
  onSelect: (value: string) => void;
  accessibilityLabel: string;
  disabled?: boolean;
}

export const SettingOptionGroup = memo(function SettingOptionGroup({
  options,
  selected,
  onSelect,
  accessibilityLabel,
  disabled = false,
}: SettingOptionGroupProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const [focusedValue, setFocusedValue] = useState<string | null>(null);

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={styles.optionGroup}
    >
      {options.map((option) => {
        const active = option.value === selected;
        const focused = focusedValue === option.value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={
              option.sublabel
                ? `${option.label}, ${option.sublabel}`
                : option.label
            }
            accessibilityState={{ checked: active, disabled }}
            disabled={disabled}
            onFocus={() => setFocusedValue(option.value)}
            onBlur={() => setFocusedValue(null)}
            onPress={() => {
              if (disabled || active) return;
              triggerSelectionHaptic();
              onSelect(option.value);
            }}
            style={({ pressed }) => [
              styles.optionButton,
              {
                backgroundColor: active ? colors.primary : colors.surface,
                borderColor: focused
                  ? active
                    ? colors.onHeader
                    : colors.primary
                  : active
                    ? colors.primary
                    : colors.border,
                borderWidth: focused
                  ? Math.max(borderWidth, 2)
                  : borderWidth,
                opacity: disabled ? 0.55 : pressed ? 0.82 : 1,
              },
            ]}
          >
            <Text
              maxFontSizeMultiplier={1.2}
              style={[
                styles.optionLabel,
                {
                  color: active ? colors.onPrimary : colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              {option.label}
            </Text>
            {option.sublabel ? (
              <Text
                maxFontSizeMultiplier={1.2}
                style={[
                  styles.optionSublabel,
                  {
                    color: active
                      ? colors.onPrimary
                      : colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                  },
                ]}
              >
                {option.sublabel}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  switchRow: {
    minHeight: 58,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.xs,
    paddingVertical: SPACING.xs + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  textCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontFamily: FONT_FAMILY.semiBold,
    lineHeight: LINE_HEIGHTS.body,
  },
  help: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.compact,
  },
  track: {
    width: 50,
    height: 30,
    borderRadius: RADII.pill,
    padding: 2,
    justifyContent: 'center',
  },
  knob: {
    width: 24,
    height: 24,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  optionGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  optionButton: {
    flexGrow: 1,
    flexBasis: 72,
    minWidth: 0,
    minHeight: TOUCH_TARGET.minSize + 4,
    borderRadius: RADII.button,
    paddingHorizontal: SPACING.xs + 2,
    paddingVertical: SPACING.xs + 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  optionLabel: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.compact,
  },
  optionSublabel: {
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.tight,
  },
});
