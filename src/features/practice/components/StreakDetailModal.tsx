import React, { memo, useCallback, useEffect, useMemo } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { ArrowRight, Sparkle, X } from 'phosphor-react-native';
import { IconButton } from '@/ui/components/IconButton';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { MOTION_DURATION, MOTION_EASING, MOTION_SCALE } from '@/ui/tokens/motion';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  resolveStreakStatus,
  type StreakStatusKey,
} from '../utils/streakStatus';

const STREAK_IMAGES: Record<StreakStatusKey, ImageSourcePropType> = {
  activa_hoy: require('../../../../assets/media/Racha_Activa.webp'),
  en_marcha: require('../../../../assets/media/Racha_Normal.webp'),
  apagada: require('../../../../assets/media/Racha_Apagada.webp'),
};

const REDUCED_FADE_DURATION_MS = Math.min(MOTION_DURATION.reducedFade, 180);

export interface StreakDetailModalProps {
  visible: boolean;
  rachaActual: number;
  rachaMaxima: number;
  ultimaFechaLocal: string | null;
  practiceDates?: readonly string[];
  referenceNow?: Date | string | number;
  onClose: () => void;
  onGoToPractice: () => void;
}

/**
 * Modal transparente de detalle de racha (Inicio 1.0 y Hub de Práctica 2.0):
 * - Fondo semitransparente con cierre por botón, backdrop o Atrás/Escape.
 * - Imagen asociada al estado real de la racha en America/Managua.
 * - Lenguaje formativo no punitivo, sin XP ni vidas, con acción para practicar.
 */
export const StreakDetailModal = memo(function StreakDetailModal({
  visible,
  rachaActual,
  rachaMaxima,
  ultimaFechaLocal,
  practiceDates,
  referenceNow,
  onClose,
  onGoToPractice,
}: StreakDetailModalProps) {
  const { colors, borderWidth, reducedMotion, textScale, scaleFont } =
    useAppTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();

  const status = useMemo(
    () =>
      resolveStreakStatus({
        rachaActual,
        rachaMaxima,
        ultimaFechaLocal,
        practiceDates,
        referenceNow,
      }),
    [
      practiceDates,
      rachaActual,
      rachaMaxima,
      referenceNow,
      ultimaFechaLocal,
    ],
  );

  const overlayOpacity = useSharedValue<number>(0);
  const cardScale = useSharedValue<number>(MOTION_SCALE.enterStart);

  useEffect(() => {
    if (!visible) {
      overlayOpacity.value = 0;
      cardScale.value = MOTION_SCALE.enterStart;
      return;
    }

    if (reducedMotion) {
      cardScale.value = 1;
      overlayOpacity.value = 0;
      overlayOpacity.value = withTiming(1, {
        duration: REDUCED_FADE_DURATION_MS,
        easing: MOTION_EASING.easeOut,
      });
      return;
    }

    overlayOpacity.value = 0;
    cardScale.value = MOTION_SCALE.enterStart;
    overlayOpacity.value = withTiming(1, {
      duration: MOTION_DURATION.sheetEnter,
      easing: MOTION_EASING.easeOut,
    });
    cardScale.value = withTiming(1, {
      duration: MOTION_DURATION.sheetEnter,
      easing: MOTION_EASING.easeOut,
    });
  }, [cardScale, overlayOpacity, reducedMotion, visible]);

  const overlayAnimatedStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const cardAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: cardScale.value }],
  }));

  const handlePractice = useCallback(() => {
    onGoToPractice();
  }, [onGoToPractice]);

  const imageSize = Math.min(200, Math.max(132, Math.round(windowWidth * 0.48)));
  const stackMetrics = windowWidth < 340 || textScale === 'EXTRA_GRANDE';
  const showBestStreak = status.maxima > 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Animated.View
        style={[
          styles.overlay,
          { backgroundColor: colors.modalBackdrop },
          overlayAnimatedStyle,
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar detalle de racha"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />

        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth,
              paddingBottom: Math.max(insets.bottom, SPACING.lg),
            },
            cardAnimatedStyle,
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />

          <View style={styles.header}>
            <Text
              accessibilityRole="header"
              style={[
                styles.headerTitle,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                },
              ]}
            >
              Tu racha
            </Text>
            <IconButton
              accessibilityLabel="Cerrar detalle de racha"
              onPress={onClose}
            >
              <X size={20} color={colors.textSecondary} weight="bold" />
            </IconButton>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.content}
          >
            <View
              style={[
                styles.imageWrap,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  borderWidth,
                },
              ]}
            >
              <Image
                source={STREAK_IMAGES[status.status]}
                style={{ width: imageSize, height: imageSize }}
                resizeMode="contain"
                accessible
                accessibilityLabel={status.imageAlt}
              />
            </View>

            <View
              style={[
                styles.metricsRow,
                stackMetrics && styles.metricsColumn,
              ]}
            >
              <View
                accessible
                accessibilityLabel={`Días de racha: ${status.actual}`}
                style={styles.metricCell}
              >
                <Text
                  style={[
                    styles.metricLabel,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                    },
                  ]}
                >
                  {status.actual === 1 ? 'Día de racha' : 'Días de racha'}
                </Text>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={[
                    styles.metricValue,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.splashWordmark, 'h1'),
                    },
                  ]}
                >
                  {String(status.actual)}
                </Text>
              </View>

              {showBestStreak ? (
                <>
                  <View
                    style={
                      stackMetrics
                        ? [
                            styles.metricDividerHorizontal,
                            { backgroundColor: colors.border },
                          ]
                        : [
                            styles.metricDividerVertical,
                            { backgroundColor: colors.border },
                          ]
                    }
                  />
                  <View
                    accessible
                    accessibilityLabel={`Mejor racha: ${status.maxima}`}
                    style={styles.metricCell}
                  >
                    <Text
                      style={[
                        styles.metricLabel,
                        {
                          color: colors.textSecondary,
                          fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                        },
                      ]}
                    >
                      Mejor racha
                    </Text>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                      style={[
                        styles.metricValue,
                        {
                          color: colors.primary,
                          fontSize: scaleFont(
                            BASE_FONT_SIZES.splashWordmark,
                            'h1',
                          ),
                        },
                      ]}
                    >
                      {String(status.maxima)}
                    </Text>
                  </View>
                </>
              ) : null}
            </View>

            <View style={styles.messageBlock}>
              <Text
                style={[
                  styles.title,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                  },
                ]}
              >
                {status.title}
              </Text>
              <Text
                style={[
                  styles.message,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                  },
                ]}
              >
                {status.message}
              </Text>
            </View>

            <View
              style={[
                styles.recommendationCard,
                {
                  backgroundColor: colors.secondarySoft,
                  borderColor: colors.secondaryBorder,
                  borderWidth,
                },
              ]}
            >
              <Sparkle size={18} color={colors.secondary} weight="fill" />
              <Text
                style={[
                  styles.recommendationText,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {status.recommendation}
              </Text>
            </View>

            <PrimaryButton
              label={status.actionLabel}
              onPress={handlePractice}
              style={styles.actionButton}
              icon={
                <ArrowRight
                  size={18}
                  color={colors.onPrimary}
                  weight="bold"
                />
              }
            />
          </ScrollView>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '92%',
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: RADII.pill,
    alignSelf: 'center',
    marginBottom: SPACING.xs,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  headerTitle: {
    flex: 1,
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  content: {
    gap: SPACING.md,
    paddingBottom: SPACING.xs,
  },
  imageWrap: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADII.cardLarge,
    padding: SPACING.sm,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: SPACING.sm,
  },
  metricsColumn: {
    flexDirection: 'column',
  },
  metricCell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.xs,
    paddingVertical: SPACING.xs,
  },
  metricLabel: {
    fontFamily: FONT_FAMILY.medium,
    textAlign: 'center',
  },
  metricValue: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.title,
    fontVariant: ['tabular-nums'],
  },
  metricDividerVertical: {
    width: 1,
    alignSelf: 'stretch',
    marginVertical: SPACING.xs,
  },
  metricDividerHorizontal: {
    height: 1,
    width: '100%',
    marginVertical: SPACING.sm,
  },
  messageBlock: {
    gap: SPACING.xs,
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  message: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  recommendationCard: {
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  recommendationText: {
    flex: 1,
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  actionButton: {
    minHeight: 52,
  },
});
