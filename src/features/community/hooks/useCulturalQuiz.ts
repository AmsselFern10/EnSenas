import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { CulturalQuizQuestion } from '../types';
import {
  buildCulturalQuizAttempt,
  type CulturalQuizAttempt,
  culturalQuizReducer,
  evaluateQuizOption,
  INITIAL_CULTURAL_QUIZ_STATE,
  type QuizAttemptAnswerRecord,
  type QuizAttemptQuestion,
  type QuizOptionEvaluation,
} from '../utils/culturalQuiz';

export interface UseCulturalQuizOptions {
  sectionSlug: string;
  quizBank: readonly CulturalQuizQuestion[];
  loading?: boolean;
  onSaveResult?: (slug: string, score: number, total: number) => Promise<void> | void;
  onProgressChange?: (inProgress: boolean) => void;
}

export interface CulturalQuizController {
  phase: ReturnType<typeof culturalQuizReducer>['phase'];
  attempt: CulturalQuizAttempt | null;
  currentIndex: number;
  selectedOptionId: string | null;
  isAnswered: boolean;
  correctCount: number;
  answers: readonly QuizAttemptAnswerRecord[];
  wrongAnswers: readonly QuizAttemptAnswerRecord[];
  lastResult: { score: number; total: number } | null;
  currentQuestion: QuizAttemptQuestion | null;
  evaluation: QuizOptionEvaluation | null;
  quizNotice: string | null;
  resetNonce: number;
  startNewAttempt: () => void;
  selectOption: (optionId: string) => void;
  next: () => void;
}

export function useCulturalQuiz({
  sectionSlug,
  quizBank,
  loading = false,
  onSaveResult,
  onProgressChange,
}: UseCulturalQuizOptions): CulturalQuizController {
  const [state, dispatch] = useReducer(
    culturalQuizReducer,
    INITIAL_CULTURAL_QUIZ_STATE,
  );
  const [quizNotice, setQuizNotice] = useState<string | null>(null);
  const [resetNonce, setResetNonce] = useState(0);

  const mountedRef = useRef(true);
  const saveLockRef = useRef(false);
  const startLockRef = useRef(false);
  const autoStartedRef = useRef(false);
  const attemptNumberRef = useRef(0);
  const previousSignatureRef = useRef<string | null>(null);
  const seenSourceIdsRef = useRef<string[]>([]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        setResetNonce((prev) => prev + 1);
      }
    });
    return () => subscription.remove();
  }, []);

  const startNewAttempt = useCallback(() => {
    if (startLockRef.current) return;
    startLockRef.current = true;

    const nextAttemptNumber = attemptNumberRef.current + 1;
    const bankSize = quizBank.length;
    const seenIds = seenSourceIdsRef.current;
    // Si ya se cubrieron casi todas las preguntas, reiniciar el ciclo conservando la última ronda
    const excludeSourceIds =
      seenIds.length >= bankSize && bankSize > 0 ? [] : seenIds;

    const nextAttempt = buildCulturalQuizAttempt({
      sectionSlug,
      bank: quizBank,
      previousSignature: previousSignatureRef.current,
      excludeSourceIds,
      attemptNumber: nextAttemptNumber,
    });

    if (nextAttempt.questions.length === 0) {
      setQuizNotice(
        'No pudimos preparar el quiz en este momento. Inténtalo de nuevo más tarde.',
      );
      dispatch({ type: 'START_ERROR' });
      startLockRef.current = false;
      return;
    }

    const addedIds = nextAttempt.questions.map((q) => q.sourceId);
    const mergedSeen = new Set([...excludeSourceIds, ...addedIds]);
    seenSourceIdsRef.current = Array.from(mergedSeen);
    attemptNumberRef.current = nextAttemptNumber;
    previousSignatureRef.current = nextAttempt.signature;
    saveLockRef.current = false;
    setQuizNotice(null);
    dispatch({ type: 'START', attempt: nextAttempt });
    startLockRef.current = false;
  }, [quizBank, sectionSlug]);

  const lastSlugRef = useRef(sectionSlug);
  useEffect(() => {
    if (lastSlugRef.current === sectionSlug) return;
    lastSlugRef.current = sectionSlug;
    autoStartedRef.current = false;
    attemptNumberRef.current = 0;
    previousSignatureRef.current = null;
    seenSourceIdsRef.current = [];
    saveLockRef.current = false;
    setQuizNotice(null);
  }, [sectionSlug]);

  useEffect(() => {
    if (loading || autoStartedRef.current) return;
    autoStartedRef.current = true;
    startNewAttempt();
  }, [loading, startNewAttempt]);

  useEffect(() => {
    const hasProgressInCourse =
      state.phase === 'active' &&
      (state.currentIndex > 0 || state.isAnswered || state.correctCount > 0);
    onProgressChange?.(hasProgressInCourse);
  }, [
    onProgressChange,
    state.correctCount,
    state.currentIndex,
    state.isAnswered,
    state.phase,
  ]);

  useEffect(() => {
    return () => {
      onProgressChange?.(false);
    };
  }, [onProgressChange]);

  useEffect(() => {
    if (
      state.phase !== 'completed' ||
      !state.lastResult ||
      saveLockRef.current
    ) {
      return;
    }
    saveLockRef.current = true;
    const result = state.lastResult;
    void Promise.resolve(
      onSaveResult?.(sectionSlug, result.score, result.total),
    )
      .then(() => {
        if (mountedRef.current) {
          setQuizNotice('Tu resultado quedó guardado en este dispositivo.');
        }
      })
      .catch(() => {
        if (mountedRef.current) {
          setQuizNotice(
            'No pudimos guardar tu resultado en este momento, pero puedes seguir practicando.',
          );
        }
      });
  }, [onSaveResult, sectionSlug, state.lastResult, state.phase]);

  const currentQuestion = useMemo(
    () => state.attempt?.questions[state.currentIndex] ?? null,
    [state.attempt, state.currentIndex],
  );

  const evaluation = useMemo(
    () =>
      currentQuestion && state.selectedOptionId
        ? evaluateQuizOption(currentQuestion, state.selectedOptionId)
        : null,
    [currentQuestion, state.selectedOptionId],
  );

  const selectOption = useCallback((optionId: string) => {
    dispatch({ type: 'SELECT_OPTION', optionId });
  }, []);

  const next = useCallback(() => {
    dispatch({ type: 'NEXT' });
  }, []);

  const wrongAnswers = useMemo(
    () => state.answers.filter((item) => !item.isCorrect),
    [state.answers],
  );

  return {
    phase: state.phase,
    attempt: state.attempt,
    currentIndex: state.currentIndex,
    selectedOptionId: state.selectedOptionId,
    isAnswered: state.isAnswered,
    correctCount: state.correctCount,
    answers: state.answers,
    wrongAnswers,
    lastResult: state.lastResult,
    currentQuestion,
    evaluation,
    quizNotice,
    resetNonce,
    startNewAttempt,
    selectOption,
    next,
  };
}
