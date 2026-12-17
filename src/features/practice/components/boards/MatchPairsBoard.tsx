import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AppState,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {
  Check,
  CheckCircle,
  HandPalm,
  Info,
  Lightbulb,
  Sparkle,
  TextT,
  XCircle,
} from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import {
  MOTION_DURATION,
  MOTION_EASING,
  MOTION_OFFSET,
  MOTION_SCALE,
} from '@/ui/tokens/motion';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  triggerLightImpactHaptic,
  triggerSuccessHaptic,
} from '@/utils/haptics';
import {
  evaluatePairSelection,
  formatPairSummary,
  type MatchCard,
  type MatchPairEntry,
  type MatchPairsRound,
} from '../../engines/matchPairsEngine';
import { SignMediaPresenter } from '../SignMediaPresenter';

const MISMATCH_HOLD_MS = 750;
const HINT_HIGHLIGHT_MS = 1500;
const LIVE_NOTICE_MS = 2200;

export interface MatchBoardProgressSnapshot {
  matchedPairKeys: string[];
  mismatchedPairKeys: string[];
}

interface MatchPairsBoardProps {
  round: MatchPairsRound;
  categoryNameById: ReadonlyMap<string, string>;
  isFeedbackPhase: boolean;
  timedOut: boolean;
  onProgressChange: (snapshot: MatchBoardProgressSnapshot) => void;
  onBoardCompleted: (snapshot: MatchBoardProgressSnapshot) => void;
}

type CardVisualState =
  | 'hidden'
  | 'selected'
  | 'mismatch'
  | 'matched'
  | 'timeout_revealed';

interface MatchCardTileProps {
  card: MatchCard;
  cardIndex: number;
  roundKey: string;
  cardWidth: number;
  cardMinHeight: number;
  visualState: CardVisualState;
  isHinted: boolean;
  justMatchedPairKey: string | null;
  disabled: boolean;
  onPressCard: (card: MatchCard) => void;
}

function buildMatchFoundMessage(
  pair: MatchPairEntry,
  categoryName: string | undefined,
  isNarrowScreen: boolean,
): string {
  const base = `Par encontrado: ${formatPairSummary(pair.labelTexts)}`;
  if (!isNarrowScreen && categoryName) {
    return `${base} · ${categoryName}`;
  }
  return base;
}

const MatchCardTile = memo(function MatchCardTile({
  card,
  cardIndex,
  roundKey,
  cardWidth,
  cardMinHeight,
  visualState,
  isHinted,
  justMatchedPairKey,
  disabled,
  onPressCard,
}: MatchCardTileProps) {
  const {
    colors,
    borderWidth,
    hapticsEnabled,
    reducedMotion,
    scaleFont,
    triggerSelectionHaptic,
  } = useAppTheme();
  const [focused, setFocused] = useState(false);

  const isFaceUp = visualState !== 'hidden';
  const prevFaceUpRef = useRef(isFaceUp);

  const enterOpacity = useSharedValue<number>(0);
  const enterScale = useSharedValue<number>(MOTION_SCALE.enterStart);
  const pressScale = useSharedValue<number>(1);
  const flipScaleX = useSharedValue<number>(1);
  const feedbackTranslateX = useSharedValue<number>(0);
  const contentFade = useSharedValue<number>(1);
  const checkScale = useSharedValue<number>(MOTION_SCALE.enterStart);
  const checkOpacity = useSharedValue<number>(0);

  // Entrada escalonada 60 FPS al cambiar de tablero
  useEffect(() => {
    const delayMs = cardIndex * MOTION_DURATION.staggerStep;
    prevFaceUpRef.current = false;
    pressScale.value = 1;
    flipScaleX.value = 1;
    feedbackTranslateX.value = 0;
    contentFade.value = 1;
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
    cardIndex,
    checkOpacity,
    checkScale,
    contentFade,
    enterOpacity,
    enterScale,
    feedbackTranslateX,
    flipScaleX,
    pressScale,
    reducedMotion,
    roundKey,
  ]);

  // Transición ligera de volteo (scaleX + opacity) o solo fundido bajo movimiento reducido
  useEffect(() => {
    if (prevFaceUpRef.current === isFaceUp) {
      return;
    }
    prevFaceUpRef.current = isFaceUp;

    if (reducedMotion) {
      contentFade.value = 0.25;
      contentFade.value = withTiming(1, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
      return;
    }

    contentFade.value = 0.35;
    contentFade.value = withTiming(1, {
      duration: MOTION_DURATION.reducedFade,
      easing: MOTION_EASING.easeOut,
    });
    flipScaleX.value = withSequence(
      withTiming(MOTION_SCALE.enterStart, {
        duration: Math.round(MOTION_DURATION.reducedFade / 2),
        easing: MOTION_EASING.easeInOut,
      }),
      withTiming(1, {
        duration: Math.round(MOTION_DURATION.cardEnter / 2),
        easing: MOTION_EASING.easeOut,
      }),
    );
  }, [contentFade, flipScaleX, isFaceUp, reducedMotion]);

  // Coreografía no punitiva de acierto, error o tiempo agotado
  useEffect(() => {
    if (visualState === 'matched') {
      if (reducedMotion) {
        checkScale.value = 1;
        checkOpacity.value = withTiming(1, {
          duration: MOTION_DURATION.reducedFade,
          easing: MOTION_EASING.easeOut,
        });
        return;
      }

      checkOpacity.value = withTiming(1, {
        duration: MOTION_DURATION.feedbackPulse,
        easing: MOTION_EASING.easeOut,
      });
      checkScale.value = withTiming(1, {
        duration: MOTION_DURATION.feedbackPulse,
        easing: MOTION_EASING.easeOut,
      });
      if (justMatchedPairKey === card.pairKey) {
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
      return;
    }

    if (visualState === 'mismatch') {
      if (!reducedMotion) {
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
      }
      triggerLightImpactHaptic(hapticsEnabled);
      return;
    }

    if (visualState === 'timeout_revealed') {
      contentFade.value = 0.25;
      contentFade.value = withTiming(1, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
    }
  }, [
    card.pairKey,
    checkOpacity,
    checkScale,
    contentFade,
    feedbackTranslateX,
    hapticsEnabled,
    justMatchedPairKey,
    pressScale,
    reducedMotion,
    visualState,
  ]);

  const containerAnimatedStyle = useAnimatedStyle(() => ({
    opacity: enterOpacity.value,
    transform: [
      { scale: enterScale.value * pressScale.value },
      { scaleX: flipScaleX.value },
      { translateX: feedbackTranslateX.value },
    ],
  }));

  const faceFadeStyle = useAnimatedStyle(() => ({
    opacity: contentFade.value,
  }));

  const checkAnimatedStyle = useAnimatedStyle(() => ({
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
  let statusText: string | null = null;
  let statusColor: string = colors.textSecondary;

  if (visualState === 'hidden') {
    bg = colors.background;
    border = isHinted ? colors.secondary : colors.border;
  } else if (visualState === 'selected') {
    bg = colors.surface;
    border = colors.primary;
    statusText = 'Seleccionada';
    statusColor = colors.primary;
  } else if (visualState === 'mismatch') {
    bg = colors.warningSoft;
    border = colors.warning;
    statusText = 'Otro par';
    statusColor = colors.warningText;
  } else if (visualState === 'matched') {
    bg = colors.successSoft;
    border = colors.success;
    statusText = 'Emparejada';
    statusColor = colors.success;
  } else if (visualState === 'timeout_revealed') {
    bg = colors.secondarySoft;
    border = colors.secondaryBorder;
    statusText = 'Pendiente';
    statusColor = colors.secondary;
  }

  if (focused) {
    border = colors.primary;
  }

  const resolvedBorderWidth =
    focused ||
    isHinted ||
    visualState === 'selected' ||
    visualState === 'matched' ||
    visualState === 'mismatch'
      ? Math.max(borderWidth, 2)
      : borderWidth;

  const isVisualMediaRevealed =
    visualState === 'matched' || visualState === 'timeout_revealed';

  // TalkBack sin spoilers mientras la carta está boca abajo o siendo evaluada como seña visual
  let accessibilityLabel: string;
  if (visualState === 'hidden') {
    accessibilityLabel = `${
      card.variant === 'media' ? 'Carta de seña oculta' : 'Carta de palabra oculta'
    }${isHinted ? ', pista sugerida' : ''}`;
  } else if (card.variant === 'media' && !isVisualMediaRevealed) {
    accessibilityLabel = `Carta de seña seleccionada${
      statusText ? `, ${statusText}` : ''
    }`;
  } else {
    const labelDetail = formatPairSummary(card.labelTexts);
    accessibilityLabel = `${
      card.variant === 'media' ? 'Seña' : 'Palabra'
    }: ${labelDetail}${statusText ? `, ${statusText}` : ''}`;
  }

  return (
    <Animated.View style={[{ width: cardWidth }, containerAnimatedStyle]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={
          disabled
            ? undefined
            : visualState === 'hidden'
              ? 'Toca para voltear esta carta'
              : 'Carta ya seleccionada'
        }
        accessibilityState={{
          selected: visualState === 'selected' || visualState === 'matched',
          disabled,
        }}
        disabled={disabled}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={() => {
          if (disabled) return;
          triggerSelectionHaptic();
          onPressCard(card);
        }}
        style={({ pressed }) => [
          styles.cardTile,
          {
            minHeight: cardMinHeight,
            backgroundColor: bg,
            borderColor: border,
            borderWidth: resolvedBorderWidth,
            opacity: pressed && reducedMotion && !disabled ? 0.78 : 1,
          },
        ]}
      >
        <Animated.View style={[styles.cardInner, faceFadeStyle]}>
          {visualState === 'hidden' ? (
            <View style={styles.hiddenFace}>
              <View
                style={[
                  styles.hiddenBadgeCircle,
                  {
                    backgroundColor:
                      card.variant === 'media'
                        ? colors.secondarySoft
                        : colors.primarySoft,
                  },
                ]}
              >
                {card.variant === 'media' ? (
                  <HandPalm size={24} color={colors.secondary} weight="fill" />
                ) : (
                  <TextT size={24} color={colors.primary} weight="bold" />
                )}
              </View>
              <Text
                numberOfLines={1}
                style={[
                  styles.hiddenKindText,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                  },
                ]}
              >
                {card.variant === 'media' ? 'Seña' : 'Palabra'}
              </Text>
              {isHinted ? (
                <Text
                  numberOfLines={1}
                  style={[
                    styles.hintBadgeText,
                    {
                      color: colors.secondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  Pista
                </Text>
              ) : null}
            </View>
          ) : card.variant === 'media' ? (
            <View style={styles.mediaFace}>
              <View pointerEvents="none" style={styles.mediaPresenterWrap}>
                <SignMediaPresenter
                  sena={card.sign}
                  mediaMode="image"
                  hideTextLabels={!isVisualMediaRevealed}
                  compact
                />
              </View>
              <View style={styles.cardFooterRow}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.cardStatusLabel,
                    {
                      color: statusColor,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  {isVisualMediaRevealed
                    ? card.labelTexts.glosaUpper
                    : statusText ?? 'Seña'}
                </Text>
                {visualState === 'matched' ? (
                  <Animated.View style={checkAnimatedStyle}>
                    <Check size={16} color={colors.success} weight="bold" />
                  </Animated.View>
                ) : visualState === 'mismatch' ? (
                  <XCircle size={16} color={colors.warningText} weight="fill" />
                ) : visualState === 'timeout_revealed' ? (
                  <Info size={16} color={colors.secondary} weight="fill" />
                ) : null}
              </View>
            </View>
          ) : (
            <View style={styles.labelFace}>
              <View style={styles.labelCenterWrap}>
                <Text
                  numberOfLines={2}
                  style={[
                    styles.labelGlosa,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                    },
                  ]}
                >
                  {card.labelTexts.glosaUpper}
                </Text>
                {card.labelTexts.secondaryName ? (
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.labelSecondary,
                      {
                        color: colors.textSecondary,
                        fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                      },
                    ]}
                  >
                    {card.labelTexts.secondaryName}
                  </Text>
                ) : null}
              </View>
              {statusText ? (
                <View style={styles.cardFooterRow}>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.cardStatusLabel,
                      {
                        color: statusColor,
                        fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                      },
                    ]}
                  >
                    {statusText}
                  </Text>
                  {visualState === 'matched' ? (
                    <Animated.View style={checkAnimatedStyle}>
                      <Check size={16} color={colors.success} weight="bold" />
                    </Animated.View>
                  ) : visualState === 'mismatch' ? (
                    <XCircle size={16} color={colors.warningText} weight="fill" />
                  ) : visualState === 'timeout_revealed' ? (
                    <Info size={16} color={colors.secondary} weight="fill" />
                  ) : null}
                </View>
              ) : null}
            </View>
          )}
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
});

/**
 * Tablero interactivo 2.2 del minijuego 4 (`EMPAREJA_SENA` — Encuentra el par):
 * - Máximo 3 pares por tablero (6 cartas) en cuadrícula responsive de 2 columnas.
 * - Cartas visuales (`mediaMode="image"`) emparejadas con su palabra sin redundancia (Mayer).
 * - Franja inmediata no bloqueante al encontrar cada par y bloqueo síncrono anti-carrera (~750 ms en fallo).
 * - Cambio de carta del mismo tipo sin castigo, limpieza estricta de timers y manejo seguro de AppState.
 */
export const MatchPairsBoard = memo(function MatchPairsBoard({
  round,
  categoryNameById,
  isFeedbackPhase,
  timedOut,
  onProgressChange,
  onBoardCompleted,
}: MatchPairsBoardProps) {
  const {
    colors,
    borderWidth,
    hapticsEnabled,
    reducedMotion,
    scaleFont,
    triggerSelectionHaptic,
  } = useAppTheme();
  const { width } = useWindowDimensions();

  const [selectedCard, setSelectedCard] = useState<MatchCard | null>(null);
  const [mismatchPair, setMismatchPair] = useState<[MatchCard, MatchCard] | null>(
    null,
  );
  const [matchedPairKeys, setMatchedPairKeys] = useState<string[]>([]);
  const [mismatchedPairKeys, setMismatchedPairKeys] = useState<string[]>([]);
  const [justMatchedPairKey, setJustMatchedPairKey] = useState<string | null>(
    null,
  );
  const [hintPairKeyActive, setHintPairKeyActive] = useState<string | null>(null);
  const [hintFocused, setHintFocused] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{
    tone: 'neutral' | 'success' | 'warning' | 'info';
    message: string;
  }>({
    tone: 'neutral',
    message: 'Toca una seña y luego su palabra.',
  });

  // Candado síncrono anti-carrera durante la pausa de 750 ms, fin de tablero o fin de tiempo
  const boardLockRef = useRef(false);
  const mismatchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const liveNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const matchedKeysRef = useRef<string[]>([]);
  const mismatchedKeysRef = useRef<string[]>([]);

  const noticeOpacity = useSharedValue<number>(1);
  const hintBtnScale = useSharedValue<number>(1);

  const clearAllTimers = useCallback(() => {
    if (mismatchTimerRef.current) {
      clearTimeout(mismatchTimerRef.current);
      mismatchTimerRef.current = null;
    }
    if (hintTimerRef.current) {
      clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    if (liveNoticeTimerRef.current) {
      clearTimeout(liveNoticeTimerRef.current);
      liveNoticeTimerRef.current = null;
    }
  }, []);

  const triggerNoticeFade = useCallback(() => {
    noticeOpacity.value = 0.25;
    noticeOpacity.value = withTiming(1, {
      duration: MOTION_DURATION.reducedFade,
      easing: MOTION_EASING.easeOut,
    });
  }, [noticeOpacity]);

  // Reiniciar estado limpio al avanzar al siguiente tablero
  useEffect(() => {
    clearAllTimers();
    boardLockRef.current = false;
    matchedKeysRef.current = [];
    mismatchedKeysRef.current = [];
    setSelectedCard(null);
    setMismatchPair(null);
    setMatchedPairKeys([]);
    setMismatchedPairKeys([]);
    setJustMatchedPairKey(null);
    setHintPairKeyActive(null);
    setStatusNotice({
      tone: 'neutral',
      message: 'Toca una seña y luego su palabra.',
    });
    noticeOpacity.value = 1;
    onProgressChange({ matchedPairKeys: [], mismatchedPairKeys: [] });
  }, [clearAllTimers, noticeOpacity, onProgressChange, round.roundId]);

  // Limpiar timers al desmontar
  useEffect(() => {
    return () => {
      clearAllTimers();
    };
  }, [clearAllTimers]);

  // Si vence el reloj o termina el tablero, bloquear y limpiar timers pendientes
  useEffect(() => {
    if (!isFeedbackPhase) return;
    clearAllTimers();
    boardLockRef.current = true;
    setSelectedCard(null);
    setMismatchPair(null);
    setHintPairKeyActive(null);

    if (timedOut) {
      setStatusNotice({
        tone: 'warning',
        message: 'Se acabó el tiempo. Revisa los pares y sigue cuando estés listo.',
      });
      triggerNoticeFade();
    }
  }, [clearAllTimers, isFeedbackPhase, timedOut, triggerNoticeFade]);

  // Si la app pasa a segundo plano durante los 750 ms de error, restaurar las 2 cartas sin congelar el tablero
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active' && mismatchTimerRef.current) {
        clearTimeout(mismatchTimerRef.current);
        mismatchTimerRef.current = null;
        setMismatchPair(null);
        setSelectedCard(null);
        if (!isFeedbackPhase) {
          boardLockRef.current = false;
        }
      }
    });
    return () => sub.remove();
  }, [isFeedbackPhase]);

  const isNarrowScreen = width < 360;
  const availableBodyWidth = Math.min(width, 460) - SPACING.lg * 2;
  const cardWidth = Math.max(
    124,
    Math.floor((availableBodyWidth - SPACING.sm) / 2),
  );
  const cardMinHeight = Math.max(122, Math.round(cardWidth * 0.92));

  const matchedSet = useMemo(() => new Set(matchedPairKeys), [matchedPairKeys]);

  const handleRequestHint = useCallback(() => {
    if (isFeedbackPhase || boardLockRef.current) return;

    const preferredPending = round.pairs.find(
      (p) => p.pairKey === round.hintPairKey && !matchedSet.has(p.pairKey),
    );
    const fallbackPending = round.pairs.find((p) => !matchedSet.has(p.pairKey));
    const targetPair = preferredPending ?? fallbackPending;
    if (!targetPair) return;

    triggerSelectionHaptic();
    if (hintTimerRef.current) {
      clearTimeout(hintTimerRef.current);
    }

    setHintPairKeyActive(targetPair.pairKey);
    setStatusNotice({
      tone: 'info',
      message: 'Observa los dos bordes resaltados para guiarte.',
    });
    triggerNoticeFade();

    hintTimerRef.current = setTimeout(() => {
      hintTimerRef.current = null;
      setHintPairKeyActive(null);
    }, HINT_HIGHLIGHT_MS);
  }, [
    isFeedbackPhase,
    matchedSet,
    round.hintPairKey,
    round.pairs,
    triggerNoticeFade,
    triggerSelectionHaptic,
  ]);

  const handlePressCard = useCallback(
    (card: MatchCard) => {
      if (isFeedbackPhase || boardLockRef.current) return;
      if (matchedKeysRef.current.includes(card.pairKey)) return;

      if (!selectedCard) {
        setSelectedCard(card);
        return;
      }

      const evaluation = evaluatePairSelection(selectedCard, card);

      if (evaluation === 'same_card' || evaluation === 'invalid') {
        return;
      }

      // Mismo tipo: cambiar selección suavemente sin penalizar
      if (evaluation === 'same_variant') {
        setSelectedCard(card);
        setStatusNotice({
          tone: 'info',
          message: 'Elige una seña y una palabra.',
        });
        triggerNoticeFade();
        if (liveNoticeTimerRef.current) {
          clearTimeout(liveNoticeTimerRef.current);
        }
        liveNoticeTimerRef.current = setTimeout(() => {
          liveNoticeTimerRef.current = null;
          setStatusNotice((prev) =>
            prev.message === 'Elige una seña y una palabra.'
              ? { tone: 'neutral', message: 'Toca una seña y luego su palabra.' }
              : prev,
          );
        }, LIVE_NOTICE_MS);
        return;
      }

      if (evaluation === 'match') {
        const nextMatched = matchedKeysRef.current.includes(card.pairKey)
          ? matchedKeysRef.current
          : [...matchedKeysRef.current, card.pairKey];
        matchedKeysRef.current = nextMatched;

        setSelectedCard(null);
        setMatchedPairKeys(nextMatched);
        setJustMatchedPairKey(card.pairKey);
        if (hintPairKeyActive === card.pairKey) {
          setHintPairKeyActive(null);
          if (hintTimerRef.current) {
            clearTimeout(hintTimerRef.current);
            hintTimerRef.current = null;
          }
        }

        const matchedPairEntry = round.pairs.find(
          (p) => p.pairKey === card.pairKey,
        );
        if (matchedPairEntry) {
          const catName = categoryNameById.get(matchedPairEntry.sign.categoria_id);
          setStatusNotice({
            tone: 'success',
            message: buildMatchFoundMessage(
              matchedPairEntry,
              catName,
              isNarrowScreen,
            ),
          });
          triggerNoticeFade();
        }

        const snapshot: MatchBoardProgressSnapshot = {
          matchedPairKeys: nextMatched,
          mismatchedPairKeys: mismatchedKeysRef.current,
        };
        onProgressChange(snapshot);

        const isBoardDone = nextMatched.length >= round.pairCount;
        const willCompletePerfect =
          isBoardDone && mismatchedKeysRef.current.length === 0;

        // En tablero perfecto al último par, ConstructiveFeedbackFooter dispara la háptica de cierre sin duplicar
        if (!willCompletePerfect) {
          triggerSuccessHaptic(hapticsEnabled);
        }

        if (isBoardDone) {
          boardLockRef.current = true;
          clearAllTimers();
          onBoardCompleted(snapshot);
        }
        return;
      }

      // Par incorrecto: mostrar ~750 ms bloqueando toques extra y voltear sin castigo
      boardLockRef.current = true;
      const firstCard = selectedCard;
      const nextMismatched = new Set(mismatchedKeysRef.current);
      nextMismatched.add(firstCard.pairKey);
      nextMismatched.add(card.pairKey);
      mismatchedKeysRef.current = Array.from(nextMismatched);

      setSelectedCard(null);
      setMismatchPair([firstCard, card]);
      setMismatchedPairKeys(mismatchedKeysRef.current);
      setStatusNotice({
        tone: 'warning',
        message: 'No coinciden. Intenta otro par.',
      });
      triggerNoticeFade();

      onProgressChange({
        matchedPairKeys: matchedKeysRef.current,
        mismatchedPairKeys: mismatchedKeysRef.current,
      });

      if (mismatchTimerRef.current) {
        clearTimeout(mismatchTimerRef.current);
      }
      mismatchTimerRef.current = setTimeout(() => {
        mismatchTimerRef.current = null;
        setMismatchPair(null);
        boardLockRef.current = false;
      }, MISMATCH_HOLD_MS);
    },
    [
      categoryNameById,
      clearAllTimers,
      hapticsEnabled,
      hintPairKeyActive,
      isFeedbackPhase,
      isNarrowScreen,
      onBoardCompleted,
      onProgressChange,
      round.pairCount,
      round.pairs,
      selectedCard,
      triggerNoticeFade,
    ],
  );

  const noticeAnimatedStyle = useAnimatedStyle(() => ({
    opacity: noticeOpacity.value,
  }));

  const hintBtnAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: hintBtnScale.value }],
  }));

  const noticeColors = (() => {
    switch (statusNotice.tone) {
      case 'success':
        return {
          bg: colors.successSoft,
          border: colors.success,
          text: colors.textPrimary,
          iconColor: colors.success,
        };
      case 'warning':
        return {
          bg: colors.warningSoft,
          border: colors.warning,
          text: colors.textPrimary,
          iconColor: colors.warningText,
        };
      case 'info':
        return {
          bg: colors.secondarySoft,
          border: colors.secondaryBorder,
          text: colors.textPrimary,
          iconColor: colors.secondary,
        };
      default:
        return {
          bg: colors.surface,
          border: colors.border,
          text: colors.textSecondary,
          iconColor: colors.primary,
        };
    }
  })();

  const pendingExists = matchedPairKeys.length < round.pairCount;

  return (
    <View style={styles.container}>
      <View style={styles.topMetaRow}>
        <View style={styles.headingCol}>
          <Text
            accessibilityRole="header"
            style={[
              styles.headingTitle,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
              },
            ]}
          >
            Encuentra cada par
          </Text>
          <Text
            style={[
              styles.pairProgressText,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            {`${matchedPairKeys.length} de ${round.pairCount} ${
              round.pairCount === 1 ? 'par' : 'pares'
            }`}
          </Text>
        </View>

        {!isFeedbackPhase && pendingExists ? (
          <Animated.View style={hintBtnAnimatedStyle}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ver pista sin penalización"
              accessibilityHint="Resalta brevemente un par que aún falta por unir"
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
              onPress={handleRequestHint}
              style={({ pressed }) => [
                styles.hintButton,
                {
                  backgroundColor: hintPairKeyActive
                    ? colors.secondarySoft
                    : colors.chipNeutral,
                  borderColor: hintFocused
                    ? colors.primary
                    : hintPairKeyActive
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
                color={hintPairKeyActive ? colors.secondary : colors.textSecondary}
                weight="fill"
              />
              <Text
                style={[
                  styles.hintButtonText,
                  {
                    color: hintPairKeyActive
                      ? colors.secondary
                      : colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                  },
                ]}
              >
                Ver pista
              </Text>
            </Pressable>
          </Animated.View>
        ) : null}
      </View>

      <Animated.View
        accessibilityLiveRegion="polite"
        style={[
          styles.liveBanner,
          noticeAnimatedStyle,
          {
            backgroundColor: noticeColors.bg,
            borderColor: noticeColors.border,
            borderWidth,
          },
        ]}
      >
        {statusNotice.tone === 'success' ? (
          <CheckCircle size={18} color={noticeColors.iconColor} weight="fill" />
        ) : statusNotice.tone === 'warning' ? (
          <Info size={18} color={noticeColors.iconColor} weight="fill" />
        ) : (
          <Sparkle size={18} color={noticeColors.iconColor} weight="fill" />
        )}
        <Text
          numberOfLines={2}
          style={[
            styles.liveBannerText,
            {
              color: noticeColors.text,
              fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
            },
          ]}
        >
          {statusNotice.message}
        </Text>
      </Animated.View>

      <View style={styles.cardsGrid}>
        {round.cards.map((card, cardIndex) => {
          const isMatched = matchedSet.has(card.pairKey);
          const isSelected = selectedCard?.cardId === card.cardId;
          const isInMismatch =
            mismatchPair !== null &&
            (mismatchPair[0].cardId === card.cardId ||
              mismatchPair[1].cardId === card.cardId);

          let visualState: CardVisualState = 'hidden';
          if (isMatched) {
            visualState = 'matched';
          } else if (isFeedbackPhase && timedOut) {
            visualState = 'timeout_revealed';
          } else if (isInMismatch) {
            visualState = 'mismatch';
          } else if (isSelected) {
            visualState = 'selected';
          }

          const isTileDisabled =
            isFeedbackPhase ||
            isMatched ||
            isSelected ||
            isInMismatch ||
            mismatchPair !== null;

          return (
            <MatchCardTile
              key={card.cardId}
              card={card}
              cardIndex={cardIndex}
              roundKey={round.roundId}
              cardWidth={cardWidth}
              cardMinHeight={cardMinHeight}
              visualState={visualState}
              isHinted={!isMatched && hintPairKeyActive === card.pairKey}
              justMatchedPairKey={justMatchedPairKey}
              disabled={isTileDisabled}
              onPressCard={handlePressCard}
            />
          );
        })}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: SPACING.md,
  },
  topMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  headingCol: {
    flex: 1,
    gap: SPACING.xs,
  },
  headingTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  pairProgressText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontVariant: ['tabular-nums'],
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
  liveBanner: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  liveBannerText: {
    flex: 1,
    fontFamily: FONT_FAMILY.semiBold,
    lineHeight: LINE_HEIGHTS.compact,
  },
  cardsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  cardTile: {
    borderRadius: RADII.card,
    overflow: 'hidden',
    padding: SPACING.sm,
  },
  cardInner: {
    flex: 1,
    justifyContent: 'space-between',
  },
  hiddenFace: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingVertical: SPACING.sm,
  },
  hiddenBadgeCircle: {
    width: 48,
    height: 48,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hiddenKindText: {
    fontFamily: FONT_FAMILY.semiBold,
    textAlign: 'center',
  },
  hintBadgeText: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
  },
  mediaFace: {
    flex: 1,
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  mediaPresenterWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  labelFace: {
    flex: 1,
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  labelCenterWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.xs,
  },
  labelGlosa: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
  },
  labelSecondary: {
    fontFamily: FONT_FAMILY.medium,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.compact,
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
    paddingTop: SPACING.xs,
  },
  cardStatusLabel: {
    flex: 1,
    fontFamily: FONT_FAMILY.bold,
  },
});
