import React, { forwardRef, memo, useImperativeHandle } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Timer } from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import { useGameTimer } from '../hooks/useGameTimer';

export interface GameTimerPillHandle {
  getElapsedMs: () => number;
  resetTimer: () => void;
}

export interface GameTimerPillProps {
  enabled: boolean;
  totalSeconds: number;
  paused: boolean;
  roundKey: string | number;
  onTimeout: () => void;
}

/**
 * Temporizador aislado en su propio subcomponente:
 * cada tick de 1 s re-renderiza únicamente esta píldora, evitando
 * re-renders en la pantalla activa, las cuadrículas de opciones o el reproductor de video.
 */
export const GameTimerPill = memo(
  forwardRef<GameTimerPillHandle, GameTimerPillProps>(function GameTimerPill(
    { enabled, totalSeconds, paused, roundKey, onTimeout },
    ref,
  ) {
    const { colors, borderWidth, scaleFont } = useAppTheme();
    const { secondsLeft, getElapsedMs, resetTimer } = useGameTimer({
      enabled,
      totalSeconds,
      paused,
      roundKey,
      onTimeout,
    });

    useImperativeHandle(
      ref,
      () => ({
        getElapsedMs,
        resetTimer,
      }),
      [getElapsedMs, resetTimer],
    );

    const isTimerLow = secondsLeft <= 4;

    return (
      <View
        accessible
        accessibilityLabel={`Tiempo restante: ${secondsLeft} segundos`}
        style={[
          styles.metricPill,
          {
            backgroundColor: isTimerLow
              ? colors.warningSoft
              : colors.secondarySoft,
            borderColor: isTimerLow
              ? colors.warning
              : colors.secondaryBorder,
            borderWidth,
          },
        ]}
      >
        <Timer
          size={15}
          color={isTimerLow ? colors.warningText : colors.secondary}
          weight="bold"
        />
        <Text
          style={[
            styles.metricText,
            {
              color: isTimerLow ? colors.warningText : colors.secondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
            },
          ]}
        >
          {`${secondsLeft} s`}
        </Text>
      </View>
    );
  }),
);

const styles = StyleSheet.create({
  metricPill: {
    minHeight: 34,
    paddingHorizontal: SPACING.sm + 2,
    borderRadius: RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  metricText: {
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
  },
});
