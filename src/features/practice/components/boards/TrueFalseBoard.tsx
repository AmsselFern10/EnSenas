import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Check, Info, Lightbulb, X, XCircle } from 'phosphor-react-native';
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
import {
  formatClaimSummary,
  type TrueFalseQuestion,
} from '../../engines/trueFalseEngine';
import type { AttemptOutcome } from '../../engines/types';
import { useBoardViewport } from '../../hooks/useBoardViewport';
import { SignMediaPresenter } from '../SignMediaPresenter';

interface TrueFalseBoardProps {
  question: TrueFalseQuestion;
  isFeedbackPhase: boolean;
  outcome: AttemptOutcome | null;
  selectedChoice: boolean | null;
  onSelectChoice: (choice: boolean) => void;
}

interface ChoiceButtonProps {
  choiceValue: boolean;
  label: string;
  buttonIndex: number;
  questionIndex: number;
  stacked: boolean;
  isCorrectButton: boolean;
  isSelected: boolean;
  isFeedbackPhase: boolean;
  outcome: AttemptOutcome | null;
  disabled: boolean;
  onPressChoice: (choice: boolean) => void;
}

const TrueFalseChoiceButton = memo(function TrueFalseChoiceButton({
  choiceValue,
  label,
  buttonIndex,
  questionIndex,
  stacked,
  isCorrectButton,
  isSelected,
  isFeedbackPhase,
  outcome,
  disabled,
  onPressChoice,
}: ChoiceButtonProps) {
  const {
    colors,
    borderWidth,
    hapticsEnabled,
    reducedMotion,
    scaleFont,
    triggerSelectionHaptic,
  } = useAppTheme();
  const [focused, setFocused] = useState(false);

  const enterOpacity = useSharedValue<number>(0);
  const enterScale = useSharedValue<number>(MOTION_SCALE.enterStart);
  const pressScale = useSharedValue<number>(1);
  const feedbackTranslateX = useSharedValue<number>(0);
  const feedbackOpacity = useSharedValue<number>(1);
  const badgeScale = useSharedValue<number>(MOTION_SCALE.enterStart);
  const badgeOpacity = useSharedValue<number>(0);

  // Entrada escalonada 60 FPS al iniciar cada pregunta
  useEffect(() => {
    const delayMs = (buttonIndex + 2) * MOTION_DURATION.staggerStep;
    pressScale.value = 1;
    feedbackTranslateX.value = 0;
    feedbackOpacity.value = 1;
    badgeScale.value = MOTION_SCALE.enterStart;
    badgeOpacity.value = 0;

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
    badgeOpacity,
    badgeScale,
    buttonIndex,
    enterOpacity,
    enterScale,
    feedbackOpacity,
    feedbackTranslateX,
    pressScale,
    questionIndex,
    reducedMotion,
  ]);

  // Coreografía no punitiva de resultado
  useEffect(() => {
    if (!isFeedbackPhase) return;

    const isMutedOther = !isCorrectButton && !isSelected;

    if (reducedMotion) {
      feedbackOpacity.value = withTiming(isMutedOther ? 0.62 : 1, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
      badgeOpacity.value = withTiming(isCorrectButton || isSelected ? 1 : 0, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
      badgeScale.value = 1;
      return;
    }

    if (isCorrectButton) {
      badgeOpacity.value = withTiming(1, {
        duration: MOTION_DURATION.feedbackPulse,
        easing: MOTION_EASING.easeOut,
      });
      badgeScale.value = withTiming(1, {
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
            easing: MOTION_EASING.easeOut,
          }),
        );
      }
    } else if (isSelected && outcome === 'FALLO') {
      badgeOpacity.value = withTiming(1, {
        duration: MOTION_DURATION.feedbackNudge,
        easing: MOTION_EASING.easeOut,
      });
      badgeScale.value = withTiming(1, {
        duration: MOTION_DURATION.feedbackNudge,
        easing: MOTION_EASING.easeOut,
      });
      const stepMs = Math.round(MOTION_DURATION.feedbackNudge / 3);
      feedbackTranslateX.value = withSequence(
        withTiming(-MOTION_OFFSET.nudgeX, {
          duration: stepMs,
          easing: MOTION_EASING.easeOut,
        }),
        withTiming(MOTION_OFFSET.nudgeX, {
          duration: stepMs,
          easing: MOTION_EASING.easeOut,
        }),
        withTiming(0, {
          duration: stepMs,
          easing: MOTION_EASING.easeOut,
        }),
      );
      triggerLightImpactHaptic(hapticsEnabled);
    } else {
      feedbackOpacity.value = withTiming(0.62, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
    }
  }, [
    badgeOpacity,
    badgeScale,
    feedbackOpacity,
    feedbackTranslateX,
    hapticsEnabled,
    isCorrectButton,
    isFeedbackPhase,
    isSelected,
    outcome,
    pressScale,
    reducedMotion,
  ]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: enterOpacity.value * feedbackOpacity.value,
    transform: [
      { scale: enterScale.value * pressScale.value },
      { translateX: feedbackTranslateX.value },
    ],
  }));

  const badgeIconStyle = useAnimatedStyle(() => ({
    opacity: badgeOpacity.value,
    transform: [{ scale: badgeScale.value }],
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
  let statusBadge: string | null = null;
  let baseIconBg = choiceValue ? colors.primarySoft : colors.secondarySoft;
  let baseIconColor = choiceValue ? colors.primary : colors.secondary;

  if (isFeedbackPhase) {
    if (isCorrectButton) {
      bg = colors.successSoft;
      border = colors.success;
      statusBadge = 'Correcta';
      baseIconBg = colors.surface;
      baseIconColor = colors.success;
    } else if (isSelected) {
      bg = colors.warningSoft;
      border = colors.warning;
      statusBadge = 'Tu elección';
      baseIconBg = colors.surface;
      baseIconColor = colors.warningText;
    }
  } else if (focused) {
    border = colors.primary;
  }

  const resolvedBorderWidth =
    focused || (isFeedbackPhase && (isCorrectButton || isSelected))
      ? Math.max(borderWidth, 2)
      : borderWidth;

  return (
    <Animated.View
      style={[
        stacked ? styles.choiceWrapStacked : styles.choiceWrapRow,
        containerStyle,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}${statusBadge ? `, ${statusBadge}` : ''}`}
        accessibilityHint={
          isFeedbackPhase
            ? undefined
            : `Toca para responder ${label}`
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
          onPressChoice(choiceValue);
        }}
        style={({ pressed }) => [
          styles.choiceButton,
          {
            backgroundColor: bg,
            borderColor: border,
            borderWidth: resolvedBorderWidth,
            opacity: pressed && reducedMotion && !disabled ? 0.78 : 1,
          },
        ]}
      >
        <View style={[styles.choiceIconCircle, { backgroundColor: baseIconBg }]}>
          {choiceValue ? (
            <Check size={20} color={baseIconColor} weight="bold" />
          ) : (
            <X size={20} color={baseIconColor} weight="bold" />
          )}
        </View>

        <View style={styles.choiceTextCol}>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.78}
            style={[
              styles.choiceLabel,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
              },
            ]}
          >
            {label}
          </Text>
          {statusBadge ? (
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.78}
              style={[
                styles.choiceStatusText,
                {
                  color: isCorrectButton ? colors.success : colors.warningText,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {statusBadge}
            </Text>
          ) : null}
        </View>

        {isFeedbackPhase && (isCorrectButton || isSelected) ? (
          <Animated.View style={badgeIconStyle}>
            {isCorrectButton ? (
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
 * Tablero interactivo 2.2 del minijuego 3 (`VERDADERO_FALSO` — Verdadero o falso):
 * - Estímulo visual superior anti-spoiler (`1.0× / 0.5×` + Repetir).
 * - Tarjeta de afirmación clara sin redundancia (Mayer) + botón opcional «Ver pista».
 * - Dos botones amplios (`Verdadero` / `Falso`, min-height 56 dp) apilables en pantallas angostas o texto grande.
 * - Comparación post-respuesta revelando cuál era realmente la seña si la afirmación era falsa.
 */
export const TrueFalseBoard = memo(function TrueFalseBoard({
  question,
  isFeedbackPhase,
  outcome,
  selectedChoice,
  onSelectChoice,
}: TrueFalseBoardProps) {
  const viewport = useBoardViewport(isFeedbackPhase);
  const {
    colors,
    borderWidth,
    reducedMotion,
    textScale,
    scaleFont,
    triggerSelectionHaptic,
  } = useAppTheme();

  const [hintVisible, setHintVisible] = useState(false);
  const [hintFocused, setHintFocused] = useState(false);

  // Candado síncrono anti-doble toque y anti-colisión en el límite del reloj
  const answerLockRef = useRef(false);

  const stageOpacity = useSharedValue<number>(0);
  const stageScale = useSharedValue<number>(MOTION_SCALE.enterStart);
  const claimOpacity = useSharedValue<number>(0);
  const claimScale = useSharedValue<number>(MOTION_SCALE.enterStart);
  const revealOpacity = useSharedValue<number>(0);
  const hintBtnScale = useSharedValue<number>(1);

  useEffect(() => {
    if (!isFeedbackPhase) {
      answerLockRef.current = false;
    }
    setHintVisible(false);
    revealOpacity.value = 0;

    if (reducedMotion) {
      stageScale.value = 1;
      claimScale.value = 1;
      stageOpacity.value = 0;
      claimOpacity.value = 0;
      stageOpacity.value = withTiming(1, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
      claimOpacity.value = withTiming(1, {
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

    claimOpacity.value = 0;
    claimScale.value = MOTION_SCALE.enterStart;
    claimOpacity.value = withDelay(
      MOTION_DURATION.staggerStep,
      withTiming(1, {
        duration: MOTION_DURATION.cardEnter,
        easing: MOTION_EASING.easeOut,
      }),
    );
    claimScale.value = withDelay(
      MOTION_DURATION.staggerStep,
      withTiming(1, {
        duration: MOTION_DURATION.cardEnter,
        easing: MOTION_EASING.easeOut,
      }),
    );
  }, [
    claimOpacity,
    claimScale,
    isFeedbackPhase,
    question.index,
    reducedMotion,
    revealOpacity,
    stageOpacity,
    stageScale,
  ]);

  useEffect(() => {
    if (!isFeedbackPhase) return;
    revealOpacity.value = withTiming(1, {
      duration: MOTION_DURATION.reducedFade,
      easing: MOTION_EASING.easeOut,
    });
  }, [isFeedbackPhase, revealOpacity]);

  const stageStyle = useAnimatedStyle(() => ({
    opacity: stageOpacity.value,
    transform: [{ scale: stageScale.value }],
  }));

  const claimStyle = useAnimatedStyle(() => ({
    opacity: claimOpacity.value,
    transform: [{ scale: claimScale.value }],
  }));

  const hintBtnStyle = useAnimatedStyle(() => ({
    transform: [{ scale: hintBtnScale.value }],
  }));

  const revealStyle = useAnimatedStyle(() => ({
    opacity: revealOpacity.value,
  }));

  const handleLockedSelect = useCallback(
    (choice: boolean) => {
      if (isFeedbackPhase || answerLockRef.current) {
        return;
      }
      answerLockRef.current = true;
      onSelectChoice(choice);
    },
    [isFeedbackPhase, onSelectChoice],
  );

  const handleToggleHint = useCallback(() => {
    triggerSelectionHaptic();
    setHintVisible((prev) => !prev);
  }, [triggerSelectionHaptic]);

  const rightColumnWidth = viewport.isWideLayout
    ? Math.floor((viewport.measuredWidth - viewport.gap) * 0.52)
    : viewport.measuredWidth;
  const shouldStackButtons = rightColumnWidth < 330 || textScale !== 'NORMAL';
  const showComparisonBanner =
    isFeedbackPhase && (!question.isMatch || outcome === 'TIMEOUT');
  const realSignSummary = formatClaimSummary(question.actualClaim);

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
            stageStyle,
            viewport.isWideLayout ? styles.wideMediaCol : undefined,
          ]}
        >
          <SignMediaPresenter
            sena={question.shownSign}
            mediaMode="video"
            hideTextLabels
            showSpeedToggle
            showReplayButton
            defaultPlaybackRate={question.defaultPlaybackRate}
          />
        </Animated.View>

        <View
          style={[
            viewport.isWideLayout ? styles.wideActionCol : styles.verticalStack,
            { gap: viewport.gap },
          ]}
        >
          <Animated.View
            style={[
              styles.claimCard,
              claimStyle,
              {
                paddingVertical: viewport.isCompactHeight ? SPACING.md : SPACING.lg,
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth,
              },
            ]}
          >
            <Text
              style={[
                styles.claimEyebrow,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              ¿Esta seña significa:
            </Text>

            <Text
              accessibilityRole="header"
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.78}
              style={[
                styles.claimGlosa,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.h1Onboarding, 'h1'),
                },
              ]}
            >
              {question.claim.glosaUpper}
            </Text>

            {question.claim.secondaryName ? (
              <Text
                numberOfLines={2}
                adjustsFontSizeToFit
                minimumFontScale={0.82}
                style={[
                  styles.claimSecondaryName,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                  },
                ]}
              >
                {question.claim.secondaryName}
              </Text>
            ) : null}

            {!isFeedbackPhase ? (
              <View style={styles.hintRow}>
                <Animated.View style={hintBtnStyle}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      hintVisible ? 'Ocultar pista' : 'Ver pista sin penalización'
                    }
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
                    onPress={handleToggleHint}
                    style={({ pressed }) => [
                      styles.hintButton,
                      {
                        backgroundColor: hintVisible
                          ? colors.secondarySoft
                          : colors.chipNeutral,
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
                      weight="fill"
                    />
                    <Text
                      style={[
                        styles.hintButtonText,
                        {
                          color: hintVisible ? colors.secondary : colors.textSecondary,
                          fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                        },
                      ]}
                    >
                      {hintVisible ? 'Ocultar pista' : 'Ver pista'}
                    </Text>
                  </Pressable>
                </Animated.View>
              </View>
            ) : null}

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
                    styles.hintTitle,
                    {
                      color: colors.secondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  {question.hintData.tipoLabel}
                </Text>
                <Text
                  style={[
                    styles.hintText,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                    },
                  ]}
                >
                  {question.hintData.suggestion}
                </Text>
              </View>
            ) : null}
          </Animated.View>

          <View
            style={
              shouldStackButtons
                ? [styles.choicesColumn, { gap: viewport.gap }]
                : [styles.choicesRow, { gap: viewport.gap }]
            }
            accessibilityRole="radiogroup"
            accessibilityLabel="Elige Verdadero o Falso"
          >
            <TrueFalseChoiceButton
              choiceValue={true}
              label="Verdadero"
              buttonIndex={0}
              questionIndex={question.index}
              stacked={shouldStackButtons}
              isCorrectButton={question.isMatch === true}
              isSelected={selectedChoice === true}
              isFeedbackPhase={isFeedbackPhase}
              outcome={outcome}
              disabled={isFeedbackPhase}
              onPressChoice={handleLockedSelect}
            />

            <TrueFalseChoiceButton
              choiceValue={false}
              label="Falso"
              buttonIndex={1}
              questionIndex={question.index}
              stacked={shouldStackButtons}
              isCorrectButton={question.isMatch === false}
              isSelected={selectedChoice === false}
              isFeedbackPhase={isFeedbackPhase}
              outcome={outcome}
              disabled={isFeedbackPhase}
              onPressChoice={handleLockedSelect}
            />
          </View>
        </View>
      </View>

      {showComparisonBanner ? (
        <Animated.View
          accessibilityLiveRegion="polite"
          style={[
            styles.comparisonCard,
            revealStyle,
            {
              backgroundColor: colors.surface,
              borderColor: colors.secondaryBorder,
              borderWidth,
            },
          ]}
        >
          <View
            style={[
              styles.comparisonIconWrap,
              { backgroundColor: colors.secondarySoft },
            ]}
          >
            <Info size={18} color={colors.secondary} weight="fill" />
          </View>
          <View style={styles.comparisonTextCol}>
            <Text
              style={[
                styles.comparisonTitle,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                },
              ]}
            >
              {!question.isMatch
                ? `En realidad, esta seña es: ${realSignSummary}`
                : `Esta seña sí significa: ${realSignSummary}`}
            </Text>
            <Text
              style={[
                styles.comparisonDetail,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              Puedes repetirla en 0.5× arriba antes de continuar.
            </Text>
          </View>
        </Animated.View>
      ) : null}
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
  wideActionCol: {
    flex: 1.08,
  },
  claimCard: {
    borderRadius: RADII.cardLarge,
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.xs,
    overflow: 'hidden',
  },
  claimEyebrow: {
    fontFamily: FONT_FAMILY.medium,
    textAlign: 'center',
  },
  claimGlosa: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.hero,
  },
  claimSecondaryName: {
    fontFamily: FONT_FAMILY.medium,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.body,
  },
  hintRow: {
    marginTop: SPACING.xs,
  },
  hintButton: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  hintButtonText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  hintBox: {
    width: '100%',
    marginTop: SPACING.xs,
    borderRadius: RADII.card,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    gap: SPACING.xs,
  },
  hintTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  hintText: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  choicesRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  choicesColumn: {
    flexDirection: 'column',
    gap: SPACING.sm,
  },
  choiceWrapRow: {
    flex: 1,
  },
  choiceWrapStacked: {
    width: '100%',
  },
  choiceButton: {
    minHeight: TOUCH_TARGET.topBarHeight,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    overflow: 'hidden',
  },
  choiceIconCircle: {
    width: 36,
    height: 36,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceTextCol: {
    flex: 1,
    gap: SPACING.xs,
  },
  choiceLabel: {
    fontFamily: FONT_FAMILY.bold,
  },
  choiceStatusText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  comparisonCard: {
    borderRadius: RADII.card,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  comparisonIconWrap: {
    width: 32,
    height: 32,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  comparisonTextCol: {
    flex: 1,
    gap: SPACING.xs,
  },
  comparisonTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.body,
  },
  comparisonDetail: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.compact,
  },
});
