import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING } from '@/ui/tokens/spacing';
import { generateUuidV4 } from '@/utils/uuid';
import { evaluateFingerspellingAnswer } from '../engines/fingerspellingEngine';
import { evaluateGuessSignAnswer } from '../engines/guessSignEngine';
import { summarizeBoardAttempts } from '../engines/matchPairsEngine';
import { evaluateOddOneOutAnswer } from '../engines/oddOneOutEngine';
import { evaluateReverseAssociationAnswer } from '../engines/reverseAssociationEngine';
import { evaluateTrueFalseAnswer } from '../engines/trueFalseEngine';
import type {
  ActiveGameState,
  AttemptOutcome,
  RoundAttemptRecord,
} from '../engines/types';
import { selectSignPool } from '../engines/utils';
import {
  buildActiveGameDecks,
  buildFeedbackCustomDetail,
} from '../utils/activeGameHelpers';
import { useGamePersistence } from '../hooks/useGamePersistence';
import {
  getDifficultyOption,
  getMinigameDefinition,
  parseGameRouteParams,
} from '../utils/preGameConfig';
import type { MatchBoardProgressSnapshot } from '../components/boards/MatchPairsBoard';
import { ConstructiveFeedbackFooter } from '../components/ConstructiveFeedbackFooter';
import { GameBoardDispatcher } from '../components/GameBoardDispatcher';
import { GameHeaderBar } from '../components/GameHeaderBar';
import {
  GameTimerPill,
  type GameTimerPillHandle,
} from '../components/GameTimerPill';
import { ResultsSummaryView } from '../components/ResultsSummaryView';
import { prefetchSignMediaCandidate } from '../components/SignMediaPresenter';
import { GamePlaybackProvider } from '../hooks/GamePlaybackContext';

export interface ActiveGameScreenProps {
  rawParams: {
    gameMode?: string;
    filterScope?: string;
    categoryId?: string;
    questionCount?: string;
    difficulty?: string;
    withTimer?: string;
    fillWithAll?: string;
  };
}

/**
 * Shell compartido de la pantalla 2.2 Juego Activo:
 * - Valida parámetros con `preGameConfig.ts` y construye el mazo (6.2.1 para ADIVINA_SENA).
 * - Coordina cabecera fija, temporizador pausable, lock síncrono anti-carrera entre toque y timeout,
 *   confirmación inline de salida (incluido BackHandler físico) y cierre temporal hacia 2.3.
 */
export function ActiveGameScreen({ rawParams }: ActiveGameScreenProps) {
  const { colors, isDark } = useAppTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isWideLayout = windowWidth >= 600 || windowWidth > windowHeight;
  const isCompactHeight =
    windowHeight < 680 || (windowWidth > windowHeight && windowHeight < 480);
  const senas = useDictionaryStore((s) => s.senas);
  const categorias = useDictionaryStore((s) => s.categorias);
  const multimedia = useDictionaryStore((s) => s.multimedia);
  const favorites = useDictionaryStore((s) => s.favorites);
  const hydrated = useDictionaryStore((s) => s.hydrated);
  const hydrateCatalog = useDictionaryStore((s) => s.hydrateCatalog);
  const wifiOnly = usePreferencesStore(
    (s) => s.preferences.wifi_only_downloads ?? true,
  );
  const session = useSessionStore((s) => s.session);
  const isOnline = useSyncStore((s) => s.isOnline);
  const isAuthSession = session?.mode === 'auth' && !session.needsReauth;

  useEffect(() => {
    if (!hydrated) {
      void hydrateCatalog().catch(() => {});
    }
  }, [hydrateCatalog, hydrated]);

  const config = useMemo(() => parseGameRouteParams(rawParams), [rawParams]);
  const definition = useMemo(
    () => getMinigameDefinition(config.gameMode),
    [config.gameMode],
  );

  const [deckSeedNonce, setDeckSeedNonce] = useState(0);

  const poolResult = useMemo(
    () =>
      selectSignPool({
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
      }),
    [
      config.categoryId,
      config.difficulty,
      config.fillWithAll,
      config.filterScope,
      config.gameMode,
      config.questionCount,
      config.timerSeconds,
      config.withTimer,
      favorites,
      senas,
    ],
  );


  const {
    guessDeck,
    reverseDeck,
    trueFalseDeck,
    matchDeck,
    oddOneOutDeck,
    fingerspellingDeck,
    activeDeck,
    activeTotalRounds,
  } = useMemo(
    () => buildActiveGameDecks(config, senas, favorites, deckSeedNonce),
    [config, deckSeedNonce, favorites, senas],
  );

  const [gameState, setGameState] = useState<ActiveGameState>(() => ({
    status: 'playing',
    currentIndex: 0,
    totalRounds: activeTotalRounds,
    correctCount: 0,
    attempts: [],
    usedDifficultyFallback: Boolean(activeDeck?.usedDifficultyFallback),
  }));
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [selectedTrueFalseChoice, setSelectedTrueFalseChoice] =
    useState<boolean | null>(null);
  const [lastBoardOutcome, setLastBoardOutcome] = useState<AttemptOutcome | null>(
    null,
  );
  const [lastBoardPairCount, setLastBoardPairCount] = useState(0);
  const [lastBoardCleanCount, setLastBoardCleanCount] = useState(0);
  const [exitConfirmVisible, setExitConfirmVisible] = useState(false);
  const [sessionId, setSessionId] = useState<string>(() => generateUuidV4());

  // Candado síncrono anti-carrera entre toque del usuario y TIMEOUT en segundo 0
  const roundResolvedRef = useRef(false);
  const roundStartedAtRef = useRef<number>(Date.now());
  const sessionStartedAtRef = useRef<number>(Date.now());
  const timerRef = useRef<GameTimerPillHandle | null>(null);
  const matchProgressRef = useRef<MatchBoardProgressSnapshot>({
    matchedPairKeys: [],
    mismatchedPairKeys: [],
  });

  useEffect(() => {
    roundResolvedRef.current = gameState.status !== 'playing';
    if (gameState.status === 'playing') {
      roundStartedAtRef.current = Date.now();
    }
  }, [gameState.currentIndex, gameState.status]);

  useEffect(() => {
    if (!hydrated) return;
    if (activeDeck !== null) {
      setGameState((prev) => {
        if (activeDeck.questions.length === 0) {
          return {
            ...prev,
            status: 'empty',
            totalRounds: 0,
          };
        }
        return {
          ...prev,
          totalRounds: activeDeck.questions.length,
          usedDifficultyFallback: activeDeck.usedDifficultyFallback,
        };
      });
      return;
    }

    if (poolResult.pool.length === 0) {
      setGameState((prev) => ({
        ...prev,
        status: 'empty',
        totalRounds: 0,
      }));
    }
  }, [activeDeck, hydrated, poolResult.pool.length]);

  const handleReturnToHub = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/practice');
    }
  }, []);

  useEffect(() => {
    if (gameState.status !== 'playing' && gameState.status !== 'feedback') {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setExitConfirmVisible((prev) => !prev);
      return true;
    });
    return () => sub.remove();
  }, [gameState.status]);

  const currentGuessQuestion =
    guessDeck?.questions[gameState.currentIndex] ?? null;
  const currentReverseQuestion =
    reverseDeck?.questions[gameState.currentIndex] ?? null;
  const currentTrueFalseQuestion =
    trueFalseDeck?.questions[gameState.currentIndex] ?? null;
  const currentMatchRound =
    matchDeck?.questions[gameState.currentIndex] ?? null;
  const currentOddOneOutQuestion =
    oddOneOutDeck?.questions[gameState.currentIndex] ?? null;
  const currentFingerspellingQuestion =
    fingerspellingDeck?.questions[gameState.currentIndex] ?? null;

  const commitAttemptRecord = useCallback(
    (selectedId: string | null, record: RoundAttemptRecord) => {
      setSelectedOptionId(selectedId);
      setGameState((prev) => {
        if (prev.status !== 'playing') return prev;
        return {
          ...prev,
          status: 'feedback',
          correctCount:
            record.resultado === 'ACIERTO'
              ? prev.correctCount + 1
              : prev.correctCount,
          attempts: [...prev.attempts, record],
        };
      });
    },
    [],
  );

  const handleGuessAnswer = useCallback(
    (selectedId: string | null, elapsedMsOverride?: number) => {
      if (!currentGuessQuestion || roundResolvedRef.current) {
        return;
      }
      roundResolvedRef.current = true;
      const elapsedMs =
        typeof elapsedMsOverride === 'number'
          ? elapsedMsOverride
          : Math.max(0, Date.now() - roundStartedAtRef.current);
      commitAttemptRecord(
        selectedId,
        evaluateGuessSignAnswer(currentGuessQuestion, selectedId, elapsedMs),
      );
    },
    [commitAttemptRecord, currentGuessQuestion],
  );

  const handleReverseAnswer = useCallback(
    (selectedId: string | null, elapsedMsOverride?: number) => {
      if (!currentReverseQuestion || roundResolvedRef.current) {
        return;
      }
      roundResolvedRef.current = true;
      const elapsedMs =
        typeof elapsedMsOverride === 'number'
          ? elapsedMsOverride
          : Math.max(0, Date.now() - roundStartedAtRef.current);
      commitAttemptRecord(
        selectedId,
        evaluateReverseAssociationAnswer(
          currentReverseQuestion,
          selectedId,
          elapsedMs,
        ),
      );
    },
    [commitAttemptRecord, currentReverseQuestion],
  );

  const handleTrueFalseAnswer = useCallback(
    (choice: boolean | null, elapsedMsOverride?: number) => {
      if (!currentTrueFalseQuestion || roundResolvedRef.current) {
        return;
      }
      roundResolvedRef.current = true;
      const elapsedMs =
        typeof elapsedMsOverride === 'number'
          ? elapsedMsOverride
          : Math.max(0, Date.now() - roundStartedAtRef.current);
      setSelectedTrueFalseChoice(choice);
      commitAttemptRecord(
        choice === null ? null : choice ? 'TRUE' : 'FALSE',
        evaluateTrueFalseAnswer(currentTrueFalseQuestion, choice, elapsedMs),
      );
    },
    [commitAttemptRecord, currentTrueFalseQuestion],
  );

  const handleOddOneOutAnswer = useCallback(
    (selectedId: string | null, elapsedMsOverride?: number) => {
      if (!currentOddOneOutQuestion || roundResolvedRef.current) {
        return;
      }
      roundResolvedRef.current = true;
      const elapsedMs =
        typeof elapsedMsOverride === 'number'
          ? elapsedMsOverride
          : Math.max(0, Date.now() - roundStartedAtRef.current);
      commitAttemptRecord(
        selectedId,
        evaluateOddOneOutAnswer(
          currentOddOneOutQuestion,
          selectedId,
          elapsedMs,
        ),
      );
    },
    [commitAttemptRecord, currentOddOneOutQuestion],
  );

  const handleFingerspellingAnswer = useCallback(
    (assembledLetters: string[] | null, elapsedMsOverride?: number) => {
      if (!currentFingerspellingQuestion || roundResolvedRef.current) {
        return;
      }
      roundResolvedRef.current = true;
      const elapsedMs =
        typeof elapsedMsOverride === 'number'
          ? elapsedMsOverride
          : Math.max(0, Date.now() - roundStartedAtRef.current);
      commitAttemptRecord(
        assembledLetters ? assembledLetters.join('') : null,
        evaluateFingerspellingAnswer(
          currentFingerspellingQuestion,
          assembledLetters,
          elapsedMs,
        ),
      );
    },
    [commitAttemptRecord, currentFingerspellingQuestion],
  );

  const handleMatchProgressChange = useCallback(
    (snapshot: MatchBoardProgressSnapshot) => {
      matchProgressRef.current = snapshot;
    },
    [],
  );

  const finalizeMatchBoard = useCallback(
    (
      snapshot: MatchBoardProgressSnapshot,
      timedOut: boolean,
      elapsedMsOverride?: number,
    ) => {
      if (!currentMatchRound || roundResolvedRef.current) {
        return;
      }
      roundResolvedRef.current = true;
      const elapsedMs =
        typeof elapsedMsOverride === 'number'
          ? elapsedMsOverride
          : Math.max(0, Date.now() - roundStartedAtRef.current);

      const records = summarizeBoardAttempts(
        currentMatchRound,
        snapshot.matchedPairKeys,
        snapshot.mismatchedPairKeys,
        timedOut,
        elapsedMs,
      );

      const cleanWins = records.filter((r) => r.resultado === 'ACIERTO').length;
      const boardOutcome: AttemptOutcome = timedOut
        ? 'TIMEOUT'
        : cleanWins === records.length
          ? 'ACIERTO'
          : 'FALLO';

      setLastBoardOutcome(boardOutcome);
      setLastBoardPairCount(records.length);
      setLastBoardCleanCount(cleanWins);
      setGameState((prev) => {
        if (prev.status !== 'playing') return prev;
        return {
          ...prev,
          status: 'feedback',
          correctCount: prev.correctCount + cleanWins,
          attempts: [...prev.attempts, ...records],
        };
      });
    },
    [currentMatchRound],
  );

  const handleTimeout = useCallback(() => {
    if (roundResolvedRef.current) {
      return;
    }
    if (config.gameMode === 'ADIVINA_SENA' && currentGuessQuestion) {
      handleGuessAnswer(null, config.timerSeconds * 1000);
      return;
    }
    if (config.gameMode === 'ASOCIACION_INVERSA' && currentReverseQuestion) {
      handleReverseAnswer(null, config.timerSeconds * 1000);
      return;
    }
    if (config.gameMode === 'VERDADERO_FALSO' && currentTrueFalseQuestion) {
      handleTrueFalseAnswer(null, config.timerSeconds * 1000);
      return;
    }
    if (config.gameMode === 'SELECCIONA_DIFERENTE' && currentOddOneOutQuestion) {
      handleOddOneOutAnswer(null, config.timerSeconds * 1000);
      return;
    }
    if (config.gameMode === 'EMPAREJA_SENA' && currentMatchRound) {
      finalizeMatchBoard(
        matchProgressRef.current,
        true,
        config.timerSeconds * 1000,
      );
      return;
    }
    if (
      config.gameMode === 'DACTILOLOGIA_ORDEN' &&
      currentFingerspellingQuestion
    ) {
      handleFingerspellingAnswer(null, config.timerSeconds * 1000);
      return;
    }
  }, [
    config.gameMode,
    config.timerSeconds,
    currentFingerspellingQuestion,
    currentGuessQuestion,
    currentMatchRound,
    currentOddOneOutQuestion,
    currentReverseQuestion,
    currentTrueFalseQuestion,
    finalizeMatchBoard,
    handleFingerspellingAnswer,
    handleGuessAnswer,
    handleOddOneOutAnswer,
    handleReverseAnswer,
    handleTrueFalseAnswer,
  ]);

  // Precarga ligera de la siguiente ronda durante la lectura de feedback
  useEffect(() => {
    if (gameState.status !== 'feedback' || !isOnline) return;
    const nextIndex = gameState.currentIndex + 1;
    if (nextIndex >= gameState.totalRounds) return;

    const controller = new AbortController();
    const opts = { isOnline, wifiOnly, signal: controller.signal };

    if (config.gameMode === 'ADIVINA_SENA') {
      prefetchSignMediaCandidate(
        guessDeck?.questions[nextIndex]?.targetSign,
        multimedia,
        'video',
        opts,
      );
    } else if (config.gameMode === 'VERDADERO_FALSO') {
      prefetchSignMediaCandidate(
        trueFalseDeck?.questions[nextIndex]?.shownSign,
        multimedia,
        'video',
        opts,
      );
    } else if (config.gameMode === 'ASOCIACION_INVERSA') {
      const nextQ = reverseDeck?.questions[nextIndex];
      nextQ?.options.forEach((opt) => {
        prefetchSignMediaCandidate(opt.sign, multimedia, 'image', opts);
      });
    } else if (config.gameMode === 'SELECCIONA_DIFERENTE') {
      const nextQ = oddOneOutDeck?.questions[nextIndex];
      nextQ?.options.forEach((opt) => {
        prefetchSignMediaCandidate(opt.sign, multimedia, 'image', opts);
      });
    } else if (config.gameMode === 'EMPAREJA_SENA') {
      const nextR = matchDeck?.questions[nextIndex];
      nextR?.pairs.forEach((pair) => {
        prefetchSignMediaCandidate(pair.sign, multimedia, 'image', opts);
      });
    }

    return () => {
      controller.abort();
    };
  }, [
    config.gameMode,
    gameState.currentIndex,
    gameState.status,
    gameState.totalRounds,
    guessDeck,
    isOnline,
    matchDeck,
    multimedia,
    oddOneOutDeck,
    reverseDeck,
    trueFalseDeck,
    wifiOnly,
  ]);

  useGamePersistence({
    completed: gameState.status === 'completed',
    sessionId,
    gameMode: config.gameMode,
    categoryId:
      config.filterScope === 'CATEGORY' ? (config.categoryId ?? null) : null,
    withTimer: config.withTimer,
    attempts: gameState.attempts,
    startedAtMs: sessionStartedAtRef.current,
    isAuth: isAuthSession,
    isOnline,
  });

  const getTimerElapsedMs = useCallback(
    () => timerRef.current?.getElapsedMs() ?? Math.max(0, Date.now() - roundStartedAtRef.current),
    [],
  );

  const handleSelectGuessOption = useCallback(
    (signId: string) => {
      handleGuessAnswer(signId, config.withTimer ? getTimerElapsedMs() : undefined);
    },
    [config.withTimer, getTimerElapsedMs, handleGuessAnswer],
  );

  const handleSelectReverseOption = useCallback(
    (signId: string) => {
      handleReverseAnswer(signId, config.withTimer ? getTimerElapsedMs() : undefined);
    },
    [config.withTimer, getTimerElapsedMs, handleReverseAnswer],
  );

  const handleSelectTrueFalseChoice = useCallback(
    (choice: boolean) => {
      handleTrueFalseAnswer(choice, config.withTimer ? getTimerElapsedMs() : undefined);
    },
    [config.withTimer, getTimerElapsedMs, handleTrueFalseAnswer],
  );

  const handleSelectOddOneOutOption = useCallback(
    (signId: string) => {
      handleOddOneOutAnswer(
        signId,
        config.withTimer ? getTimerElapsedMs() : undefined,
      );
    },
    [config.withTimer, getTimerElapsedMs, handleOddOneOutAnswer],
  );

  const handleSubmitFingerspellingAnswer = useCallback(
    (assembledLetters: string[]) => {
      handleFingerspellingAnswer(
        assembledLetters,
        config.withTimer ? getTimerElapsedMs() : undefined,
      );
    },
    [config.withTimer, getTimerElapsedMs, handleFingerspellingAnswer],
  );

  const handleMatchBoardCompleted = useCallback(
    (snapshot: MatchBoardProgressSnapshot) => {
      finalizeMatchBoard(
        snapshot,
        false,
        config.withTimer ? getTimerElapsedMs() : undefined,
      );
    },
    [config.withTimer, finalizeMatchBoard, getTimerElapsedMs],
  );

  const handleContinueAfterFeedback = useCallback(() => {
    setSelectedOptionId(null);
    setSelectedTrueFalseChoice(null);
    setLastBoardOutcome(null);
    setLastBoardPairCount(0);
    setLastBoardCleanCount(0);
    matchProgressRef.current = { matchedPairKeys: [], mismatchedPairKeys: [] };
    setGameState((prev) => {
      const nextIndex = prev.currentIndex + 1;
      if (nextIndex >= prev.totalRounds) {
        return {
          ...prev,
          status: 'completed',
        };
      }
      roundResolvedRef.current = false;
      roundStartedAtRef.current = Date.now();
      return {
        ...prev,
        status: 'playing',
        currentIndex: nextIndex,
      };
    });
  }, []);

  const handleRestartRound = useCallback(() => {
    setExitConfirmVisible(false);
    setSelectedOptionId(null);
    setSelectedTrueFalseChoice(null);
    setLastBoardOutcome(null);
    setLastBoardPairCount(0);
    setLastBoardCleanCount(0);
    matchProgressRef.current = { matchedPairKeys: [], mismatchedPairKeys: [] };
    roundResolvedRef.current = false;
    roundStartedAtRef.current = Date.now();
    sessionStartedAtRef.current = Date.now();
    setSessionId(generateUuidV4());
    setDeckSeedNonce((prev) => Date.now() ^ ((prev + 1) * 2654435761));
    setGameState({
      status: activeTotalRounds > 0 ? 'playing' : 'empty',
      currentIndex: 0,
      totalRounds: activeTotalRounds,
      correctCount: 0,
      attempts: [],
      usedDifficultyFallback: Boolean(activeDeck?.usedDifficultyFallback),
    });
    timerRef.current?.resetTimer();
  }, [activeDeck?.usedDifficultyFallback, activeTotalRounds]);

  if (gameState.status === 'empty') {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: colors.background }]}
        edges={['top', 'bottom', 'left', 'right']}
      >
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={styles.emptyWrap}>
          <MultichannelFeedback
            tone="warning"
            title="Sin señas disponibles"
            message="No encontramos señas disponibles para esta selección. Prueba eligiendo todas las categorías."
          />
          <PrimaryButton label="Volver a Practicar" onPress={handleReturnToHub} />
        </View>
      </SafeAreaView>
    );
  }

  if (gameState.status === 'completed') {
    const totalCount =
      config.gameMode === 'EMPAREJA_SENA'
        ? gameState.attempts.length
        : gameState.totalRounds;
    const usedLocalFallback = Boolean(
      activeDeck?.usedDifficultyFallback ||
        activeDeck?.usedPoolFallback ||
        poolResult.usedPoolFallback,
    );

    return (
      <ResultsSummaryView
        gameTitle={definition.title}
        difficultyLabel={getDifficultyOption(config.difficulty).label}
        correctCount={gameState.correctCount}
        totalCount={totalCount}
        attempts={gameState.attempts}
        senas={senas}
        categorias={categorias}
        usedLocalFallback={usedLocalFallback}
        onPlayAgain={handleRestartRound}
        onReturnToPractice={handleReturnToHub}
      />
    );
  }

  const lastAttempt = gameState.attempts[gameState.attempts.length - 1];
  const usedPoolNotice =
    activeDeck?.fallbackReason ??
    (poolResult.usedPoolFallback ? poolResult.fallbackReason : undefined);

  const resolvedFooterOutcome: AttemptOutcome =
    config.gameMode === 'EMPAREJA_SENA'
      ? (lastBoardOutcome ?? lastAttempt?.resultado ?? 'ACIERTO')
      : (lastAttempt?.resultado ?? 'ACIERTO');

  const resolvedCorrectLabel =
    config.gameMode === 'EMPAREJA_SENA'
      ? `${lastBoardCleanCount} de ${lastBoardPairCount} pares`
      : (lastAttempt?.correctAnswerLabel ?? '');

  const feedbackCustomDetail = buildFeedbackCustomDetail({
    gameMode: config.gameMode,
    lastAttempt,
    currentTrueFalseQuestion,
    lastBoardOutcome,
    lastBoardPairCount,
    lastBoardCleanCount,
  });

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['bottom', 'left', 'right']}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <GameHeaderBar
        title={definition.title}
        currentRound={gameState.currentIndex + 1}
        totalRounds={gameState.totalRounds}
        correctCount={gameState.correctCount}
        withTimer={config.withTimer}
        timerSlot={
          config.withTimer ? (
            <GameTimerPill
              ref={timerRef}
              enabled={config.withTimer && gameState.status === 'playing'}
              totalSeconds={config.timerSeconds}
              paused={gameState.status !== 'playing' || exitConfirmVisible}
              roundKey={`${config.gameMode}:${gameState.currentIndex}:${deckSeedNonce}`}
              onTimeout={handleTimeout}
            />
          ) : undefined
        }
        exitConfirmVisible={exitConfirmVisible}
        onRequestExit={() => setExitConfirmVisible(true)}
        onCancelExit={() => setExitConfirmVisible(false)}
        onConfirmExit={handleReturnToHub}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        <View
          style={[
            styles.body,
            {
              maxWidth: isWideLayout ? 720 : 460,
              paddingTop: isCompactHeight ? SPACING.sm : SPACING.md,
              gap: isCompactHeight ? SPACING.sm : SPACING.md,
            },
          ]}
        >
          {usedPoolNotice ? (
            <MultichannelFeedback tone="info" message={usedPoolNotice} />
          ) : null}

          <GamePlaybackProvider
            paused={gameState.status !== 'playing' || exitConfirmVisible}
            multimedia={multimedia}
            isOnline={isOnline}
            wifiOnly={wifiOnly}
            categorias={categorias}
          >
            <GameBoardDispatcher
              mode={config.gameMode}
              guessQuestion={currentGuessQuestion}
              reverseQuestion={currentReverseQuestion}
              trueFalseQuestion={currentTrueFalseQuestion}
              matchRound={currentMatchRound}
              oddOneOutQuestion={currentOddOneOutQuestion}
              fingerspellingQuestion={currentFingerspellingQuestion}
              isFeedbackPhase={gameState.status === 'feedback'}
              outcome={gameState.status === 'feedback' ? resolvedFooterOutcome : null}
              selectedOptionId={selectedOptionId}
              selectedTrueFalseChoice={selectedTrueFalseChoice}
              onSelectGuessOption={handleSelectGuessOption}
              onSelectReverseOption={handleSelectReverseOption}
              onSelectTrueFalseChoice={handleSelectTrueFalseChoice}
              onMatchProgressChange={handleMatchProgressChange}
              onMatchBoardCompleted={handleMatchBoardCompleted}
              onSelectOddOneOutOption={handleSelectOddOneOutOption}
              onSubmitFingerspellingAnswer={handleSubmitFingerspellingAnswer}
            />
          </GamePlaybackProvider>
        </View>
      </ScrollView>

      <ConstructiveFeedbackFooter
        visible={gameState.status === 'feedback' && Boolean(lastAttempt)}
        outcome={resolvedFooterOutcome}
        correctAnswerLabel={resolvedCorrectLabel}
        customDetail={feedbackCustomDetail}
        isLastRound={gameState.currentIndex + 1 >= gameState.totalRounds}
        onContinue={handleContinueAfterFeedback}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: SPACING.xxl,
  },
  body: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    gap: SPACING.lg,
  },
  emptyWrap: {
    flex: 1,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    justifyContent: 'center',
    gap: SPACING.lg,
  },
});

