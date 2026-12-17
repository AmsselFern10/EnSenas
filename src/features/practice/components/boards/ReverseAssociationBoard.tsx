import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Check, Lightbulb, XCircle } from 'phosphor-react-native';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { MetaChip } from '@/ui/components/MetaChip';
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
  ReverseAssociationOption,
  ReverseAssociationQuestion,
} from '../../engines/reverseAssociationEngine';
import type { AttemptOutcome } from '../../engines/types';
import {
  type CardSizeTier,
  getCardSizeTier,
  useBoardViewport,
} from '../../hooks/useBoardViewport';
import { SignMediaPresenter } from '../SignMediaPresenter';

const MIN_CARD_HEIGHT = 56;
const VIRTUAL_COMPACT_MEDIA_SIZE = 116;

interface ReverseAssociationBoardProps {
  question: ReverseAssociationQuestion;
  isFeedbackPhase: boolean;
  outcome: AttemptOutcome | null;
  selectedSignId: string | null;
  onSelectOption: (signId: string) => void;
}

interface VisualOptionCardProps {
  option: ReverseAssociationOption;
  optionIndex: number;
  totalOptions: number;
  questionIndex: number;
  cardWidth: number;
  cardHeight: number;
  cardTier: CardSizeTier;
  isFeedbackPhase: boolean;
  isSelected: boolean;
  isInspected: boolean;
  outcome: AttemptOutcome | null;
  onPressCard: (signId: string) => void;
}

const VisualOptionCard = memo(function VisualOptionCard({
  option,
  optionIndex,
  totalOptions,
  questionIndex,
  cardWidth,
  cardHeight,
  cardTier,
  isFeedbackPhase,
  isSelected,
  isInspected,
  outcome,
  onPressCard,
}: VisualOptionCardProps) {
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
  const iconScale = useSharedValue<number>(MOTION_SCALE.enterStart);

  useEffect(() => {
    const delayMs = optionIndex * MOTION_DURATION.staggerStep;
    pressScale.value = 1;
    feedbackTranslateX.value = 0;
    feedbackOpacity.value = 1;
    revealOpacity.value = 0;
    iconScale.value = MOTION_SCALE.enterStart;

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
    enterOpacity,
    enterScale,
    feedbackOpacity,
    feedbackTranslateX,
    iconScale,
    optionIndex,
    pressScale,
    questionIndex,
    reducedMotion,
    revealOpacity,
  ]);

  useEffect(() => {
    if (!isFeedbackPhase) return;

    const isMuted = !option.isCorrect && !isSelected && !isInspected;
    revealOpacity.value = withTiming(1, {
      duration: MOTION_DURATION.reducedFade,
      easing: MOTION_EASING.easeOut,
    });

    if (reducedMotion) {
      feedbackOpacity.value = withTiming(isMuted ? 0.68 : 1, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
      iconScale.value = 1;
      return;
    }

    if (option.isCorrect) {
      iconScale.value = withTiming(1, {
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
      iconScale.value = withTiming(1, {
        duration: MOTION_DURATION.feedbackNudge,
        easing: MOTION_EASING.easeOut,
      });
      return;
    }

    feedbackOpacity.value = withTiming(isMuted ? 0.65 : 1, {
      duration: MOTION_DURATION.reducedFade,
      easing: MOTION_EASING.easeOut,
    });
  }, [
    feedbackOpacity,
    feedbackTranslateX,
    hapticsEnabled,
    iconScale,
    isFeedbackPhase,
    isInspected,
    isSelected,
    option.isCorrect,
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

  const iconAnimatedStyle = useAnimatedStyle(() => ({
    opacity: revealOpacity.value,
    transform: [{ scale: iconScale.value }],
  }));

  const handlePressIn = () => {
    if (reducedMotion) return;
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

  if (isFeedbackPhase) {
    if (option.isCorrect) {
      bg = colors.successSoft;
      border = colors.success;
      statusBadge = 'Correcta';
    } else if (isSelected) {
      bg = colors.warningSoft;
      border = colors.warning;
      statusBadge = 'Tu elección';
    } else if (isInspected) {
      border = colors.secondary;
    }
  } else if (focused) {
    border = colors.primary;
  }

  const resolvedBorderWidth =
    focused || (isFeedbackPhase && (isInspected || option.isCorrect || isSelected))
      ? Math.max(borderWidth, 2)
      : borderWidth;

  // Anti-spoiler estricto en TalkBack antes de responder
  const tilePadding =
    cardTier === 'compact' ? SPACING.xs : cardTier === 'normal' ? SPACING.sm : SPACING.md;
  const footerReserved = isFeedbackPhase ? (cardTier === 'compact' ? 32 : 40) : 26;
  const availableMediaWidth = Math.max(48, cardWidth - tilePadding * 2);
  const availableMediaHeight = Math.max(
    28,
    cardHeight - tilePadding * 2 - footerReserved - SPACING.xs,
  );
  const mediaFitScale = Math.min(
    1,
    availableMediaWidth / VIRTUAL_COMPACT_MEDIA_SIZE,
    availableMediaHeight / VIRTUAL_COMPACT_MEDIA_SIZE,
  );

  const accessibilityLabel = isFeedbackPhase
    ? `${option.revealLabel}${statusBadge ? `, ${statusBadge}` : ''}. Toca para comparar esta seña.`
    : `Opción visual ${optionIndex + 1} de ${totalOptions}`;

  return (
    <Animated.View style={[{ width: cardWidth, height: cardHeight }, cardAnimatedStyle]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={
          isFeedbackPhase
            ? 'Muestra los detalles de esta seña sin cambiar tu resultado'
            : 'Toca para elegir esta seña'
        }
        accessibilityState={{
          selected: isFeedbackPhase ? isInspected : isSelected,
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={() => {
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
            opacity: pressed && reducedMotion ? 0.78 : 1,
          },
        ]}
      >
        <View
          pointerEvents="none"
          style={[
            styles.mediaViewport,
            {
              width: availableMediaWidth,
              height: availableMediaHeight,
            },
          ]}
        >
          <View
            style={[
              styles.mediaVirtualBox,
              {
                width: VIRTUAL_COMPACT_MEDIA_SIZE,
                height: VIRTUAL_COMPACT_MEDIA_SIZE,
                transform: [{ scale: mediaFitScale }],
              },
            ]}
          >
            <SignMediaPresenter
              sena={option.sign}
              mediaMode="image"
              hideTextLabels
              compact
            />
          </View>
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
              {statusBadge ? (
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={[
                    styles.statusText,
                    {
                      color: option.isCorrect
                        ? colors.success
                        : colors.warningText,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  {statusBadge}
                </Text>
              ) : null}
            </View>

            {option.isCorrect || isSelected ? (
              <Animated.View style={iconAnimatedStyle}>
                {option.isCorrect ? (
                  <Check size={18} color={colors.success} weight="bold" />
                ) : (
                  <XCircle size={18} color={colors.warningText} weight="fill" />
                )}
              </Animated.View>
            ) : null}
          </Animated.View>
        ) : (
          <View style={styles.neutralFooter}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={[
                styles.neutralIndexText,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {`Opción ${optionIndex + 1}`}
            </Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
});

/**
 * Tablero interactivo 2.2 del minijuego 2 (`ASOCIACION_INVERSA` — Asociación inversa):
 * - Tarjeta de estímulo con glosa en MAYÚSCULAS + subtítulo solo si no duplica (Mayer).
 * - Pista opcional sin spoiler y cuadrícula visual de 2 columnas con `mediaMode="image"`.
 * - Inspección comparativa post-respuesta tocando cualquier tarjeta sin alterar métricas.
 */
export const ReverseAssociationBoard = memo(function ReverseAssociationBoard({
  question,
  isFeedbackPhase,
  outcome,
  selectedSignId,
  onSelectOption,
}: ReverseAssociationBoardProps) {
  const viewport = useBoardViewport(isFeedbackPhase);
  const { colors, borderWidth, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const categorias = useDictionaryStore((s) => s.categorias);

  const [hintVisible, setHintVisible] = useState(false);
  const [hintFocused, setHintFocused] = useState(false);
  const [inspectedSignId, setInspectedSignId] = useState<string | null>(null);

  // Candado síncrono anti-carrera entre toque doble y TIMEOUT
  const answerLockRef = useRef(false);

  const stimulusOpacity = useSharedValue<number>(0);
  const stimulusScale = useSharedValue<number>(MOTION_SCALE.enterStart);
  const hintScale = useSharedValue<number>(1);
  const inspectionOpacity = useSharedValue<number>(0);

  useEffect(() => {
    answerLockRef.current = false;
    setHintVisible(false);
    setInspectedSignId(null);

    if (reducedMotion) {
      stimulusScale.value = 1;
      stimulusOpacity.value = 0;
      stimulusOpacity.value = withTiming(1, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
      return;
    }

    stimulusOpacity.value = 0;
    stimulusScale.value = MOTION_SCALE.enterStart;
    stimulusOpacity.value = withTiming(1, {
      duration: MOTION_DURATION.cardEnter,
      easing: MOTION_EASING.easeOut,
    });
    stimulusScale.value = withTiming(1, {
      duration: MOTION_DURATION.cardEnter,
      easing: MOTION_EASING.easeOut,
    });
  }, [question.index, reducedMotion, stimulusOpacity, stimulusScale]);

  useEffect(() => {
    if (isFeedbackPhase) {
      answerLockRef.current = true;
      setInspectedSignId(selectedSignId ?? question.correctSignId);
      inspectionOpacity.value = 0;
      inspectionOpacity.value = withTiming(1, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
    }
  }, [inspectionOpacity, isFeedbackPhase, question.correctSignId, selectedSignId]);

  const handleCardPress = useCallback(
    (signId: string) => {
      if (isFeedbackPhase) {
        setInspectedSignId(signId);
        inspectionOpacity.value = 0.4;
        inspectionOpacity.value = withTiming(1, {
          duration: MOTION_DURATION.reducedFade,
          easing: MOTION_EASING.easeOut,
        });
        return;
      }

      if (answerLockRef.current) {
        return;
      }
      answerLockRef.current = true;
      onSelectOption(signId);
    },
    [inspectionOpacity, isFeedbackPhase, onSelectOption],
  );

  const stimulusAnimatedStyle = useAnimatedStyle(() => ({
    opacity: stimulusOpacity.value,
    transform: [{ scale: stimulusScale.value }],
  }));

  const hintAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: hintScale.value }],
  }));

  const inspectionAnimatedStyle = useAnimatedStyle(() => ({
    opacity: inspectionOpacity.value,
  }));

  const cols =
    viewport.windowWidth >= 600
      ? question.options.length === 3
        ? 3
        : 4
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
    Math.round(cardWidth * 1.16),
  );
  const cardHeight = Math.max(
    MIN_CARD_HEIGHT,
    Math.min(rawCardHeight, maxProportionalHeight),
  );
  const cardTier = getCardSizeTier(cardHeight);

  const optionRows = useMemo(() => {
    const result: ReverseAssociationOption[][] = [];
    for (let i = 0; i < question.options.length; i += cols) {
      result.push(question.options.slice(i, i + cols));
    }
    return result;
  }, [cols, question.options]);

  const inspectedOption = useMemo(
    () =>
      question.options.find((opt) => opt.id === inspectedSignId) ??
      question.options.find((opt) => opt.id === question.correctSignId) ??
      null,
    [inspectedSignId, question.correctSignId, question.options],
  );

  const inspectedCategoryName = useMemo(() => {
    if (!inspectedOption) return '';
    return (
      categorias.find((cat) => cat.id === inspectedOption.sign.categoria_id)
        ?.nombre ?? 'Diccionario LSN'
    );
  }, [categorias, inspectedOption]);

  return (
    <View
      onLayout={viewport.onContainerLayout}
      style={[
        styles.container,
        { gap: viewport.gap, maxWidth: viewport.maxBoardWidth },
      ]}
    >
      <Animated.View
        style={[
          styles.stimulusCard,
          {
            padding: viewport.isCompactHeight ? SPACING.md : SPACING.lg,
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth,
          },
          stimulusAnimatedStyle,
        ]}
      >
        <View style={styles.stimulusTopRow}>
          <Text
            style={[
              styles.stimulusLead,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              },
            ]}
          >
            Elige la seña que corresponde a:
          </Text>

          {!isFeedbackPhase ? (
            <Animated.View style={hintAnimatedStyle}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ver pista sobre cómo observar la seña"
                accessibilityState={{ expanded: hintVisible }}
                onFocus={() => setHintFocused(true)}
                onBlur={() => setHintFocused(false)}
                onPressIn={() => {
                  if (reducedMotion) return;
                  hintScale.value = withTiming(MOTION_SCALE.pressed, {
                    duration: MOTION_DURATION.press,
                    easing: MOTION_EASING.easeOut,
                  });
                }}
                onPressOut={() => {
                  if (reducedMotion) {
                    hintScale.value = 1;
                    return;
                  }
                  hintScale.value = withTiming(1, {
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
                      : colors.background,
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
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  {hintVisible ? 'Ocultar' : 'Ver pista'}
                </Text>
              </Pressable>
            </Animated.View>
          ) : null}
        </View>

        <Text
          accessibilityRole="header"
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.78}
          style={[
            styles.stimulusGlosa,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.splashWordmark, 'h1'),
            },
          ]}
        >
          {question.stimulus.glosaUpper}
        </Text>

        {question.stimulus.secondaryName ? (
          <Text
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.82}
            style={[
              styles.stimulusSecondary,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
              },
            ]}
          >
            {question.stimulus.secondaryName}
          </Text>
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
                styles.hintType,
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
      </Animated.View>

      <View
        onLayout={viewport.onGridLayout}
        style={[styles.gridRows, { gap: viewport.gap }]}
      >
        {optionRows.map((row, rowIdx) => (
          <View
            key={`row-${question.index}-${rowIdx}`}
            style={[
              styles.gridRow,
              { gap: viewport.gap },
              row.length === 1 && styles.gridRowCentered,
            ]}
          >
            {row.map((opt, colIdx) => {
              const optionIndex = rowIdx * cols + colIdx;
              return (
                <VisualOptionCard
                  key={`${question.index}:${opt.id}`}
                  option={opt}
                  optionIndex={optionIndex}
                  totalOptions={question.options.length}
                  questionIndex={question.index}
                  cardWidth={cardWidth}
                  cardHeight={cardHeight}
                  cardTier={cardTier}
                  isFeedbackPhase={isFeedbackPhase}
                  isSelected={opt.id === selectedSignId}
                  isInspected={opt.id === inspectedSignId}
                  outcome={outcome}
                  onPressCard={handleCardPress}
                />
              );
            })}
          </View>
        ))}
      </View>

      {isFeedbackPhase && inspectedOption ? (
        <Animated.View
          accessibilityLiveRegion="polite"
          style={[
            styles.inspectionCard,
            {
              backgroundColor: colors.surface,
              borderColor: inspectedOption.isCorrect
                ? colors.success
                : colors.secondaryBorder,
              borderWidth,
            },
            inspectionAnimatedStyle,
          ]}
        >
          <View style={styles.inspectionHeader}>
            <Text
              style={[
                styles.inspectionTitle,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                },
              ]}
            >
              {`${inspectedOption.revealLabel} · GLOSA: ${inspectedOption.sign.glosa.trim().toUpperCase()}`}
            </Text>
            <MetaChip label={inspectedCategoryName} />
          </View>
          <Text
            style={[
              styles.inspectionMeta,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              },
            ]}
          >
            {inspectedOption.sign.tipo === 'ESTATICA'
              ? `Seña estática · ${inspectedOption.sign.configuracion_mano}. Toca otra tarjeta para comparar.`
              : `Seña dinámica (${inspectedOption.sign.movimiento_trazo}) · ${inspectedOption.sign.configuracion_mano}. Toca otra tarjeta para comparar.`}
          </Text>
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
  stimulusCard: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.lg,
    gap: SPACING.xs + 2,
    overflow: 'hidden',
  },
  stimulusTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  stimulusLead: {
    flexShrink: 1,
    fontFamily: FONT_FAMILY.medium,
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
  stimulusGlosa: {
    fontFamily: FONT_FAMILY.bold,
    letterSpacing: 0.6,
    lineHeight: LINE_HEIGHTS.title,
  },
  stimulusSecondary: {
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.body,
  },
  hintBox: {
    marginTop: SPACING.xs,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    gap: 2,
  },
  hintType: {
    fontFamily: FONT_FAMILY.bold,
  },
  hintSuggestion: {
    fontFamily: FONT_FAMILY.regular,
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
  visualCard: {
    minHeight: MIN_CARD_HEIGHT,
    borderRadius: RADII.cardLarge,
    overflow: 'hidden',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  mediaViewport: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    alignSelf: 'center',
  },
  mediaVirtualBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  neutralFooter: {
    minHeight: 22,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs,
  },
  neutralIndexText: {
    fontFamily: FONT_FAMILY.medium,
    fontVariant: ['tabular-nums'],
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
    gap: 1,
  },
  revealTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.tight,
  },
  statusText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  inspectionCard: {
    borderRadius: RADII.card,
    padding: SPACING.md + 2,
    gap: SPACING.xs,
  },
  inspectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  inspectionTitle: {
    flexShrink: 1,
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.body,
  },
  inspectionMeta: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
});
