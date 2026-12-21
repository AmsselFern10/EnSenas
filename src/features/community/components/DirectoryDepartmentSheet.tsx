import React, { memo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { Check } from 'phosphor-react-native';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';

export interface DirectoryDepartmentSheetProps {
  visible: boolean;
  departmentOptions: readonly string[];
  departmentFilter: string;
  onSelect: (dept: string) => void;
  onClose: () => void;
}

export const DirectoryDepartmentSheet = memo(function DirectoryDepartmentSheet({
  visible,
  departmentOptions,
  departmentFilter,
  onSelect,
  onClose,
}: DirectoryDepartmentSheetProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const [focusedDept, setFocusedDept] = useState<string | null>(null);

  if (departmentOptions.length <= 1) {
    return null;
  }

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
      >
        {departmentOptions.map((dept) => {
          const selected = departmentFilter === dept;
          const focused = focusedDept === dept;
          const label =
            dept === 'ALL' ? 'Todos los departamentos' : dept;
          return (
            <Pressable
              key={`dept-${dept}`}
              accessibilityRole="radio"
              accessibilityState={{ selected, checked: selected }}
              accessibilityLabel={`Departamento: ${label}`}
              onFocus={() => setFocusedDept(dept)}
              onBlur={() => setFocusedDept(null)}
              onPress={() => onSelect(dept)}
              style={({ pressed }) => [
                styles.deptOption,
                {
                  backgroundColor: selected
                    ? colors.secondarySoft
                    : colors.surface,
                  borderColor: focused
                    ? colors.primary
                    : selected
                      ? colors.secondary
                      : colors.border,
                  borderWidth: focused
                    ? Math.max(borderWidth, 2)
                    : borderWidth,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.deptOptionText,
                  {
                    color: selected
                      ? colors.secondary
                      : colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {label}
              </Text>
              {selected ? (
                <Check size={18} color={colors.secondary} weight="bold" />
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </BottomSheetModal>
  );
});

const styles = StyleSheet.create({
  deptSheetScroll: {
    maxHeight: 360,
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
    fontFamily: FONT_FAMILY.semiBold,
  },
});
