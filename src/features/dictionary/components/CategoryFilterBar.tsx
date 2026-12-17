import React, { memo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { Camera, Star } from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import {
  DICTIONARY_FILTER_OPTIONS,
  type DictionaryFilterGroup,
} from '../utils/searchSigns';

interface CategoryFilterBarProps {
  selected: DictionaryFilterGroup;
  favoritesCount: number;
  onSelect: (group: DictionaryFilterGroup) => void;
}

/**
 * Tira horizontal deslizable de píldoras de filtro (>= 48 dp de área táctil):
 * Todas, Favoritas (N), Base, Complementarias y Con cámara.
 */
export const CategoryFilterBar = memo(function CategoryFilterBar({
  selected,
  favoritesCount,
  onSelect,
}: CategoryFilterBarProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const [focusedGroup, setFocusedGroup] = useState<DictionaryFilterGroup | null>(
    null,
  );

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.scrollContent}
      accessibilityRole="tablist"
    >
      {DICTIONARY_FILTER_OPTIONS.map((option) => {
        const isActive = option.value === selected;
        const isFavorites = option.value === 'FAVORITAS';
        const isCamera = option.value === 'CON_CAMARA';
        const label = isFavorites ? `Favoritas (${favoritesCount})` : option.label;

        const isFocused = focusedGroup === option.value;
        const bg = isActive
          ? isFavorites
            ? colors.warningSoft
            : colors.primarySoft
          : colors.surface;
        const border = isFocused
          ? colors.primary
          : isActive
            ? isFavorites
              ? colors.warning
              : colors.primary
            : colors.border;
        const textColor = isActive
          ? isFavorites
            ? colors.warningText
            : colors.primary
          : colors.textSecondary;

        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={label}
            onFocus={() => setFocusedGroup(option.value)}
            onBlur={() =>
              setFocusedGroup((prev) => (prev === option.value ? null : prev))
            }
            onPress={() => {
              if (!isActive) {
                triggerSelectionHaptic();
                onSelect(option.value);
              }
            }}
            style={({ pressed }) => [
              styles.pill,
              {
                backgroundColor: bg,
                borderColor: border,
                borderWidth: isFocused ? Math.max(borderWidth, 2) : borderWidth,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            {isFavorites ? (
              <Star
                size={15}
                color={isActive ? colors.warningText : colors.warning}
                weight={isActive || favoritesCount > 0 ? 'fill' : 'regular'}
              />
            ) : isCamera ? (
              <Camera
                size={15}
                color={textColor}
                weight={isActive ? 'fill' : 'regular'}
              />
            ) : null}
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                {
                  color: textColor,
                  fontFamily: isActive ? FONT_FAMILY.bold : FONT_FAMILY.medium,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: SPACING.sm,
    alignItems: 'center',
  },
  pill: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs + 2,
  },
  label: {
    fontVariant: ['tabular-nums'],
  },
});
