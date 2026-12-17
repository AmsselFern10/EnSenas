import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Sena } from '@/data/supabase/types';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import type { GameDifficulty, PracticeActivityMode } from '../constants/practiceModes';
import type { GuessSignQuestion } from '../engines/guessSignEngine';
import type { AttemptOutcome } from '../engines/types';
import { getMinigameDefinition } from '../utils/preGameConfig';
import { GuessSignBoard } from './boards/GuessSignBoard';
import { SignMediaPresenter } from './SignMediaPresenter';

export interface GameBoardSlotProps {
  mode: PracticeActivityMode;
  difficulty: GameDifficulty;
  currentSign: Sena | null;
  guessQuestion: GuessSignQuestion | null;
  isFeedbackPhase: boolean;
  outcome: AttemptOutcome | null;
  selectedOptionId: string | null;
  onSelectGuessOption: (signId: string) => void;
  onSimulateRoundComplete: () => void;
}

function getSubstepNumber(mode: PracticeActivityMode): string {
  switch (mode) {
    case 'ADIVINA_SENA':
      return '6.2.1';
    case 'ASOCIACION_INVERSA':
      return '6.2.2';
    case 'VERDADERO_FALSO':
      return '6.2.3';
    case 'EMPAREJA_SENA':
      return '6.2.4';
    case 'SELECCIONA_DIFERENTE':
      return '6.2.5';
    case 'DACTILOLOGIA_ORDEN':
      return '6.2.6';
  }
}

/**
 * Despachador modular de tableros activos de Juego 2.2 sobre los 6 modos canónicos.
 * Conecta `ADIVINA_SENA` al tablero real (6.2.1) y mantiene slots seguros para 6.2.2–6.2.6.
 */
export const GameBoardDispatcher = memo(function GameBoardDispatcher({
  mode,
  difficulty,
  currentSign,
  guessQuestion,
  isFeedbackPhase,
  outcome,
  selectedOptionId,
  onSelectGuessOption,
  onSimulateRoundComplete,
}: GameBoardSlotProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const definition = getMinigameDefinition(mode);

  switch (mode) {
    case 'ADIVINA_SENA':
      if (!guessQuestion) {
        return null;
      }
      return (
        <GuessSignBoard
          question={guessQuestion}
          isFeedbackPhase={isFeedbackPhase}
          outcome={outcome}
          selectedSignId={selectedOptionId}
          onSelectOption={onSelectGuessOption}
        />
      );

    case 'ASOCIACION_INVERSA':
    case 'VERDADERO_FALSO':
    case 'EMPAREJA_SENA':
    case 'SELECCIONA_DIFERENTE':
    case 'DACTILOLOGIA_ORDEN': {
      const substep = getSubstepNumber(mode);
      return (
        <View style={styles.container}>
          {currentSign ? (
            <SignMediaPresenter
              sena={currentSign}
              mediaMode={mode === 'EMPAREJA_SENA' ? 'image' : 'auto'}
              hideTextLabels
              showSpeedToggle={mode === 'VERDADERO_FALSO'}
            />
          ) : null}

          <View
            style={[
              styles.slotCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth,
              },
            ]}
          >
            <Text
              accessibilityRole="header"
              style={[
                styles.slotTitle,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                },
              ]}
            >
              {`Tablero ${definition.title} listo para conectar en subpaso ${substep}`}
            </Text>
            <Text
              style={[
                styles.slotSubtitle,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                },
              ]}
            >
              {`Modo ${mode} · Dificultad ${difficulty}. El shell compartido, temporizador pausable y puente anti-spoiler ya están activos.`}
            </Text>
          </View>

          <MultichannelFeedback
            tone="info"
            message={`Subpaso pendiente ${substep}: tablero específico por conectar.`}
          />

          <PrimaryButton
            label="Simular cierre de ronda"
            onPress={onSimulateRoundComplete}
          />
        </View>
      );
    }
  }
});

const styles = StyleSheet.create({
  container: {
    gap: SPACING.lg,
  },
  slotCard: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.lg,
    gap: SPACING.xs + 2,
  },
  slotTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  slotSubtitle: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
});
