import React, { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CaretDown, CaretUp, Info, WarningCircle } from 'phosphor-react-native';
import type { Sena } from '@/data/supabase/types';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';

interface SignContextTipsCardProps {
  sena: Sena;
  isReferential?: boolean;
}

/**
 * Tarjeta editorial agrupada con Definición, Ejemplo de uso, aclaración de señas
 * aisladas y acordeón discreto de consejos o advertencias (colapsado por defecto).
 */
export const SignContextTipsCard = memo(function SignContextTipsCard({
  sena,
  isReferential = false,
}: SignContextTipsCardProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setExpanded(false);
  }, [sena.id]);

  const definitionText =
    sena.definicion?.trim() ||
    `Seña correspondiente a «${sena.nombre_comun.trim()}» en el Lenguaje de Señas Nicaragüense.`;
  const contextText = sena.contexto_uso?.trim();
  const hasWarning = Boolean(sena.advertencia?.trim());
  const tipText =
    sena.advertencia?.trim() ||
    `Mantén clara la configuración (${sena.configuracion_mano.toLowerCase()}) y la orientación (${sena.orientacion_palma.toLowerCase()}) para evitar confusiones.`;

  return (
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
      <View style={styles.summaryBlock}>
        <Text
          style={[
            styles.definitionText,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
            },
          ]}
        >
          {definitionText}
        </Text>

        {contextText ? (
          <Text
            style={[
              styles.contextText,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              },
            ]}
          >
            Uso frecuente: {contextText}
          </Text>
        ) : null}

        <Text
          style={[
            styles.scopeNote,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
            },
          ]}
        >
          {isReferential
            ? 'Seña aislada del LSN · Ilustración referencial.'
            : 'Seña aislada del LSN.'}
        </Text>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={
          hasWarning ? 'Advertencia y consejos para evitar errores' : 'Consejos para evitar errores'
        }
        onPress={() => {
          triggerSelectionHaptic();
          setExpanded((prev) => !prev);
        }}
        style={({ pressed }) => [
          styles.triggerRow,
          {
            borderTopColor: colors.border,
            borderTopWidth: borderWidth,
            opacity: pressed ? 0.78 : 1,
          },
        ]}
      >
        <View
          style={[
            styles.iconBox,
            {
              backgroundColor: hasWarning ? colors.warningSoft : colors.secondarySoft,
            },
          ]}
        >
          {hasWarning ? (
            <WarningCircle size={18} color={colors.warningText} weight="fill" />
          ) : (
            <Info size={18} color={colors.secondary} weight="fill" />
          )}
        </View>
        <Text
          style={[
            styles.triggerTitle,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
            },
          ]}
        >
          {hasWarning ? 'Advertencia y consejos' : 'Consejos para evitar errores'}
        </Text>
        {expanded ? (
          <CaretUp size={18} color={colors.textSecondary} weight="bold" />
        ) : (
          <CaretDown size={18} color={colors.textSecondary} weight="bold" />
        )}
      </Pressable>

      {expanded ? (
        <View
          style={[
            styles.expandedBody,
            {
              borderTopColor: colors.border,
              borderTopWidth: borderWidth,
              backgroundColor: hasWarning ? colors.warningSoft : colors.background,
            },
          ]}
        >
          <Text
            style={[
              styles.tipText,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
              },
            ]}
          >
            {tipText}
          </Text>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.cardLarge,
    overflow: 'hidden',
  },
  summaryBlock: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md + 2,
    gap: SPACING.xs + 2,
  },
  definitionText: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  contextText: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  scopeNote: {
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.tight,
    paddingTop: SPACING.xs,
  },
  triggerRow: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 2,
  },
  iconBox: {
    width: 30,
    height: 30,
    borderRadius: RADII.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  triggerTitle: {
    flex: 1,
    fontFamily: FONT_FAMILY.semiBold,
  },
  expandedBody: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  tipText: {
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.body,
  },
});
