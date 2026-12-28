import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ArrowCounterClockwise, ArrowRight } from 'phosphor-react-native';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { CULTURAL_QUIZ_ROUND_SIZE } from '../utils/culturalQuiz';

export interface CulturalQuizStickyFooterProps {
  storedProgress?: { score: number; total: number } | null;
  questionCount?: number;
  onStartQuiz: () => void;
}

/**
 * Barra inferior fija del lector de Cultura:
 * - Sin intento previo: `Quiz · 5 preguntas` + `Comenzar quiz`.
 * - Con intento previo: `Último intento · X de Y` (respeta `total` histórico,
 *   incluido `total === 3`) + `Repetir quiz`.
 */
export const CulturalQuizStickyFooter = memo(function CulturalQuizStickyFooter({
  storedProgress = null,
  questionCount = CULTURAL_QUIZ_ROUND_SIZE,
  onStartQuiz,
}: CulturalQuizStickyFooterProps) {
  const { colors, scaleFont } = useAppTheme();
  const hasProgress =
    storedProgress !== null &&
    Number.isFinite(storedProgress.score) &&
    Number.isFinite(storedProgress.total) &&
    storedProgress.total > 0;
  const resolvedCount =
    Number.isFinite(questionCount) && questionCount > 0
      ? Math.round(questionCount)
      : CULTURAL_QUIZ_ROUND_SIZE;

  const summaryText =
    hasProgress && storedProgress
      ? `Último intento · ${storedProgress.score} de ${storedProgress.total}`
      : `Quiz · ${resolvedCount} ${resolvedCount === 1 ? 'pregunta' : 'preguntas'}`;

  const buttonLabel = hasProgress ? 'Repetir quiz' : 'Comenzar quiz';

  return (
    <View style={styles.container}>
      <Text
        accessibilityLiveRegion="polite"
        numberOfLines={2}
        style={[
          styles.summaryText,
          {
            color: hasProgress ? colors.success : colors.textSecondary,
            fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
          },
        ]}
      >
        {summaryText}
      </Text>

      <PrimaryButton
        label={buttonLabel}
        accessibilityLabel={buttonLabel}
        onPress={onStartQuiz}
        style={styles.actionButton}
        icon={
          hasProgress ? (
            <ArrowCounterClockwise
              size={18}
              color={colors.onPrimary}
              weight="bold"
            />
          ) : (
            <ArrowRight size={18} color={colors.onPrimary} weight="bold" />
          )
        }
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  summaryText: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONT_FAMILY.semiBold,
    lineHeight: LINE_HEIGHTS.compact,
    fontVariant: ['tabular-nums'],
  },
  actionButton: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md,
    flexShrink: 0,
  },
});
