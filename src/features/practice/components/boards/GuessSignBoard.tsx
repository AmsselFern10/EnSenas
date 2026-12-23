import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Check, Lightbulb, XCircle } from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import {
  MOTION_DURATION,
  MOTION_EASING,
  MOTION_OFFSET,
  MOTION_SCALE,
} from '@/ui/tokens/motion';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { triggerLightImpactHaptic } from '@/utils/haptics';
import type {
  GuessSignOption,
  GuessSignQuestion,
} from '../../engines/guessSignEngine';
import type { AttemptOutcome } from '../../engines/types';
import { useBoardViewport } from '../../hooks/useBoardViewport';
import { SignMediaPresenter } from '../SignMediaPresenter';

interface GuessSignBoardProps {
  question: GuessSignQuestion;
  isFeedbackPhase: boolean;
  outcome: AttemptOutcome | null;
  selectedSignId: string | null;
  onSelectOption: (signId: string) => void;
}

interface OptionButtonProps {
  option: GuessSignOption;
  optionIndex: number;
  questionIndex: number;
  isCorrect: boolean;
  isSelected: boolean;
  isFeedbackPhase: boolean;
  outcome: AttemptOutcome | null;
  disabled: boolean;
  compact?: boolean;
  onPressOption: (signId: string) => void;
}

const GuessSignOptionButton = memo(function GuessSignOptionButton({
  option,
  optionIndex,
  questionIndex,
  isCorrect,
  isSelected,
  isFeedbackPhase,
  outcome,
  disabled,
  compact = false,
  onPressOption,
}: OptionButtonProps) {
  const { colors, borderWidth, hapticsEnabled, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [focused, setFocused] = useState(false);

  const enterOpacity = useSharedValue<number>(0);
  const enterScale = useSharedValue<number>(MOTION_SCALE.enterStart);
  const pressScale = useSharedValue<number>(1);
  const feedbackTranslateX = useSharedValue<number>(0);
  const feedbackOpacity = useSharedValue<number>(1);
  const checkScale = useSharedValue<number>(MOTION_SCALE.enterStart);
  const checkOpacity = useSharedValue<number>(0);

  // Entrada escalonada 60 FPS al cambiar de pregunta
  useEffect(() => {
    const delayMs = optionIndex * MOTION_DURATION.staggerStep;
    pressScale.value = 1;
    feedbackTranslateX.value = 0;
    feedbackOpacity.value = 1;
    checkScale.value = MOTION_SCALE.enterStart;
    checkOpacity.value = 0;

    if (reducedMotion) {
      enterScale.value = 1;
      enterOpacity.value = 0;
      enterOpacity.value = withTiming(1, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
      return;
    }

    enterOpacity.value = 0;
    enterScale.value = MOTION_SCALE.enterStart;
    enterOpacity.value = withDelay(
      delayMs,
      withTiming(1, {
        duration: MOTION_DURATION.cardEnter,
        easing: MOTION_EASING.easeOut,
      }),
    );
    enterScale.value = withDelay(
      delayMs,
      withTiming(1, {
        duration: MOTION_DURATION.cardEnter,
        easing: MOTION_EASING.easeOut,
      }),
    );
  }, [
    checkOpacity,
    checkScale,
    enterOpacity,
    enterScale,
    feedbackOpacity,
    feedbackTranslateX,
    optionIndex,
    pressScale,
    questionIndex,
    reducedMotion,
  ]);

  // Coreografía de feedback no punitiva
  useEffect(() => {
    if (!isFeedbackPhase) return;

    const isMutedDistractor = !isCorrect && !isSelected;

    if (reducedMotion) {
      feedbackOpacity.value = withTiming(isMutedDistractor ? 0.62 : 1, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
      checkOpacity.value = withTiming(isCorrect || isSelected ? 1 : 0, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
      checkScale.value = 1;
      return;
    }

    if (isCorrect) {
      checkOpacity.value = withTiming(1, {
        duration: MOTION_DURATION.feedbackPulse,
        easing: MOTION_EASING.easeOut,
      });
      checkScale.value = withTiming(1, {
        duration: MOTION_DURATION.feedbackPulse,
        easing: MOTION_EASING.easeOut,
      });
      if (outcome === 'ACIERTO') {
        pressScale.value = withSequence(
          withTiming(MOTION_SCALE.confirmPulse, {
            duration: Math.round(MOTION_DURATION.feedbackPulse / 2),
            easing: MOTION_EASING.easeOut,
          }),
          withTiming(1, {
            duration: Math.round(MOTION_DURATION.feedbackPulse / 2),
            easing: MOTION_EASING.easeInOut,
          }),
        );
      }
      feedbackOpacity.value = 1;
      return;
    }

    if (isSelected && outcome === 'FALLO') {
      triggerLightImpactHaptic(hapticsEnabled);
      const stepDuration = Math.round(MOTION_DURATION.feedbackNudge / 4);
      feedbackTranslateX.value = withSequence(
        withTiming(-MOTION_OFFSET.nudgeX, {
          duration: stepDuration,
          easing: MOTION_EASING.easeOut,
        }),
        withTiming(MOTION_OFFSET.nudgeX, {
          duration: stepDuration,
          easing: MOTION_EASING.easeInOut,
        }),
        withTiming(-Math.round(MOTION_OFFSET.nudgeX / 2), {
          duration: stepDuration,
          easing: MOTION_EASING.easeInOut,
        }),
        withTiming(0, {
          duration: stepDuration,
          easing: MOTION_EASING.easeOut,
        }),
      );
      checkOpacity.value = withTiming(1, {
        duration: MOTION_DURATION.feedbackNudge,
        easing: MOTION_EASING.easeOut,
      });
      checkScale.value = withTiming(1, {
        duration: MOTION_DURATION.feedbackNudge,
        easing: MOTION_EASING.easeOut,
      });
      return;
    }

    if (isMutedDistractor) {
      feedbackOpacity.value = withTiming(0.58, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
    }
  }, [
    checkOpacity,
    checkScale,
    feedbackOpacity,
    feedbackTranslateX,
    hapticsEnabled,
    isCorrect,
    isFeedbackPhase,
    isSelected,
    outcome,
    pressScale,
    reducedMotion,
  ]);

  const animatedContainerStyle = useAnimatedStyle(() => ({
    opacity: enterOpacity.value * feedbackOpacity.value,
    transform: [
      { translateX: feedbackTranslateX.value },
      { scale: enterScale.value * pressScale.value },
    ],
  }));

  const animatedIconStyle = useAnimatedStyle(() => ({
    opacity: checkOpacity.value,
    transform: [{ scale: checkScale.value }],
  }));

  const handlePressIn = () => {
    if (disabled || reducedMotion) return;
    pressScale.value = withTiming(MOTION_SCALE.pressed, {
      duration: MOTION_DURATION.press,
      easing: MOTION_EASING.easeOut,
    });
  };

  const handlePressOut = () => {
    if (reducedMotion) {
      pressScale.value = 1;
      return;
    }
    pressScale.value = withTiming(1, {
      duration: MOTION_DURATION.press,
      easing: MOTION_EASING.pressOut,
    });
  };

  let bg = colors.surface;
  let border = colors.border;
  let labelColor = colors.textPrimary;
  let statusBadge: string | null = null;

  if (isFeedbackPhase) {
    if (isCorrect) {
      bg = colors.successSoft;
      border = colors.success;
      labelColor = colors.textPrimary;
      statusBadge = 'Correcta';
    } else if (isSelected) {
      bg = colors.warningSoft;
      border = colors.warning;
      labelColor = colors.textPrimary;
      statusBadge = 'Tu elección';
    }
  } else if (focused) {
    border = colors.primary;
  }

  const resolvedBorderWidth = focused ? Math.max(borderWidth, 2) : borderWidth;

  return (
    <Animated.View style={animatedContainerStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${option.label}${statusBadge ? `, ${statusBadge}` : ''}`}
        accessibilityHint={
          isFeedbackPhase
            ? undefined
            : 'Toca para seleccionar esta respuesta'
        }
        accessibilityState={{
          disabled,
          selected: isSelected,
        }}
        disabled={disabled}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={() => {
          if (disabled) return;
          triggerSelectionHaptic();
          onPressOption(option.id);
        }}
        style={({ pressed }) => [
          styles.optionButton,
          compact ? styles.optionButtonCompact : null,
          {
            backgroundColor: bg,
            borderColor: border,
            borderWidth: resolvedBorderWidth,
            opacity: pressed && reducedMotion && !disabled ? 0.78 : 1,
          },
        ]}
      >
        <View style={styles.optionTextWrap}>
          <Text
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={[
              styles.optionLabel,
              {
                color: labelColor,
                fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
              },
            ]}
          >
            {option.label}
          </Text>
          {statusBadge ? (
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={[
                styles.statusBadgeText,
                {
                  color: isCorrect ? colors.success : colors.warningText,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {statusBadge}
            </Text>
          ) : null}
        </View>

        {isFeedbackPhase && (isCorrect || isSelected) ? (
          <Animated.View style={animatedIconStyle}>
            {isCorrect ? (
              <Check size={20} color={colors.success} weight="bold" />
            ) : (
              <XCircle size={20} color={colors.warningText} weight="fill" />
            )}
          </Animated.View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
});

/**
 * Tablero interactivo 2.2 del minijuego 1 (`ADIVINA_SENA` — Adivina la seña):
 * - Estímulo visual superior anti-spoiler (`1.0× / 0.5×` + Repetir).
 * - Ayuda opcional «Ver pista» sin penalización ni spoiler.
 * - 3 o 4 opciones táctiles con lock síncrono anti-doble toque y microinteracciones a 60 FPS.
 */
export const GuessSignBoard = memo(function GuessSignBoard({
  question,
  isFeedbackPhase,
  outcome,
  selectedSignId,
  onSelectOption,
}: GuessSignBoardProps) {
  const viewport = useBoardViewport(isFeedbackPhase);
  const { colors, borderWidth, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();

  const [hintVisible, setHintVisible] = useState(false);
  const [hintFocused, setHintFocused] = useState(false);

  // Bloqueo síncrono anti-carrera (evita doble toque o colisión con segundo 0)
  const answerLockRef = useRef(false);

  const stageOpacity = useSharedValue<number>(0);
  const stageScale = useSharedValue<number>(MOTION_SCALE.enterStart);
  const hintBtnScale = useSharedValue<number>(1);

  useEffect(() => {
    answerLockRef.current = false;
    setHintVisible(false);

    if (reducedMotion) {
      stageScale.value = 1;
      stageOpacity.value = 0;
      stageOpacity.value = withTiming(1, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
      return;
    }

    stageOpacity.value = 0;
    stageScale.value = MOTION_SCALE.enterStart;
    stageOpacity.value = withTiming(1, {
      duration: MOTION_DURATION.cardEnter,
      easing: MOTION_EASING.easeOut,
    });
    stageScale.value = withTiming(1, {
      duration: MOTION_DURATION.cardEnter,
      easing: MOTION_EASING.easeOut,
    });
  }, [question.index, reducedMotion, stageOpacity, stageScale]);

  useEffect(() => {
    if (isFeedbackPhase) {
      answerLockRef.current = true;
    }
  }, [isFeedbackPhase]);

  const handleOptionPress = useCallback(
    (signId: string) => {
      if (answerLockRef.current || isFeedbackPhase) {
        return;
      }
      answerLockRef.current = true;
      onSelectOption(signId);
    },
    [isFeedbackPhase, onSelectOption],
  );

  const stageAnimatedStyle = useAnimatedStyle(() => ({
    opacity: stageOpacity.value,
    transform: [{ scale: stageScale.value }],
  }));

  const hintButtonAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: hintBtnScale.value }],
  }));

  return (
    <View
      onLayout={viewport.onContainerLayout}
      style={[
        styles.container,
        { gap: viewport.gap, maxWidth: viewport.maxBoardWidth },
      ]}
    >
      <View
        style={
          viewport.isWideLayout
            ? [styles.wideSplitRow, { gap: viewport.gap }]
            : [styles.verticalStack, { gap: viewport.gap }]
        }
      >
        <Animated.View
          style={[
            stageAnimatedStyle,
            viewport.isWideLayout ? styles.wideMediaCol : undefined,
          ]}
        >
          <SignMediaPresenter
            sena={question.targetSign}
            mediaMode="video"
            hideTextLabels
            showSpeedToggle
            showReplayButton
            defaultPlaybackRate={question.defaultPlaybackRate}
          />
        </Animated.View>

        <View
          style={[
            viewport.isWideLayout ? styles.wideOptionsCol : styles.verticalStack,
            { gap: viewport.gap },
          ]}
        >
          <View style={styles.promptRow}>
            <Text
              accessibilityRole="header"
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={[
                styles.promptTitle,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                },
              ]}
            >
              ¿Qué seña se muestra?
            </Text>

            {!isFeedbackPhase ? (
              <Animated.View style={hintButtonAnimatedStyle}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Ver pista sobre el tipo de movimiento"
                  accessibilityState={{ expanded: hintVisible }}
                  onFocus={() => setHintFocused(true)}
                  onBlur={() => setHintFocused(false)}
                  onPressIn={() => {
                    if (reducedMotion) return;
                    hintBtnScale.value = withTiming(MOTION_SCALE.pressed, {
                      duration: MOTION_DURATION.press,
                      easing: MOTION_EASING.easeOut,
                    });
                  }}
                  onPressOut={() => {
                    if (reducedMotion) {
                      hintBtnScale.value = 1;
                      return;
                    }
                    hintBtnScale.value = withTiming(1, {
                      duration: MOTION_DURATION.press,
                      easing: MOTION_EASING.pressOut,
                    });
                  }}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setHintVisible((prev) => !prev);
                  }}
                  style={({ pressed }) => [
                    styles.hintPill,
                    {
                      backgroundColor: hintVisible
                        ? colors.secondarySoft
                        : colors.surface,
                      borderColor: hintFocused
                        ? colors.primary
                        : hintVisible
                          ? colors.secondary
                          : colors.border,
                      borderWidth: hintFocused ? Math.max(borderWidth, 2) : borderWidth,
                      opacity: pressed && reducedMotion ? 0.78 : 1,
                    },
                  ]}
                >
                  <Lightbulb
                    size={16}
                    color={hintVisible ? colors.secondary : colors.textSecondary}
                    weight={hintVisible ? 'fill' : 'regular'}
                  />
                  <Text
                    style={[
                      styles.hintPillText,
                      {
                        color: hintVisible ? colors.secondary : colors.textSecondary,
                        fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                      },
                    ]}
                  >
                    {hintVisible ? 'Ocultar pista' : 'Ver pista'}
                  </Text>
                </Pressable>
              </Animated.View>
            ) : null}
          </View>

          {hintVisible && !isFeedbackPhase ? (
            <View
              accessibilityLiveRegion="polite"
              style={[
                styles.hintBox,
                {
                  backgroundColor: colors.secondarySoft,
                  borderColor: colors.secondaryBorder,
                  borderWidth,
                },
              ]}
            >
              <Text
                style={[
                  styles.hintTypeText,
                  {
                    color: colors.secondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {question.hintData.tipoLabel}
              </Text>
              <Text
                style={[
                  styles.hintSuggestion,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {question.hintData.suggestion}
              </Text>
            </View>
          ) : null}

          <View
            style={[
              styles.optionsList,
              viewport.isCompactHeight ? styles.optionsListCompact : null,
              { gap: viewport.gap },
            ]}
          >
            {question.options.map((option, optionIndex) => (
              <GuessSignOptionButton
                key={`${question.index}:${option.id}`}
                option={option}
                optionIndex={optionIndex}
                questionIndex={question.index}
                isCorrect={option.id === question.correctSignId}
                isSelected={option.id === selectedSignId}
                isFeedbackPhase={isFeedbackPhase}
                outcome={outcome}
                disabled={isFeedbackPhase}
                compact={viewport.isCompactHeight}
                onPressOption={handleOptionPress}
              />
            ))}
          </View>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignSelf: 'center',
    gap: SPACING.md,
  },
  verticalStack: {
    width: '100%',
  },
  wideSplitRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  wideMediaCol: {
    flex: 1,
  },
  wideOptionsCol: {
    flex: 1.05,
  },
  promptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  promptTitle: {
    flexShrink: 1,
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  hintPill: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
  },
  hintPillText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  hintBox: {
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md + 2,
    paddingVertical: SPACING.sm + 2,
    gap: 2,
  },
  hintTypeText: {
    fontFamily: FONT_FAMILY.bold,
  },
  hintSuggestion: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  optionsList: {
    gap: SPACING.sm + 2,
  },
  optionsListCompact: {
    gap: SPACING.xs + 2,
  },
  optionButton: {
    minHeight: TOUCH_TARGET.primaryButtonHeight,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    overflow: 'hidden',
  },
  optionButtonCompact: {
    minHeight: TOUCH_TARGET.minSize,
    paddingVertical: SPACING.xs + 2,
  },
  optionTextWrap: {
    flex: 1,
    gap: 2,
  },
  optionLabel: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.body,
  },
  statusBadgeText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
});
