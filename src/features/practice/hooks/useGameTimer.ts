import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

export interface UseGameTimerOptions {
  enabled: boolean;
  totalSeconds: number;
  paused: boolean;
  roundKey: string | number;
  onTimeout: () => void;
}

export interface UseGameTimerResult {
  secondsLeft: number;
  progressRatio: number;
  elapsedMs: number;
  getElapsedMs: () => number;
  resetTimer: () => void;
}

/**
 * Temporizador pausable para Juego Activo 2.2:
 * - Se detiene en estado de retroalimentación, confirmación inline de salida
 *   y cuando la app pasa a segundo plano (AppState !== 'active').
 * - Garantiza disparar `onTimeout` una única vez por ronda al llegar a 0 s.
 */
export function useGameTimer({
  enabled,
  totalSeconds,
  paused,
  roundKey,
  onTimeout,
}: UseGameTimerOptions): UseGameTimerResult {
  const safeTotal = Math.max(1, totalSeconds);
  const [secondsLeft, setSecondsLeft] = useState<number>(safeTotal);
  const [isForeground, setIsForeground] = useState<boolean>(
    AppState.currentState === 'active',
  );

  const onTimeoutRef = useRef(onTimeout);
  onTimeoutRef.current = onTimeout;

  const timedOutRef = useRef(false);
  const activeMsRef = useRef(0);
  const lastTickAtRef = useRef<number>(Date.now());

  const resetTimer = useCallback(() => {
    timedOutRef.current = false;
    activeMsRef.current = 0;
    lastTickAtRef.current = Date.now();
    setSecondsLeft(safeTotal);
  }, [safeTotal]);

  useEffect(() => {
    resetTimer();
  }, [roundKey, resetTimer]);

  useEffect(() => {
    const subscription = AppState.addEventListener(
      'change',
      (nextState: AppStateStatus) => {
        const active = nextState === 'active';
        if (active) {
          lastTickAtRef.current = Date.now();
        }
        setIsForeground(active);
      },
    );
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!enabled || paused || !isForeground) {
      return;
    }

    lastTickAtRef.current = Date.now();
    const intervalId = setInterval(() => {
      const now = Date.now();
      const delta = Math.max(0, now - lastTickAtRef.current);
      lastTickAtRef.current = now;
      activeMsRef.current += delta;

      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (!timedOutRef.current) {
            timedOutRef.current = true;
            queueMicrotask(() => {
              onTimeoutRef.current();
            });
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      const now = Date.now();
      activeMsRef.current += Math.max(0, now - lastTickAtRef.current);
      lastTickAtRef.current = now;
      clearInterval(intervalId);
    };
  }, [enabled, paused, isForeground]);

  const liveDeltaMs =
    enabled && !paused && isForeground
      ? Math.max(0, Date.now() - lastTickAtRef.current)
      : 0;
  const elapsedMs = enabled
    ? Math.min(safeTotal * 1000, Math.max(0, activeMsRef.current + liveDeltaMs))
    : Math.max(0, Date.now() - lastTickAtRef.current);

  const stateRef = useRef({ enabled, paused, isForeground, safeTotal });
  stateRef.current = { enabled, paused, isForeground, safeTotal };

  const getElapsedMs = useCallback((): number => {
    const {
      enabled: isEnabled,
      paused: isPaused,
      isForeground: inForeground,
      safeTotal: total,
    } = stateRef.current;
    const delta =
      isEnabled && !isPaused && inForeground
        ? Math.max(0, Date.now() - lastTickAtRef.current)
        : 0;
    return isEnabled
      ? Math.min(total * 1000, Math.max(0, activeMsRef.current + delta))
      : Math.max(0, Date.now() - lastTickAtRef.current);
  }, []);

  const progressRatio = enabled
    ? Math.max(0, Math.min(1, secondsLeft / safeTotal))
    : 1;

  return {
    secondsLeft,
    progressRatio,
    elapsedMs,
    getElapsedMs,
    resetTimer,
  };
}
