import React, { memo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';
import {
  COHORT_BAR_DATA,
  COHORT_ITEMS,
  type CohortKey,
} from '../../constants/cultureVisualData';
import { CultureChip } from './CultureChip';

const CHART_WIDTH = 300;
const CHART_HEIGHT = 172;
const PLOT_LEFT = 28;
const PLOT_RIGHT = 288;
const PLOT_TOP = 24;
const PLOT_BOTTOM = 140;
const PLOT_HEIGHT = PLOT_BOTTOM - PLOT_TOP;
const MAX_VALUE = 60;

export const CultureCohortsChart = memo(function CultureCohortsChart() {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [selectedKey, setSelectedKey] = useState<CohortKey>('lsn2');

  const selectedCohort =
    COHORT_ITEMS.find((item) => item.key === selectedKey) ?? COHORT_ITEMS[0]!;

  const labelFontSize = scaleFont(BASE_FONT_SIZES.label, 'label');
  const labelLineHeight = getLineHeightForFontSize(labelFontSize, 1.35);
  const bodyFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
  const bodyLineHeight = getLineHeightForFontSize(bodyFontSize, 1.48);
  const titleFontSize = scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle');
  const titleLineHeight = getLineHeightForFontSize(titleFontSize, 1.35);

  const plotWidth = PLOT_RIGHT - PLOT_LEFT;
  const groupWidth = plotWidth / COHORT_BAR_DATA.length;
  const barWidth = 26;
  const gapBetweenBars = 6;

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
          ¿Qué son las generaciones (cohortes)?
        </Text>
        <Text
          style={[
            styles.introBody,
            {
              color: colors.textPrimary,
              fontSize: bodyFontSize,
              lineHeight: bodyLineHeight,
            },
          ]}
        >
          Son los grupos de personas Sordas según cuándo llegaron a la escuela y aprendieron LSN. Así puedes ver cómo la lengua se fue ordenando al pasar de los mayores a los más jóvenes.
        </Text>
      </View>

      <View
        style={[
          styles.chartBox,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth,
          },
        ]}
      >
        <Text
          style={[
            styles.chartTitle,
            {
              color: colors.textPrimary,
              fontSize: bodyFontSize,
              lineHeight: bodyLineHeight,
            },
          ]}
        >
          Formas de mano usadas en cada etapa
        </Text>
        <Text
          style={[
            styles.chartSubtitle,
            {
              color: colors.textSecondary,
              fontSize: labelFontSize,
              lineHeight: labelLineHeight,
            },
          ]}
        >
          Primero bajó para entenderse mejor (54 → 31); luego creció con orden (36).
        </Text>

        <Svg
          width="100%"
          height={CHART_HEIGHT}
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          accessibilityLabel="Gráfico de barras de formas de la mano y detalles distintivos por generación"
        >
          {[0, 20, 40, 60].map((tick) => {
            const y = PLOT_BOTTOM - (tick / MAX_VALUE) * PLOT_HEIGHT;
            return (
              <React.Fragment key={`tick-${tick}`}>
                <Line
                  x1={PLOT_LEFT}
                  x2={PLOT_RIGHT}
                  y1={y}
                  y2={y}
                  stroke={colors.border}
                  strokeWidth={1}
                />
                <SvgText
                  x={PLOT_LEFT - 6}
                  y={y + 3}
                  fontSize={10}
                  fill={colors.textSecondary}
                  textAnchor="end"
                >
                  {String(tick)}
                </SvgText>
              </React.Fragment>
            );
          })}

          {COHORT_BAR_DATA.map((item, idx) => {
            const centerX = PLOT_LEFT + groupWidth * idx + groupWidth / 2;
            const h1 = (item.handshapes / MAX_VALUE) * PLOT_HEIGHT;
            const h2 = (item.features / MAX_VALUE) * PLOT_HEIGHT;
            const isSelected = selectedKey === item.key;
            const bar1X = centerX - barWidth - gapBetweenBars / 2;
            const bar2X = centerX + gapBetweenBars / 2;

            return (
              <React.Fragment key={item.key}>
                <Rect
                  x={bar1X}
                  y={PLOT_BOTTOM - h1}
                  width={barWidth}
                  height={h1}
                  rx={4}
                  fill={colors.primary}
                  opacity={isSelected ? 1 : 0.65}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setSelectedKey(item.key);
                  }}
                />
                <SvgText
                  x={bar1X + barWidth / 2}
                  y={PLOT_BOTTOM - h1 - 5}
                  fontSize={10}
                  fontWeight="700"
                  fill={isSelected ? colors.primary : colors.textSecondary}
                  textAnchor="middle"
                >
                  {String(item.handshapes)}
                </SvgText>
                <Rect
                  x={bar2X}
                  y={PLOT_BOTTOM - h2}
                  width={barWidth}
                  height={h2}
                  rx={4}
                  fill={colors.warning}
                  opacity={isSelected ? 1 : 0.65}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setSelectedKey(item.key);
                  }}
                />
                <SvgText
                  x={bar2X + barWidth / 2}
                  y={PLOT_BOTTOM - h2 - 5}
                  fontSize={10}
                  fontWeight="700"
                  fill={isSelected ? colors.warningText : colors.textSecondary}
                  textAnchor="middle"
                >
                  {String(item.features)}
                </SvgText>
                <SvgText
                  x={centerX}
                  y={PLOT_BOTTOM + 18}
                  fontSize={11}
                  fontWeight={isSelected ? '700' : '500'}
                  fill={isSelected ? colors.textPrimary : colors.textSecondary}
                  textAnchor="middle"
                >
                  {item.shortLabel}
                </SvgText>
              </React.Fragment>
            );
          })}
        </Svg>

        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View
              style={[styles.legendDot, { backgroundColor: colors.primary }]}
            />
            <Text
              style={[
                styles.legendText,
                {
                  color: colors.textSecondary,
                  fontSize: labelFontSize,
                  lineHeight: labelLineHeight,
                },
              ]}
            >
              Formas de la mano
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View
              style={[styles.legendDot, { backgroundColor: colors.warning }]}
            />
            <Text
              style={[
                styles.legendText,
                {
                  color: colors.textSecondary,
                  fontSize: labelFontSize,
                  lineHeight: labelLineHeight,
                },
              ]}
            >
              Detalles distintivos
            </Text>
          </View>
        </View>
      </View>

      <Text
        style={[
          styles.pickerHint,
          {
            color: colors.textSecondary,
            fontSize: labelFontSize,
            lineHeight: labelLineHeight,
          },
        ]}
      >
        Toca una etapa para conocer cómo cambió la lengua:
      </Text>

      <View style={styles.selectorRow}>
        {COHORT_ITEMS.map((item) => (
          <CultureChip
            key={item.key}
            label={item.shortLabel}
            selected={item.key === selectedKey}
            accessibilityLabel={`Ver etapa ${item.label}`}
            grow
            onPress={() => setSelectedKey(item.key)}
          />
        ))}
      </View>

      <View
        style={[
          styles.detailCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth,
          },
        ]}
      >
        <Text
          style={[
            styles.detailTitle,
            {
              color: colors.primary,
              fontSize: titleFontSize,
              lineHeight: titleLineHeight,
            },
          ]}
        >
          {selectedCohort.label}
        </Text>
        <Text
          style={[
            styles.detailSummary,
            {
              color: colors.textPrimary,
              fontSize: bodyFontSize,
              lineHeight: bodyLineHeight,
            },
          ]}
        >
          {selectedCohort.summary}
        </Text>
        <View
          style={[styles.divider, { backgroundColor: colors.border }]}
        />
        {(
          [
            ['Quiénes fueron', selectedCohort.who],
            ['Formas de mano', selectedCohort.handshapes],
            ['Cómo cambió la lengua', selectedCohort.grammarChange],
            ['Números y rostro', selectedCohort.numbersAndFace],
          ] as const
        ).map(([label, value]) => (
          <View key={label} style={styles.detailRow}>
            <Text
              style={[
                styles.detailLabel,
                {
                  color: colors.textSecondary,
                  fontSize: labelFontSize,
                  lineHeight: labelLineHeight,
                },
              ]}
            >
              {label}
            </Text>
            <Text
              style={[
                styles.detailLine,
                {
                  color: colors.textPrimary,
                  fontSize: bodyFontSize,
                  lineHeight: bodyLineHeight,
                },
              ]}
            >
              {value}
            </Text>
          </View>
        ))}
        <Text
          style={[
            styles.techTag,
            {
              color: colors.textSecondary,
              fontSize: labelFontSize,
              lineHeight: labelLineHeight,
            },
          ]}
        >
          {selectedCohort.technicalTag}
        </Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: SPACING.sm,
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
  introBody: {
    fontFamily: FONT_FAMILY.regular,
  },
  chartBox: {
    borderRadius: RADII.card,
    padding: SPACING.sm + 2,
    gap: SPACING.xs,
  },
  chartTitle: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  chartSubtitle: {
    fontFamily: FONT_FAMILY.regular,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: SPACING.md,
    marginTop: 2,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  legendText: {
    fontFamily: FONT_FAMILY.medium,
  },
  pickerHint: {
    fontFamily: FONT_FAMILY.medium,
    marginTop: 2,
  },
  selectorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  detailCard: {
    borderRadius: RADII.card,
    padding: SPACING.md,
    gap: SPACING.xs + 2,
  },
  detailTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  detailSummary: {
    fontFamily: FONT_FAMILY.regular,
  },
  divider: {
    height: 1,
    marginVertical: 2,
  },
  detailRow: {
    gap: 1,
  },
  detailLabel: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  detailLine: {
    fontFamily: FONT_FAMILY.regular,
  },
  techTag: {
    fontFamily: FONT_FAMILY.regular,
    fontStyle: 'italic',
    marginTop: 2,
  },
});
