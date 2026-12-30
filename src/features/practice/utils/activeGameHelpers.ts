import type { Sena } from '@/data/supabase/types';
import {
  buildFingerspellingDeck,
  type FingerspellingQuestion,
} from '../engines/fingerspellingEngine';
import {
  buildGuessSignDeck,
  type GuessSignQuestion,
} from '../engines/guessSignEngine';
import {
  buildMatchPairsDeck,
  type MatchPairsRound,
} from '../engines/matchPairsEngine';
import {
  buildOddOneOutDeck,
  type OddOneOutQuestion,
} from '../engines/oddOneOutEngine';
import {
  buildReverseAssociationDeck,
  type ReverseAssociationQuestion,
} from '../engines/reverseAssociationEngine';
import {
  buildTrueFalseDeck,
  formatClaimSummary,
  type TrueFalseQuestion,
} from '../engines/trueFalseEngine';
import type {
  AttemptOutcome,
  EngineBuildConfig,
  EngineBuildResult,
  RoundAttemptRecord,
} from '../engines/types';
import type { GameRouteConfig } from './preGameConfig';

export interface ActiveGameDecksBundle {
  guessDeck: EngineBuildResult<GuessSignQuestion> | null;
  reverseDeck: EngineBuildResult<ReverseAssociationQuestion> | null;
  trueFalseDeck: EngineBuildResult<TrueFalseQuestion> | null;
  matchDeck: EngineBuildResult<MatchPairsRound> | null;
  oddOneOutDeck: EngineBuildResult<OddOneOutQuestion> | null;
  fingerspellingDeck: EngineBuildResult<FingerspellingQuestion> | null;
  activeDeck:
    | EngineBuildResult<GuessSignQuestion>
    | EngineBuildResult<ReverseAssociationQuestion>
    | EngineBuildResult<TrueFalseQuestion>
    | EngineBuildResult<MatchPairsRound>
    | EngineBuildResult<OddOneOutQuestion>
    | EngineBuildResult<FingerspellingQuestion>
    | null;
  activeTotalRounds: number;
}

export function buildActiveGameDecks(
  config: GameRouteConfig,
  senas: readonly Sena[],
  favorites: readonly string[],
  deckSeedNonce: number,
): ActiveGameDecksBundle {
  const engineConfig: EngineBuildConfig = {
    mode: config.gameMode,
    signs: senas,
    allSigns: senas,
    favoriteIds: favorites,
    filterScope: config.filterScope,
    categoryId: config.categoryId,
    questionCount: config.questionCount,
    difficulty: config.difficulty,
    fillWithAll: config.fillWithAll,
    withTimer: config.withTimer,
    timerSeconds: config.timerSeconds,
    seed: deckSeedNonce > 0 ? deckSeedNonce : undefined,
  };

  const guessDeck =
    config.gameMode === 'ADIVINA_SENA'
      ? buildGuessSignDeck(engineConfig)
      : null;
  const reverseDeck =
    config.gameMode === 'ASOCIACION_INVERSA'
      ? buildReverseAssociationDeck(engineConfig)
      : null;
  const trueFalseDeck =
    config.gameMode === 'VERDADERO_FALSO'
      ? buildTrueFalseDeck(engineConfig)
      : null;
  const matchDeck =
    config.gameMode === 'EMPAREJA_SENA'
      ? buildMatchPairsDeck(engineConfig)
      : null;
  const oddOneOutDeck =
    config.gameMode === 'SELECCIONA_DIFERENTE'
      ? buildOddOneOutDeck(engineConfig)
      : null;
  const fingerspellingDeck =
    config.gameMode === 'DACTILOLOGIA_ORDEN'
      ? buildFingerspellingDeck(engineConfig)
      : null;

  const activeDeck =
    guessDeck ??
    reverseDeck ??
    trueFalseDeck ??
    matchDeck ??
    oddOneOutDeck ??
    fingerspellingDeck;

  return {
    guessDeck,
    reverseDeck,
    trueFalseDeck,
    matchDeck,
    oddOneOutDeck,
    fingerspellingDeck,
    activeDeck,
    activeTotalRounds:
      activeDeck !== null ? activeDeck.questions.length : config.questionCount,
  };
}

export interface FeedbackDetailInput {
  gameMode: GameRouteConfig['gameMode'];
  lastAttempt: RoundAttemptRecord | undefined;
  currentTrueFalseQuestion: TrueFalseQuestion | null;
  lastBoardOutcome: AttemptOutcome | null;
  lastBoardPairCount: number;
  lastBoardCleanCount: number;
}

export function buildFeedbackCustomDetail({
  gameMode,
  lastAttempt,
  currentTrueFalseQuestion,
  lastBoardOutcome,
  lastBoardPairCount,
  lastBoardCleanCount,
}: FeedbackDetailInput): string | undefined {
  if (gameMode === 'ADIVINA_SENA' && lastAttempt && lastAttempt.resultado !== 'ACIERTO') {
    return `Respuesta correcta: «${lastAttempt.correctAnswerLabel}». Puedes observarla a 0.5× o continuar.`;
  }
  if (gameMode === 'ASOCIACION_INVERSA' && lastAttempt) {
    return lastAttempt.resultado === 'ACIERTO'
      ? `Identificaste correctamente «${lastAttempt.correctAnswerLabel}». Toca cualquier tarjeta para comparar antes de continuar.`
      : `La seña correcta corresponde a «${lastAttempt.correctAnswerLabel}». Toca cualquier tarjeta para comparar.`;
  }
  if (gameMode === 'VERDADERO_FALSO' && lastAttempt && currentTrueFalseQuestion) {
    if (lastAttempt.resultado === 'TIMEOUT') {
      return 'Se acabó el tiempo. Revisa la respuesta y sigue cuando estés listo.';
    }
    const claimSummary = formatClaimSummary(currentTrueFalseQuestion.actualClaim);
    if (lastAttempt.resultado === 'ACIERTO') {
      return currentTrueFalseQuestion.isMatch
        ? `Confirmaste que esta seña significa ${claimSummary}.`
        : `Detectaste bien que era falsa. La seña mostrada es ${claimSummary}.`;
    }
    return currentTrueFalseQuestion.isMatch
      ? `Era verdadera: esta seña sí significa ${claimSummary}.`
      : `Era falsa: esta seña corresponde a ${claimSummary}.`;
  }
  if (gameMode === 'EMPAREJA_SENA' && lastBoardOutcome) {
    if (lastBoardOutcome === 'TIMEOUT') {
      return 'Se acabó el tiempo. Revisa los pares y sigue cuando estés listo.';
    }
    if (lastBoardOutcome === 'ACIERTO') {
      return `Completaste los ${lastBoardPairCount} ${
        lastBoardPairCount === 1 ? 'par' : 'pares'
      } sin errores.`;
    }
    return `Uniste todos los pares (${lastBoardCleanCount} de ${lastBoardPairCount} al primer intento). Repasaremos los demás.`;
  }
  if (gameMode === 'SELECCIONA_DIFERENTE' && lastAttempt) {
    return lastAttempt.correctAnswerLabel;
  }
  if (gameMode === 'DACTILOLOGIA_ORDEN' && lastAttempt) {
    if (lastAttempt.resultado === 'ACIERTO') {
      return `Completaste correctamente «${lastAttempt.correctAnswerLabel}». Revisa la correspondencia letra ↔ vector.`;
    }
    if (lastAttempt.resultado === 'TIMEOUT') {
      return `Se acabó el tiempo. La palabra correcta es «${lastAttempt.correctAnswerLabel}».`;
    }
    return `La secuencia correcta es «${lastAttempt.correctAnswerLabel}». Revisa cada vector antes de continuar.`;
  }
  return undefined;
}
