import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Check, Lightbulb, MagnifyingGlassPlus, XCircle } from 'phosphor-react-native';
import type { Sena } from '@/data/supabase/types';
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
  OddOneOutOption,
  OddOneOutQuestion,
} from '../../engines/oddOneOutEngine';
import type { AttemptOutcome } from '../../engines/types';
import {
  type CardSizeTier,
  getCardSizeTier,
  useBoardViewport,
} from '../../hooks/useBoardViewport';
import { SignMediaPresenter } from '../SignMediaPresenter';
import { SignQuickPreviewModal } from '../SignQuickPreviewModal';

const MIN_CARD_HEIGHT = 112;

interface OddOneOutBoardProps {
  question: OddOneOutQuestion;
  isFeedbackPhase: boolean;
  outcome: AttemptOutcome | null;
  selectedSignId: string | null;
  onSelectOption: (signId: string) => void;
}

interface SignOptionCardProps {
  option: OddOneOutOption;
  optionIndex: number;
  totalOptions: number;
  questionIndex: number;
  cardWidth: number;
  cardHeight: number;
  cardTier: CardSizeTier;
  isFeedbackPhase: boolean;
  outcome: AttemptOutcome | null;
  isSelected: boolean;
  isIntruder: boolean;
  interactionResetNonce: number;
  onPressCard: (signId: string) => void;
  onPreviewSign: (sign: Sena, optionNumber: number) => void;
}

const SignOptionCard = memo(function SignOptionCard({
  option,
  optionIndex,
  totalOptions,
  questionIndex,
  cardWidth,
  cardHeight,
  cardTier,
  isFeedbackPhase,
  outcome,
  isSelected,
  isIntruder,
  interactionResetNonce,
  onPressCard,
  onPreviewSign,
}: SignOptionCardProps) {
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
  const revealOpacity = useSharedValue<number>(0);
  const badgeOpacity = useSharedValue<number>(0);
  const badgeScale = useSharedValue<number>(MOTION_SCALE.enterStart);

  // Entrada escalonada 60 FPS al iniciar cada pregunta
  useEffect(() => {
    const delayMs = optionIndex * MOTION_DURATION.staggerStep;
    pressScale.value = 1;
    feedbackTranslateX.value = 0;
    feedbackOpacity.value = 1;
    revealOpacity.value = 0;
    badgeOpacity.value = 0;
    badgeScale.value = MOTION_SCALE.enterStart;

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
    enterOpacity,
    enterScale,
    feedbackOpacity,
    feedbackTranslateX,
    optionIndex,
    pressScale,
    questionIndex,
    reducedMotion,
    revealOpacity,
  ]);

  // Si la app pasa a segundo plano, restablece el estado visual de presión sin animaciones colgadas
  useEffect(() => {
    if (interactionResetNonce === 0) return;
    pressScale.value = 1;
    feedbackTranslateX.value = 0;
  }, [feedbackTranslateX, interactionResetNonce, pressScale]);

  // Coreografía sobria y no punitiva del resultado
  useEffect(() => {
    if (!isFeedbackPhase) return;

    const isMuted = !isIntruder && !isSelected;

    revealOpacity.value = withTiming(1, {
      duration: MOTION_DURATION.reducedFade,
      easing: MOTION_EASING.easeOut,
    });

    if (reducedMotion) {
      feedbackOpacity.value = withTiming(isMuted ? 0.76 : 1, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
      badgeOpacity.value = withTiming(isIntruder || isSelected ? 1 : 0, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
      badgeScale.value = 1;
      return;
    }

    if (isIntruder) {
      feedbackOpacity.value = 1;
      if (outcome === 'TIMEOUT') {
        // Fundido sereno: sin pulso ni sacudida cuando se agota el tiempo
        badgeOpacity.value = withTiming(1, {
          duration: MOTION_DURATION.exitFade,
          easing: MOTION_EASING.easeOut,
        });
        badgeScale.value = withTiming(1, {
          duration: MOTION_DURATION.exitFade,
          easing: MOTION_EASING.easeOut,
        });
        return;
      }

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
            easing: MOTION_EASING.easeInOut,
          }),
        );
      }
      return;
    }

    if (isSelected && outcome === 'FALLO') {
      triggerLightImpactHaptic(hapticsEnabled);
      badgeOpacity.value = withTiming(1, {
        duration: MOTION_DURATION.feedbackNudge,
        easing: MOTION_EASING.easeOut,
      });
      badgeScale.value = withTiming(1, {
        duration: MOTION_DURATION.feedbackNudge,
        easing: MOTION_EASING.easeOut,
      });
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
      feedbackOpacity.value = 1;
      return;
    }

    if (outcome === 'TIMEOUT') {
      feedbackOpacity.value = withTiming(isMuted ? 0.8 : 1, {
        duration: MOTION_DURATION.exitFade,
        easing: MOTION_EASING.easeOut,
      });
      badgeOpacity.value = 0;
      return;
    }

    feedbackOpacity.value = withTiming(isMuted ? 0.68 : 1, {
      duration: MOTION_DURATION.reducedFade,
      easing: MOTION_EASING.easeOut,
    });
    badgeOpacity.value = 0;
  }, [
    badgeOpacity,
    badgeScale,
    feedbackOpacity,
    feedbackTranslateX,
    hapticsEnabled,
    isFeedbackPhase,
    isIntruder,
    isSelected,
    outcome,
    pressScale,
    reducedMotion,
    revealOpacity,
  ]);

  const cardAnimatedStyle = useAnimatedStyle(() => ({
    opacity: enterOpacity.value * feedbackOpacity.value,
    transform: [
      { translateX: feedbackTranslateX.value },
      { scale: enterScale.value * pressScale.value },
    ],
  }));

  const revealAnimatedStyle = useAnimatedStyle(() => ({
    opacity: revealOpacity.value,
  }));

  const badgeAnimatedStyle = useAnimatedStyle(() => ({
    opacity: badgeOpacity.value,
    transform: [{ scale: badgeScale.value }],
  }));

  const disabled = isFeedbackPhase;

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
  let statusText: string | null = null;
  let statusColor: string = colors.textSecondary;

  if (isFeedbackPhase) {
    if (isIntruder) {
      bg = colors.successSoft;
      border = colors.success;
      statusText = outcome === 'ACIERTO' ? '¡Correcta!' : 'No pertenece';
      statusColor = colors.success;
    } else if (isSelected) {
      bg = colors.warningSoft;
      border = colors.warning;
      statusText = 'Tu elección';
      statusColor = colors.warningText;
    } else {
      statusText = 'Del grupo';
      statusColor = colors.textSecondary;
    }
  }

  if (focused) {
    border = colors.primary;
  }

  const resolvedBorderWidth =
    focused || (isFeedbackPhase && (isIntruder || isSelected))
      ? Math.max(borderWidth, 2)
      : borderWidth;

  const showBadge = isFeedbackPhase && (isIntruder || isSelected);
  const tilePadding = cardTier === 'compact' ? SPACING.xs : SPACING.xs + 2;

  const accessibilityLabel = isFeedbackPhase
    ? `${option.revealLabel}, ${
        isIntruder
          ? outcome === 'ACIERTO'
            ? 'respuesta correcta, no pertenece al grupo'
            : 'no pertenece al grupo'
          : isSelected
            ? 'tu elección, sí pertenece al grupo'
            : 'sí pertenece al grupo'
      }`
    : `Seña ${optionIndex + 1} de ${totalOptions}`;

  return (
    <Animated.View style={[{ width: cardWidth, height: cardHeight }, cardAnimatedStyle]}>
      <View style={styles.cardShell}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={
            disabled ? undefined : 'Toca para elegir esta seña'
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
            onPressCard(option.id);
          }}
          style={({ pressed }) => [
            styles.visualCard,
            {
              width: cardWidth,
              height: cardHeight,
              minHeight: MIN_CARD_HEIGHT,
              padding: tilePadding,
              backgroundColor: bg,
              borderColor: border,
              borderWidth: resolvedBorderWidth,
              opacity: pressed && reducedMotion && !disabled ? 0.78 : 1,
            },
          ]}
        >
          <View pointerEvents="none" style={styles.mediaViewport}>
            <SignMediaPresenter
              sena={option.sign}
              mediaMode="image"
              surface="tile"
              hideTextLabels
              compact
            />
          </View>

          {isFeedbackPhase ? (
            <Animated.View style={[styles.revealFooter, revealAnimatedStyle]}>
              <View style={styles.revealTextCol}>
                <Text
                  numberOfLines={2}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={[
                    styles.revealTitle,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                    },
                  ]}
                >
                  {option.revealLabel}
                </Text>
                {statusText ? (
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    style={[
                      styles.statusText,
                      {
                        color: statusColor,
                        fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                      },
                    ]}
                  >
                    {statusText}
                  </Text>
                ) : null}
              </View>

              {showBadge ? (
                <Animated.View style={badgeAnimatedStyle}>
                  {isIntruder ? (
                    <Check size={18} color={colors.success} weight="bold" />
                  ) : (
                    <XCircle size={18} color={colors.warningText} weight="fill" />
                  )}
                </Animated.View>
              ) : null}
            </Animated.View>
          ) : null}
        </Pressable>

        <View
          pointerEvents="none"
          style={[
            styles.indexCornerBadge,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth,
            },
          ]}
        >
          <Text
            style={[
              styles.indexCornerText,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label - 1, 'label'),
              },
            ]}
          >
            {optionIndex + 1}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ampliar vista de la seña ${optionIndex + 1}`}
          accessibilityHint="Abre la seña en grande sin responder"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          onPress={() => {
            triggerSelectionHaptic();
            onPreviewSign(option.sign, optionIndex + 1);
          }}
          style={({ pressed }) => [
            styles.zoomCornerBtn,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth,
              opacity: pressed ? 0.72 : 1,
            },
          ]}
        >
          <MagnifyingGlassPlus size={16} color={colors.textPrimary} weight="bold" />
        </Pressable>
      </View>
    </Animated.View>
  );
});

/**
 * Tablero interactivo 2.2 del minijuego 5 (`SELECCIONA_DIFERENTE` — Encuentra el diferente):
 * - Pregunta breve «¿Cuál seña NO pertenece al grupo?» y pista opcional sin spoiler.
 * - Cuadrícula 2 × 2 con imágenes ligeras (`mediaMode="image"`, `hideTextLabels`) para 60 FPS.
 * - Candado síncrono anti-doble toque y anti-colisión con el reloj; evaluación solo en `onPress`.
 * - Revelación multicanal (color + icono + texto) de la elección y de la seña que no pertenece.
 */
export const OddOneOutBoard = memo(function OddOneOutBoard({
  question,
  isFeedbackPhase,
  outcome,
  selectedSignId,
  onSelectOption,
}: OddOneOutBoardProps) {
  const viewport = useBoardViewport(isFeedbackPhase);
  const {
    colors,
    borderWidth,
    reducedMotion,
    scaleFont,
    triggerSelectionHaptic,
  } = useAppTheme();

  const [hintVisible, setHintVisible] = useState(false);
  const [hintFocused, setHintFocused] = useState(false);
  const [interactionResetNonce, setInteractionResetNonce] = useState(0);
  const [previewTarget, setPreviewTarget] = useState<{
    sena: Sena;
    optionNumber: number;
  } | null>(null);

  // Candado síncrono anti-carrera entre toque doble y agotamiento del reloj
  const answerLockRef = useRef(false);
  const hintButtonScale = useSharedValue<number>(1);

  useEffect(() => {
    answerLockRef.current = false;
    setHintVisible(false);
    setPreviewTarget(null);
    hintButtonScale.value = 1;
  }, [hintButtonScale, question.index, question.questionId]);

  useEffect(() => {
    if (isFeedbackPhase) {
      answerLockRef.current = true;
      setHintVisible(false);
    }
  }, [isFeedbackPhase]);

  // Limpieza de estado transitorio al enviar la app a segundo plano o desmontar
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        setHintFocused(false);
        setInteractionResetNonce((prev) => prev + 1);
      }
    });
    return () => {
      subscription.remove();
    };
  }, []);

  const handleCardPress = useCallback(
    (signId: string) => {
      if (isFeedbackPhase || answerLockRef.current) {
        return;
      }
      answerLockRef.current = true;
      onSelectOption(signId);
    },
    [isFeedbackPhase, onSelectOption],
  );

  const handlePreviewSign = useCallback((sena: Sena, optionNumber: number) => {
    setPreviewTarget({ sena, optionNumber });
  }, []);

  const handleToggleHint = useCallback(() => {
    if (isFeedbackPhase) return;
    triggerSelectionHaptic();
    setHintVisible((prev) => !prev);
  }, [isFeedbackPhase, triggerSelectionHaptic]);

  const hintButtonAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: hintButtonScale.value }],
  }));

  const intruderIdSet = useMemo(() => {
    const ids =
      Array.isArray(question.intruderSignIds) && question.intruderSignIds.length > 0
        ? question.intruderSignIds
        : [question.intruderSignId];
    return new Set(
      ids.filter((id): id is string => typeof id === 'string' && id.trim().length > 0),
    );
  }, [question.intruderSignId, question.intruderSignIds]);

  const hasMultipleIntruders = intruderIdSet.size > 1;
  const isSixCardRound = question.options.length > 4;
  const cols =
    viewport.isWideLayout && viewport.windowWidth >= 560
      ? isSixCardRound
        ? 3
        : viewport.windowWidth >= 900
          ? 4
          : 2
      : 2;
  const rows = Math.max(1, Math.ceil(question.options.length / cols));
  const cardWidth = Math.max(
    112,
    Math.floor((viewport.measuredGridWidth - viewport.gap * (cols - 1)) / cols),
  );
  const rawCardHeight = Math.floor(
    (viewport.availableGridHeight - viewport.gap * (rows - 1)) / rows,
  );
  const maxProportionalHeight = Math.max(
    MIN_CARD_HEIGHT,
    Math.round(cardWidth * (isSixCardRound ? 1.04 : 1.18)),
  );
  const targetSixCardMinHeight = Math.max(
    96,
    Math.min(Math.round(cardWidth * 0.98), 132),
  );
  const cardHeight =
    isSixCardRound && rawCardHeight < 86
      ? targetSixCardMinHeight
      : Math.max(
          MIN_CARD_HEIGHT,
          Math.min(rawCardHeight, maxProportionalHeight),
        );
  const cardTier = getCardSizeTier(cardHeight);

  const optionRows = useMemo(() => {
    const result: OddOneOutOption[][] = [];
    for (let i = 0; i < question.options.length; i += cols) {
      result.push(question.options.slice(i, i + cols));
    }
    return result;
  }, [cols, question.options]);

  const gridRowsContent = optionRows.map((row, rowIdx) => (
    <View
      key={`odd-row-${question.index}-${rowIdx}`}
      style={[
        styles.gridRow,
        { gap: viewport.gap },
        row.length === 1 && styles.gridRowCentered,
      ]}
    >
      {row.map((opt, colIdx) => {
        const optionIndex = rowIdx * cols + colIdx;
        return (
          <SignOptionCard
            key={`${question.questionId}:${opt.id}`}
            option={opt}
            optionIndex={optionIndex}
            totalOptions={question.options.length}
            questionIndex={question.index}
            cardWidth={cardWidth}
            cardHeight={cardHeight}
            cardTier={cardTier}
            isFeedbackPhase={isFeedbackPhase}
            outcome={outcome}
            isSelected={opt.id === selectedSignId}
            isIntruder={intruderIdSet.has(opt.id)}
            interactionResetNonce={interactionResetNonce}
            onPressCard={handleCardPress}
            onPreviewSign={handlePreviewSign}
          />
        );
      })}
    </View>
  ));

  return (
    <View
      onLayout={viewport.onContainerLayout}
      style={[
        styles.container,
        { gap: viewport.gap, maxWidth: viewport.maxBoardWidth },
      ]}
    >
      <View
        style={[
          styles.headerCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth,
          },
        ]}
      >
        <View style={styles.promptRow}>
          <Text
            accessibilityRole="header"
            style={[
              styles.promptTitle,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
              },
            ]}
          >
            {hasMultipleIntruders
              ? 'Elige una de las 2 señas que no pertenecen al grupo'
              : '¿Cuál seña NO pertenece al grupo?'}
          </Text>

          {!isFeedbackPhase ? (
            <Animated.View style={hintButtonAnimatedStyle}>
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
                  hintButtonScale.value = withTiming(MOTION_SCALE.pressed, {
                    duration: MOTION_DURATION.press,
                    easing: MOTION_EASING.easeOut,
                  });
                }}
                onPressOut={() => {
                  if (reducedMotion) {
                    hintButtonScale.value = 1;
                    return;
                  }
                  hintButtonScale.value = withTiming(1, {
                    duration: MOTION_DURATION.press,
                    easing: MOTION_EASING.pressOut,
                  });
                }}
                onPress={handleToggleHint}
                style={({ pressed }) => [
                  styles.hintPill,
                  {
                    backgroundColor: hintVisible
                      ? colors.secondarySoft
                      : colors.chipNeutral,
                    borderColor: hintFocused
                      ? colors.primary
                      : hintVisible
                        ? colors.secondary
                        : colors.border,
                    borderWidth: hintFocused
                      ? Math.max(borderWidth, 2)
                      : borderWidth,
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
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  {hintVisible ? 'Ocultar pista' : 'Ver pista'}
                </Text>
              </Pressable>
            </Animated.View>
          ) : null}
        </View>

        {isFeedbackPhase && question.criterionSummary.trim().length > 0 ? (
          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.criterionBox,
              {
                backgroundColor: colors.primarySoft,
                borderColor: colors.primary,
                borderWidth,
              },
            ]}
          >
            <Text
              style={[
                styles.criterionText,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              {question.criterionSummary}
            </Text>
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
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              {question.hintData.title}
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
      </View>

      <View
        onLayout={viewport.onGridLayout}
        style={[styles.gridRows, { gap: viewport.gap }]}
        accessibilityLabel={
          hasMultipleIntruders
            ? 'Elige una de las señas que no pertenecen al grupo'
            : 'Elige la seña que no pertenece al grupo'
        }
      >
        {gridRowsContent}
      </View>

      <SignQuickPreviewModal
        visible={previewTarget !== null}
        sena={previewTarget?.sena ?? null}
        title={previewTarget ? `Seña ${previewTarget.optionNumber}` : 'Vista ampliada'}
        hideTextLabels={!isFeedbackPhase}
        onClose={() => setPreviewTarget(null)}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignSelf: 'center',
    gap: SPACING.md,
  },
  headerCard: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.md,
    gap: SPACING.xs + 2,
    overflow: 'hidden',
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
    gap: SPACING.xs,
  },
  hintPillText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  hintBox: {
    marginTop: SPACING.xs,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    gap: 2,
  },
  hintTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  hintSuggestion: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  criterionBox: {
    marginTop: SPACING.xs,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  criterionText: {
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.body,
  },
  gridRows: {
    gap: SPACING.sm,
  },
  gridRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  gridRowCentered: {
    justifyContent: 'center',
  },
  cardShell: {
    flex: 1,
    position: 'relative',
  },
  visualCard: {
    minHeight: MIN_CARD_HEIGHT,
    borderRadius: RADII.cardLarge,
    overflow: 'hidden',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  mediaViewport: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: RADII.button,
  },
  indexCornerBadge: {
    position: 'absolute',
    top: SPACING.xs + 2,
    left: SPACING.xs + 2,
    minWidth: 24,
    height: 24,
    paddingHorizontal: SPACING.xs,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indexCornerText: {
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
  },
  zoomCornerBtn: {
    position: 'absolute',
    top: SPACING.xs + 2,
    right: SPACING.xs + 2,
    width: 34,
    height: 34,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revealFooter: {
    minHeight: 38,
    paddingHorizontal: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  revealTextCol: {
    flex: 1,
    flexShrink: 1,
    gap: 1,
  },
  revealTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.tight,
  },
  statusText: {
    fontFamily: FONT_FAMILY.semiBold,
    lineHeight: LINE_HEIGHTS.tight,
  },
});
