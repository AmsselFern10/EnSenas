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
import type { MatchPairsRound } from '../engines/matchPairsEngine';
import type { ReverseAssociationQuestion } from '../engines/reverseAssociationEngine';
import type { TrueFalseQuestion } from '../engines/trueFalseEngine';
import type { AttemptOutcome } from '../engines/types';
import { getMinigameDefinition } from '../utils/preGameConfig';
import { GuessSignBoard } from './boards/GuessSignBoard';
import {
  type MatchBoardProgressSnapshot,
  MatchPairsBoard,
} from './boards/MatchPairsBoard';
import { ReverseAssociationBoard } from './boards/ReverseAssociationBoard';
import { TrueFalseBoard } from './boards/TrueFalseBoard';
import { SignMediaPresenter } from './SignMediaPresenter';

export interface GameBoardSlotProps {
  mode: PracticeActivityMode;
  difficulty: GameDifficulty;
  currentSign: Sena | null;
  categoryNameById: ReadonlyMap<string, string>;
  guessQuestion: GuessSignQuestion | null;
  reverseQuestion: ReverseAssociationQuestion | null;
  trueFalseQuestion: TrueFalseQuestion | null;
  matchRound: MatchPairsRound | null;
  isFeedbackPhase: boolean;
  outcome: AttemptOutcome | null;
  selectedOptionId: string | null;
  selectedTrueFalseChoice: boolean | null;
  onSelectGuessOption: (signId: string) => void;
  onSelectReverseOption: (signId: string) => void;
  onSelectTrueFalseChoice: (choice: boolean) => void;
  onMatchProgressChange: (snapshot: MatchBoardProgressSnapshot) => void;
  onMatchBoardCompleted: (snapshot: MatchBoardProgressSnapshot) => void;
  onSimulateRoundComplete: () => void;
}

function getDifficultyLabel(difficulty: GameDifficulty): string {
  switch (difficulty) {
    case 'FACIL':
      return 'Fácil';
    case 'MEDIO':
      return 'Medio';
    case 'DIFICIL':
      return 'Difícil';
  }
}

/**
 * Despachador modular de tableros activos de Juego 2.2 sobre los 6 modos canónicos.
 * Conecta `ADIVINA_SENA` (6.2.1), `ASOCIACION_INVERSA` (6.2.2), `VERDADERO_FALSO` (6.2.3)
 * y `EMPAREJA_SENA` (6.2.4), manteniendo slots seguros para 6.2.5–6.2.6.
 */
export const GameBoardDispatcher = memo(function GameBoardDispatcher({
  mode,
  difficulty,
  currentSign,
  categoryNameById,
  guessQuestion,
  reverseQuestion,
  trueFalseQuestion,
  matchRound,
  isFeedbackPhase,
  outcome,
  selectedOptionId,
  selectedTrueFalseChoice,
  onSelectGuessOption,
  onSelectReverseOption,
  onSelectTrueFalseChoice,
  onMatchProgressChange,
  onMatchBoardCompleted,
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
      if (!reverseQuestion) {
        return null;
      }
      return (
        <ReverseAssociationBoard
          question={reverseQuestion}
          isFeedbackPhase={isFeedbackPhase}
          outcome={outcome}
          selectedSignId={selectedOptionId}
          onSelectOption={onSelectReverseOption}
        />
      );

    case 'VERDADERO_FALSO':
      if (!trueFalseQuestion) {
        return null;
      }
      return (
        <TrueFalseBoard
          question={trueFalseQuestion}
          isFeedbackPhase={isFeedbackPhase}
          outcome={outcome}
          selectedChoice={selectedTrueFalseChoice}
          onSelectChoice={onSelectTrueFalseChoice}
        />
      );

    case 'EMPAREJA_SENA':
      if (!matchRound) {
        return null;
      }
      return (
        <MatchPairsBoard
          round={matchRound}
          categoryNameById={categoryNameById}
          isFeedbackPhase={isFeedbackPhase}
          timedOut={outcome === 'TIMEOUT'}
          onProgressChange={onMatchProgressChange}
          onBoardCompleted={onMatchBoardCompleted}
        />
      );

    case 'SELECCIONA_DIFERENTE':
    case 'DACTILOLOGIA_ORDEN': {
      const difficultyLabel = getDifficultyLabel(difficulty);
      return (
        <View style={styles.container}>
          {currentSign ? (
            <SignMediaPresenter
              sena={currentSign}
              mediaMode="auto"
              hideTextLabels
              showSpeedToggle={false}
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
              {`Actividad «${definition.title}» en preparación`}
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
              {`Nivel ${difficultyLabel}. Esta modalidad estará disponible muy pronto para completar tus rondas de práctica.`}
            </Text>
          </View>

          <MultichannelFeedback
            tone="info"
            message="Mientras tanto, ya puedes jugar «Adivina la seña», «Asociación inversa», «Verdadero o falso» y «Encuentra el par» desde Practicar."
          />

          <PrimaryButton
            label="Ver resumen de prueba"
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
