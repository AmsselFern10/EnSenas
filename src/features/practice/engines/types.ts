import type { Sena } from '@/data/supabase/types';
import type {
  GameDifficulty,
  PracticeActivityMode,
  QuestionCount,
  TimerSeconds,
} from '../constants/practiceModes';
import type { PreGameFilterScope } from '../utils/preGameConfig';

export type AttemptOutcome = 'ACIERTO' | 'FALLO' | 'TIMEOUT';

export type ActiveGameStatus =
  | 'ready'
  | 'playing'
  | 'feedback'
  | 'completed'
  | 'empty';

export interface EngineBuildConfig {
  mode: PracticeActivityMode;
  signs: readonly Sena[];
  allSigns: readonly Sena[];
  favoriteIds: readonly string[];
  filterScope: PreGameFilterScope;
  categoryId?: string;
  questionCount: QuestionCount;
  difficulty: GameDifficulty;
  fillWithAll: boolean;
  withTimer: boolean;
  timerSeconds: TimerSeconds;
  seed?: number | string;
}

export interface RoundAttemptRecord {
  senaId: string;
  glosa: string;
  resultado: AttemptOutcome;
  tiempoMs: number;
  correctAnswerLabel: string;
  selectedAnswerLabel?: string;
  isReviewCandidate: boolean;
}

export interface ActiveGameState {
  status: ActiveGameStatus;
  currentIndex: number;
  totalRounds: number;
  correctCount: number;
  attempts: RoundAttemptRecord[];
  usedDifficultyFallback: boolean;
}

export interface EngineBuildResult<TQuestion> {
  questions: TQuestion[];
  usedDifficultyFallback: boolean;
  usedPoolFallback: boolean;
  fallbackReason?: string;
}
