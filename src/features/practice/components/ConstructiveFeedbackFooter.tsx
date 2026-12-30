import React, { memo, useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, CheckCircle, Info, Timer } from 'phosphor-react-native';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { triggerSuccessHaptic } from '@/utils/haptics';
import type { AttemptOutcome } from '../engines/types';

interface ConstructiveFeedbackFooterProps {
  visible: boolean;
  outcome: AttemptOutcome;
  correctAnswerLabel: string;
  customDetail?: string;
  isLastRound: boolean;
  onContinue: () => void;
}

/**
 * Pie formativo multicanal (color + icono + texto) no punitivo para 2.2 Juego Activo:
 * - ACIERTO: confirmación breve verde accesible + háptica opcional.
 * - FALLO / TIMEOUT: muestra constructivamente la respuesta correcta sin penalizaciones.
 * - Único botón primario de 52 dp («Siguiente» o «Ver resumen»).
 */
export const ConstructiveFeedbackFooter = memo(function ConstructiveFeedbackFooter({
  visible,
  outcome,
  correctAnswerLabel,
  customDetail,
  isLastRound,
  onContinue,
}: ConstructiveFeedbackFooterProps) {
  const { colors, borderWidth, hapticsEnabled, scaleFont, triggerSoundCue } =
    useAppTheme();
  const insets = useSafeAreaInsets();
  const lastFeedbackTriggerRef = useRef<string | null>(null);

  useEffect(() => {
    if (!visible) {
      lastFeedbackTriggerRef.current = null;
      return;
    }
    const key = `${outcome}:${correctAnswerLabel}`;
    if (outcome === 'ACIERTO' && lastFeedbackTriggerRef.current !== key) {
      lastFeedbackTriggerRef.current = key;
      triggerSuccessHaptic(hapticsEnabled);
      triggerSoundCue('success');
    }
  }, [correctAnswerLabel, hapticsEnabled, outcome, triggerSoundCue, visible]);

  if (!visible) {
    return null;
  }

  const isCorrect = outcome === 'ACIERTO';
  const isTimeout = outcome === 'TIMEOUT';

  const cardBg = isCorrect
    ? colors.successSoft
    : isTimeout
      ? colors.warningSoft
      : colors.secondarySoft;
  const cardBorder = isCorrect
    ? colors.success
    : isTimeout
      ? colors.warning
      : colors.secondaryBorder;
  const accentColor = isCorrect
    ? colors.success
    : isTimeout
      ? colors.warningText
      : colors.secondary;

  const heading = isCorrect
    ? '¡Respuesta correcta!'
    : isTimeout
      ? 'Se acabó el tiempo'
      : 'Sigamos practicando';

  const detail = customDetail
    ? customDetail
    : isCorrect
      ? `Confirmaste correctamente «${correctAnswerLabel}».`
      : `Respuesta correcta: «${correctAnswerLabel}». La guardamos para tu repaso.`;

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        styles.footerContainer,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: borderWidth,
          paddingBottom: Math.max(insets.bottom, SPACING.lg),
        },
      ]}
    >
      <View style={styles.inner}>
        <View
          style={[
            styles.feedbackBox,
            {
              backgroundColor: cardBg,
              borderColor: cardBorder,
              borderWidth,
            },
          ]}
        >
          {isCorrect ? (
            <CheckCircle size={22} color={accentColor} weight="fill" style={styles.icon} />
          ) : isTimeout ? (
            <Timer size={22} color={accentColor} weight="fill" style={styles.icon} />
          ) : (
            <Info size={22} color={accentColor} weight="fill" style={styles.icon} />
          )}

          <View style={styles.textCol}>
            <Text
              style={[
                styles.heading,
                {
                  color: accentColor,
                  fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                },
              ]}
            >
              {heading}
            </Text>
            <Text
              style={[
                styles.detail,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                },
              ]}
            >
              {detail}
            </Text>
          </View>
        </View>

        <PrimaryButton
          label={isLastRound ? 'Ver resumen' : 'Siguiente'}
          onPress={onContinue}
          icon={<ArrowRight size={18} color={colors.onPrimary} weight="bold" />}
        />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  footerContainer: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  inner: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    gap: SPACING.md,
  },
  feedbackBox: {
    borderRadius: RADII.card,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm + 2,
  },
  icon: {
    marginTop: 2,
  },
  textCol: {
    flex: 1,
    gap: 2,
  },
  heading: {
    fontFamily: FONT_FAMILY.bold,
  },
  detail: {
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.body,
  },
});
