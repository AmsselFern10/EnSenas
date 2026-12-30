import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  ArrowCounterClockwise,
  ArrowRight,
  CaretDown,
  CaretUp,
  Check,
  CheckCircle,
  Info,
  XCircle,
} from 'phosphor-react-native';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { triggerSuccessHaptic } from '@/utils/haptics';
import { MOTION_DURATION, MOTION_EASING, MOTION_SCALE } from '@/ui/tokens/motion';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
  LINE_HEIGHTS,
} from '@/ui/tokens/typography';
import { useCulturalQuiz } from '../hooks/useCulturalQuiz';
import type { CulturalQuizQuestion } from '../types';
import {
  CULTURAL_QUIZ_ROUND_SIZE,
  CULTURAL_QUIZ_TYPE_LABELS,
  type QuizAttemptOption,
} from '../utils/culturalQuiz';

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

type OptionMode = 'list' | 'boolean' | 'chip';

export interface CulturalQuizRunnerProps {
  sectionSlug: string;
  sectionTitle?: string;
  quizBank: readonly CulturalQuizQuestion[];
  loading?: boolean;
  onProgressChange?: (inProgress: boolean) => void;
  onExitRequest: () => void;
  onSaveResult?: (
    slug: string,
    score: number,
    total: number,
  ) => Promise<void> | void;
  onReadRelated?: () => void;
}

interface QuizOptionButtonProps {
  option: QuizAttemptOption;
  optionIndex: number;
  mode: OptionMode;
  isSelected: boolean;
  isAnswered: boolean;
  resetNonce: number;
  onPressOption: (optionId: string) => void;
}

function splitFillPrompt(prompt: string): {
  before: string;
  after: string;
  hasBlank: boolean;
} {
  const match = prompt.match(/_{2,}|\[\s*blank\s*\]/i);
  if (!match || match.index === undefined) {
    return { before: prompt, after: '', hasBlank: false };
  }
  return {
    before: prompt.slice(0, match.index).trimEnd(),
    after: prompt.slice(match.index + match[0].length).trimStart(),
    hasBlank: true,
  };
}

const QuizOptionButton = memo(function QuizOptionButton({
  option,
  optionIndex,
  mode,
  isSelected,
  isAnswered,
  resetNonce,
  onPressOption,
}: QuizOptionButtonProps) {
  const {
    colors,
    borderWidth,
    reducedMotion,
    scaleFont,
    triggerSelectionHaptic,
  } = useAppTheme();
  const [focused, setFocused] = useState(false);
  const pressScale = useSharedValue<number>(1);
  const optionBodyFontSize = scaleFont(BASE_FONT_SIZES.body, 'body');
  const optionBodyLineHeight = getLineHeightForFontSize(optionBodyFontSize, 1.45);
  const optionBooleanFontSize = scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle');
  const optionBooleanLineHeight = getLineHeightForFontSize(
    optionBooleanFontSize,
    1.4,
  );
  const optionStatusFontSize = scaleFont(BASE_FONT_SIZES.label, 'label');
  const optionStatusLineHeight = getLineHeightForFontSize(
    optionStatusFontSize,
    1.35,
  );

  useEffect(() => {
    pressScale.value = withTiming(1, {
      duration: reducedMotion ? 0 : MOTION_DURATION.press,
      easing: MOTION_EASING.pressOut,
    });
  }, [pressScale, reducedMotion, resetNonce]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  let bg = colors.surface;
  let border = colors.border;
  let statusText: string | null = null;
  let statusColor: string = colors.textSecondary;

  if (isAnswered) {
    if (option.isCorrect) {
      bg = colors.successSoft;
      border = colors.success;
      statusText = isSelected ? '¡Respuesta correcta!' : 'Respuesta correcta';
      statusColor = colors.success;
    } else if (isSelected) {
      bg = colors.warningSoft;
      border = colors.warning;
      statusText = 'Tu elección';
      statusColor = colors.warningText;
    }
  }
  if (focused) {
    border = colors.primary;
  }

  const highlighted = isAnswered && (option.isCorrect || isSelected);
  const resolvedBorderWidth = focused || highlighted
    ? Math.max(borderWidth, 2)
    : borderWidth;
  const muted = isAnswered && !option.isCorrect && !isSelected;
  const showIcon = isAnswered && (option.isCorrect || isSelected);

  const wrapperStyle =
    mode === 'chip' ? styles.chipWrap : styles.optionWrap;
  const buttonStyle =
    mode === 'chip'
      ? styles.chipButton
      : mode === 'boolean'
        ? styles.booleanButton
        : styles.optionButton;

  return (
    <Animated.View
      style={[wrapperStyle, muted && styles.optionMuted, animatedStyle]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Opción ${optionIndex + 1}: ${option.text}${
          statusText ? `, ${statusText}` : ''
        }`}
        accessibilityHint={
          isAnswered
            ? undefined
            : mode === 'chip'
              ? 'Toca para completar la frase con esta palabra'
              : 'Toca para elegir esta respuesta'
        }
        accessibilityState={{ disabled: isAnswered, selected: isSelected }}
        disabled={isAnswered}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPressIn={() => {
          if (isAnswered || reducedMotion) return;
          pressScale.value = withTiming(MOTION_SCALE.pressed, {
            duration: MOTION_DURATION.press,
            easing: MOTION_EASING.easeOut,
          });
        }}
        onPressOut={() => {
          if (reducedMotion) {
            pressScale.value = 1;
            return;
          }
          pressScale.value = withTiming(1, {
            duration: MOTION_DURATION.press,
            easing: MOTION_EASING.pressOut,
          });
        }}
        onPress={() => {
          if (isAnswered) return;
          triggerSelectionHaptic();
          onPressOption(option.id);
        }}
        style={({ pressed }) => [
          buttonStyle,
          {
            backgroundColor: bg,
            borderColor: border,
            borderWidth: resolvedBorderWidth,
            opacity: pressed && reducedMotion && !isAnswered ? 0.78 : 1,
          },
        ]}
      >
        {mode === 'chip' ? (
          <>
            <Text
              style={[
                styles.optionText,
                {
                  color: colors.textPrimary,
                  fontSize: optionBodyFontSize,
                  lineHeight: optionBodyLineHeight,
                },
              ]}
            >
              {option.text}
            </Text>
            {showIcon ? (
              option.isCorrect ? (
                <Check size={18} color={colors.success} weight="bold" />
              ) : (
                <XCircle size={18} color={colors.warningText} weight="fill" />
              )
            ) : null}
          </>
        ) : (
          <>
            {mode === 'list' ? (
              <View
                style={[
                  styles.letterBadge,
                  {
                    backgroundColor:
                      isAnswered && option.isCorrect
                        ? colors.success
                        : isAnswered && isSelected
                          ? colors.warning
                          : colors.chipNeutral,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.letterBadgeText,
                    {
                      color:
                        isAnswered && (option.isCorrect || isSelected)
                          ? colors.onPrimary
                          : colors.textPrimary,
                      fontSize: optionStatusFontSize,
                      lineHeight: optionStatusLineHeight,
                    },
                  ]}
                >
                  {OPTION_LETTERS[optionIndex] ?? String(optionIndex + 1)}
                </Text>
              </View>
            ) : null}

            <View style={styles.optionTextCol}>
              <Text
                style={[
                  mode === 'boolean' ? styles.optionBooleanText : styles.optionText,
                  {
                    color: colors.textPrimary,
                    fontSize:
                      mode === 'boolean'
                        ? optionBooleanFontSize
                        : optionBodyFontSize,
                    lineHeight:
                      mode === 'boolean'
                        ? optionBooleanLineHeight
                        : optionBodyLineHeight,
                  },
                ]}
              >
                {option.text}
              </Text>
              {statusText ? (
                <Text
                  style={[
                    styles.optionStatus,
                    {
                      color: statusColor,
                      fontSize: optionStatusFontSize,
                      lineHeight: optionStatusLineHeight,
                    },
                  ]}
                >
                  {statusText}
                </Text>
              ) : null}
            </View>

            {showIcon ? (
              option.isCorrect ? (
                <Check size={20} color={colors.success} weight="bold" />
              ) : (
                <XCircle size={20} color={colors.warningText} weight="fill" />
              )
            ) : null}
          </>
        )}
      </Pressable>
    </Animated.View>
  );
});

/**
 * Motor visual del Quiz corto en pantalla dedicada:
 * combina selección de respuesta, verdadero/falso y completar frase.
 */
export const CulturalQuizRunner = memo(function CulturalQuizRunner({
  sectionSlug,
  quizBank,
  loading = false,
  onProgressChange,
  onExitRequest,
  onSaveResult,
  onReadRelated,
}: CulturalQuizRunnerProps) {
  const { colors, borderWidth, hapticsEnabled, scaleFont, triggerSoundCue } =
    useAppTheme();
  const quiz = useCulturalQuiz({
    sectionSlug,
    quizBank,
    loading,
    onSaveResult,
    onProgressChange,
  });
  const {
    phase,
    attempt,
    currentIndex,
    selectedOptionId,
    isAnswered,
    wrongAnswers,
    lastResult,
    currentQuestion,
    evaluation,
    quizNotice,
    resetNonce,
    startNewAttempt,
    selectOption,
    next,
  } = quiz;
  const [reviewOpen, setReviewOpen] = useState(false);

  useEffect(() => {
    if (phase !== 'completed') {
      setReviewOpen(false);
    }
  }, [phase]);

  const totalQuestions = attempt?.questions.length ?? 0;
  const isLastQuestion = currentIndex + 1 >= totalQuestions;
  const promptFontSize = scaleFont(BASE_FONT_SIZES.h1Hero, 'h1');
  const promptLineHeight = getLineHeightForFontSize(promptFontSize, 1.35);
  const bodyFontSize = scaleFont(BASE_FONT_SIZES.body, 'body');
  const bodyLineHeight = getLineHeightForFontSize(bodyFontSize, 1.52);
  const labelFontSize = scaleFont(BASE_FONT_SIZES.label, 'label');
  const labelLineHeight = getLineHeightForFontSize(labelFontSize, 1.35);
  const rowTitleFontSize = scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle');
  const rowTitleLineHeight = getLineHeightForFontSize(rowTitleFontSize, 1.45);

  const handleSelectOption = useCallback(
    (optionId: string) => {
      const selected = currentQuestion?.options.find((opt) => opt.id === optionId);
      selectOption(optionId);
      if (selected?.isCorrect) {
        triggerSuccessHaptic(hapticsEnabled);
        triggerSoundCue('success');
      }
    },
    [currentQuestion, hapticsEnabled, selectOption, triggerSoundCue],
  );

  const handleNext = useCallback(() => {
    next();
  }, [next]);

  const promptParts = useMemo(
    () => (currentQuestion ? splitFillPrompt(currentQuestion.prompt) : null),
    [currentQuestion],
  );

  const resultMessage = lastResult
    ? lastResult.score === lastResult.total
      ? '¡Excelente! Recordaste todos los puntos clave.'
      : lastResult.score >= Math.ceil(lastResult.total / 2)
        ? '¡Buen trabajo! Revisa con calma las ideas que quieras reforzar.'
        : 'Cada intento te ayuda a aprender. Repasa el apartado y vuelve a intentarlo cuando quieras.'
    : 'Cada intento te ayuda a aprender.';

  if (phase === 'preparing') {
    return (
      <View
        accessibilityLiveRegion="polite"
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth,
          },
        ]}
      >
        <Text
          style={[
            styles.preparingText,
            {
              color: colors.textSecondary,
              fontSize: bodyFontSize,
              lineHeight: bodyLineHeight,
            },
          ]}
        >
          Preparando tu quiz corto...
        </Text>
      </View>
    );
  }

  if (phase === 'error' || (!attempt && phase !== 'completed')) {
    return (
      <View style={styles.errorBlock}>
        <MultichannelFeedback
          tone="info"
          message={
            quizNotice ??
            'No pudimos preparar el quiz en este momento. Puedes volver al apartado o intentarlo de nuevo.'
          }
        />
        <PrimaryButton
          label="Intentar de nuevo"
          onPress={startNewAttempt}
          style={styles.primaryAction}
          icon={
            <ArrowCounterClockwise
              size={18}
              color={colors.onPrimary}
              weight="bold"
            />
          }
        />
        <SecondaryButton
          label="Volver al apartado"
          onPress={onExitRequest}
          style={styles.secondaryAction}
        />
      </View>
    );
  }

  if (phase === 'completed' && lastResult) {
    const nextRoundCount = Math.min(CULTURAL_QUIZ_ROUND_SIZE, quizBank.length);
    const retryLabel =
      nextRoundCount >= 2
        ? `Nuevo intento (${nextRoundCount} preguntas)`
        : 'Nuevo intento';

    return (
      <View style={styles.container}>
        <View
          accessibilityLiveRegion="polite"
          style={[
            styles.resultCard,
            {
              backgroundColor: colors.successSoft,
              borderColor: colors.success,
              borderWidth,
            },
          ]}
        >
          <CheckCircle size={26} color={colors.success} weight="fill" />
          <View style={styles.resultTextCol}>
            <Text
              style={[
                styles.resultTitle,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                  lineHeight: getLineHeightForFontSize(
                    scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                    1.35,
                  ),
                },
              ]}
            >
              {`${lastResult.score} de ${lastResult.total} respuestas correctas`}
            </Text>
            <Text
              style={[
                styles.resultMessage,
                {
                  color: colors.textSecondary,
                  fontSize: bodyFontSize,
                  lineHeight: bodyLineHeight,
                },
              ]}
            >
              {resultMessage}
            </Text>
          </View>
        </View>

        {wrongAnswers.length > 0 ? (
          <View
            style={[
              styles.reviewCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Repasar ${wrongAnswers.length} ${wrongAnswers.length === 1 ? 'pregunta para reforzar' : 'preguntas para reforzar'}`}
              accessibilityState={{ expanded: reviewOpen }}
              onPress={() => setReviewOpen((prev) => !prev)}
              style={styles.reviewHeader}
            >
              <Text
                style={[
                  styles.reviewTitle,
                  {
                    color: colors.textPrimary,
                    fontSize: rowTitleFontSize,
                    lineHeight: rowTitleLineHeight,
                  },
                ]}
              >
                {`Repasar ${wrongAnswers.length} ${wrongAnswers.length === 1 ? 'pregunta' : 'preguntas'}`}
              </Text>
              {reviewOpen ? (
                <CaretUp size={18} color={colors.textSecondary} weight="bold" />
              ) : (
                <CaretDown size={18} color={colors.textSecondary} weight="bold" />
              )}
            </Pressable>

            {reviewOpen ? (
              <View style={styles.reviewList}>
                {wrongAnswers.map((item, idx) => (
                  <View
                    key={`${item.question.id}-review-${idx}`}
                    style={[
                      styles.reviewItem,
                      idx > 0
                        ? { borderTopColor: colors.border, borderTopWidth: 1 }
                        : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.reviewPrompt,
                        {
                          color: colors.textPrimary,
                          fontSize: bodyFontSize,
                          lineHeight: bodyLineHeight,
                        },
                      ]}
                    >
                      {item.question.prompt}
                    </Text>
                    <Text
                      style={[
                        styles.reviewAnswer,
                        {
                          color: colors.success,
                          fontSize: labelFontSize,
                          lineHeight: labelLineHeight,
                        },
                      ]}
                    >
                      {`Respuesta correcta: ${item.correctText}`}
                    </Text>
                    <Text
                      style={[
                        styles.reviewExplanation,
                        {
                          color: colors.textSecondary,
                          fontSize: labelFontSize,
                          lineHeight: labelLineHeight,
                        },
                      ]}
                    >
                      {item.explanation}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {quizNotice ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[
              styles.noticeText,
              {
                color: colors.textSecondary,
                fontSize: labelFontSize,
                lineHeight: labelLineHeight,
              },
            ]}
          >
            {quizNotice}
          </Text>
        ) : null}

        <PrimaryButton
          label={retryLabel}
          accessibilityLabel={retryLabel}
          onPress={startNewAttempt}
          style={styles.primaryAction}
          icon={
            <ArrowCounterClockwise
              size={18}
              color={colors.onPrimary}
              weight="bold"
            />
          }
        />
        <SecondaryButton
          label="Volver al artículo"
          accessibilityLabel="Volver al artículo"
          onPress={onReadRelated ?? onExitRequest}
          style={styles.secondaryAction}
        />
      </View>
    );
  }

  if (!attempt || !currentQuestion || !promptParts) {
    return null;
  }

  const optionMode: OptionMode =
    currentQuestion.type === 'true_false'
      ? 'boolean'
      : currentQuestion.type === 'fill_blank'
        ? 'chip'
        : 'list';

  const blankText =
    isAnswered && evaluation?.selectedOption
      ? evaluation.selectedOption.text
      : '______';
  const blankCorrect =
    isAnswered && evaluation?.isCorrect === true;
  const blankBg = !isAnswered
    ? colors.chipNeutral
    : blankCorrect
      ? colors.successSoft
      : colors.warningSoft;
  const blankColor = !isAnswered
    ? colors.secondary
    : blankCorrect
      ? colors.success
      : colors.warningText;

  const progressPct =
    totalQuestions > 0
      ? Math.min(100, Math.round(((currentIndex + (isAnswered ? 1 : 0)) / totalQuestions) * 100))
      : 0;

  return (
    <View style={styles.container}>
      <View style={styles.progressBlock}>
        <View style={styles.progressRow}>
          <Text
            style={[
              styles.typeLabel,
              {
                color: colors.secondary,
                fontSize: labelFontSize,
                lineHeight: labelLineHeight,
              },
            ]}
          >
            {CULTURAL_QUIZ_TYPE_LABELS[currentQuestion.type]}
          </Text>
          <Text
            style={[
              styles.progressText,
              {
                color: colors.textSecondary,
                fontSize: labelFontSize,
                lineHeight: labelLineHeight,
              },
            ]}
          >
            {`Pregunta ${currentIndex + 1} de ${totalQuestions}`}
          </Text>
        </View>

        <View
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: totalQuestions, now: currentIndex + (isAnswered ? 1 : 0) }}
          style={[styles.progressTrack, { backgroundColor: colors.chipNeutral }]}
        >
          <View
            style={[
              styles.progressFill,
              {
                width: `${progressPct}%`,
                backgroundColor: colors.primary,
              },
            ]}
          />
        </View>
      </View>

      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth,
          },
        ]}
      >
        {currentQuestion.type === 'fill_blank' ? (
          <Text
            style={[
              styles.prompt,
              {
                color: colors.textPrimary,
                fontSize: promptFontSize,
                lineHeight: promptLineHeight,
              },
            ]}
          >
            {promptParts.before}
            {promptParts.before ? ' ' : ''}
            <Text
              accessibilityLabel={
                isAnswered
                  ? `Palabra elegida: ${blankText}`
                  : 'Palabra faltante'
              }
              style={[
                styles.blankInline,
                {
                  backgroundColor: blankBg,
                  color: blankColor,
                },
              ]}
            >
              {` ${blankText} `}
            </Text>
            {promptParts.after ? ` ${promptParts.after}` : ''}
          </Text>
        ) : (
          <Text
            style={[
              styles.prompt,
              {
                color: colors.textPrimary,
                fontSize: promptFontSize,
                lineHeight: promptLineHeight,
              },
            ]}
          >
            {currentQuestion.prompt}
          </Text>
        )}

        <View
          style={
            optionMode === 'chip' ? styles.chipsContainer : styles.optionsList
          }
        >
          {currentQuestion.options.map((option, index) => (
            <QuizOptionButton
              key={`${attempt.signature}-${currentQuestion.id}-${option.id}`}
              option={option}
              optionIndex={index}
              mode={optionMode}
              isSelected={selectedOptionId === option.id}
              isAnswered={isAnswered}
              resetNonce={resetNonce}
              onPressOption={handleSelectOption}
            />
          ))}
        </View>

        {isAnswered && evaluation ? (
          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.feedbackCard,
              {
                backgroundColor: evaluation.isCorrect
                  ? colors.successSoft
                  : colors.warningSoft,
                borderColor: evaluation.isCorrect
                  ? colors.success
                  : colors.warning,
                borderWidth,
              },
            ]}
          >
            {evaluation.isCorrect ? (
              <CheckCircle size={20} color={colors.success} weight="fill" />
            ) : (
              <Info size={20} color={colors.warningText} weight="fill" />
            )}
            <View style={styles.feedbackTextCol}>
              <Text
                style={[
                  styles.feedbackTitle,
                  {
                    color: evaluation.isCorrect
                      ? colors.success
                      : colors.warningText,
                    fontSize: rowTitleFontSize,
                    lineHeight: rowTitleLineHeight,
                  },
                ]}
              >
                {evaluation.isCorrect
                  ? '¡Respuesta correcta!'
                  : 'Revisemos este punto'}
              </Text>
              {!evaluation.isCorrect && evaluation.correctOption ? (
                <Text
                  style={[
                    styles.feedbackDetail,
                    {
                      color: colors.textPrimary,
                      fontSize: bodyFontSize,
                      lineHeight: bodyLineHeight,
                    },
                  ]}
                >
                  {`${
                    currentQuestion.type === 'fill_blank'
                      ? 'La palabra correcta es'
                      : 'La respuesta correcta es'
                  } «${evaluation.correctOption.text}».`}
                </Text>
              ) : null}
              <Text
                style={[
                  styles.feedbackDetail,
                  {
                    color: colors.textPrimary,
                    fontSize: bodyFontSize,
                    lineHeight: bodyLineHeight,
                  },
                ]}
              >
                {evaluation.explanation}
              </Text>
            </View>
          </View>
        ) : null}

        {isAnswered ? (
          <PrimaryButton
            label={isLastQuestion ? 'Ver resultado' : 'Siguiente pregunta'}
            onPress={handleNext}
            style={styles.primaryAction}
            icon={<ArrowRight size={18} color={colors.onPrimary} weight="bold" />}
          />
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: SPACING.md,
  },
  progressBlock: {
    gap: SPACING.xs + 2,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  typeLabel: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  progressTrack: {
    height: 6,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  progressFill: {
    height: 6,
    borderRadius: RADII.pill,
  },
  progressText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontVariant: ['tabular-nums'],
  },
  card: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  preparingText: {
    fontFamily: FONT_FAMILY.medium,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.body,
  },
  prompt: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  blankInline: {
    fontFamily: FONT_FAMILY.bold,
    textDecorationLine: 'underline',
  },
  optionsList: {
    gap: SPACING.sm,
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  optionWrap: {
    width: '100%',
  },
  optionMuted: {
    opacity: 0.72,
  },
  chipWrap: {
    maxWidth: '100%',
  },
  chipButton: {
    minHeight: 52,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
  },
  optionButton: {
    minHeight: TOUCH_TARGET.topBarHeight,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  booleanButton: {
    minHeight: 62,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  optionTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  letterBadge: {
    width: 28,
    height: 28,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  letterBadgeText: {
    fontFamily: FONT_FAMILY.bold,
  },
  optionText: {
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.body,
  },
  optionBooleanText: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  optionStatus: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  feedbackCard: {
    borderRadius: RADII.card,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  feedbackTextCol: {
    flex: 1,
    gap: 2,
  },
  feedbackTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  feedbackDetail: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  primaryAction: {
    minHeight: TOUCH_TARGET.primaryButtonHeight,
  },
  secondaryAction: {
    minHeight: TOUCH_TARGET.primaryButtonHeight,
  },
  errorBlock: {
    gap: SPACING.md,
  },
  resultCard: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  resultTextCol: {
    flex: 1,
    gap: 2,
  },
  resultTitle: {
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
    lineHeight: LINE_HEIGHTS.hero,
  },
  resultMessage: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  noticeText: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  reviewCard: {
    borderRadius: RADII.card,
    overflow: 'hidden',
  },
  reviewHeader: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  reviewTitle: {
    flex: 1,
    fontFamily: FONT_FAMILY.semiBold,
  },
  reviewList: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  reviewItem: {
    paddingVertical: SPACING.sm + 2,
    gap: 4,
  },
  reviewPrompt: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  reviewAnswer: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  reviewExplanation: {
    fontFamily: FONT_FAMILY.regular,
  },
});
