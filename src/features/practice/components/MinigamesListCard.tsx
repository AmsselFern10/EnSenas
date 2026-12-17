import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import {
  ArrowsLeftRight,
  CaretRight,
  CheckCircle,
  MagnifyingGlass,
  PlayCircle,
  SquaresFour,
  TextAa,
} from 'phosphor-react-native';
import { StatusBadge } from '@/ui/components/MetaChip';
import { usePressScale } from '@/ui/components/usePressScale';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  MINIGAME_DEFINITIONS,
  type MinigameDefinition,
  type PracticeActivityMode,
} from '../constants/practiceModes';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface MinigamesListCardProps {
  onSelectMode: (mode: PracticeActivityMode) => void;
}

function renderModeIcon(
  iconName: MinigameDefinition['iconName'],
  color: string,
) {
  switch (iconName) {
    case 'PlayCircle':
      return <PlayCircle size={20} color={color} weight="duotone" />;
    case 'ArrowsLeftRight':
      return <ArrowsLeftRight size={20} color={color} weight="duotone" />;
    case 'CheckCircle':
      return <CheckCircle size={20} color={color} weight="duotone" />;
    case 'SquaresFour':
      return <SquaresFour size={20} color={color} weight="duotone" />;
    case 'MagnifyingGlass':
      return <MagnifyingGlass size={20} color={color} weight="duotone" />;
    case 'TextAa':
      return <TextAa size={20} color={color} weight="duotone" />;
  }
}

interface MinigameRowProps {
  definition: MinigameDefinition;
  isLast: boolean;
  onPress: (mode: PracticeActivityMode) => void;
}

const MinigameRow = memo(function MinigameRow({
  definition,
  isLast,
  onPress,
}: MinigameRowProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(false);

  const isPrimary = definition.tone === 'primary';
  const badgeBg = isPrimary ? colors.primarySoft : colors.secondarySoft;
  const iconColor = isPrimary ? colors.primary : colors.secondary;

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={`${definition.title}. ${definition.subtitle}`}
      onPress={() => onPress(definition.code)}
      onPressIn={() => {
        onPressIn();
        triggerSelectionHaptic();
      }}
      onPressOut={onPressOut}
      style={[
        styles.row,
        !isLast && {
          borderBottomColor: colors.border,
          borderBottomWidth: borderWidth,
        },
        animatedStyle,
      ]}
    >
      <View style={[styles.iconBox, { backgroundColor: badgeBg }]}>
        {renderModeIcon(definition.iconName, iconColor)}
      </View>

      <View style={styles.textColumn}>
        <Text
          style={[
            styles.rowTitle,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
            },
          ]}
        >
          {definition.title}
        </Text>
        <Text
          numberOfLines={2}
          style={[
            styles.rowSubtitle,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
            },
          ]}
        >
          {definition.subtitle}
        </Text>
      </View>

      <CaretRight size={18} color={colors.textSecondary} weight="bold" />
    </AnimatedPressable>
  );
});

/**
 * Tarjeta única agrupada con los 6 minijuegos sin cámara del MVP (cero carditis).
 */
export const MinigamesListCard = memo(function MinigamesListCard({
  onSelectMode,
}: MinigamesListCardProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();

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
          Minijuegos sin cámara
        </Text>
        <StatusBadge label="6 modos · Sin internet" tone="secondary" />
      </View>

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
        {MINIGAME_DEFINITIONS.map((def, idx) => (
          <MinigameRow
            key={def.code}
            definition={def}
            isLast={idx === MINIGAME_DEFINITIONS.length - 1}
            onPress={onSelectMode}
          />
        ))}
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
  groupedCard: {
    borderRadius: RADII.cardLarge,
    overflow: 'hidden',
  },
  row: {
    minHeight: 62,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textColumn: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.body,
  },
  rowSubtitle: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.tight,
  },
});
