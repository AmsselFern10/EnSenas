import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Camera, TextAa } from 'phosphor-react-native';
import { StatusBadge } from '@/ui/components/MetaChip';
import { usePressScale } from '@/ui/components/usePressScale';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface CameraAccessGridProps {
  eligibleCategoryCount: number;
  onPressByCategory: () => void;
  onPressSpelling: () => void;
}

/**
 * Bloque de Cámara didáctica IA (2.0) en cuadrícula de 2 columnas:
 * 1) Por categoría (abre hoja 2.0C) y 2) Deletrear palabras (CAMARA_DELETREO).
 * Estrictamente sin Modo Libre en MVP 1.
 */
export const CameraAccessGrid = memo(function CameraAccessGrid({
  eligibleCategoryCount,
  onPressByCategory,
  onPressSpelling,
}: CameraAccessGridProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const byCatPress = usePressScale(false);
  const spellingPress = usePressScale(false);

  const categoryCountLabel =
    eligibleCategoryCount > 0
      ? `${eligibleCategoryCount} ${eligibleCategoryCount === 1 ? 'categoría' : 'categorías'}`
      : 'Ver disponibles';

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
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
          Cámara interactiva
        </Text>
        <StatusBadge label="En tu teléfono · Sin internet" tone="primary" />
      </View>

      <View style={styles.grid}>
        <AnimatedPressable
          accessibilityRole="button"
          accessibilityLabel={`Practicar con cámara por categoría, ${categoryCountLabel}`}
          onPress={onPressByCategory}
          onPressIn={() => {
            byCatPress.onPressIn();
            triggerSelectionHaptic();
          }}
          onPressOut={byCatPress.onPressOut}
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth,
            },
            byCatPress.animatedStyle,
          ]}
        >
          <View style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}>
            <Camera size={22} color={colors.primary} weight="duotone" />
          </View>
          <View style={styles.textBlock}>
            <Text
              numberOfLines={2}
              style={[
                styles.cardTitle,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                },
              ]}
            >
              Por categoría
            </Text>
            <Text
              numberOfLines={1}
              style={[
                styles.cardSubtitle,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {categoryCountLabel}
            </Text>
          </View>
        </AnimatedPressable>

        <AnimatedPressable
          accessibilityRole="button"
          accessibilityLabel="Deletrear palabras con la cámara"
          onPress={onPressSpelling}
          onPressIn={() => {
            spellingPress.onPressIn();
            triggerSelectionHaptic();
          }}
          onPressOut={spellingPress.onPressOut}
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth,
            },
            spellingPress.animatedStyle,
          ]}
        >
          <View style={[styles.iconBox, { backgroundColor: colors.secondarySoft }]}>
            <TextAa size={22} color={colors.secondary} weight="duotone" />
          </View>
          <View style={styles.textBlock}>
            <Text
              numberOfLines={2}
              style={[
                styles.cardTitle,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                },
              ]}
            >
              Deletrear palabras
            </Text>
            <Text
              numberOfLines={1}
              style={[
                styles.cardSubtitle,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              Letra a letra
            </Text>
          </View>
        </AnimatedPressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  section: {
    gap: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  sectionTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  grid: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  card: {
    flex: 1,
    minHeight: 124,
    borderRadius: RADII.card,
    padding: SPACING.lg,
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textBlock: {
    gap: SPACING.xs,
  },
  cardTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.compact,
  },
  cardSubtitle: {
    fontFamily: FONT_FAMILY.medium,
    fontVariant: ['tabular-nums'],
  },
});
