import React, { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Camera } from 'phosphor-react-native';
import type { Categoria } from '@/data/supabase/types';
import { usePressScale } from '@/ui/components/usePressScale';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { CategoryIcon } from './CategoryIcon';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface CategoryGridCardProps {
  category: Categoria;
  signCount: number;
  supportsCamera: boolean;
  onPress: (categoryId: string) => void;
}

/**
 * Tarjeta simétrica de la cuadrícula para las 11 categorías canónicas (7 base + 4 complementarias).
 * El indicador de cámara aparece únicamente en las 5 categorías habilitadas.
 */
export const CategoryGridCard = memo(function CategoryGridCard({
  category,
  signCount,
  supportsCamera,
  onPress,
}: CategoryGridCardProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(false);
  const [focused, setFocused] = useState(false);
  const tone = category.grupo === 'INTERACCION' ? 'secondary' : 'primary';
  const countLabel = `${signCount} ${signCount === 1 ? 'seña' : 'señas'}`;

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={`${category.nombre}, ${countLabel}${supportsCamera ? ', compatible con cámara' : ''}`}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={() => onPress(category.id)}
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
      <View style={styles.topRow}>
        <CategoryIcon iconName={category.icono} tone={tone} size={40} />
        {supportsCamera ? (
          <View
            accessibilityElementsHidden
            style={[
              styles.cameraBadge,
              { backgroundColor: colors.primarySoft },
            ]}
          >
            <Camera size={14} color={colors.primary} weight="fill" />
          </View>
        ) : null}
      </View>

      <View style={styles.textBlock}>
        <Text
          numberOfLines={3}
          style={[
            styles.title,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
            },
          ]}
        >
          {category.nombre}
        </Text>
        <Text
          numberOfLines={1}
          style={[
            styles.count,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
            },
          ]}
        >
          {countLabel}
        </Text>
      </View>
    </AnimatedPressable>
  );
});

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minHeight: 120,
    borderRadius: RADII.card,
    padding: SPACING.md + 2,
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  cameraBadge: {
    width: 28,
    height: 28,
    borderRadius: RADII.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textBlock: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    gap: SPACING.xs,
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.compact,
  },
  count: {
    fontFamily: FONT_FAMILY.medium,
    fontVariant: ['tabular-nums'],
  },
});
