import React, { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CheckCircle, XCircle } from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';
import { TERM_COMPARISONS } from '../../constants/cultureVisualData';

const DEFAULT_VISIBLE = 4;

/**
 * Guía de lenguaje respetuoso `Usar / Evitar`:
 * mantiene primero la forma recomendada (`USAR`) con bloques de tinte suave
 * e ícono semántico sin recuadros gruesos anidados.
 */
export const CultureTermComparison = memo(function CultureTermComparison() {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [showAll, setShowAll] = useState(false);

  const visible = showAll
    ? TERM_COMPARISONS
    : TERM_COMPARISONS.slice(0, DEFAULT_VISIBLE);

  const labelFontSize = scaleFont(BASE_FONT_SIZES.label, 'label');
  const labelLineHeight = getLineHeightForFontSize(labelFontSize, 1.35);
  const bodyFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
  const bodyLineHeight = getLineHeightForFontSize(bodyFontSize, 1.45);

  return (
    <View style={styles.container}>
      {visible.map((row) => (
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
          <View
            style={[styles.softBlock, { backgroundColor: colors.successSoft }]}
          >
            <View style={styles.tagRow}>
              <CheckCircle size={15} color={colors.success} weight="fill" />
              <Text
                style={[
                  styles.tag,
                  {
                    color: colors.success,
                    fontSize: labelFontSize,
                    lineHeight: labelLineHeight,
                  },
                ]}
              >
                Usar
              </Text>
            </View>
            <Text
              style={[
                styles.value,
                {
                  color: colors.textPrimary,
                  fontSize: bodyFontSize,
                  lineHeight: bodyLineHeight,
                },
              ]}
            >
              {row.recommended}
            </Text>
          </View>

          <View
            style={[styles.softBlock, { backgroundColor: colors.errorSoft }]}
          >
            <View style={styles.tagRow}>
              <XCircle size={15} color={colors.error} weight="fill" />
              <Text
                style={[
                  styles.tag,
                  {
                    color: colors.error,
                    fontSize: labelFontSize,
                    lineHeight: labelLineHeight,
                  },
                ]}
              >
                Evitar
              </Text>
            </View>
            <Text
              style={[
                styles.value,
                {
                  color: colors.textPrimary,
                  fontSize: bodyFontSize,
                  lineHeight: bodyLineHeight,
                },
              ]}
            >
              {row.avoid}
            </Text>
          </View>

          <Text
            style={[
              styles.reason,
              {
                color: colors.textSecondary,
                fontSize: labelFontSize,
                lineHeight: labelLineHeight,
              },
            ]}
          >
            <Text style={styles.bold}>{`${row.context}: `}</Text>
            {row.reason}
          </Text>
        </View>
      ))}

      {TERM_COMPARISONS.length > DEFAULT_VISIBLE ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            showAll
              ? 'Mostrar menos comparaciones'
              : `Ver las ${TERM_COMPARISONS.length} comparaciones`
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
              : `Ver las ${TERM_COMPARISONS.length} comparaciones`}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: SPACING.md,
  },
  card: {
    borderRadius: RADII.card,
    padding: SPACING.md,
    gap: SPACING.xs + 2,
  },
  softBlock: {
    borderRadius: RADII.button,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs + 2,
    gap: 2,
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  tag: {
    fontFamily: FONT_FAMILY.bold,
    textTransform: 'uppercase',
  },
  value: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  reason: {
    fontFamily: FONT_FAMILY.regular,
    marginTop: 2,
  },
  bold: {
    fontFamily: FONT_FAMILY.bold,
  },
  toggleBtn: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  toggleText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
});
