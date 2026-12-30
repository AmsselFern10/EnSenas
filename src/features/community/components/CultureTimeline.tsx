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
  TIMELINE_CATEGORY_LABELS,
  TIMELINE_EVENTS,
  TIMELINE_FILTER_OPTIONS,
  type TimelineCategory,
} from '../constants/cultureVisualData';
import { CultureChip } from './visuals/CultureChip';

export const CultureTimeline = memo(function CultureTimeline() {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [filter, setFilter] = useState<'all' | TimelineCategory>('all');
  const [showAll, setShowAll] = useState(false);

  const visibleEvents = useMemo(() => {
    if (filter !== 'all') {
      return TIMELINE_EVENTS.filter((event) => event.category === filter);
    }
    return showAll
      ? TIMELINE_EVENTS
      : TIMELINE_EVENTS.filter((event) => event.featured);
  }, [filter, showAll]);

  const bodyFontSize = scaleFont(BASE_FONT_SIZES.body, 'body');
  const bodyLineHeight = getLineHeightForFontSize(bodyFontSize, 1.48);
  const labelFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
  const labelLineHeight = getLineHeightForFontSize(labelFontSize, 1.35);
  const chipFontSize = scaleFont(BASE_FONT_SIZES.label, 'label');
  const chipLineHeight = getLineHeightForFontSize(chipFontSize, 1.25);

  return (
    <View
      accessibilityLabel="Línea de tiempo de la historia del LSN"
      style={styles.container}
    >
      <Text
        style={[
          styles.introCaption,
          {
            color: colors.textSecondary,
            fontSize: bodyFontSize,
            lineHeight: bodyLineHeight,
          },
        ]}
      >
        Cómo nació el LSN paso a paso: de las señas inventadas en casa a un idioma oficial.
      </Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {TIMELINE_FILTER_OPTIONS.map((option) => (
          <CultureChip
            key={option.key}
            label={option.label}
            selected={filter === option.key}
            accessibilityLabel={`Filtrar por ${option.label}`}
            onPress={() => setFilter(option.key)}
          />
        ))}
      </ScrollView>

      <View style={styles.list}>
        {visibleEvents.map((milestone, index) => {
          const isLast = index === visibleEvents.length - 1;
          const isFeaturedHighlight = milestone.id === 'tl-1978';
          return (
            <View key={milestone.id} style={styles.row}>
              <View style={styles.markerColumn}>
                <View
                  style={[
                    styles.markerDot,
                    {
                      backgroundColor: isFeaturedHighlight
                        ? colors.warning
                        : colors.primary,
                    },
                  ]}
                />
                {!isLast ? (
                  <View
                    style={[
                      styles.connector,
                      { backgroundColor: colors.border },
                    ]}
                  />
                ) : null}
              </View>
              <View
                style={[
                  styles.contentCol,
                  isLast ? styles.contentColLast : null,
                  isFeaturedHighlight
                    ? [
                        styles.highlightBox,
                        {
                          backgroundColor: colors.primarySoft,
                          borderLeftColor: colors.primary,
                        },
                      ]
                    : null,
                ]}
              >
                <View style={styles.metaRow}>
                  <Text
                    style={[
                      styles.yearText,
                      {
                        color: isFeaturedHighlight
                          ? colors.warningText
                          : colors.primary,
                        fontSize: chipFontSize,
                        lineHeight: chipLineHeight,
                      },
                    ]}
                  >
                    {milestone.year}
                  </Text>
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: colors.primarySoft },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        {
                          color: colors.primary,
                          fontSize: chipFontSize,
                          lineHeight: chipLineHeight,
                        },
                      ]}
                    >
                      {TIMELINE_CATEGORY_LABELS[milestone.category]}
                    </Text>
                  </View>
                </View>
                <Text
                  style={[
                    styles.title,
                    {
                      color: colors.textPrimary,
                      fontSize: labelFontSize,
                      lineHeight: labelLineHeight,
                    },
                  ]}
                >
                  {milestone.title}
                </Text>
                <Text
                  style={[
                    styles.description,
                    {
                      color: colors.textSecondary,
                      fontSize: bodyFontSize,
                      lineHeight: bodyLineHeight,
                    },
                  ]}
                >
                  {milestone.description}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {filter === 'all' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            showAll
              ? 'Mostrar resumen de la historia'
              : `Ver los ${TIMELINE_EVENTS.length} momentos completos`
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
                fontSize: labelFontSize,
                lineHeight: labelLineHeight,
              },
            ]}
          >
            {showAll
              ? 'Ver solo momentos clave'
              : `Ver los ${TIMELINE_EVENTS.length} momentos (antes de 1977 a 2026)`}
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
  introCaption: {
    fontFamily: FONT_FAMILY.regular,
  },
  filterRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    paddingRight: SPACING.md,
    alignItems: 'center',
  },
  list: {
    paddingTop: SPACING.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: SPACING.sm,
  },
  markerColumn: {
    alignItems: 'center',
    width: 14,
    paddingTop: 5,
  },
  markerDot: {
    width: 10,
    height: 10,
    borderRadius: RADII.pill,
  },
  connector: {
    width: 2,
    flex: 1,
    minHeight: SPACING.md,
    marginTop: 3,
  },
  contentCol: {
    flex: 1,
    minWidth: 0,
    paddingBottom: SPACING.md,
    gap: 3,
  },
  contentColLast: {
    paddingBottom: SPACING.xs,
  },
  highlightBox: {
    borderLeftWidth: 3,
    borderRadius: RADII.card,
    padding: SPACING.sm + 2,
    marginBottom: SPACING.md,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  yearText: {
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
  },
  title: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  badge: {
    paddingHorizontal: SPACING.xs + 2,
    paddingVertical: 1,
    borderRadius: RADII.pill,
  },
  badgeText: {
    fontFamily: FONT_FAMILY.medium,
  },
  description: {
    fontFamily: FONT_FAMILY.regular,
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
