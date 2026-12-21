import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ArrowRight } from 'phosphor-react-native';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';

export interface CulturalQuizStickyFooterProps {
  storedProgress?: { score: number; total: number } | null;
  onStartQuiz: () => void;
}

/**
 * Barra inferior fija del lector de Cultura con el acceso siempre visible al
 * quiz corto y el último resultado local si ya se completó.
 */
export const CulturalQuizStickyFooter = memo(function CulturalQuizStickyFooter({
  storedProgress = null,
  onStartQuiz,
}: CulturalQuizStickyFooterProps) {
  const { colors, scaleFont } = useAppTheme();
  const hasProgress =
    storedProgress !== null &&
    Number.isFinite(storedProgress.score) &&
    Number.isFinite(storedProgress.total) &&
    storedProgress.total > 0;

  const summaryText =
    hasProgress && storedProgress
      ? `Quiz completado · ${storedProgress.score} de ${storedProgress.total}`
      : 'Quiz corto · 3–5 preguntas';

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
        label="Comenzar quiz"
        onPress={onStartQuiz}
        style={styles.actionButton}
        icon={<ArrowRight size={18} color={colors.onPrimary} weight="bold" />}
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
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    flexShrink: 0,
  },
});
