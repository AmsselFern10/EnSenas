import React, { memo, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';
import {
  MYTH_FILTER_OPTIONS,
  MYTH_ITEMS,
  type MythCategory,
} from '../../constants/cultureVisualData';
import { CultureChip } from './CultureChip';

const DEFAULT_MYTHS_VISIBLE = 4;

export const CultureMythsExplorer = memo(function CultureMythsExplorer() {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [filter, setFilter] = useState<'all' | MythCategory>('all');
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({});
  const [showAll, setShowAll] = useState(false);

  const labelFontSize = scaleFont(BASE_FONT_SIZES.label, 'label');
  const labelLineHeight = getLineHeightForFontSize(labelFontSize, 1.35);
  const bodyFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
  const bodyLineHeight = getLineHeightForFontSize(bodyFontSize, 1.45);

  const filteredMyths = useMemo(() => {
    if (filter === 'all') return MYTH_ITEMS;
    return MYTH_ITEMS.filter((item) => item.category === filter);
  }, [filter]);

  const visibleMyths =
    filter !== 'all' || showAll
      ? filteredMyths
      : filteredMyths.slice(0, DEFAULT_MYTHS_VISIBLE);

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {MYTH_FILTER_OPTIONS.map((option) => (
          <CultureChip
            key={option.key}
            label={option.label}
            selected={filter === option.key}
            accessibilityLabel={`Filtrar mitos por ${option.label}`}
            onPress={() => setFilter(option.key)}
          />
        ))}
      </ScrollView>

      {visibleMyths.map((item) => {
        const isOpen = Boolean(openMap[item.id]);
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={`${item.myth}. ${isOpen ? 'Ocultar realidad' : 'Ver realidad'}`}
            accessibilityState={{ expanded: isOpen }}
            onPress={() => {
              triggerSelectionHaptic();
              setOpenMap((prev) => ({ ...prev, [item.id]: !prev[item.id] }));
            }}
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: isOpen ? colors.primary : colors.border,
                borderWidth,
              },
            ]}
          >
            <Text
              style={[
                styles.mythTitle,
                {
                  color: colors.textPrimary,
                  fontSize: bodyFontSize,
                  lineHeight: bodyLineHeight,
                },
              ]}
            >
              {item.myth}
            </Text>
            {isOpen ? (
              <Text
                style={[
                  styles.realityText,
                  {
                    color: colors.primary,
                    fontSize: bodyFontSize,
                    lineHeight: bodyLineHeight,
                  },
                ]}
              >
                {item.reality}
              </Text>
            ) : (
              <Text
                style={[
                  styles.hintText,
                  {
                    color: colors.textSecondary,
                    fontSize: labelFontSize,
                    lineHeight: labelLineHeight,
                  },
                ]}
              >
                Toca para ver la aclaración
              </Text>
            )}
          </Pressable>
        );
      })}

      {filter === 'all' && MYTH_ITEMS.length > DEFAULT_MYTHS_VISIBLE ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            showAll
              ? 'Mostrar menos mitos'
              : `Ver los ${MYTH_ITEMS.length} mitos`
          }
          onPress={() => {
            triggerSelectionHaptic();
            setShowAll((prev) => !prev);
          }}
          style={[
            styles.toggleBtn,
            {
              borderColor: colors.border,
              borderWidth,
              backgroundColor: colors.surface,
            },
          ]}
        >
          <Text
            style={[
              styles.toggleText,
              {
                color: colors.primary,
                fontSize: bodyFontSize,
                lineHeight: bodyLineHeight,
              },
            ]}
          >
            {showAll
              ? 'Mostrar menos'
              : `Ver los ${MYTH_ITEMS.length} mitos`}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: SPACING.sm,
  },
  chipRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    paddingRight: SPACING.md,
    alignItems: 'center',
  },
  card: {
    borderRadius: RADII.card,
    padding: SPACING.sm + 2,
    gap: 6,
  },
  mythTitle: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  realityText: {
    fontFamily: FONT_FAMILY.regular,
  },
  hintText: {
    fontFamily: FONT_FAMILY.medium,
  },
  toggleBtn: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.card,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  toggleText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
});
