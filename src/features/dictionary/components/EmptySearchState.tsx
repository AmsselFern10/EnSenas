import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FolderOpen, MagnifyingGlass, Star } from 'phosphor-react-native';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';

export type EmptySearchStateMode =
  | 'search'
  | 'favorites'
  | 'empty-category'
  | 'not-found';

interface EmptySearchStateProps {
  mode: EmptySearchStateMode;
  query?: string;
  onClearFilters: () => void;
}

/**
 * Estado vacío sereno y diferenciado (sin métricas negativas ni tecnicismos)
 * para búsqueda, favoritas, categoría vacía o categoría no encontrada.
 */
export const EmptySearchState = memo(function EmptySearchState({
  mode,
  query,
  onClearFilters,
}: EmptySearchStateProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();

  const isFavorites = mode === 'favorites';
  const isCategoryEmpty = mode === 'empty-category';
  const isNotFound = mode === 'not-found';

  const title = isFavorites
    ? 'Aún no tienes señas favoritas'
    : isCategoryEmpty
      ? 'Aún no hay señas en esta categoría'
      : isNotFound
        ? 'Categoría no encontrada'
        : 'No encontramos señas con esa búsqueda';

  const description = isFavorites
    ? 'Toca la estrella en cualquier seña del diccionario para tenerla siempre a mano.'
    : isCategoryEmpty
      ? 'Pronto agregaremos nuevas señas aquí. Mientras tanto puedes explorar las demás categorías.'
      : isNotFound
        ? 'Esta categoría ya no está disponible o cambió. Vuelve al diccionario para ver las categorías activas.'
        : query && query.trim().length > 0
          ? `No hay coincidencias para «${query.trim()}». Prueba con otra palabra o limpia los filtros.`
          : 'Prueba cambiando el filtro activo para explorar todas las categorías.';

  const actionLabel = isFavorites || isCategoryEmpty || isNotFound
    ? 'Explorar categorías'
    : 'Limpiar filtros';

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
            backgroundColor: isFavorites
              ? colors.warningSoft
              : isCategoryEmpty || isNotFound
                ? colors.primarySoft
                : colors.secondarySoft,
          },
        ]}
      >
        {isFavorites ? (
          <Star size={26} color={colors.warningText} weight="fill" />
        ) : isCategoryEmpty || isNotFound ? (
          <FolderOpen size={26} color={colors.primary} weight="duotone" />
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
        label={actionLabel}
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
