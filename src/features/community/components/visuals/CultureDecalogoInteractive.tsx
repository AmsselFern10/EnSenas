import React, { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';
import {
  DECALOGO_ITEMS,
  ETIQUETTE_ROWS,
} from '../../constants/cultureVisualData';
import { CultureChip } from './CultureChip';

export interface CultureDecalogoInteractiveProps {
  mode: 'decalogo' | 'etiquette';
}

export const CultureDecalogoInteractive = memo(
  function CultureDecalogoInteractive({ mode }: CultureDecalogoInteractiveProps) {
    const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
      useAppTheme();
    const [checked, setChecked] = useState<Record<number, boolean>>({});
    const [knowsLsn, setKnowsLsn] = useState(false);

    const labelFontSize = scaleFont(BASE_FONT_SIZES.label, 'label');
    const labelLineHeight = getLineHeightForFontSize(labelFontSize, 1.35);
    const bodyFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
    const bodyLineHeight = getLineHeightForFontSize(bodyFontSize, 1.45);

    if (mode === 'etiquette') {
      return (
        <View style={styles.container}>
          <View style={styles.switchRow}>
            <CultureChip
              label="No sé LSN"
              selected={!knowsLsn}
              accessibilityLabel="Si aún no sé LSN"
              grow
              onPress={() => setKnowsLsn(false)}
            />
            <CultureChip
              label="Sí sé LSN"
              selected={knowsLsn}
              accessibilityLabel="Si ya sé LSN"
              grow
              onPress={() => setKnowsLsn(true)}
            />
          </View>

          {ETIQUETTE_ROWS.map((row) => (
            <View
              key={row.id}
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
                  styles.situationTitle,
                  {
                    color: colors.primary,
                    fontSize: bodyFontSize,
                    lineHeight: bodyLineHeight,
                  },
                ]}
              >
                {row.situation}
              </Text>
              <Text
                style={[
                  styles.text,
                  {
                    color: colors.textPrimary,
                    fontSize: bodyFontSize,
                    lineHeight: bodyLineHeight,
                  },
                ]}
              >
                {knowsLsn ? row.siLsn : row.noLsn}
              </Text>
            </View>
          ))}
        </View>
      );
    }

    const doneCount = DECALOGO_ITEMS.reduce(
      (sum, _, idx) => sum + (checked[idx] ? 1 : 0),
      0,
    );

    return (
      <View style={styles.container}>
        <Text
          style={[
            styles.counter,
            {
              color: colors.textSecondary,
              fontSize: labelFontSize,
              lineHeight: labelLineHeight,
            },
          ]}
        >
          {`Pautas revisadas: ${doneCount} de ${DECALOGO_ITEMS.length}`}
        </Text>
        {DECALOGO_ITEMS.map((text, index) => {
          const isDone = Boolean(checked[index]);
          return (
            <Pressable
              key={`dec-${index}`}
              accessibilityRole="checkbox"
              accessibilityLabel={`Pauta ${index + 1}: ${text}`}
              accessibilityState={{ checked: isDone }}
              onPress={() => {
                triggerSelectionHaptic();
                setChecked((prev) => ({ ...prev, [index]: !prev[index] }));
              }}
              style={[
                styles.checkRow,
                {
                  backgroundColor: isDone
                    ? colors.successSoft
                    : colors.surface,
                  borderColor: isDone ? colors.success : colors.border,
                  borderWidth,
                },
              ]}
            >
              <View
                style={[
                  styles.numBadge,
                  {
                    backgroundColor: isDone
                      ? colors.success
                      : colors.primarySoft,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.numText,
                    {
                      color: isDone ? colors.onPrimary : colors.primary,
                      fontSize: labelFontSize,
                      lineHeight: labelLineHeight,
                    },
                  ]}
                >
                  {String(index + 1)}
                </Text>
              </View>
              <Text
                style={[
                  styles.checkText,
                  {
                    color: colors.textPrimary,
                    fontSize: bodyFontSize,
                    lineHeight: bodyLineHeight,
                  },
                ]}
              >
                {text}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    gap: SPACING.xs + 2,
  },
  counter: {
    fontFamily: FONT_FAMILY.semiBold,
    fontVariant: ['tabular-nums'],
  },
  switchRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  card: {
    borderRadius: RADII.card,
    padding: SPACING.sm + 2,
    gap: 4,
  },
  situationTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  text: {
    fontFamily: FONT_FAMILY.regular,
  },
  checkRow: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.card,
    padding: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  numBadge: {
    width: 24,
    height: 24,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  numText: {
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
  },
  checkText: {
    flex: 1,
    fontFamily: FONT_FAMILY.regular,
  },
});
