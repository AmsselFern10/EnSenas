import React, { memo } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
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
      footer={
        <View style={styles.footerRow}>
          <View style={styles.footerBtn}>
            <SecondaryButton
              label="Restablecer"
              accessibilityLabel="Restablecer filtros"
              onPress={() => {
                triggerSelectionHaptic();
                onReset();
              }}
            />
          </View>
          <View style={styles.footerBtn}>
            <PrimaryButton
              label="Ver resultados"
              accessibilityLabel="Aplicar filtros y ver resultados"
              onPress={() => {
                triggerSelectionHaptic();
                onClose();
              }}
            />
          </View>
        </View>
      }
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
                      ? colors.primary
                      : colors.chipNeutral,
                    borderColor: selected ? colors.primary : colors.border,
                    borderWidth,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    {
                      color: selected
                        ? colors.onPrimary
                        : colors.chipNeutralText,
                      fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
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
                      ? colors.primary
                      : colors.chipNeutral,
                    borderColor: selected ? colors.primary : colors.border,
                    borderWidth,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    {
                      color: selected
                        ? colors.onPrimary
                        : colors.chipNeutralText,
                      fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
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

      <View style={[styles.switchDivider, { backgroundColor: colors.border }]} />

      <Pressable
        accessibilityRole="switch"
        accessibilityLabel="Solo con votos positivos"
        accessibilityState={{ checked: onlyPositiveVotes }}
        onPress={() => {
          triggerSelectionHaptic();
          onTogglePositiveOnly(!onlyPositiveVotes);
        }}
        style={styles.switchRow}
      >
        <View style={styles.switchTextCol}>
          <Text
            style={[
              styles.switchLabel,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
              },
            ]}
          >
            Solo con votos positivos
          </Text>
          <Text
            style={[
              styles.switchHelper,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            Muestra publicaciones con balance mayor a 0
          </Text>
        </View>
        <Switch
          value={onlyPositiveVotes}
          onValueChange={(value) => {
            triggerSelectionHaptic();
            onTogglePositiveOnly(value);
          }}
          trackColor={{
            false: colors.chipNeutral,
            true: colors.primary,
          }}
          thumbColor={colors.surface}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      </Pressable>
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
    gap: SPACING.sm,
  },
  extraChip: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  switchDivider: {
    height: 1,
    marginVertical: SPACING.xs,
  },
  switchRow: {
    minHeight: TOUCH_TARGET.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  switchTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  switchLabel: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  switchHelper: {
    fontFamily: FONT_FAMILY.regular,
  },
  footerRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  footerBtn: {
    flex: 1,
  },
});
