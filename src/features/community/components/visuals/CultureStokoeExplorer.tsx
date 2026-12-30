import React, { memo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';
import {
  ANSNIC_TOP4_BARS,
  SIMPLE_GRAMMAR_PATTERNS,
  STOKOE_PARAMETERS,
} from '../../constants/cultureVisualData';
import { CultureChip } from './CultureChip';

export interface CultureStokoeExplorerProps {
  mode: 'stokoe' | 'grammar' | 'ansnic';
}

const SVG_WIDTH = 310;
const SVG_HEIGHT = 128;
const BAR_LEFT = 82;
const BAR_RIGHT = 250;
const BAR_WIDTH = BAR_RIGHT - BAR_LEFT;
const MAX_PAGES = 40;

export const CultureStokoeExplorer = memo(function CultureStokoeExplorer({
  mode,
}: CultureStokoeExplorerProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const [selectedKey, setSelectedKey] = useState(STOKOE_PARAMETERS[0]!.key);

  const labelFontSize = scaleFont(BASE_FONT_SIZES.label, 'label');
  const labelLineHeight = getLineHeightForFontSize(labelFontSize, 1.35);
  const bodyFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
  const bodyLineHeight = getLineHeightForFontSize(bodyFontSize, 1.45);
  const titleFontSize = scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle');
  const titleLineHeight = getLineHeightForFontSize(titleFontSize, 1.35);

  if (mode === 'grammar') {
    return (
      <View style={styles.container}>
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
          El LSN tiene gramática propia: no se traduce palabra por palabra del español. Estos son 5 patrones básicos para armar oraciones simples.
        </Text>
        {SIMPLE_GRAMMAR_PATTERNS.map((item, idx) => (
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
                styles.title,
                {
                  color: colors.primary,
                  fontSize: titleFontSize,
                  lineHeight: titleLineHeight,
                },
              ]}
            >
              {`${idx + 1}. ${item.title}`}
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
              {item.rule}
            </Text>
            <View
              style={[
                styles.exampleBox,
                {
                  backgroundColor: colors.primarySoft,
                  borderLeftColor: colors.primary,
                },
              ]}
            >
              <Text
                style={[
                  styles.exampleLine,
                  {
                    color: colors.textSecondary,
                    fontSize: labelFontSize,
                    lineHeight: labelLineHeight,
                  },
                ]}
              >
                {`Español: ${item.spanishExample}`}
              </Text>
              <Text
                style={[
                  styles.exampleLsn,
                  {
                    color: colors.primary,
                    fontSize: bodyFontSize,
                    lineHeight: bodyLineHeight,
                  },
                ]}
              >
                {`LSN: ${item.lsnExample}`}
              </Text>
            </View>
            <Text
              style={[
                styles.noteText,
                {
                  color: colors.textSecondary,
                  fontSize: labelFontSize,
                  lineHeight: labelLineHeight,
                },
              ]}
            >
              {item.tip}
            </Text>
          </View>
        ))}
      </View>
    );
  }

  if (mode === 'ansnic') {
    return (
      <View style={styles.container}>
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
          En el Diccionario de LSN de ANSNIC (1997), la mayoría de las palabras derivan de las siguientes configuraciones de la mano:
        </Text>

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
          <Svg
            width="100%"
            height={SVG_HEIGHT}
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            accessibilityLabel="Gráfico horizontal de las 4 configuraciones principales de ANSNIC 1997"
          >
            {[0, 10, 20, 30, 40].map((tick) => {
              const x = BAR_LEFT + (tick / MAX_PAGES) * BAR_WIDTH;
              return (
                <React.Fragment key={`t-${tick}`}>
                  <Line
                    x1={x}
                    x2={x}
                    y1={8}
                    y2={106}
                    stroke={colors.border}
                    strokeWidth={1}
                  />
                  <SvgText
                    x={x}
                    y={121}
                    fontSize={9}
                    fill={colors.textSecondary}
                    textAnchor="middle"
                  >
                    {String(tick)}
                  </SvgText>
                </React.Fragment>
              );
            })}

            {ANSNIC_TOP4_BARS.map((bar, index) => {
              const y = 14 + index * 23;
              const width = Math.max(8, (bar.pages / MAX_PAGES) * BAR_WIDTH);
              return (
                <React.Fragment key={bar.code}>
                  <SvgText
                    x={BAR_LEFT - 6}
                    y={y + 11}
                    fontSize={10}
                    fontWeight="600"
                    fill={colors.textPrimary}
                    textAnchor="end"
                  >
                    {bar.code}
                  </SvgText>
                  <Rect
                    x={BAR_LEFT}
                    y={y}
                    width={width}
                    height={14}
                    rx={4}
                    fill={index === 0 ? colors.primary : colors.secondary}
                  />
                  <SvgText
                    x={BAR_RIGHT + 6}
                    y={y + 11}
                    fontSize={9.5}
                    fontWeight="600"
                    fill={colors.textSecondary}
                    textAnchor="start"
                  >
                    {`${bar.pages} pp.`}
                  </SvgText>
                </React.Fragment>
              );
            })}
          </Svg>
        </View>
      </View>
    );
  }

  const active =
    STOKOE_PARAMETERS.find((item) => item.key === selectedKey) ??
    STOKOE_PARAMETERS[0]!;

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {STOKOE_PARAMETERS.map((item) => (
          <CultureChip
            key={item.key}
            label={item.label}
            selected={item.key === selectedKey}
            accessibilityLabel={`${item.label}: ${item.subtitle}`}
            onPress={() => setSelectedKey(item.key)}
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
          {`${active.label} — ${active.subtitle}`}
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
          {active.description}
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
  exampleBox: {
    borderLeftWidth: 3,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs + 2,
    gap: 2,
  },
  exampleLine: {
    fontFamily: FONT_FAMILY.regular,
  },
  exampleLsn: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  noteText: {
    fontFamily: FONT_FAMILY.regular,
  },
});
