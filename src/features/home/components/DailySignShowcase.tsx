import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Play } from 'phosphor-react-native';
import { usePressScale } from '@/ui/components/usePressScale';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import type { DailySignItem } from '../dailySign';
import { SignPreviewArtwork } from './SignPreviewArtwork';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface DailySignShowcaseProps {
  dailySign: DailySignItem;
  onOpenDemo: () => void;
}

/**
 * Zona 2 de Inicio Contextual: vitrina «Seña del día» en Azul Pacífico sereno.
 * Muestra únicamente glosa + categoría para evitar competir con la categoría activa.
 */
export const DailySignShowcase = memo(function DailySignShowcase({
  dailySign,
  onOpenDemo,
}: DailySignShowcaseProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(false);

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={`Seña del día: ${dailySign.glosa}, categoría ${dailySign.categoryName}. Toca para ver demostración rápida.`}
      onPress={onOpenDemo}
      onPressIn={() => {
        onPressIn();
        triggerSelectionHaptic();
      }}
      onPressOut={onPressOut}
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.secondaryBorder,
          borderWidth,
        },
        animatedStyle,
      ]}
    >
      <SignPreviewArtwork size={68} />

      <View style={styles.textColumn}>
        <Text
          numberOfLines={1}
          style={[
            styles.eyebrow,
            {
              color: colors.secondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
            },
          ]}
        >
          Seña del día
        </Text>
        <Text
          numberOfLines={2}
          style={[
            styles.glosa,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.glosa, 'rowTitle'),
            },
          ]}
        >
          {dailySign.glosa}
        </Text>
        <Text
          numberOfLines={1}
          style={[
            styles.category,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
            },
          ]}
        >
          {dailySign.categoryName}
        </Text>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Reproducir demostración rápida de ${dailySign.glosa}`}
        onPress={onOpenDemo}
        onPressIn={() => {
          onPressIn();
          triggerSelectionHaptic();
        }}
        onPressOut={onPressOut}
        style={({ pressed }) => [
          styles.playButton,
          {
            backgroundColor: colors.secondarySoft,
            borderColor: colors.secondaryBorder,
            borderWidth,
            opacity: pressed ? 0.78 : 1,
          },
        ]}
      >
        <Play size={20} color={colors.secondary} weight="fill" />
      </Pressable>
    </AnimatedPressable>
  );
});

const styles = StyleSheet.create({
  card: {
    minHeight: 92,
    borderRadius: RADII.cardLarge,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  textColumn: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  glosa: {
    fontFamily: FONT_FAMILY.bold,
    letterSpacing: 0.56,
  },
  category: {
    fontFamily: FONT_FAMILY.regular,
  },
  playButton: {
    width: TOUCH_TARGET.minSize,
    height: TOUCH_TARGET.minSize,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
