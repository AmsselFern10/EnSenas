import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { CheckCircle, Info, Lightbulb, Sparkle } from 'phosphor-react-native';
import type { Sena } from '@/data/supabase/types';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import {
  MOTION_DURATION,
  MOTION_EASING,
  MOTION_SCALE,
} from '@/ui/tokens/motion';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { triggerSuccessHaptic } from '@/utils/haptics';
import {
  evaluatePairSelection,
  type MatchCard,
  type MatchPairsRound,
} from '../../engines/matchPairsEngine';
import {
  getCardSizeTier,
  useBoardViewport,
} from '../../hooks/useBoardViewport';
import { SignQuickPreviewModal } from '../SignQuickPreviewModal';
import { MatchCardTile } from './MatchCardTile';
import {
  buildMatchFoundMessage,
  type CardVisualState,
  getRoundInstruction,
  type GridLayoutGeometry,
  HINT_HIGHLIGHT_MS,
  LIVE_BANNER_HEIGHT,
  LIVE_NOTICE_MS,
  MIN_CARD_HEIGHT,
  MISMATCH_HOLD_MS,
  resolveGridColumns,
} from './matchPairsBoardUtils';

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
  const [previewTarget, setPreviewTarget] = useState<{
    sena: Sena;
    revealed: boolean;
  } | null>(null);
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
    setPreviewTarget(null);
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
      Math.round(cardWidth * (viewport.isWideLayout ? 1.12 : 1.24)),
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

  const handlePreviewSign = useCallback((sena: Sena, revealed: boolean) => {
    setPreviewTarget({ sena, revealed });
  }, []);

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
                    onPreviewSign={handlePreviewSign}
                  />
                );
              })}
            </View>
          ))}
        </View>
      </View>

      <SignQuickPreviewModal
        visible={previewTarget !== null}
        sena={previewTarget?.sena ?? null}
        title={previewTarget?.revealed ? 'Detalle de la seña' : 'Vista ampliada'}
        hideTextLabels={!previewTarget?.revealed}
        onClose={() => setPreviewTarget(null)}
      />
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
});
