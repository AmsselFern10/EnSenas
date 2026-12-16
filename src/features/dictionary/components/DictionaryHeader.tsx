import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ArrowLeft } from 'phosphor-react-native';
import { CurvedHeader } from '@/ui/components/CurvedHeader';
import { IconButton } from '@/ui/components/IconButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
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
 * Cabecera curva institucional para el Diccionario LSN (1.1 raíz / 1.2 categoría)
 * con contraste WCAG 2.2 AA y buscador instantáneo embebido de 48 dp / 16 px.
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
  const { colors, scaleFont } = useAppTheme();

  return (
    <CurvedHeader radius={radius}>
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

        <View style={styles.titleBlock}>
          <Text
            accessibilityRole="header"
            numberOfLines={2}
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
          <Text
            numberOfLines={1}
            style={[
              styles.subtitle,
              {
                color: colors.headerSubtleText,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            {subtitle}
          </Text>
        </View>
      </View>

      <SearchInputBar
        value={searchQuery}
        onChangeText={onChangeSearch}
        placeholder={searchPlaceholder}
      />
    </CurvedHeader>
  );
});

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    minHeight: TOUCH_TARGET.minSize,
  },
  backButton: {
    marginLeft: -SPACING.sm,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  subtitle: {
    fontFamily: FONT_FAMILY.medium,
    fontVariant: ['tabular-nums'],
  },
});
