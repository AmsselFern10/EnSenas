import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MagnifyingGlass, Star } from 'phosphor-react-native';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';

interface EmptySearchStateProps {
  mode: 'search' | 'favorites';
  query?: string;
  onClearFilters: () => void;
}

/**
 * Estado vacío sereno (cero métricas negativas ni tecnicismos) cuando no hay coincidencias
 * de búsqueda o la lista de Favoritas aún no tiene señas guardadas.
 */
export const EmptySearchState = memo(function EmptySearchState({
  mode,
  query,
  onClearFilters,
}: EmptySearchStateProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();

  const isFavorites = mode === 'favorites';
  const title = isFavorites
    ? 'Aún no tienes señas favoritas'
    : 'No encontramos señas con esa búsqueda';
  const description = isFavorites
    ? 'Toca la estrella en cualquier seña del diccionario para tenerla siempre a mano.'
    : query
      ? `No hay coincidencias para «${query.trim()}». Prueba con otra palabra o limpia los filtros.`
      : 'Prueba cambiando el filtro activo para explorar todas las categorías.';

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
      <View
        accessibilityElementsHidden
        style={[
          styles.iconCircle,
          {
            backgroundColor: isFavorites ? colors.warningSoft : colors.secondarySoft,
          },
        ]}
      >
        {isFavorites ? (
          <Star size={26} color={colors.warningText} weight="fill" />
        ) : (
          <MagnifyingGlass size={26} color={colors.secondary} weight="bold" />
        )}
      </View>

      <Text
        accessibilityRole="header"
        style={[
          styles.title,
          {
            color: colors.textPrimary,
            fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
          },
        ]}
      >
        {title}
      </Text>

      <Text
        style={[
          styles.description,
          {
            color: colors.textSecondary,
            fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
          },
        ]}
      >
        {description}
      </Text>

      <SecondaryButton
        label={isFavorites ? 'Explorar categorías' : 'Limpiar filtros'}
        onPress={onClearFilters}
        style={styles.actionButton}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.xxl,
    alignItems: 'center',
    gap: SPACING.md,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.hero,
  },
  description: {
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.body,
  },
  actionButton: {
    marginTop: SPACING.xs,
    width: '100%',
  },
});
