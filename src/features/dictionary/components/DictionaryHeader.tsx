import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ArrowLeft } from 'phosphor-react-native';
import { CurvedTabBanner } from '@/ui/components/CurvedTabBanner';
import { IconButton } from '@/ui/components/IconButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { SearchInputBar } from './SearchInputBar';

interface DictionaryHeaderProps {
  title: string;
  subtitle: string;
  searchQuery: string;
  onChangeSearch: (query: string) => void;
  searchPlaceholder?: string;
  onBack?: () => void;
  radius?: 'root' | 'inner';
}

/**
 * Cabecera curva institucional para el Diccionario LSN (1.1 raíz / 1.2 categoría).
 * Usa el banner unificado: título + contador en píldora discreta en la Fila 1 y
 * buscador instantáneo de 48 dp / 16 px en la Fila 2.
 */
export const DictionaryHeader = memo(function DictionaryHeader({
  title,
  subtitle,
  searchQuery,
  onChangeSearch,
  searchPlaceholder = 'Buscar seña, glosa o categoría...',
  onBack,
  radius = 'root',
}: DictionaryHeaderProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();

  const row1 = (
    <View style={styles.titleRow}>
      {onBack ? (
        <IconButton
          accessibilityLabel="Volver"
          onPress={onBack}
          style={styles.backButton}
        >
          <ArrowLeft size={24} color={colors.onHeader} weight="bold" />
        </IconButton>
      ) : null}

      <Text
        accessibilityRole="header"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.78}
        style={[
          styles.title,
          {
            color: colors.onHeader,
            fontSize: scaleFont(BASE_FONT_SIZES.h1Onboarding, 'h1'),
          },
        ]}
      >
        {title}
      </Text>

      {subtitle ? (
        <View
          style={[
            styles.counterPill,
            {
              backgroundColor: colors.headerGlassBg,
              borderColor: colors.headerGlassBorder,
              borderWidth,
            },
          ]}
        >
          <Text
            numberOfLines={1}
            style={[
              styles.counterText,
              {
                color: colors.onHeader,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            {subtitle}
          </Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <CurvedTabBanner
      radius={radius}
      row1={row1}
      row2={
        <SearchInputBar
          value={searchQuery}
          onChangeText={onChangeSearch}
          placeholder={searchPlaceholder}
        />
      }
    />
  );
});

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    minHeight: TOUCH_TARGET.minSize,
  },
  backButton: {
    minWidth: TOUCH_TARGET.minSize,
    minHeight: TOUCH_TARGET.minSize,
    marginLeft: -SPACING.sm,
  },
  title: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  counterPill: {
    minHeight: 32,
    maxWidth: '54%',
    flexShrink: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontVariant: ['tabular-nums'],
  },
});
