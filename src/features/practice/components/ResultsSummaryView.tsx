import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { router, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import {
  ArrowCounterClockwise,
  Camera,
  CaretRight,
  CheckCircle,
  Info,
} from 'phosphor-react-native';
import { isCameraEnabledCategoryName } from '@/ai/contract';
import type { Categoria, Sena } from '@/data/supabase/types';
import { CurvedHeader } from '@/ui/components/CurvedHeader';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { usePressScale } from '@/ui/components/usePressScale';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { MOTION_DURATION, MOTION_EASING, MOTION_SCALE } from '@/ui/tokens/motion';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import type { RoundAttemptRecord } from '../engines/types';
import { getGlosaDisplayPair } from '../engines/utils';
import { buildCameraHref } from '../utils/preGameConfig';

export interface ResultsReviewSignItem {
  senaId: string;
  glosaUpper: string;
  secondaryName: string | null;
  categoryName: string | null;
  supportsCamera: boolean;
  cameraGlosa: string;
}

function buildResultsSignItems(
  attempts: readonly RoundAttemptRecord[],
  senas: readonly Sena[],
  categorias: readonly Categoria[],
  outcome: 'REVIEW' | 'CORRECT',
): ResultsReviewSignItem[] {
  const attemptsList = Array.isArray(attempts) ? attempts : [];
  const signsList = Array.isArray(senas) ? senas : [];
  const categoriesList = Array.isArray(categorias) ? categorias : [];

  const signById = new Map<string, Sena>();
  for (const sign of signsList) {
    if (sign && typeof sign.id === 'string') {
      signById.set(sign.id, sign);
    }
  }
  const categoryById = new Map<string, Categoria>();
  const categoryNameById = new Map<string, string>();
  for (const category of categoriesList) {
    if (category && typeof category.id === 'string' && typeof category.nombre === 'string') {
      categoryById.set(category.id, category);
      categoryNameById.set(category.id, category.nombre);
    }
  }

  const seen = new Set<string>();
  const items: ResultsReviewSignItem[] = [];

  for (const attempt of attemptsList) {
    if (!attempt || typeof attempt.senaId !== 'string') continue;
    const senaId = attempt.senaId.trim();
    if (!senaId || seen.has(senaId)) continue;

    const isReviewOutcome =
      attempt.resultado === 'FALLO' || attempt.resultado === 'TIMEOUT';
    const matchesOutcome =
      outcome === 'REVIEW' ? isReviewOutcome : attempt.resultado === 'ACIERTO';
    if (!matchesOutcome) continue;

    seen.add(senaId);
    const sign = signById.get(senaId);

    if (sign) {
      const labelPair = getGlosaDisplayPair(sign);
      const rawGlosa =
        typeof sign.glosa === 'string' && sign.glosa.trim().length > 0
          ? sign.glosa.trim()
          : '';
      const category = categoryById.get(sign.categoria_id);
      const cameraAllowed =
        sign.activo === true &&
        sign.soporta_camara === true &&
        Boolean(
          category &&
            category.activo === true &&
            isCameraEnabledCategoryName(category.nombre),
        );
      items.push({
        senaId,
        glosaUpper: labelPair.glosaUpper,
        secondaryName: labelPair.secondaryName,
        categoryName: categoryNameById.get(sign.categoria_id) ?? null,
        supportsCamera: cameraAllowed,
        cameraGlosa: (rawGlosa || labelPair.glosaUpper).toUpperCase(),
      });
    } else {
      const fallbackGlosa =
        typeof attempt.glosa === 'string' && attempt.glosa.trim().length > 0
          ? attempt.glosa.trim()
          : 'SEÑA';
      items.push({
        senaId,
        glosaUpper: fallbackGlosa.toUpperCase(),
        secondaryName: null,
        categoryName: null,
        supportsCamera: false,
        cameraGlosa: fallbackGlosa.toUpperCase(),
      });
    }
  }

  return items;
}

/**
 * Construye la lista única de señas para repasar a partir de los intentos
 * fallidos o con tiempo agotado, reutilizando los datos del catálogo local.
 */
export function buildResultsReviewItems(
  attempts: readonly RoundAttemptRecord[],
  senas: readonly Sena[],
  categorias: readonly Categoria[],
): ResultsReviewSignItem[] {
  return buildResultsSignItems(attempts, senas, categorias, 'REVIEW');
}

/**
 * Señas acertadas de la ronda, para reforzar cuando no hubo fallos.
 */
export function buildResultsCorrectItems(
  attempts: readonly RoundAttemptRecord[],
  senas: readonly Sena[],
  categorias: readonly Categoria[],
): ResultsReviewSignItem[] {
  return buildResultsSignItems(attempts, senas, categorias, 'CORRECT');
}

interface RevealSectionProps {
  children: React.ReactNode;
  delayStep: number;
  style?: StyleProp<ViewStyle>;
}

const RevealSection = memo(function RevealSection({
  children,
  delayStep,
  style,
}: RevealSectionProps) {
  const { reducedMotion } = useAppTheme();
  const opacity = useSharedValue<number>(0);
  const scale = useSharedValue<number>(MOTION_SCALE.enterStart);

  useEffect(() => {
    if (reducedMotion) {
      scale.value = 1;
      opacity.value = 0;
      opacity.value = withTiming(1, {
        duration: MOTION_DURATION.reducedFade,
        easing: MOTION_EASING.easeOut,
      });
      return;
    }

    const delay = Math.max(0, delayStep) * MOTION_DURATION.staggerStep;
    opacity.value = 0;
    scale.value = MOTION_SCALE.enterStart;
    opacity.value = withDelay(
      delay,
      withTiming(1, {
        duration: MOTION_DURATION.cardEnter,
        easing: MOTION_EASING.easeOut,
      }),
    );
    scale.value = withDelay(
      delay,
      withTiming(1, {
        duration: MOTION_DURATION.cardEnter,
        easing: MOTION_EASING.easeOut,
      }),
    );
  }, [delayStep, opacity, reducedMotion, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
});

interface ReviewSignRowProps {
  item: ResultsReviewSignItem;
  cameraCategoryId?: string | null;
}

const ReviewSignRow = memo(function ReviewSignRow({
  item,
  cameraCategoryId,
}: ReviewSignRowProps) {
  const {
    colors,
    borderWidth,
    reducedMotion,
    scaleFont,
    triggerSelectionHaptic,
  } = useAppTheme();
  const [mainFocused, setMainFocused] = useState(false);
  const [cameraFocused, setCameraFocused] = useState(false);
  const mainPress = usePressScale(false);
  const cameraPress = usePressScale(false);

  const displayName = item.secondaryName
    ? `${item.glosaUpper} (${item.secondaryName})`
    : item.glosaUpper;

  const handleOpenSign = useCallback(() => {
    triggerSelectionHaptic();
    router.push(`/dictionary/sign/${encodeURIComponent(item.senaId)}` as Href);
  }, [item.senaId, triggerSelectionHaptic]);

  const handleOpenCamera = useCallback(() => {
    if (!item.supportsCamera) return;
    triggerSelectionHaptic();
    router.push(
      buildCameraHref({
        mode: 'sign',
        categoryId: cameraCategoryId ?? undefined,
        senaId: item.senaId,
        glosa: item.cameraGlosa,
      }) as Href,
    );
  }, [
    cameraCategoryId,
    item.cameraGlosa,
    item.senaId,
    item.supportsCamera,
    triggerSelectionHaptic,
  ]);

  const rowFocused = mainFocused || cameraFocused;

  return (
    <View
      style={[
        styles.reviewRow,
        {
          backgroundColor: colors.surface,
          borderColor: rowFocused ? colors.primary : colors.border,
          borderWidth: rowFocused ? Math.max(borderWidth, 2) : borderWidth,
        },
      ]}
    >
      <Animated.View style={[styles.reviewMainWrap, mainPress.animatedStyle]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Abrir ficha de ${displayName} en el diccionario`}
          accessibilityHint="Muestra la ficha completa de esta seña"
          onFocus={() => setMainFocused(true)}
          onBlur={() => setMainFocused(false)}
          onPressIn={mainPress.onPressIn}
          onPressOut={mainPress.onPressOut}
          onPress={handleOpenSign}
          style={({ pressed }) => [
            styles.reviewMainButton,
            { opacity: pressed && reducedMotion ? 0.78 : 1 },
          ]}
        >
          <View style={styles.reviewTextCol}>
            <Text
              style={[
                styles.reviewGlosa,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                },
              ]}
            >
              {item.glosaUpper}
            </Text>
            {item.secondaryName ? (
              <Text
                style={[
                  styles.reviewSecondary,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {item.secondaryName}
              </Text>
            ) : null}
            {item.categoryName ? (
              <Text
                style={[
                  styles.reviewCategory,
                  {
                    color: colors.secondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                  },
                ]}
              >
                {`Categoría: ${item.categoryName}`}
              </Text>
            ) : null}
          </View>
          <CaretRight size={18} color={colors.textSecondary} weight="bold" />
        </Pressable>
      </Animated.View>

      {item.supportsCamera ? (
        <Animated.View style={[styles.cameraWrap, cameraPress.animatedStyle]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Practicar ${displayName} con la cámara`}
            accessibilityHint="Abre la práctica guiada con cámara para esta seña"
            onFocus={() => setCameraFocused(true)}
            onBlur={() => setCameraFocused(false)}
            onPressIn={cameraPress.onPressIn}
            onPressOut={cameraPress.onPressOut}
            onPress={handleOpenCamera}
            style={({ pressed }) => [
              styles.cameraButton,
              {
                backgroundColor: cameraFocused
                  ? colors.primarySoft
                  : colors.secondarySoft,
                borderColor: cameraFocused
                  ? colors.primary
                  : colors.secondaryBorder,
                borderWidth: cameraFocused
                  ? Math.max(borderWidth, 2)
                  : borderWidth,
                opacity: pressed && reducedMotion ? 0.78 : 1,
              },
            ]}
          >
            <Camera size={22} color={colors.secondary} weight="fill" />
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
});

export interface ResultsSummaryViewProps {
  gameTitle: string;
  difficultyLabel: string;
  correctCount: number;
  totalCount: number;
  attempts: readonly RoundAttemptRecord[];
  senas: readonly Sena[];
  categorias: readonly Categoria[];
  usedLocalFallback: boolean;
  onPlayAgain: () => void;
  onReturnToPractice: () => void;
}

/**
 * Pantalla 2.3 — Resumen de Resultados (sin BottomTabBar):
 * - Cabecera curva compacta (24 dp) con mensaje formativo sereno.
 * - Tarjeta única con Aciertos y Exactitud en `tabular-nums`.
 * - Lista «Señas para repasar hoy» con ficha del Diccionario y Cámara IA
 *   únicamente cuando `soporta_camara === true`.
 * - Entrada escalonada sobria a 60 FPS y respeto a movimiento reducido.
 */
export const ResultsSummaryView = memo(function ResultsSummaryView({
  gameTitle,
  difficultyLabel,
  correctCount,
  totalCount,
  attempts,
  senas,
  categorias,
  usedLocalFallback,
  onPlayAgain,
  onReturnToPractice,
}: ResultsSummaryViewProps) {
  const { colors, borderWidth, reducedMotion, textScale, scaleFont } =
    useAppTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  const safeTotal =
    typeof totalCount === 'number' && Number.isFinite(totalCount)
      ? Math.max(0, Math.floor(totalCount))
      : 0;
  const safeCorrect =
    safeTotal > 0 &&
    typeof correctCount === 'number' &&
    Number.isFinite(correctCount)
      ? Math.min(safeTotal, Math.max(0, Math.floor(correctCount)))
      : 0;
  const accuracy =
    safeTotal > 0 ? Math.round((safeCorrect / safeTotal) * 100) : 0;

  const reviewItems = useMemo(
    () => buildResultsReviewItems(attempts, senas, categorias),
    [attempts, categorias, senas],
  );
  const correctItems = useMemo(
    () => buildResultsCorrectItems(attempts, senas, categorias),
    [attempts, categorias, senas],
  );
  const cameraCategoryIdBySena = useMemo(() => {
    const map = new Map<string, string>();
    for (const sign of senas) {
      if (sign && typeof sign.id === 'string' && typeof sign.categoria_id === 'string') {
        map.set(sign.id, sign.categoria_id);
      }
    }
    return map;
  }, [senas]);

  const stackMetrics = windowWidth < 340 || textScale === 'EXTRA_GRANDE';
  const isWideLayout =
    windowWidth >= 600 || (windowWidth > windowHeight && windowWidth >= 480);
  const hasFallbackNotice = Boolean(usedLocalFallback);
  const showReinforcement = correctItems.length > 0;
  const reviewDelayStep = hasFallbackNotice ? 2 : 1;
  const actionsDelayStep =
    reviewDelayStep +
    Math.min(4, reviewItems.length) +
    (showReinforcement ? Math.min(4, correctItems.length) + 1 : 0) +
    1;

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
      edges={['bottom', 'left', 'right']}
    >
      <StatusBar style="light" />
      <CurvedHeader radius="inner">
        <Text
          accessibilityRole="header"
          style={[
            styles.headerTitle,
            {
              color: colors.onHeader,
              fontSize: scaleFont(BASE_FONT_SIZES.h1Onboarding, 'h1'),
            },
          ]}
        >
          Ronda completada
        </Text>
        <Text
          style={[
            styles.headerMeta,
            {
              color: colors.headerSubtleText,
              fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
            },
          ]}
        >
          {`${gameTitle} · Nivel ${difficultyLabel}`}
        </Text>
        <Text
          style={[
            styles.headerMessage,
            {
              color: colors.onHeader,
              fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
            },
          ]}
        >
          Cada ronda te ayuda a reconocer mejor las señas. Revisa con calma lo
          que quieras reforzar.
        </Text>
      </CurvedHeader>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View
          accessibilityLiveRegion="polite"
          style={[styles.body, { maxWidth: isWideLayout ? 560 : 460 }]}
        >
          <RevealSection
            delayStep={0}
            style={[
              styles.metricsCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth,
              },
            ]}
          >
            <View
              style={[
                styles.metricsRow,
                stackMetrics && styles.metricsColumn,
              ]}
            >
              <View
                accessible
                accessibilityLabel={`Aciertos: ${safeCorrect} de ${safeTotal}`}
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
                  Aciertos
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
                  {`${safeCorrect} / ${safeTotal}`}
                </Text>
              </View>

              <View
                style={
                  stackMetrics
                    ? [styles.metricDividerHorizontal, { backgroundColor: colors.border }]
                    : [styles.metricDividerVertical, { backgroundColor: colors.border }]
                }
              />

              <View
                accessible
                accessibilityLabel={`Exactitud: ${accuracy} por ciento`}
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
                  Exactitud
                </Text>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={[
                    styles.metricValue,
                    {
                      color: colors.primary,
                      fontSize: scaleFont(BASE_FONT_SIZES.splashWordmark, 'h1'),
                    },
                  ]}
                >
                  {`${accuracy} %`}
                </Text>
              </View>
            </View>
          </RevealSection>

          {hasFallbackNotice ? (
            <RevealSection
              delayStep={1}
              style={[
                styles.noticeCard,
                {
                  backgroundColor: colors.secondarySoft,
                  borderColor: colors.secondaryBorder,
                  borderWidth,
                },
              ]}
            >
              <Info size={18} color={colors.secondary} weight="fill" />
              <Text
                style={[
                  styles.noticeText,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                Algunas preguntas se adaptaron con las señas disponibles para
                que pudieras completar la ronda.
              </Text>
            </RevealSection>
          ) : null}

          <RevealSection
            delayStep={reviewDelayStep}
            style={styles.reviewSection}
          >
            <Text
              accessibilityRole="header"
              style={[
                styles.sectionTitle,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                },
              ]}
            >
              Señas para repasar hoy
            </Text>

            {reviewItems.length === 0 ? (
              <View
                style={[
                  styles.positiveCard,
                  {
                    backgroundColor: colors.successSoft,
                    borderColor: colors.success,
                    borderWidth,
                  },
                ]}
              >
                <CheckCircle
                  size={26}
                  color={colors.success}
                  weight="fill"
                />
                <View style={styles.positiveTextCol}>
                  <Text
                    style={[
                      styles.positiveTitle,
                      {
                        color: colors.textPrimary,
                        fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                      },
                    ]}
                  >
                    ¡Muy bien!
                  </Text>
                  <Text
                    style={[
                      styles.positiveMessage,
                      {
                        color: colors.textSecondary,
                        fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                      },
                    ]}
                  >
                    Completaste la ronda sin señas pendientes para repasar.
                    Puedes seguir practicando o volver a Práctica.
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.reviewList}>
                {reviewItems.map((item, index) => (
                  <RevealSection
                    key={item.senaId}
                    delayStep={reviewDelayStep + Math.min(index + 1, 5)}
                  >
                    <ReviewSignRow
                      item={item}
                      cameraCategoryId={cameraCategoryIdBySena.get(item.senaId)}
                    />
                  </RevealSection>
                ))}
              </View>
            )}
          </RevealSection>

          {showReinforcement ? (
            <RevealSection
              delayStep={reviewDelayStep + 1}
              style={styles.reviewSection}
            >
              <Text
                accessibilityRole="header"
                style={[
                  styles.sectionTitle,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                  },
                ]}
              >
                Refuerza lo que acertaste
              </Text>
              <Text
                style={[
                  styles.reinforcementLead,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                  },
                ]}
              >
                Identificaste estas señas correctamente. Puedes revisitarlas en
                el Diccionario o practicarlas de nuevo.
              </Text>
              <View style={styles.reviewList}>
                {correctItems.map((item, index) => (
                  <RevealSection
                    key={`correct-${item.senaId}`}
                    delayStep={reviewDelayStep + 2 + Math.min(index + 1, 5)}
                  >
                    <ReviewSignRow
                      item={item}
                      cameraCategoryId={cameraCategoryIdBySena.get(item.senaId)}
                    />
                  </RevealSection>
                ))}
              </View>
            </RevealSection>
          ) : null}

          <RevealSection delayStep={actionsDelayStep} style={styles.actions}>
            <PrimaryButton
              label="Jugar otra vez"
              onPress={onPlayAgain}
              style={styles.actionButton}
              icon={
                <ArrowCounterClockwise
                  size={18}
                  color={colors.onPrimary}
                  weight="bold"
                />
              }
            />
            <SecondaryButton
              label="Volver a Práctica"
              onPress={onReturnToPractice}
              style={styles.actionButton}
            />
          </RevealSection>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
});

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  headerMeta: {
    fontFamily: FONT_FAMILY.medium,
  },
  headerMessage: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: SPACING.xxl,
  },
  body: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xl,
    gap: SPACING.md,
  },
  metricsCard: {
    borderRadius: RADII.cardLarge,
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.md,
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
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.xs,
    paddingVertical: SPACING.xs,
    minWidth: 0,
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
  noticeCard: {
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  noticeText: {
    flex: 1,
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  reviewSection: {
    gap: SPACING.sm,
  },
  sectionTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  reviewList: {
    gap: SPACING.sm,
  },
  reinforcementLead: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  reviewRow: {
    borderRadius: RADII.card,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: SPACING.xs,
  },
  reviewMainWrap: {
    flex: 1,
    minWidth: 0,
  },
  reviewMainButton: {
    minHeight: TOUCH_TARGET.topBarHeight,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderRadius: RADII.card,
  },
  reviewTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  reviewGlosa: {
    fontFamily: FONT_FAMILY.bold,
    letterSpacing: 0.6,
    lineHeight: LINE_HEIGHTS.body,
  },
  reviewSecondary: {
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.body,
  },
  reviewCategory: {
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.compact,
  },
  cameraWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraButton: {
    minWidth: TOUCH_TARGET.minSize,
    minHeight: TOUCH_TARGET.minSize,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADII.pill,
  },
  positiveCard: {
    borderRadius: RADII.card,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm + 2,
  },
  positiveTextCol: {
    flex: 1,
    gap: 2,
  },
  positiveTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  positiveMessage: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  actions: {
    gap: SPACING.md,
    marginTop: SPACING.xs,
  },
  actionButton: {
    minHeight: TOUCH_TARGET.primaryButtonHeight,
  },
});
