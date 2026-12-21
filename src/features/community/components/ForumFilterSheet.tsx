import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import {
  FORUM_DATE_RANGE_OPTIONS,
  FORUM_SORT_OPTIONS,
  type ForumDateRangeFilter,
  type ForumSortOrder,
} from '../utils/forumRules';

export interface ForumFilterSheetProps {
  visible: boolean;
  sortOrder: ForumSortOrder;
  dateFilter: ForumDateRangeFilter;
  onlyPositiveVotes: boolean;
  onChangeSort: (sort: ForumSortOrder) => void;
  onChangeDate: (range: ForumDateRangeFilter) => void;
  onTogglePositiveOnly: (value: boolean) => void;
  onReset: () => void;
  onClose: () => void;
}

export const ForumFilterSheet = memo(function ForumFilterSheet({
  visible,
  sortOrder,
  dateFilter,
  onlyPositiveVotes,
  onChangeSort,
  onChangeDate,
  onTogglePositiveOnly,
  onReset,
  onClose,
}: ForumFilterSheetProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title="Filtros del foro"
    >
      <View style={styles.extraFilterGroup}>
        <Text
          style={[
            styles.extraFilterLabel,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
            },
          ]}
        >
          Ordenar por
        </Text>
        <View accessibilityRole="radiogroup" style={styles.extraChipsWrap}>
          {FORUM_SORT_OPTIONS.map((option) => {
            const selected = sortOrder === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => {
                  triggerSelectionHaptic();
                  onChangeSort(option.value as ForumSortOrder);
                }}
                style={({ pressed }) => [
                  styles.extraChip,
                  {
                    backgroundColor: selected
                      ? colors.primarySoft
                      : colors.chipNeutral,
                    borderColor: selected ? colors.primary : colors.border,
                    borderWidth,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    {
                      color: selected
                        ? colors.primary
                        : colors.chipNeutralText,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.extraFilterGroup}>
        <Text
          style={[
            styles.extraFilterLabel,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
            },
          ]}
        >
          Fecha
        </Text>
        <View accessibilityRole="radiogroup" style={styles.extraChipsWrap}>
          {FORUM_DATE_RANGE_OPTIONS.map((option) => {
            const selected = dateFilter === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => {
                  triggerSelectionHaptic();
                  onChangeDate(option.value as ForumDateRangeFilter);
                }}
                style={({ pressed }) => [
                  styles.extraChip,
                  {
                    backgroundColor: selected
                      ? colors.primarySoft
                      : colors.chipNeutral,
                    borderColor: selected ? colors.primary : colors.border,
                    borderWidth,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    {
                      color: selected
                        ? colors.primary
                        : colors.chipNeutralText,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: onlyPositiveVotes }}
        onPress={() => {
          triggerSelectionHaptic();
          onTogglePositiveOnly(!onlyPositiveVotes);
        }}
        style={({ pressed }) => [
          styles.extraChip,
          styles.positiveChip,
          {
            backgroundColor: onlyPositiveVotes
              ? colors.primarySoft
              : colors.chipNeutral,
            borderColor: onlyPositiveVotes ? colors.primary : colors.border,
            borderWidth,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
      >
        <Text
          style={[
            styles.filterChipText,
            {
              color: onlyPositiveVotes
                ? colors.primary
                : colors.chipNeutralText,
              fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
            },
          ]}
        >
          Solo con Me gusta
        </Text>
      </Pressable>

      <SecondaryButton
        label="Restablecer"
        accessibilityLabel="Restablecer filtros"
        onPress={() => {
          triggerSelectionHaptic();
          onReset();
        }}
      />
    </BottomSheetModal>
  );
});

const styles = StyleSheet.create({
  extraFilterGroup: {
    gap: SPACING.xs + 2,
  },
  extraFilterLabel: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  extraChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs + 2,
  },
  extraChip: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  positiveChip: {
    alignSelf: 'flex-start',
  },
  filterChipText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
});
