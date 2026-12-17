import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CheckCircle } from 'phosphor-react-native';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { CurvedHeader } from '@/ui/components/CurvedHeader';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  buildGuessSignDeck,
  evaluateGuessSignAnswer,
} from '../engines/guessSignEngine';
import type { ActiveGameState } from '../engines/types';
import { selectSignPool } from '../engines/utils';
import { useGameTimer } from '../hooks/useGameTimer';
import {
  getMinigameDefinition,
  parseGameRouteParams,
} from '../utils/preGameConfig';
import { ConstructiveFeedbackFooter } from '../components/ConstructiveFeedbackFooter';
import { GameBoardDispatcher } from '../components/GameBoardDispatcher';
import { GameHeaderBar } from '../components/GameHeaderBar';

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
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const senas = useDictionaryStore((s) => s.senas);
  const favorites = useDictionaryStore((s) => s.favorites);
  const hydrated = useDictionaryStore((s) => s.hydrated);
  const hydrateCatalog = useDictionaryStore((s) => s.hydrateCatalog);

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

  const guessDeck = useMemo(() => {
    if (config.gameMode !== 'ADIVINA_SENA') {
      return null;
    }
    return buildGuessSignDeck({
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
    });
  }, [
    config.categoryId,
    config.difficulty,
    config.fillWithAll,
    config.filterScope,
    config.gameMode,
    config.questionCount,
    config.timerSeconds,
    config.withTimer,
    deckSeedNonce,
    favorites,
    senas,
  ]);

  const activeTotalRounds =
    guessDeck !== null ? guessDeck.questions.length : config.questionCount;

  const [gameState, setGameState] = useState<ActiveGameState>(() => ({
    status: 'playing',
    currentIndex: 0,
    totalRounds: activeTotalRounds,
    correctCount: 0,
    attempts: [],
    usedDifficultyFallback: Boolean(guessDeck?.usedDifficultyFallback),
  }));
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [exitConfirmVisible, setExitConfirmVisible] = useState(false);

  // Candado síncrono anti-carrera entre toque del usuario y TIMEOUT en segundo 0
  const roundResolvedRef = useRef(false);
  const roundStartedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    roundResolvedRef.current = gameState.status !== 'playing';
    if (gameState.status === 'playing') {
      roundStartedAtRef.current = Date.now();
    }
  }, [gameState.currentIndex, gameState.status]);

  useEffect(() => {
    if (!hydrated) return;
    if (guessDeck !== null) {
      setGameState((prev) => {
        if (guessDeck.questions.length === 0) {
          return {
            ...prev,
            status: 'empty',
            totalRounds: 0,
          };
        }
        return {
          ...prev,
          totalRounds: guessDeck.questions.length,
          usedDifficultyFallback: guessDeck.usedDifficultyFallback,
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
  }, [guessDeck, hydrated, poolResult.pool.length]);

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

  const currentSign =
    currentGuessQuestion?.targetSign ??
    poolResult.pool[gameState.currentIndex % Math.max(1, poolResult.pool.length)] ??
    null;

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

      const record = evaluateGuessSignAnswer(
        currentGuessQuestion,
        selectedId,
        elapsedMs,
      );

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
    [currentGuessQuestion],
  );

  const handleTimeout = useCallback(() => {
    if (roundResolvedRef.current) {
      return;
    }
    if (config.gameMode === 'ADIVINA_SENA' && currentGuessQuestion) {
      handleGuessAnswer(null, config.timerSeconds * 1000);
      return;
    }
    if (!currentSign) return;
    roundResolvedRef.current = true;
    setGameState((prev) => {
      if (prev.status !== 'playing') return prev;
      return {
        ...prev,
        status: 'feedback',
        attempts: [
          ...prev.attempts,
          {
            senaId: currentSign.id,
            glosa: currentSign.glosa.trim().toUpperCase(),
            resultado: 'TIMEOUT',
            tiempoMs: config.timerSeconds * 1000,
            correctAnswerLabel: currentSign.nombre_comun.trim(),
            isReviewCandidate: true,
          },
        ],
      };
    });
  }, [config.gameMode, config.timerSeconds, currentGuessQuestion, currentSign, handleGuessAnswer]);

  const timer = useGameTimer({
    enabled: config.withTimer && gameState.status === 'playing',
    totalSeconds: config.timerSeconds,
    paused: gameState.status !== 'playing' || exitConfirmVisible,
    roundKey: `${config.gameMode}:${gameState.currentIndex}:${deckSeedNonce}`,
    onTimeout: handleTimeout,
  });

  const handleSelectGuessOption = useCallback(
    (signId: string) => {
      handleGuessAnswer(signId, config.withTimer ? timer.elapsedMs : undefined);
    },
    [config.withTimer, handleGuessAnswer, timer.elapsedMs],
  );

  const handleContinueAfterFeedback = useCallback(() => {
    setSelectedOptionId(null);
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

  const handleSimulateRoundComplete = useCallback(() => {
    roundResolvedRef.current = true;
    setGameState((prev) => ({
      ...prev,
      status: 'completed',
    }));
  }, []);

  const handleRestartRound = useCallback(() => {
    setExitConfirmVisible(false);
    setSelectedOptionId(null);
    roundResolvedRef.current = false;
    roundStartedAtRef.current = Date.now();
    setDeckSeedNonce((prev) => prev + 1);
    setGameState({
      status: activeTotalRounds > 0 ? 'playing' : 'empty',
      currentIndex: 0,
      totalRounds: activeTotalRounds,
      correctCount: 0,
      attempts: [],
      usedDifficultyFallback: Boolean(guessDeck?.usedDifficultyFallback),
    });
    timer.resetTimer();
  }, [activeTotalRounds, guessDeck?.usedDifficultyFallback, timer]);

  if (gameState.status === 'empty') {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: colors.background }]}
        edges={['top', 'bottom', 'left', 'right']}
      >
        <StatusBar style="dark" />
        <View style={styles.emptyWrap}>
          <MultichannelFeedback
            tone="warning"
            title="Sin señas disponibles"
            message="No encontramos señas activas para este filtro en el catálogo local."
          />
          <PrimaryButton label="Volver a Practicar" onPress={handleReturnToHub} />
        </View>
      </SafeAreaView>
    );
  }

  if (gameState.status === 'completed') {
    const accuracy =
      gameState.totalRounds > 0
        ? Math.round((gameState.correctCount / gameState.totalRounds) * 100)
        : 0;

    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: colors.background }]}
        edges={['bottom', 'left', 'right']}
      >
        <StatusBar style="light" />
        <CurvedHeader radius="inner">
          <Text
            accessibilityRole="header"
            style={[
              styles.completedHeaderTitle,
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
              styles.completedHeaderSub,
              {
                color: colors.headerSubtleText,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            {`${definition.title} · Nivel ${config.difficulty}`}
          </Text>
        </CurvedHeader>

        <View style={styles.completedBody}>
          <View
            style={[
              styles.completedCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth,
              },
            ]}
          >
            <View style={[styles.doneIcon, { backgroundColor: colors.successSoft }]}>
              <CheckCircle size={30} color={colors.success} weight="fill" />
            </View>
            <Text
              style={[
                styles.doneTitle,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                },
              ]}
            >
              {config.gameMode === 'ADIVINA_SENA'
                ? `${gameState.correctCount} de ${gameState.totalRounds} aciertos (${accuracy} %)`
                : 'Flujo de cierre verificado'}
            </Text>
            <Text
              style={[
                styles.doneDesc,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                },
              ]}
            >
              La pantalla definitiva de Resumen de Resultados (2.3) y el guardado offline en @offline_sync_queue se conectan en el subpaso 6.2.7.
            </Text>
          </View>

          <PrimaryButton label="Jugar otra vez" onPress={handleRestartRound} />
          <SecondaryButton label="Volver a Practicar" onPress={handleReturnToHub} />
        </View>
      </SafeAreaView>
    );
  }

  const lastAttempt = gameState.attempts[gameState.attempts.length - 1];
  const usedPoolNotice =
    guessDeck?.fallbackReason ??
    (poolResult.usedPoolFallback ? poolResult.fallbackReason : undefined);

  const feedbackCustomDetail =
    config.gameMode === 'ADIVINA_SENA' &&
    lastAttempt &&
    lastAttempt.resultado !== 'ACIERTO'
      ? `Respuesta correcta: «${lastAttempt.correctAnswerLabel}». Puedes observarla a 0.5× o continuar.`
      : undefined;

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['bottom', 'left', 'right']}
    >
      <StatusBar style="dark" />

      <GameHeaderBar
        title={definition.title}
        currentRound={gameState.currentIndex + 1}
        totalRounds={gameState.totalRounds}
        correctCount={gameState.correctCount}
        withTimer={config.withTimer}
        secondsLeft={timer.secondsLeft}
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
        <View style={styles.body}>
          {usedPoolNotice ? (
            <MultichannelFeedback tone="info" message={usedPoolNotice} />
          ) : null}

          <GameBoardDispatcher
            mode={config.gameMode}
            difficulty={config.difficulty}
            currentSign={currentSign}
            guessQuestion={currentGuessQuestion}
            isFeedbackPhase={gameState.status === 'feedback'}
            outcome={lastAttempt?.resultado ?? null}
            selectedOptionId={selectedOptionId}
            onSelectGuessOption={handleSelectGuessOption}
            onSimulateRoundComplete={handleSimulateRoundComplete}
          />
        </View>
      </ScrollView>

      <ConstructiveFeedbackFooter
        visible={gameState.status === 'feedback' && Boolean(lastAttempt)}
        outcome={lastAttempt?.resultado ?? 'ACIERTO'}
        correctAnswerLabel={lastAttempt?.correctAnswerLabel ?? ''}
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
  completedHeaderTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  completedHeaderSub: {
    fontFamily: FONT_FAMILY.medium,
  },
  completedBody: {
    flex: 1,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xl,
    gap: SPACING.md,
  },
  completedCard: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  doneIcon: {
    width: 56,
    height: 56,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneTitle: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  doneDesc: {
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.body,
  },
});
