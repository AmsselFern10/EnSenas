import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle, Timer, X } from 'phosphor-react-native';
import { IconButton } from '@/ui/components/IconButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';

interface GameHeaderBarProps {
  title: string;
  currentRound: number;
  totalRounds: number;
  correctCount: number;
  withTimer: boolean;
  secondsLeft?: number;
  timerSlot?: React.ReactNode;
  exitConfirmVisible: boolean;
  onRequestExit: () => void;
  onCancelExit: () => void;
  onConfirmExit: () => void;
}

/**
 * Cabecera fija accesible para la pantalla 2.2 Juego Activo (sin BottomTabBar):
 * - Botón de salida con confirmación inline no destructiva.
 * - Barra de progreso segmentada por ronda (respeta useReducedMotion()).
 * - Temporizador discreto en `tabular-nums` únicamente cuando `withTimer === true`.
 * - Contador de aciertos sin vidas ni puntos XP.
 */
export const GameHeaderBar = memo(function GameHeaderBar({
  title,
  currentRound,
  totalRounds,
  correctCount,
  withTimer,
  secondsLeft = 0,
  timerSlot,
  exitConfirmVisible,
  onRequestExit,
  onCancelExit,
  onConfirmExit,
}: GameHeaderBarProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const insets = useSafeAreaInsets();

  const safeTotal = Math.max(1, totalRounds);
  const clampedCurrent = Math.min(safeTotal, Math.max(1, currentRound));
  const isTimerLow = withTimer && secondsLeft <= 4;

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: colors.surface,
          borderBottomColor: colors.border,
          borderBottomWidth: borderWidth,
          paddingTop: insets.top + SPACING.xs,
        },
      ]}
    >
      <View style={styles.topRow}>
        <IconButton
          accessibilityLabel="Salir de la ronda"
          onPress={() => {
            triggerSelectionHaptic();
            onRequestExit();
          }}
          style={[
            styles.closeButton,
            {
              backgroundColor: colors.chipNeutral,
            },
          ]}
        >
          <X size={20} color={colors.textPrimary} weight="bold" />
        </IconButton>

        <View style={styles.centerMeta}>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.82}
            style={[
              styles.title,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
              },
            ]}
          >
            {title}
          </Text>
          <Text
            style={[
              styles.roundText,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            {`Ronda ${clampedCurrent} de ${safeTotal}`}
          </Text>
        </View>

        <View style={styles.rightPills}>
          {withTimer ? (
            timerSlot ?? (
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
            )
          ) : null}

          <View
            accessible
            accessibilityLabel={`Aciertos acumulados: ${correctCount}`}
            style={[
              styles.metricPill,
              {
                backgroundColor: colors.successSoft,
                borderColor: colors.success,
                borderWidth,
              },
            ]}
          >
            <CheckCircle size={15} color={colors.success} weight="fill" />
            <Text
              style={[
                styles.metricText,
                {
                  color: colors.success,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              {correctCount}
            </Text>
          </View>
        </View>
      </View>

      <View
        accessibilityRole="progressbar"
        accessibilityValue={{
          min: 0,
          max: safeTotal,
          now: Math.max(0, clampedCurrent - 1),
        }}
        style={styles.segmentsRow}
      >
        {Array.from({ length: safeTotal }).map((_, idx) => {
          const isCompleted = idx < clampedCurrent - 1;
          const isActive = idx === clampedCurrent - 1;
          const segmentBg = isCompleted
            ? colors.primary
            : isActive
              ? colors.secondary
              : colors.chipNeutral;
          return (
            <View
              key={`seg-${idx}`}
              style={[styles.segment, { backgroundColor: segmentBg }]}
            />
          );
        })}
      </View>

      {exitConfirmVisible ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.exitInlineBox,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderWidth,
            },
          ]}
        >
          <Text
            style={[
              styles.exitTitle,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
              },
            ]}
          >
            ¿Salir de la partida?
          </Text>
          <Text
            style={[
              styles.exitSubtitle,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            Si sales ahora, esta ronda no se guardará.
          </Text>

          <View style={styles.exitActions}>
            <SecondaryButton
              label="Seguir jugando"
              onPress={() => {
                triggerSelectionHaptic();
                onCancelExit();
              }}
              style={styles.exitActionBtn}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Salir a Practicar"
              onPress={() => {
                triggerSelectionHaptic();
                onConfirmExit();
              }}
              style={({ pressed }) => [
                styles.confirmExitBtn,
                {
                  backgroundColor: colors.errorSoft,
                  borderColor: colors.error,
                  borderWidth,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.confirmExitText,
                  {
                    color: colors.error,
                    fontSize: scaleFont(BASE_FONT_SIZES.buttonPrimary, 'button'),
                  },
                ]}
              >
                Salir a Practicar
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    gap: SPACING.sm + 2,
  },
  topRow: {
    minHeight: TOUCH_TARGET.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  closeButton: {
    borderRadius: RADII.pill,
  },
  centerMeta: {
    flex: 1,
    gap: 1,
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
  },
  roundText: {
    fontFamily: FONT_FAMILY.medium,
    fontVariant: ['tabular-nums'],
  },
  rightPills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
  },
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
  segmentsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  segment: {
    flex: 1,
    height: 6,
    borderRadius: RADII.pill,
  },
  exitInlineBox: {
    borderRadius: RADII.card,
    padding: SPACING.md,
    gap: SPACING.xs + 2,
  },
  exitTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  exitSubtitle: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.tight,
  },
  exitActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  exitActionBtn: {
    flex: 1,
  },
  confirmExitBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET.secondaryButtonHeight,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  confirmExitText: {
    fontFamily: FONT_FAMILY.bold,
  },
});
