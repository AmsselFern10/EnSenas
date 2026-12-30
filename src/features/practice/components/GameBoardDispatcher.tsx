import React, { memo } from 'react';
import type { PracticeActivityMode } from '../constants/practiceModes';
import type { FingerspellingQuestion } from '../engines/fingerspellingEngine';
import type { GuessSignQuestion } from '../engines/guessSignEngine';
import type { MatchPairsRound } from '../engines/matchPairsEngine';
import type { OddOneOutQuestion } from '../engines/oddOneOutEngine';
import type { ReverseAssociationQuestion } from '../engines/reverseAssociationEngine';
import type { TrueFalseQuestion } from '../engines/trueFalseEngine';
import type { AttemptOutcome } from '../engines/types';
import { FingerspellingBoard } from './boards/FingerspellingBoard';
import { GuessSignBoard } from './boards/GuessSignBoard';
import {
  type MatchBoardProgressSnapshot,
  MatchPairsBoard,
} from './boards/MatchPairsBoard';
import { OddOneOutBoard } from './boards/OddOneOutBoard';
import { ReverseAssociationBoard } from './boards/ReverseAssociationBoard';
import { TrueFalseBoard } from './boards/TrueFalseBoard';

export interface GameBoardSlotProps {
  mode: PracticeActivityMode;
  guessQuestion: GuessSignQuestion | null;
  reverseQuestion: ReverseAssociationQuestion | null;
  trueFalseQuestion: TrueFalseQuestion | null;
  matchRound: MatchPairsRound | null;
  oddOneOutQuestion: OddOneOutQuestion | null;
  fingerspellingQuestion: FingerspellingQuestion | null;
  isFeedbackPhase: boolean;
  outcome: AttemptOutcome | null;
  selectedOptionId: string | null;
  selectedTrueFalseChoice: boolean | null;
  onSelectGuessOption: (signId: string) => void;
  onSelectReverseOption: (signId: string) => void;
  onSelectTrueFalseChoice: (choice: boolean) => void;
  onMatchProgressChange: (snapshot: MatchBoardProgressSnapshot) => void;
  onMatchBoardCompleted: (snapshot: MatchBoardProgressSnapshot) => void;
  onSelectOddOneOutOption: (signId: string) => void;
  onSubmitFingerspellingAnswer: (assembledLetters: string[]) => void;
}

/**
 * Despachador modular de tableros activos de Juego 2.2 sobre los 6 minijuegos canónicos.
 */
export const GameBoardDispatcher = memo(function GameBoardDispatcher({
  mode,
  guessQuestion,
  reverseQuestion,
  trueFalseQuestion,
  matchRound,
  oddOneOutQuestion,
  fingerspellingQuestion,
  isFeedbackPhase,
  outcome,
  selectedOptionId,
  selectedTrueFalseChoice,
  onSelectGuessOption,
  onSelectReverseOption,
  onSelectTrueFalseChoice,
  onMatchProgressChange,
  onMatchBoardCompleted,
  onSelectOddOneOutOption,
  onSubmitFingerspellingAnswer,
}: GameBoardSlotProps) {
  switch (mode) {
    case 'ADIVINA_SENA':
      if (!guessQuestion) return null;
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
      if (!reverseQuestion) return null;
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
      if (!trueFalseQuestion) return null;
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
      if (!matchRound) return null;
      return (
        <MatchPairsBoard
          round={matchRound}
          isFeedbackPhase={isFeedbackPhase}
          timedOut={outcome === 'TIMEOUT'}
          onProgressChange={onMatchProgressChange}
          onBoardCompleted={onMatchBoardCompleted}
        />
      );

    case 'SELECCIONA_DIFERENTE':
      if (!oddOneOutQuestion) return null;
      return (
        <OddOneOutBoard
          question={oddOneOutQuestion}
          isFeedbackPhase={isFeedbackPhase}
          outcome={outcome}
          selectedSignId={selectedOptionId}
          onSelectOption={onSelectOddOneOutOption}
        />
      );

    case 'DACTILOLOGIA_ORDEN':
      if (!fingerspellingQuestion) return null;
      return (
        <FingerspellingBoard
          question={fingerspellingQuestion}
          isFeedbackPhase={isFeedbackPhase}
          outcome={outcome}
          onSubmitAnswer={onSubmitFingerspellingAnswer}
        />
      );
  }
});
