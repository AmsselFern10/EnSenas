import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { ArrowCounterClockwise, Check, Lightbulb, XCircle } from 'phosphor-react-native';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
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
  type FingerspellingQuestion,
  normalizeFingerspellingWord,
  type SpellingTile,
  validateLetterPlacement,
} from '../../engines/fingerspellingEngine';
import type { AttemptOutcome } from '../../engines/types';
import { useBoardViewport } from '../../hooks/useBoardViewport';
import { SignMediaPresenter } from '../SignMediaPresenter';

const SPELLING_TILE_MIN_HEIGHT = 56;

interface FingerspellingBoardProps {
  question: FingerspellingQuestion;
  isFeedbackPhase: boolean;
  outcome: AttemptOutcome | null;
  onSubmitAnswer: (assembledLetters: string[]) => void;
}

interface BankTileButtonProps {
  tile: SpellingTile;
  tileIndex: number;
  questionId: string;
  used: boolean;
  disabled: boolean;
  onPressTile: (tile: SpellingTile) => void;
}

const BankTileButton = memo(function BankTileButton({
  tile,
  tileIndex,
  questionId,
  used,
  disabled,
  onPressTile,
}: BankTileButtonProps) {
  const { colors, borderWidth, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [focused, setFocused] = useState(false);

  const enterOpacity = useSharedValue<number>(0);
  const enterScale = useSharedValue<number>(MOTION_SCALE.enterStart);
  const pressScale = useSharedValue<number>(1);

  useEffect(() => {
    const delayMs = Math.min(tileIndex, 8) * MOTION_DURATION.staggerStep;
    pressScale.value = 1;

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
  }, [enterOpacity, enterScale, pressScale, questionId, reducedMotion, tileIndex]);

  const tileAnimatedStyle = useAnimatedStyle(() => ({
    opacity: enterOpacity.value * (used ? 0.34 : 1),
    transform: [{ scale: enterScale.value * pressScale.value }],
  }));

  const handlePressIn = () => {
    if (disabled || used || reducedMotion) return;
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

  return (
    <Animated.View style={tileAnimatedStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ficha ${tile.letter}${used ? ', ya colocada' : ''}`}
        accessibilityHint={
          used || disabled ? undefined : 'Toca para colocar esta letra'
        }
        accessibilityState={{ disabled: disabled || used, selected: used }}
        disabled={disabled || used}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={() => {
          if (disabled || used) return;
          triggerSelectionHaptic();
          onPressTile(tile);
        }}
        style={({ pressed }) => [
          styles.bankTile,
          {
            backgroundColor: used ? colors.chipNeutral : colors.surface,
            borderColor: focused ? colors.primary : colors.border,
            borderWidth: focused ? Math.max(borderWidth, 2) : borderWidth,
            opacity: pressed && reducedMotion && !disabled && !used ? 0.78 : 1,
          },
        ]}
      >
        <Text
          style={[
            styles.tileLetterText,
            {
              color: used ? colors.textSecondary : colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.rowTitle + 1, 'rowTitle'),
            },
          ]}
        >
          {tile.letter}
        </Text>
      </Pressable>
    </Animated.View>
  );
});

/**
 * Tablero interactivo 2.2 del minijuego 6 (`DACTILOLOGIA_ORDEN` — Dactilología):
 * - Armado ordenado mediante fichas táctiles retirables (>= 56 dp, sin teclado de 27 teclas).
 * - Ayuda opcional «Ver pista», botones «Limpiar» y «Comprobar» accesibles.
 * - Lock síncrono anti-carrera entre «Comprobar» y el límite del reloj + soporte AppState y reducedMotion.
 */
export const FingerspellingBoard = memo(function FingerspellingBoard({
  question,
  isFeedbackPhase,
  outcome,
  onSubmitAnswer,
}: FingerspellingBoardProps) {
  const viewport = useBoardViewport(isFeedbackPhase);
  const {
    colors,
    borderWidth,
    hapticsEnabled,
    reducedMotion,
    textScale,
    scaleFont,
    triggerSelectionHaptic,
  } = useAppTheme();

  const [placedTiles, setPlacedTiles] = useState<SpellingTile[]>([]);
  const [hintVisible, setHintVisible] = useState(false);
  const [hintFocused, setHintFocused] = useState(false);
  const [liveStatusMessage, setLiveStatusMessage] = useState<string>('');

  // Bloqueo síncrono anti-carrera al confirmar o vencerse el reloj
  const submitLockRef = useRef(false);

  const stageOpacity = useSharedValue<number>(0);
  const stageScale = useSharedValue<number>(MOTION_SCALE.enterStart);
  const slotsScale = useSharedValue<number>(1);
  const slotsTranslateX = useSharedValue<number>(0);
  const slotsOpacity = useSharedValue<number>(1);
  const hintBtnScale = useSharedValue<number>(1);

  useEffect(() => {
    submitLockRef.current = false;
    setPlacedTiles([]);
    setHintVisible(false);
    setLiveStatusMessage('');
    slotsScale.value = 1;
    slotsTranslateX.value = 0;
    slotsOpacity.value = 1;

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
  }, [
    question.questionId,
    reducedMotion,
    slotsOpacity,
    slotsScale,
    slotsTranslateX,
    stageOpacity,
    stageScale,
  ]);

  useEffect(() => {
    if (!isFeedbackPhase) return;
    submitLockRef.current = true;

    if (reducedMotion) {
      slotsOpacity.value = 0.4;
      slotsOpacity.value = withTiming(1, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
      return;
    }

    if (outcome === 'ACIERTO') {
      slotsScale.value = withSequence(
        withTiming(MOTION_SCALE.confirmPulse, {
          duration: Math.round(MOTION_DURATION.feedbackPulse / 2),
          easing: MOTION_EASING.easeOut,
        }),
        withTiming(1, {
          duration: Math.round(MOTION_DURATION.feedbackPulse / 2),
          easing: MOTION_EASING.easeOut,
        }),
      );
      return;
    }

    if (outcome === 'FALLO') {
      const stepMs = Math.round(MOTION_DURATION.feedbackNudge / 3);
      slotsTranslateX.value = withSequence(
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
      return;
    }

    if (outcome === 'TIMEOUT') {
      slotsOpacity.value = 0.45;
      slotsOpacity.value = withTiming(1, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
    }
  }, [
    hapticsEnabled,
    isFeedbackPhase,
    outcome,
    reducedMotion,
    slotsOpacity,
    slotsScale,
    slotsTranslateX,
  ]);

  // Mantener coherencia si la app va a segundo plano y regresa sin congelar controles
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && !isFeedbackPhase) {
        submitLockRef.current = false;
      }
    });
    return () => sub.remove();
  }, [isFeedbackPhase]);

  const placedTileIdSet = useMemo(
    () => new Set(placedTiles.map((t) => t.tileId)),
    [placedTiles],
  );

  const handlePlaceTile = useCallback(
    (tile: SpellingTile) => {
      if (isFeedbackPhase || submitLockRef.current) return;
      setPlacedTiles((prev) => {
        const validation = validateLetterPlacement(question, prev, tile);
        if (!validation.valid) {
          return prev;
        }
        const next = [...prev, tile];
        setLiveStatusMessage(`Colocada la letra ${tile.letter}.`);
        return next;
      });
    },
    [isFeedbackPhase, question],
  );

  const handleRemoveSlotAt = useCallback(
    (slotIndex: number) => {
      if (isFeedbackPhase || submitLockRef.current) return;
      setPlacedTiles((prev) => {
        const removed = prev[slotIndex];
        if (!removed) return prev;
        triggerSelectionHaptic();
        setLiveStatusMessage(`Quitaste la letra ${removed.letter}.`);
        return prev.filter((_, idx) => idx !== slotIndex);
      });
    },
    [isFeedbackPhase, triggerSelectionHaptic],
  );

  const handleClearAll = useCallback(() => {
    if (isFeedbackPhase || submitLockRef.current || placedTiles.length === 0) {
      return;
    }
    triggerSelectionHaptic();
    setPlacedTiles([]);
    setLiveStatusMessage('Casillas vaciadas.');
  }, [isFeedbackPhase, placedTiles.length, triggerSelectionHaptic]);

  const handleConfirm = useCallback(() => {
    if (
      isFeedbackPhase ||
      submitLockRef.current ||
      placedTiles.length < question.expectedSequence.length
    ) {
      return;
    }
    submitLockRef.current = true;
    onSubmitAnswer(placedTiles.map((t) => t.letter));
  }, [
    isFeedbackPhase,
    onSubmitAnswer,
    placedTiles,
    question.expectedSequence.length,
  ]);

  const stageStyle = useAnimatedStyle(() => ({
    opacity: stageOpacity.value,
    transform: [{ scale: stageScale.value }],
  }));

  const slotsStyle = useAnimatedStyle(() => ({
    opacity: slotsOpacity.value,
    transform: [
      { scale: slotsScale.value },
      { translateX: slotsTranslateX.value },
    ],
  }));

  const hintBtnStyle = useAnimatedStyle(() => ({
    transform: [{ scale: hintBtnScale.value }],
  }));

  const shouldStackActions = viewport.windowWidth < 360 || textScale !== 'NORMAL';
  const promptWord = question.targetWord;
  const canCheck =
    !isFeedbackPhase && placedTiles.length === question.expectedSequence.length;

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
          viewport.isWideLayout
            ? [styles.topStimulusWideRow, { gap: viewport.gap }]
            : [styles.topStimulusCol, { gap: viewport.gap }],
          stageStyle,
        ]}
      >
        <View style={viewport.isWideLayout ? styles.wideMediaWrap : undefined}>
          <SignMediaPresenter
            sena={question.targetSign}
            mediaMode="auto"
            hideTextLabels
            showSpeedToggle
            showReplayButton
          />
        </View>

        <View
          style={[
            styles.promptColWrap,
            viewport.isWideLayout ? styles.widePromptWrap : undefined,
            { gap: viewport.gap },
          ]}
        >
          <View
            style={[
              styles.promptCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth,
              },
            ]}
          >
            <View style={styles.promptTextCol}>
              <Text
                style={[
                  styles.promptEyebrow,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                  },
                ]}
              >
                Forma la palabra en orden
              </Text>
              <Text
                accessibilityRole="header"
                numberOfLines={2}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={[
                  styles.promptMeaning,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                  },
                ]}
              >
                {promptWord}
              </Text>
            </View>

            {!isFeedbackPhase ? (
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
                  onPress={() => {
                    triggerSelectionHaptic();
                    setHintVisible((prev) => !prev);
                  }}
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
                  styles.hintText,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                  },
                ]}
              >
                {`Tiene ${question.hintData.letterCount} letras y comienza con «${question.hintData.firstLetter}». ${question.hintData.rhythmTip}`}
              </Text>
            </View>
          ) : null}
        </View>
      </Animated.View>

      <View
        style={[
          styles.assemblyCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth,
          },
        ]}
      >
        <View style={styles.assemblyHeaderRow}>
          <Text
            style={[
              styles.sectionLabel,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            Tu secuencia
          </Text>
          <Text
            style={[
              styles.progressCounter,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            {`${placedTiles.length} de ${question.expectedSequence.length} letras`}
          </Text>
        </View>

        <Animated.View style={[styles.slotsWrap, slotsStyle]}>
          {question.expectedSequence.map((expectedChar, idx) => {
            const tile = placedTiles[idx];
            const isSlotCorrect =
              Boolean(tile) &&
              normalizeFingerspellingWord(tile?.letter) === expectedChar;

            let slotBg = tile ? colors.primarySoft : colors.background;
            let slotBorder = tile ? colors.primary : colors.border;
            let slotTextColor = colors.textPrimary;

            if (isFeedbackPhase) {
              if (isSlotCorrect) {
                slotBg = colors.successSoft;
                slotBorder = colors.success;
              } else {
                slotBg = colors.warningSoft;
                slotBorder = colors.warning;
                if (!tile) {
                  slotTextColor = colors.warningText;
                }
              }
            }

            if (tile) {
              return (
                <Pressable
                  key={`slot-${question.questionId}-${idx}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Letra ${tile.letter} en posición ${idx + 1}${isFeedbackPhase
                    ? isSlotCorrect
                      ? ', correcta'
                      : `, esperada ${expectedChar}`
                    : '. Toca para retirar'
                    }`}
                  accessibilityState={{ disabled: isFeedbackPhase }}
                  disabled={isFeedbackPhase}
                  onPress={() => handleRemoveSlotAt(idx)}
                  style={({ pressed }) => [
                    styles.answerSlot,
                    {
                      backgroundColor: slotBg,
                      borderColor: slotBorder,
                      borderWidth: Math.max(borderWidth, 2),
                      opacity: pressed && !isFeedbackPhase ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.tileLetterText,
                      {
                        color: slotTextColor,
                        fontSize: scaleFont(
                          BASE_FONT_SIZES.rowTitle + 1,
                          'rowTitle',
                        ),
                      },
                    ]}
                  >
                    {tile.letter}
                  </Text>
                  {isFeedbackPhase ? (
                    <View style={styles.slotFeedbackIcon}>
                      {isSlotCorrect ? (
                        <Check size={12} color={colors.success} weight="bold" />
                      ) : (
                        <XCircle
                          size={12}
                          color={colors.warningText}
                          weight="fill"
                        />
                      )}
                    </View>
                  ) : null}
                </Pressable>
              );
            }

            return (
              <View
                key={`slot-${question.questionId}-${idx}`}
                accessibilityLabel={`Casilla ${idx + 1} vacía`}
                style={[
                  styles.answerSlot,
                  styles.emptyAnswerSlot,
                  {
                    backgroundColor: slotBg,
                    borderColor: slotBorder,
                    borderWidth,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.emptySlotDash,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                    },
                  ]}
                >
                  _
                </Text>
              </View>
            );
          })}
        </Animated.View>

        {isFeedbackPhase && outcome !== 'ACIERTO' ? (
          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.correctionStrip,
              {
                backgroundColor: colors.secondarySoft,
                borderColor: colors.secondaryBorder,
                borderWidth,
              },
            ]}
          >
            <Text
              style={[
                styles.correctionText,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                },
              ]}
            >
              {`Orden correcto: ${question.targetWord}`}
            </Text>
          </View>
        ) : null}

        {liveStatusMessage ? (
          <Text
            accessibilityLiveRegion="polite"
            style={styles.srOnlyLive}
          >
            {liveStatusMessage}
          </Text>
        ) : null}
      </View>

      <View style={styles.bankSection}>
        <Text
          style={[
            styles.sectionLabel,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
            },
          ]}
        >
          Fichas disponibles
        </Text>

        <View style={styles.bankWrap}>
          {question.tilePool.map((tile, idx) => (
            <BankTileButton
              key={tile.tileId}
              tile={tile}
              tileIndex={idx}
              questionId={question.questionId}
              used={placedTileIdSet.has(tile.tileId)}
              disabled={isFeedbackPhase}
              onPressTile={handlePlaceTile}
            />
          ))}
        </View>
      </View>

      {!isFeedbackPhase ? (
        <View
          style={shouldStackActions ? styles.actionsColumn : styles.actionsRow}
        >
          <View style={shouldStackActions ? styles.actionFull : styles.actionHalf}>
            <SecondaryButton
              label="Limpiar"
              disabled={placedTiles.length === 0}
              onPress={handleClearAll}
              icon={
                <ArrowCounterClockwise
                  size={18}
                  color={colors.textPrimary}
                  weight="bold"
                />
              }
            />
          </View>
          <View style={shouldStackActions ? styles.actionFull : styles.actionHalf}>
            <PrimaryButton
              label="Comprobar"
              disabled={!canCheck}
              onPress={handleConfirm}
              icon={<Check size={18} color={colors.onPrimary} weight="bold" />}
            />
          </View>
        </View>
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
  topStimulusCol: {
    gap: SPACING.sm,
  },
  topStimulusWideRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  wideMediaWrap: {
    flex: 0.95,
  },
  promptColWrap: {
    width: '100%',
  },
  widePromptWrap: {
    flex: 1.05,
  },
  promptCard: {
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    overflow: 'hidden',
  },
  promptTextCol: {
    flex: 1,
    gap: 2,
  },
  promptEyebrow: {
    fontFamily: FONT_FAMILY.medium,
  },
  promptMeaning: {
    fontFamily: FONT_FAMILY.bold,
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
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  hintText: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  assemblyCard: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.md,
    gap: SPACING.sm,
    overflow: 'hidden',
  },
  assemblyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  sectionLabel: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  progressCounter: {
    fontFamily: FONT_FAMILY.medium,
    fontVariant: ['tabular-nums'],
  },
  slotsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  answerSlot: {
    minWidth: TOUCH_TARGET.minSize,
    minHeight: SPELLING_TILE_MIN_HEIGHT,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADII.button,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    overflow: 'hidden',
  },
  emptyAnswerSlot: {
    borderStyle: 'dashed',
  },
  emptySlotDash: {
    fontFamily: FONT_FAMILY.bold,
  },
  slotFeedbackIcon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLetterText: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
  },
  correctionStrip: {
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
  },
  correctionText: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
    letterSpacing: 1,
  },
  bankSection: {
    gap: SPACING.sm,
  },
  bankWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  bankTile: {
    minWidth: SPELLING_TILE_MIN_HEIGHT,
    minHeight: SPELLING_TILE_MIN_HEIGHT,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  actionsColumn: {
    flexDirection: 'column',
    gap: SPACING.sm,
  },
  actionHalf: {
    flex: 1,
  },
  actionFull: {
    width: '100%',
  },
  srOnlyLive: {
    height: 1,
    width: 1,
    opacity: 0,
  },
});
