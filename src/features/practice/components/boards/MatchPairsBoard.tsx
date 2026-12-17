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
  type MatchRoundType,
} from '../../engines/matchPairsEngine';
import {
  type CardSizeTier,
  getCardSizeTier,
  useBoardViewport,
} from '../../hooks/useBoardViewport';
import { SignMediaPresenter } from '../SignMediaPresenter';

const MISMATCH_HOLD_MS = 750;
const HINT_HIGHLIGHT_MS = 1500;
const LIVE_NOTICE_MS = 2200;

const MIN_CARD_HEIGHT = 56;
const LIVE_BANNER_HEIGHT = 54;
const VIRTUAL_COMPACT_MEDIA_SIZE = 116;

export interface MatchBoardProgressSnapshot {
  matchedPairKeys: string[];
  mismatchedPairKeys: string[];
}

interface MatchPairsBoardProps {
  round: MatchPairsRound;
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

interface GridLayoutGeometry {
  cols: number;
  rows: number;
  gap: number;
  maxBoardWidth: number;
  cardWidth: number;
  cardHeight: number;
  cardTier: CardSizeTier;
}

function resolveGridColumns(
  totalCards: number,
  windowWidth: number,
  isWideLayout: boolean,
): { cols: number; rows: number } {
  const safeTotal = Math.max(2, totalCards);

  if (!isWideLayout) {
    const cols = 2;
    return {
      cols,
      rows: Math.ceil(safeTotal / cols),
    };
  }

  let cols: number;
  if (safeTotal <= 4) {
    cols = windowWidth >= 720 ? 4 : 2;
  } else if (safeTotal <= 6) {
    cols = 3;
  } else if (safeTotal <= 8) {
    cols = windowWidth >= 540 ? 4 : 3;
  } else {
    cols = windowWidth >= 680 ? 5 : 4;
  }

  return {
    cols,
    rows: Math.ceil(safeTotal / cols),
  };
}

function getRoundInstruction(roundType: MatchRoundType): string {
  return roundType === 'media-media'
    ? 'Encuentra las dos señas iguales.'
    : 'Toca una seña y luego su palabra.';
}

function buildMatchFoundMessage(pair: MatchPairEntry): string {
  return `Par encontrado: ${formatPairSummary(pair.labelTexts)}`;
}

interface MatchCardTileProps {
  card: MatchCard;
  roundType: MatchRoundType;
  cardIndex: number;
  roundKey: string;
  cardWidth: number;
  cardHeight: number;
  cardTier: CardSizeTier;
  visualState: CardVisualState;
  isHinted: boolean;
  justMatchedPairKey: string | null;
  disabled: boolean;
  onPressCard: (card: MatchCard) => void;
}

const MatchCardTile = memo(function MatchCardTile({
  card,
  roundType,
  cardIndex,
  roundKey,
  cardWidth,
  cardHeight,
  cardTier,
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

  // Escala interna proporcional a cardHeight ('compact' < 92, 'normal' 92-125, 'wide' > 125)
  const tilePadding =
    cardTier === 'compact'
      ? SPACING.xs
      : cardTier === 'normal'
        ? SPACING.sm
        : SPACING.md;

  const hiddenBadgeSize =
    cardTier === 'compact' ? 30 : cardTier === 'normal' ? 40 : 48;
  const hiddenIconSize =
    cardTier === 'compact' ? 16 : cardTier === 'normal' ? 20 : 24;
  const hiddenTextSize =
    cardTier === 'compact'
      ? scaleFont(BASE_FONT_SIZES.label - 1, 'label')
      : scaleFont(BASE_FONT_SIZES.label, 'label');

  const glosaFontSize =
    cardTier === 'compact'
      ? scaleFont(BASE_FONT_SIZES.body, 'body')
      : cardTier === 'normal'
        ? scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle')
        : scaleFont(BASE_FONT_SIZES.rowTitle + 1, 'rowTitle');
  const secondaryFontSize =
    cardTier === 'compact'
      ? scaleFont(BASE_FONT_SIZES.label - 1, 'label')
      : scaleFont(BASE_FONT_SIZES.label, 'label');

  const footerReservedHeight =
    card.variant === 'media'
      ? roundType === 'media-media' && isVisualMediaRevealed
        ? cardTier === 'compact'
          ? 20
          : 24
        : isVisualMediaRevealed && card.labelTexts.secondaryName
          ? cardTier === 'compact'
            ? 28
            : 34
          : cardTier === 'compact'
            ? 18
            : 22
      : 0;

  const availableMediaWidth = Math.max(44, cardWidth - tilePadding * 2);
  const availableMediaHeight = Math.max(
    26,
    cardHeight - tilePadding * 2 - footerReservedHeight - SPACING.xs,
  );
  const mediaFitScale = Math.min(
    1,
    availableMediaWidth / VIRTUAL_COMPACT_MEDIA_SIZE,
    availableMediaHeight / VIRTUAL_COMPACT_MEDIA_SIZE,
  );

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
    <Animated.View
      style={[{ width: cardWidth, height: cardHeight }, containerAnimatedStyle]}
    >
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
        <Animated.View style={[styles.cardInner, faceFadeStyle]}>
          {visualState === 'hidden' ? (
            <View
              style={[
                styles.hiddenFace,
                { gap: cardTier === 'compact' ? 2 : SPACING.xs },
              ]}
            >
              <View
                style={[
                  styles.hiddenBadgeCircle,
                  {
                    width: hiddenBadgeSize,
                    height: hiddenBadgeSize,
                    backgroundColor:
                      card.variant === 'media'
                        ? colors.secondarySoft
                        : colors.primarySoft,
                  },
                ]}
              >
                {card.variant === 'media' ? (
                  <HandPalm
                    size={hiddenIconSize}
                    color={colors.secondary}
                    weight="fill"
                  />
                ) : (
                  <TextT
                    size={hiddenIconSize}
                    color={colors.primary}
                    weight="bold"
                  />
                )}
              </View>
              <View style={styles.hiddenLabelRow}>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={[
                    styles.hiddenKindText,
                    {
                      color: colors.textSecondary,
                      fontSize: hiddenTextSize,
                    },
                  ]}
                >
                  {card.variant === 'media' ? 'Seña' : 'Palabra'}
                </Text>
                {isHinted ? (
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    style={[
                      styles.hintBadgeText,
                      {
                        color: colors.secondary,
                        fontSize: hiddenTextSize,
                      },
                    ]}
                  >
                    {cardTier === 'compact' ? '· Pista' : 'Pista'}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : card.variant === 'media' ? (
            <View style={styles.mediaFace}>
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
                    sena={card.sign}
                    mediaMode="image"
                    hideTextLabels
                    compact
                  />
                </View>
              </View>

              <View style={styles.cardFooterRow}>
                <View style={styles.mediaRevealedTextCol}>
                  {roundType === 'media-media' && isVisualMediaRevealed ? (
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                      style={[
                        styles.cardStatusLabel,
                        {
                          color: colors.textPrimary,
                          fontSize: secondaryFontSize,
                        },
                      ]}
                    >
                      {formatPairSummary(card.labelTexts)}
                    </Text>
                  ) : (
                    <>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.78}
                        style={[
                          styles.cardStatusLabel,
                          {
                            color: isVisualMediaRevealed
                              ? colors.textPrimary
                              : statusColor,
                            fontSize: secondaryFontSize,
                          },
                        ]}
                      >
                        {isVisualMediaRevealed
                          ? card.labelTexts.glosaUpper
                          : statusText ?? 'Seña'}
                      </Text>
                      {isVisualMediaRevealed && card.labelTexts.secondaryName ? (
                        <Text
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.78}
                          style={[
                            styles.mediaSecondaryRevealed,
                            {
                              color: colors.textSecondary,
                              fontSize: secondaryFontSize,
                            },
                          ]}
                        >
                          {card.labelTexts.secondaryName}
                        </Text>
                      ) : null}
                    </>
                  )}
                </View>

                {visualState === 'matched' ? (
                  <Animated.View style={checkAnimatedStyle}>
                    <Check size={15} color={colors.success} weight="bold" />
                  </Animated.View>
                ) : visualState === 'mismatch' ? (
                  <XCircle size={15} color={colors.warningText} weight="fill" />
                ) : visualState === 'timeout_revealed' ? (
                  <Info size={15} color={colors.secondary} weight="fill" />
                ) : null}
              </View>
            </View>
          ) : (
            <View style={styles.labelFace}>
              <View style={styles.labelCenterWrap}>
                <Text
                  numberOfLines={2}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={[
                    styles.labelGlosa,
                    {
                      color: colors.textPrimary,
                      fontSize: glosaFontSize,
                    },
                  ]}
                >
                  {card.labelTexts.glosaUpper}
                </Text>
                {card.labelTexts.secondaryName ? (
                  <Text
                    numberOfLines={cardTier === 'compact' ? 1 : 2}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    style={[
                      styles.labelSecondary,
                      {
                        color: colors.textSecondary,
                        fontSize: secondaryFontSize,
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
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    style={[
                      styles.cardStatusLabel,
                      {
                        color: statusColor,
                        fontSize: secondaryFontSize,
                      },
                    ]}
                  >
                    {statusText}
                  </Text>
                  {visualState === 'matched' ? (
                    <Animated.View style={checkAnimatedStyle}>
                      <Check size={15} color={colors.success} weight="bold" />
                    </Animated.View>
                  ) : visualState === 'mismatch' ? (
                    <XCircle size={15} color={colors.warningText} weight="fill" />
                  ) : visualState === 'timeout_revealed' ? (
                    <Info size={15} color={colors.secondary} weight="fill" />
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
 * - Cero scroll y cero solapamiento: mide contenedor con `onLayout` y ajusta filas/columnas
 *   y dimensiones de carta al alto real disponible (respetando minHeight 56 dp).
 * - Soporta rondas `'media-label'` (Seña ↔ Palabra) y `'media-media'` (Seña ↔ Seña) sin vídeos simultáneos.
 * - Franja fija superior (`minHeight` reservada) sin saltos de layout al anunciar «Par encontrado: ...».
 */
export const MatchPairsBoard = memo(function MatchPairsBoard({
  round,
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
  const viewport = useBoardViewport(isFeedbackPhase);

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
  }>(() => ({
    tone: 'neutral',
    message: getRoundInstruction(round.roundType),
  }));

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
      message: getRoundInstruction(round.roundType),
    });
    noticeOpacity.value = 1;
    onProgressChange({ matchedPairKeys: [], mismatchedPairKeys: [] });
  }, [clearAllTimers, noticeOpacity, onProgressChange, round.roundId, round.roundType]);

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

  const gridGeometry = useMemo<GridLayoutGeometry>(() => {
    const totalCards = round.cards.length;
    const { cols, rows } = resolveGridColumns(
      totalCards,
      viewport.windowWidth,
      viewport.isWideLayout,
    );

    const gridHeight = Math.max(
      MIN_CARD_HEIGHT * rows + viewport.gap * (rows - 1),
      viewport.availableGridHeight,
    );

    const cardWidth = Math.max(
      72,
      Math.floor(
        (viewport.measuredGridWidth - viewport.gap * (cols - 1)) / cols,
      ),
    );
    const rawCardHeight = Math.floor(
      (gridHeight - viewport.gap * (rows - 1)) / rows,
    );
    const maxProportionalHeight = Math.max(
      MIN_CARD_HEIGHT,
      Math.round(cardWidth * (viewport.isWideLayout ? 1.08 : 1.16)),
    );
    const cardHeight = Math.max(
      MIN_CARD_HEIGHT,
      Math.min(rawCardHeight, maxProportionalHeight),
    );

    return {
      cols,
      rows,
      gap: viewport.gap,
      maxBoardWidth: viewport.maxBoardWidth,
      cardWidth,
      cardHeight,
      cardTier: getCardSizeTier(cardHeight),
    };
  }, [
    round.cards.length,
    viewport.availableGridHeight,
    viewport.gap,
    viewport.isWideLayout,
    viewport.maxBoardWidth,
    viewport.measuredGridWidth,
    viewport.windowWidth,
  ]);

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

      const evaluation = evaluatePairSelection(selectedCard, card, round.roundType);

      if (evaluation === 'same_card' || evaluation === 'invalid') {
        return;
      }

      // Mismo tipo en rondas seña↔palabra: cambiar selección suavemente sin penalizar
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
              ? { tone: 'neutral', message: getRoundInstruction(round.roundType) }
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
          setStatusNotice({
            tone: 'success',
            message: buildMatchFoundMessage(matchedPairEntry),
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
      clearAllTimers,
      hapticsEnabled,
      hintPairKeyActive,
      isFeedbackPhase,
      onBoardCompleted,
      onProgressChange,
      round.pairCount,
      round.pairs,
      round.roundType,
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
  const cardRows = useMemo(() => {
    const rowsList: MatchCard[][] = [];
    for (let i = 0; i < round.cards.length; i += gridGeometry.cols) {
      rowsList.push(round.cards.slice(i, i + gridGeometry.cols));
    }
    return rowsList;
  }, [gridGeometry.cols, round.cards]);

  return (
    <View
      style={[
        styles.container,
        {
          gap: gridGeometry.gap,
          maxWidth: gridGeometry.maxBoardWidth,
        },
      ]}
    >
      <View style={[styles.topChrome, { gap: gridGeometry.gap }]}>
        <View style={styles.topMetaRow}>
          <View style={styles.headingCol}>
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.82}
              style={[
                styles.headingTitle,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                },
              ]}
            >
              {getRoundInstruction(round.roundType)}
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
            adjustsFontSizeToFit
            minimumFontScale={0.84}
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
      </View>

      <View onLayout={viewport.onGridLayout} style={styles.gridMeasureOuter}>
        <View style={[styles.cardsGrid, { gap: gridGeometry.gap }]}>
          {cardRows.map((rowCards, rowIndex) => (
            <View
              key={`${round.roundId}-row-${rowIndex}`}
              style={[styles.gridRow, { gap: gridGeometry.gap }]}
            >
              {rowCards.map((card, colIndex) => {
                const cardIndex = rowIndex * gridGeometry.cols + colIndex;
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
                    roundType={round.roundType}
                    cardIndex={cardIndex}
                    roundKey={round.roundId}
                    cardWidth={gridGeometry.cardWidth}
                    cardHeight={gridGeometry.cardHeight}
                    cardTier={gridGeometry.cardTier}
                    visualState={visualState}
                    isHinted={!isMatched && hintPairKeyActive === card.pairKey}
                    justMatchedPairKey={justMatchedPairKey}
                    disabled={isTileDisabled}
                    onPressCard={handlePressCard}
                  />
                );
              })}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignSelf: 'center',
  },
  topChrome: {
    width: '100%',
  },
  topMetaRow: {
    minHeight: TOUCH_TARGET.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  headingCol: {
    flex: 1,
    gap: 2,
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
    minHeight: LIVE_BANNER_HEIGHT,
    height: LIVE_BANNER_HEIGHT,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  liveBannerText: {
    flex: 1,
    fontFamily: FONT_FAMILY.semiBold,
    lineHeight: LINE_HEIGHTS.compact,
  },
  gridMeasureOuter: {
    width: '100%',
    alignItems: 'center',
  },
  cardsGrid: {
    flexDirection: 'column',
    alignItems: 'center',
  },
  gridRow: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  cardTile: {
    borderRadius: RADII.card,
    overflow: 'hidden',
  },
  cardInner: {
    flex: 1,
    justifyContent: 'space-between',
  },
  hiddenFace: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hiddenBadgeCircle: {
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hiddenLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    maxWidth: '100%',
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
    gap: 2,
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
  labelFace: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 2,
  },
  labelCenterWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: SPACING.xs,
  },
  labelGlosa: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
  },
  labelSecondary: {
    fontFamily: FONT_FAMILY.medium,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.tight,
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  cardStatusLabel: {
    fontFamily: FONT_FAMILY.bold,
  },
  mediaRevealedTextCol: {
    flex: 1,
  },
  mediaSecondaryRevealed: {
    fontFamily: FONT_FAMILY.medium,
  },
});
