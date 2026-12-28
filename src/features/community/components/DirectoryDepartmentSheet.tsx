import React, { memo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Check } from 'phosphor-react-native';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';

export interface DirectoryDepartmentSheetProps {
  visible: boolean;
  departmentOptions: readonly string[];
  departmentCounts?: Readonly<Record<string, number>>;
  departmentFilter: string;
  onSelect: (dept: string) => void;
  onClose: () => void;
}

export const DirectoryDepartmentSheet = memo(function DirectoryDepartmentSheet({
  visible,
  departmentOptions,
  departmentCounts,
  departmentFilter,
  onSelect,
  onClose,
}: DirectoryDepartmentSheetProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const [focusedDept, setFocusedDept] = useState<string | null>(null);

  if (departmentOptions.length <= 1) {
    return null;
  }

  const labelFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
  const labelLineHeight = getLineHeightForFontSize(labelFontSize, 1.3);

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title="Departamento"
      scrollable={false}
    >
      <ScrollView
        style={styles.deptSheetScroll}
        contentContainerStyle={styles.deptSheetContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {departmentOptions.map((dept) => {
          const selected = departmentFilter === dept;
          const focused = focusedDept === dept;
          const label = dept === 'ALL' ? 'Todos los departamentos' : dept;
          const count = departmentCounts?.[dept];
          return (
            <Pressable
              key={`dept-${dept}`}
              accessibilityRole="radio"
              accessibilityState={{ selected, checked: selected }}
              accessibilityLabel={`Departamento: ${label}${typeof count === 'number' ? `, ${count}` : ''}`}
              onFocus={() => setFocusedDept(dept)}
              onBlur={() => setFocusedDept(null)}
              onPress={() => onSelect(dept)}
              style={({ pressed }) => [
                styles.deptOption,
                {
                  backgroundColor: selected
                    ? colors.primarySoft
                    : colors.surface,
                  borderColor: focused || selected ? colors.primary : colors.border,
                  borderWidth:
                    focused || selected ? Math.max(borderWidth, 2) : borderWidth,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.deptOptionText,
                  {
                    color: selected ? colors.primary : colors.textPrimary,
                    fontSize: labelFontSize,
                    lineHeight: labelLineHeight,
                  },
                ]}
              >
                {label}
              </Text>
              <View style={styles.rightMeta}>
                {typeof count === 'number' ? (
                  <Text
                    style={[
                      styles.countText,
                      {
                        color: selected ? colors.primary : colors.textSecondary,
                        fontSize: labelFontSize,
                        lineHeight: labelLineHeight,
                      },
                    ]}
                  >
                    {String(count)}
                  </Text>
                ) : null}
                {selected ? (
                  <Check size={18} color={colors.primary} weight="bold" />
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </BottomSheetModal>
  );
});

const styles = StyleSheet.create({
  deptSheetScroll: {
    maxHeight: 380,
  },
  deptSheetContent: {
    gap: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  deptOption: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  deptOptionText: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONT_FAMILY.semiBold,
  },
  rightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flexShrink: 0,
  },
  countText: {
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
  },
});
