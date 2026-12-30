import React, { memo, useCallback, useState } from 'react';
import {
  type GestureResponderEvent,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Info } from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';
import {
  getWhoHearingRange,
  type HearingTone,
  WHO_HEARING_RANGES,
} from '../../constants/cultureVisualData';

const MIN_DB = 0;
const MAX_DB = 115;
const STEP_DB = 5;

function toneColor(
  tone: HearingTone,
  colors: ReturnType<typeof useAppTheme>['colors'],
): string {
  switch (tone) {
    case 'primary':
      return colors.primary;
    case 'secondary':
      return colors.secondary;
    case 'warning':
      return colors.warning;
    case 'error':
      return colors.error;
  }
}

/**
 * Simulador de umbrales OMS (2021) plano y 100 % responsivo:
 * - Cero anidamiento de tarjetas (un solo nivel `surface` con divisores de 1 dp).
 * - Diagrama nativo escalable con `scaleFont` (legible desde 320–360 dp + texto Extra).
 * - Banda activa distinguida por color accesible, peso tipográfico e insignia textual.
 */
export const CultureHearingSimulator = memo(function CultureHearingSimulator() {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [dbValue, setDbValue] = useState(42);
  const [trackWidth, setTrackWidth] = useState(0);

  const activeRange = getWhoHearingRange(dbValue);
  const activeColor = toneColor(activeRange.tone, colors);
  const ratio = (dbValue - MIN_DB) / (MAX_DB - MIN_DB);

  const updateFromTouch = useCallback(
    (event: GestureResponderEvent) => {
      if (trackWidth <= 0) return;
      const x = Math.max(0, Math.min(trackWidth, event.nativeEvent.locationX));
      const nextDb = Math.round((x / trackWidth) * MAX_DB);
      setDbValue(Math.max(MIN_DB, Math.min(MAX_DB, nextDb)));
    },
    [trackWidth],
  );

  const handleTrackLayout = useCallback((event: LayoutChangeEvent) => {
    setTrackWidth(event.nativeEvent.layout.width);
  }, []);

  const stepBy = useCallback(
    (delta: number) => {
      triggerSelectionHaptic();
      setDbValue((prev) => Math.max(MIN_DB, Math.min(MAX_DB, prev + delta)));
    },
    [triggerSelectionHaptic],
  );

  const labelFontSize = scaleFont(BASE_FONT_SIZES.label, 'label');
  const labelLineHeight = getLineHeightForFontSize(labelFontSize, 1.35);
  const bodyFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
  const bodyLineHeight = getLineHeightForFontSize(bodyFontSize, 1.45);
  const titleFontSize = scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle');
  const titleLineHeight = getLineHeightForFontSize(titleFontSize, 1.35);
  const valueFontSize = scaleFont(BASE_FONT_SIZES.topbar, 'topbar');
  const valueLineHeight = getLineHeightForFontSize(valueFontSize, 1.25);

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
        Promedio de 500, 1,000, 2,000 y 4,000 Hz en el mejor oído (escala OMS 2021).
      </Text>

      <View
        style={[
          styles.surfaceCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth,
          },
        ]}
      >
        <View style={styles.headerRow}>
          <Text
            style={[
              styles.controlLabel,
              {
                color: colors.textSecondary,
                fontSize: labelFontSize,
                lineHeight: labelLineHeight,
              },
            ]}
          >
            Nivel simulado
          </Text>
          <Text
            style={[
              styles.valueText,
              {
                color: colors.primary,
                fontSize: valueFontSize,
                lineHeight: valueLineHeight,
              },
            ]}
          >
            {`${dbValue} dB HL`}
          </Text>
        </View>

        <View
          accessibilityRole="adjustable"
          accessibilityLabel="Nivel de pérdida auditiva simulado en decibeles"
          accessibilityValue={{
            min: MIN_DB,
            max: MAX_DB,
            now: dbValue,
            text: `${dbValue} dB HL`,
          }}
          accessibilityActions={[
            { name: 'increment', label: 'Aumentar 5 decibeles' },
            { name: 'decrement', label: 'Disminuir 5 decibeles' },
          ]}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === 'increment') stepBy(STEP_DB);
            else if (e.nativeEvent.actionName === 'decrement') stepBy(-STEP_DB);
          }}
          onLayout={handleTrackLayout}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={updateFromTouch}
          onResponderMove={updateFromTouch}
          style={styles.trackHitArea}
        >
          <View style={[styles.trackBg, { backgroundColor: colors.border }]}>
            <View
              style={[
                styles.trackFill,
                {
                  width: `${ratio * 100}%`,
                  backgroundColor: colors.primary,
                },
              ]}
            />
          </View>
          <View
            style={[
              styles.thumb,
              {
                left: `${ratio * 100}%`,
                backgroundColor: colors.primary,
                borderColor: colors.surface,
              },
            ]}
          />
        </View>

        <View style={styles.stepRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Disminuir 5 decibeles"
            onPress={() => stepBy(-STEP_DB)}
            style={({ pressed }) => [
              styles.stepBtn,
              {
                backgroundColor: colors.chipNeutral,
                borderColor: colors.border,
                borderWidth,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.stepBtnText,
                {
                  color: colors.textPrimary,
                  fontSize: labelFontSize,
                  lineHeight: labelLineHeight,
                },
              ]}
            >
              −5 dB
            </Text>
          </Pressable>

          <Text
            style={[
              styles.ticksText,
              {
                color: colors.textSecondary,
                fontSize: labelFontSize,
                lineHeight: labelLineHeight,
              },
            ]}
          >
            0 — 115 dB
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Aumentar 5 decibeles"
            onPress={() => stepBy(STEP_DB)}
            style={({ pressed }) => [
              styles.stepBtn,
              {
                backgroundColor: colors.chipNeutral,
                borderColor: colors.border,
                borderWidth,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.stepBtnText,
                {
                  color: colors.textPrimary,
                  fontSize: labelFontSize,
                  lineHeight: labelLineHeight,
                },
              ]}
            >
              +5 dB
            </Text>
          </Pressable>
        </View>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View accessibilityLiveRegion="polite" style={styles.resultSection}>
          <View style={styles.resultHead}>
            <Text
              style={[
                styles.resultTitle,
                {
                  color: colors.textPrimary,
                  fontSize: titleFontSize,
                  lineHeight: titleLineHeight,
                },
              ]}
            >
              {activeRange.label}
            </Text>
            <View style={[styles.rangePill, { backgroundColor: activeColor }]}>
              <Text
                style={[
                  styles.rangePillText,
                  {
                    color: colors.onPrimary,
                    fontSize: labelFontSize,
                    lineHeight: labelLineHeight,
                  },
                ]}
              >
                {activeRange.rangeLabel}
              </Text>
            </View>
          </View>
          <Text
            style={[
              styles.resultDesc,
              {
                color: colors.textSecondary,
                fontSize: bodyFontSize,
                lineHeight: bodyLineHeight,
              },
            ]}
          >
            {activeRange.description}
          </Text>
        </View>
      </View>

      <View
        accessibilityLabel="Escala visual de categorías auditivas OMS 2021"
        style={styles.scaleBlock}
      >
        <View style={styles.scaleAxisRow}>
          {[0, 35, 65, 95, 115].map((tick) => (
            <Text
              key={`axis-${tick}`}
              style={[
                styles.axisTick,
                {
                  color: colors.textSecondary,
                  fontSize: labelFontSize,
                  lineHeight: labelLineHeight,
                },
              ]}
            >
              {`${tick}`}
            </Text>
          ))}
        </View>

        {WHO_HEARING_RANGES.map((range) => {
          const isActive = range.label === activeRange.label;
          const fill = toneColor(range.tone, colors);
          const leftPct = (range.min / MAX_DB) * 100;
          const widthPct = Math.max(8, ((range.max - range.min) / MAX_DB) * 100);

          return (
            <Pressable
              key={range.label}
              accessibilityRole="button"
              accessibilityLabel={`${range.label}, ${range.rangeLabel}${isActive ? ', rango activo' : ''}`}
              accessibilityState={{ selected: isActive }}
              onPress={() => {
                triggerSelectionHaptic();
                setDbValue(Math.round((range.min + range.max) / 2));
              }}
              style={[
                styles.bandRow,
                isActive
                  ? {
                      backgroundColor: colors.primarySoft,
                      borderColor: fill,
                      borderWidth: 1,
                    }
                  : null,
              ]}
            >
              <View style={styles.bandLabelRow}>
                <Text
                  style={[
                    styles.bandLabel,
                    {
                      color: isActive ? colors.textPrimary : colors.textSecondary,
                      fontFamily: isActive
                        ? FONT_FAMILY.bold
                        : FONT_FAMILY.medium,
                      fontSize: bodyFontSize,
                      lineHeight: bodyLineHeight,
                    },
                  ]}
                >
                  {range.label}
                </Text>
                <Text
                  style={[
                    styles.bandRange,
                    {
                      color: isActive ? colors.textPrimary : colors.textSecondary,
                      fontFamily: isActive
                        ? FONT_FAMILY.bold
                        : FONT_FAMILY.regular,
                      fontSize: labelFontSize,
                      lineHeight: labelLineHeight,
                    },
                  ]}
                >
                  {isActive ? `${range.rangeLabel} · Activo` : range.rangeLabel}
                </Text>
              </View>
              <View
                style={[
                  styles.bandTrack,
                  { backgroundColor: colors.chipNeutral },
                ]}
              >
                <View
                  style={[
                    styles.bandBar,
                    {
                      left: `${leftPct}%`,
                      width: `${Math.min(100 - leftPct, widthPct)}%`,
                      backgroundColor: fill,
                      opacity: isActive ? 1 : 0.42,
                    },
                  ]}
                />
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.footNote}>
        <Info size={16} color={colors.textSecondary} weight="regular" />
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
          <Text style={styles.bold}>Precisión clínica: </Text>
          Parte de la normativa hispanoamericana cita aún la escala clásica BIAP (1997). Aquí se prioriza la escala actualizada OMS (2021).
        </Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: SPACING.md,
  },
  caption: {
    fontFamily: FONT_FAMILY.regular,
  },
  surfaceCard: {
    borderRadius: RADII.card,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  controlLabel: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  valueText: {
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
  },
  trackHitArea: {
    minHeight: TOUCH_TARGET.minSize,
    justifyContent: 'center',
    position: 'relative',
  },
  trackBg: {
    height: 8,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  trackFill: {
    height: 8,
    borderRadius: RADII.pill,
  },
  thumb: {
    position: 'absolute',
    width: 24,
    height: 24,
    marginLeft: -12,
    borderRadius: RADII.pill,
    borderWidth: 2,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  stepBtn: {
    minHeight: TOUCH_TARGET.minSize,
    minWidth: 72,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  stepBtnText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontVariant: ['tabular-nums'],
  },
  ticksText: {
    fontFamily: FONT_FAMILY.medium,
    fontVariant: ['tabular-nums'],
  },
  divider: {
    height: 1,
    marginVertical: SPACING.xs,
  },
  resultSection: {
    gap: 6,
  },
  resultHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  resultTitle: {
    flex: 1,
    minWidth: 120,
    fontFamily: FONT_FAMILY.bold,
  },
  rangePill: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  rangePillText: {
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
  },
  resultDesc: {
    fontFamily: FONT_FAMILY.regular,
  },
  scaleBlock: {
    gap: SPACING.xs,
  },
  scaleAxisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xs,
  },
  axisTick: {
    fontFamily: FONT_FAMILY.medium,
    fontVariant: ['tabular-nums'],
  },
  bandRow: {
    borderRadius: RADII.button,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs + 2,
    gap: 4,
  },
  bandLabelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  bandLabel: {
    flexShrink: 1,
  },
  bandRange: {
    fontVariant: ['tabular-nums'],
  },
  bandTrack: {
    height: 10,
    borderRadius: RADII.pill,
    overflow: 'hidden',
    position: 'relative',
  },
  bandBar: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRadius: RADII.pill,
  },
  footNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.xs + 2,
    paddingHorizontal: 2,
  },
  noteText: {
    flex: 1,
    fontFamily: FONT_FAMILY.regular,
  },
  bold: {
    fontFamily: FONT_FAMILY.bold,
  },
});
