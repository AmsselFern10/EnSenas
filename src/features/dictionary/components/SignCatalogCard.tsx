import React, { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Camera, CaretRight, Star } from 'phosphor-react-native';
import type { Sena } from '@/data/supabase/types';
import { HandSignIcon } from '@/ui/components/HandSignIcon';
import { IconButton } from '@/ui/components/IconButton';
import { MetaChip } from '@/ui/components/MetaChip';
import { usePressScale } from '@/ui/components/usePressScale';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { shouldShowRedundantSubtitle } from '../utils/searchSigns';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface SignCatalogCardProps {
  sena: Sena;
  categoryName?: string;
  showCategoryBadge?: boolean;
  isFavorite: boolean;
  /** Permite sobrescribir la elegibilidad de cámara (categoría no habilitada). */
  supportsCamera?: boolean;
  onPress: (senaId: string) => void;
  onToggleFavorite: (senaId: string) => void;
  onPressCamera?: (sena: Sena) => void;
}

/**
 * Fila/tarjeta optimizada de seña LSN (>= 74 dp, áreas táctiles 48 × 48 dp).
 * Aplica principio de no redundancia (Mayer): solo muestra nombre común si aporta
 * información distinta a la glosa, y oculta cámara si soporta_camara = false.
 */
export const SignCatalogCard = memo(function SignCatalogCard({
  sena,
  categoryName,
  showCategoryBadge = false,
  isFavorite,
  supportsCamera,
  onPress,
  onToggleFavorite,
  onPressCamera,
}: SignCatalogCardProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(false);
  const [focused, setFocused] = useState(false);

  const glosaText = sena.glosa.trim().toUpperCase();
  const commonName = sena.nombre_comun.trim();
  const showDistinctCommonName = shouldShowRedundantSubtitle(glosaText, commonName);

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={`Seña ${glosaText}${categoryName ? `, categoría ${categoryName}` : ''}. Toca para ver ficha detallada.`}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={() => onPress(sena.id)}
      onPressIn={() => {
        onPressIn();
        triggerSelectionHaptic();
      }}
      onPressOut={onPressOut}
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: focused ? colors.primary : colors.border,
          borderWidth: focused ? Math.max(borderWidth, 2) : borderWidth,
        },
        animatedStyle,
      ]}
    >
      <HandSignIcon size={48} tone="secondary" />

      <View style={styles.textColumn}>
        {showDistinctCommonName ? (
          <>
            <Text
              numberOfLines={1}
              style={[
                styles.commonNameTitle,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                },
              ]}
            >
              {commonName}
            </Text>
            <Text
              numberOfLines={1}
              style={[
                styles.glosaSubtitle,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {`GLOSA: ${glosaText}`}
            </Text>
          </>
        ) : (
          <Text
            numberOfLines={1}
            style={[
              styles.glosaTitle,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.glosa, 'rowTitle'),
              },
            ]}
          >
            {`GLOSA: ${glosaText}`}
          </Text>
        )}

        {showCategoryBadge && categoryName ? (
          <View style={styles.chipRow}>
            <MetaChip label={categoryName} />
          </View>
        ) : null}
      </View>

      <View style={styles.actionsRow}>
        {(supportsCamera ?? sena.soporta_camara === true) && onPressCamera ? (
          <IconButton
            accessibilityLabel={`Practicar ${glosaText} con cámara`}
            onPress={() => onPressCamera(sena)}
          >
            <Camera size={20} color={colors.primary} weight="duotone" />
          </IconButton>
        ) : null}

        <IconButton
          accessibilityLabel={
            isFavorite
              ? `Quitar ${glosaText} de favoritas`
              : `Guardar ${glosaText} en favoritas`
          }
          accessibilityState={{ selected: isFavorite }}
          onPress={() => {
            triggerSelectionHaptic();
            onToggleFavorite(sena.id);
          }}
        >
          <Star
            size={20}
            color={isFavorite ? colors.warning : colors.textSecondary}
            weight={isFavorite ? 'fill' : 'regular'}
          />
        </IconButton>

        <CaretRight size={18} color={colors.textSecondary} weight="bold" />
      </View>
    </AnimatedPressable>
  );
});

const styles = StyleSheet.create({
  card: {
    minHeight: 74,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  textColumn: {
    flex: 1,
    gap: 2,
  },
  commonNameTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.body,
  },
  glosaSubtitle: {
    fontFamily: FONT_FAMILY.semiBold,
    letterSpacing: 0.45,
    lineHeight: LINE_HEIGHTS.tight,
  },
  glosaTitle: {
    fontFamily: FONT_FAMILY.bold,
    letterSpacing: 0.45,
    lineHeight: LINE_HEIGHTS.body,
  },
  chipRow: {
    flexDirection: 'row',
    paddingTop: SPACING.xs,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginRight: -SPACING.xs,
  },
});
