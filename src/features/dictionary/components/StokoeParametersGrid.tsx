import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  ArrowsClockwise,
  Compass,
  HandPalm,
  MapPin,
} from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import type { StokoeParameterItem } from '../utils/signDetailMedia';

interface StokoeParametersGridProps {
  parameters: readonly StokoeParameterItem[];
}

function renderParamIcon(
  id: StokoeParameterItem['id'],
  color: string,
) {
  switch (id) {
    case 'handshape':
      return <HandPalm size={18} color={color} weight="duotone" />;
    case 'location':
      return <MapPin size={18} color={color} weight="duotone" />;
    case 'orientation':
      return <Compass size={18} color={color} weight="duotone" />;
    case 'movement':
      return <ArrowsClockwise size={18} color={color} weight="duotone" />;
  }
}

/**
 * Tarjeta única agrupada con 4 filas compactas separadas por divisores sutiles
 * para los parámetros articulatorios de Stokoe.
 */
export const StokoeParametersGrid = memo(function StokoeParametersGrid({
  parameters,
}: StokoeParametersGridProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();

  return (
    <View style={styles.section}>
      <Text
        accessibilityRole="header"
        style={[
          styles.sectionTitle,
          {
            color: colors.textPrimary,
            fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
          },
        ]}
      >
        Cómo ejecutarla
      </Text>

      <View
        style={[
          styles.groupedCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth,
          },
        ]}
      >
        {parameters.map((param, idx) => {
          const isSecondary = idx % 2 === 1;
          const badgeBg = isSecondary ? colors.secondarySoft : colors.primarySoft;
          const iconColor = isSecondary ? colors.secondary : colors.primary;
          const isLast = idx === parameters.length - 1;

          return (
            <View
              key={param.id}
              style={[
                styles.row,
                !isLast && {
                  borderBottomColor: colors.border,
                  borderBottomWidth: borderWidth,
                },
              ]}
            >
              <View style={[styles.iconBox, { backgroundColor: badgeBg }]}>
                {renderParamIcon(param.id, iconColor)}
              </View>
              <View style={styles.rowText}>
                <Text
                  style={[
                    styles.paramLabel,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  {param.label}
                </Text>
                <Text
                  style={[
                    styles.paramValue,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                    },
                  ]}
                >
                  {param.value}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  section: {
    gap: SPACING.sm + 2,
  },
  sectionTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  groupedCard: {
    borderRadius: RADII.cardLarge,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: SPACING.md,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: RADII.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  paramLabel: {
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.tight,
  },
  paramValue: {
    fontFamily: FONT_FAMILY.semiBold,
    lineHeight: LINE_HEIGHTS.body,
  },
});
