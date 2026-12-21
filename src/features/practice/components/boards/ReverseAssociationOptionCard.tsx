import React, { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Check, XCircle } from 'phosphor-react-native';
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
import type { ReverseAssociationOption } from '../../engines/reverseAssociationEngine';
import type { AttemptOutcome } from '../../engines/types';
import type { CardSizeTier } from '../../hooks/useBoardViewport';
import { SignMediaPresenter } from '../SignMediaPresenter';

export const MIN_CARD_HEIGHT = 56;
const VIRTUAL_COMPACT_MEDIA_SIZE = 116;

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

export const VisualOptionCard = memo(function VisualOptionCard({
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

const styles = StyleSheet.create({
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
});
