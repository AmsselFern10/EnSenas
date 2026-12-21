import React, { memo, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {
  Check,
  HandPalm,
  Info,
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
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { triggerLightImpactHaptic } from '@/utils/haptics';
import {
  formatPairSummary,
  type MatchCard,
  type MatchRoundType,
} from '../../engines/matchPairsEngine';
import type { CardSizeTier } from '../../hooks/useBoardViewport';
import { SignMediaPresenter } from '../SignMediaPresenter';
import {
  type CardVisualState,
  MIN_CARD_HEIGHT,
  VIRTUAL_COMPACT_MEDIA_SIZE,
} from './matchPairsBoardUtils';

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

export const MatchCardTile = memo(function MatchCardTile({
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

const styles = StyleSheet.create({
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
