import React, { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { CaretDown, CaretUp } from 'phosphor-react-native';
import type { TipoVoto } from '@/data/supabase/types';
import { usePressScale } from '@/ui/components/usePressScale';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';

interface ForumVotePillProps {
  count: number;
  activeVote: TipoVoto | null;
  disabled?: boolean;
  onVote: (tipoVoto: TipoVoto) => void;
}

/**
 * Control plano de votación (`▲ / ▼`): una sola cápsula exterior limpia sin
 * círculos gruesos anidados. El segmento activo destaca mediante relleno suave
 * y cambio nítido de color con números tabulares.
 */
export const ForumVotePill = memo(function ForumVotePill({
  count,
  activeVote,
  disabled = false,
  onVote,
}: ForumVotePillProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [focusSide, setFocusSide] = useState<TipoVoto | null>(null);
  const upPress = usePressScale(disabled);
  const downPress = usePressScale(disabled);

  const upSelected = activeVote === 'UP';
  const downSelected = activeVote === 'DOWN';

  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: colors.chipNeutral,
          borderColor:
            focusSide !== null
              ? colors.primary
              : upSelected
                ? colors.primary
                : downSelected
                  ? colors.warning
                  : colors.border,
          borderWidth: focusSide !== null ? Math.max(borderWidth, 2) : borderWidth,
          opacity: disabled ? 0.55 : 1,
        },
      ]}
    >
      <Animated.View style={upPress.animatedStyle}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Voto positivo (${count})`}
          accessibilityState={{ selected: upSelected, disabled }}
          disabled={disabled}
          onFocus={() => setFocusSide('UP')}
          onBlur={() => setFocusSide(null)}
          onPressIn={upPress.onPressIn}
          onPressOut={upPress.onPressOut}
          onPress={() => {
            if (disabled) return;
            triggerSelectionHaptic();
            onVote('UP');
          }}
          style={({ pressed }) => [
            styles.voteBtn,
            {
              backgroundColor: upSelected ? colors.primarySoft : 'transparent',
              opacity: pressed ? 0.72 : 1,
            },
          ]}
        >
          <CaretUp
            size={18}
            color={upSelected ? colors.primary : colors.textSecondary}
            weight={upSelected ? 'fill' : 'bold'}
          />
        </Pressable>
      </Animated.View>

      <Text
        accessibilityLabel={`Votos: ${count}`}
        style={[
          styles.countText,
          {
            color: upSelected
              ? colors.primary
              : downSelected
                ? colors.warningText
                : colors.textPrimary,
            fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
          },
        ]}
      >
        {count}
      </Text>

      <Animated.View style={downPress.animatedStyle}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Voto negativo"
          accessibilityState={{ selected: downSelected, disabled }}
          disabled={disabled}
          onFocus={() => setFocusSide('DOWN')}
          onBlur={() => setFocusSide(null)}
          onPressIn={downPress.onPressIn}
          onPressOut={downPress.onPressOut}
          onPress={() => {
            if (disabled) return;
            triggerSelectionHaptic();
            onVote('DOWN');
          }}
          style={({ pressed }) => [
            styles.voteBtn,
            {
              backgroundColor: downSelected ? colors.warningSoft : 'transparent',
              opacity: pressed ? 0.72 : 1,
            },
          ]}
        >
          <CaretDown
            size={18}
            color={downSelected ? colors.warningText : colors.textSecondary}
            weight={downSelected ? 'fill' : 'bold'}
          />
        </Pressable>
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  voteBtn: {
    minWidth: TOUCH_TARGET.minSize,
    minHeight: TOUCH_TARGET.minSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    minWidth: 26,
    textAlign: 'center',
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
    paddingHorizontal: SPACING.xs,
  },
});
