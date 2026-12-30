import React, { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { Image as ImageIcon, PlayCircle, User } from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import type { SignMediaTab, SignMediaTabKind } from '../utils/signDetailMedia';

interface SignMediaSelectorPillsProps {
  tabs: readonly SignMediaTab[];
  selectedId: string;
  onSelect: (tabId: string) => void;
}

function renderTabIcon(kind: SignMediaTabKind, color: string) {
  switch (kind) {
    case 'video':
      return <PlayCircle size={16} color={color} weight="bold" />;
    case 'avatar':
      return <User size={16} color={color} weight="bold" />;
    case 'image':
      return <ImageIcon size={16} color={color} weight="bold" />;
  }
}

/**
 * Selector superior en píldoras táctiles (48 dp) que muestra únicamente
 * los recursos multimedia reales disponibles. Se oculta si hay <= 1 recurso.
 */
export const SignMediaSelectorPills = memo(function SignMediaSelectorPills({
  tabs,
  selectedId,
  onSelect,
}: SignMediaSelectorPillsProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();

  if (tabs.length <= 1) {
    return null;
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      style={styles.scroll}
      accessibilityRole="tablist"
    >
      {tabs.map((tab) => {
        const isActive = tab.id === selectedId;
        return (
          <Pressable
            key={tab.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={tab.label}
            onPress={() => {
              if (!isActive) {
                triggerSelectionHaptic();
                onSelect(tab.id);
              }
            }}
            style={({ pressed }) => [
              styles.pill,
              {
                backgroundColor: isActive ? colors.primarySoft : colors.surface,
                borderColor: isActive ? colors.primary : colors.border,
                borderWidth,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            {renderTabIcon(
              tab.kind,
              isActive ? colors.primary : colors.textSecondary,
            )}
            <Text
              style={[
                styles.label,
                {
                  color: isActive ? colors.primary : colors.textSecondary,
                  fontFamily: isActive ? FONT_FAMILY.bold : FONT_FAMILY.medium,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    gap: SPACING.sm,
    alignItems: 'center',
    paddingRight: SPACING.xs,
  },
  pill: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md + 2,
    borderRadius: RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs + 2,
  },
  label: {
    textAlign: 'center',
  },
});
