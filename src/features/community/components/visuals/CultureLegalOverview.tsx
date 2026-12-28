import React, { memo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';
import {
  LEGAL_GAPS,
  LEGAL_INSTRUMENTS,
} from '../../constants/cultureVisualData';
import { CultureChip } from './CultureChip';

export interface CultureLegalOverviewProps {
  mode: 'laws' | 'gaps';
}

export const CultureLegalOverview = memo(function CultureLegalOverview({
  mode,
}: CultureLegalOverviewProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const [selectedId, setSelectedId] = useState(LEGAL_INSTRUMENTS[2]!.id);

  const labelFontSize = scaleFont(BASE_FONT_SIZES.label, 'label');
  const labelLineHeight = getLineHeightForFontSize(labelFontSize, 1.35);
  const bodyFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
  const bodyLineHeight = getLineHeightForFontSize(bodyFontSize, 1.45);
  const titleFontSize = scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle');
  const titleLineHeight = getLineHeightForFontSize(titleFontSize, 1.35);

  if (mode === 'gaps') {
    return (
      <View style={styles.container}>
        <View
          style={[
            styles.introBox,
            {
              backgroundColor: colors.primarySoft,
              borderLeftColor: colors.primary,
            },
          ]}
        >
          <Text
            style={[
              styles.introTitle,
              {
                color: colors.primary,
                fontSize: bodyFontSize,
                lineHeight: bodyLineHeight,
              },
            ]}
          >
            ¿Qué significan estas barras?
          </Text>
          <Text
            style={[
              styles.introText,
              {
                color: colors.textPrimary,
                fontSize: bodyFontSize,
                lineHeight: bodyLineHeight,
              },
            ]}
          >
            Aunque las leyes ya existen, en la práctica no llegan a todos. Cada barra muestra el porcentaje que sí recibe ese apoyo: entre más corta, mayor es lo que aún falta por cumplir.
          </Text>
        </View>
        {LEGAL_GAPS.map((item) => (
          <View
            key={item.id}
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth,
              },
            ]}
          >
            <Text
              style={[
                styles.gapLabel,
                {
                  color: colors.textPrimary,
                  fontSize: bodyFontSize,
                  lineHeight: bodyLineHeight,
                },
              ]}
            >
              {item.label}
            </Text>
            <Svg
              width="100%"
              height={12}
              viewBox="0 0 100 12"
              accessibilityLabel={`${item.label}: ${item.coveredLabel}, ${item.missingLabel}`}
            >
              <Rect x={0} y={2} width={100} height={8} rx={4} fill={colors.chipNeutral} />
              <Rect
                x={0}
                y={2}
                width={item.percent}
                height={8}
                rx={4}
                fill={colors.warning}
              />
            </Svg>
            <View style={styles.gapHead}>
              <Text
                style={[
                  styles.gapCovered,
                  {
                    color: colors.warningText,
                    fontSize: labelFontSize,
                    lineHeight: labelLineHeight,
                  },
                ]}
              >
                {item.coveredLabel}
              </Text>
              <Text
                style={[
                  styles.gapMissing,
                  {
                    color: colors.textSecondary,
                    fontSize: labelFontSize,
                    lineHeight: labelLineHeight,
                  },
                ]}
              >
                {item.missingLabel}
              </Text>
            </View>
            <Text
              style={[
                styles.note,
                {
                  color: colors.textSecondary,
                  fontSize: labelFontSize,
                  lineHeight: labelLineHeight,
                },
              ]}
            >
              {item.note}
            </Text>
          </View>
        ))}
      </View>
    );
  }

  const active =
    LEGAL_INSTRUMENTS.find((item) => item.id === selectedId) ??
    LEGAL_INSTRUMENTS[0]!;

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {LEGAL_INSTRUMENTS.map((item) => (
          <CultureChip
            key={item.id}
            label={item.short}
            selected={item.id === selectedId}
            accessibilityLabel={item.title}
            onPress={() => setSelectedId(item.id)}
          />
        ))}
      </ScrollView>

      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth,
          },
        ]}
      >
        <Text
          style={[
            styles.title,
            {
              color: colors.primary,
              fontSize: titleFontSize,
              lineHeight: titleLineHeight,
            },
          ]}
        >
          {active.title}
        </Text>
        <Text
          style={[
            styles.note,
            {
              color: colors.textSecondary,
              fontSize: labelFontSize,
              lineHeight: labelLineHeight,
            },
          ]}
        >
          {active.date}
        </Text>
        <Text
          style={[
            styles.caption,
            {
              color: colors.textPrimary,
              fontSize: bodyFontSize,
              lineHeight: bodyLineHeight,
            },
          ]}
        >
          <Text style={styles.bold}>Alcance: </Text>
          {active.core}
        </Text>
        <Text
          style={[
            styles.caption,
            {
              color: colors.textSecondary,
              fontSize: bodyFontSize,
              lineHeight: bodyLineHeight,
            },
          ]}
        >
          <Text style={styles.bold}>Retos: </Text>
          {active.gap}
        </Text>
      </View>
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
    padding: SPACING.md,
    gap: 6,
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
  },
  caption: {
    fontFamily: FONT_FAMILY.regular,
  },
  note: {
    fontFamily: FONT_FAMILY.medium,
  },
  introBox: {
    borderLeftWidth: 3,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.sm,
    gap: 2,
  },
  introTitle: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  introText: {
    fontFamily: FONT_FAMILY.regular,
  },
  gapHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  gapLabel: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  gapCovered: {
    fontFamily: FONT_FAMILY.semiBold,
    fontVariant: ['tabular-nums'],
  },
  gapMissing: {
    fontFamily: FONT_FAMILY.medium,
    fontVariant: ['tabular-nums'],
  },
  bold: {
    fontFamily: FONT_FAMILY.bold,
  },
});
