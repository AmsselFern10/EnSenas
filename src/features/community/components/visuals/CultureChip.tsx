import React, { memo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';

export interface CultureChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityRole?: 'button' | 'tab';
  accessibilityLabel?: string;
  grow?: boolean;
}

/**
 * Chip unificado oficial de Cultura (y coherente con el resto de Comunidad):
 * estado activo en Turquesa sólido (`colors.primary` / `colors.onPrimary`),
 * inactivo neutro con borde nítido de 1 dp y área táctil mínima de 48 dp.
 */
export const CultureChip = memo(function CultureChip({
  label,
  selected,
  onPress,
  accessibilityRole = 'button',
  accessibilityLabel,
  grow = false,
}: CultureChipProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const fontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
  const lineHeight = getLineHeightForFontSize(fontSize, 1.25);

  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={
        accessibilityRole === 'tab' ? { selected } : { selected }
      }
      onPress={() => {
        if (!selected) triggerSelectionHaptic();
        onPress();
      }}
      style={({ pressed }) => [
        styles.chip,
        grow ? styles.chipGrow : null,
        {
          backgroundColor: selected ? colors.primary : colors.chipNeutral,
          borderColor: selected ? colors.primary : colors.border,
          borderWidth,
          opacity: pressed ? 0.82 : 1,
        },
      ]}
    >
      <Text
        numberOfLines={1}
        style={[
          styles.label,
          {
            color: selected ? colors.onPrimary : colors.chipNeutralText,
            fontSize,
            lineHeight,
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  chip: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipGrow: {
    flexGrow: 1,
    minWidth: 72,
  },
  label: {
    fontFamily: FONT_FAMILY.semiBold,
  },
});
