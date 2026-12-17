export {
  DEFAULT_GAME_DIFFICULTY,
  DEFAULT_QUESTION_COUNT,
  DIFFICULTY_OPTIONS,
  type DifficultyOption,
  type GameDifficulty,
  LESSON_ROADMAP_PREVIEW,
  type LessonRoadmapNode,
  MINIGAME_DEFINITIONS,
  type MinigameDefinition,
  PRACTICE_HUB_CONSTANTS,
  type PracticeActivityMode,
  QUESTION_COUNT_OPTIONS,
  type QuestionCount,
  type TimerSeconds,
} from './constants/practiceModes';
export {
  ConstructiveFeedbackFooter,
} from './components/ConstructiveFeedbackFooter';
export {
  GameBoardDispatcher,
  type GameBoardSlotProps,
} from './components/GameBoardDispatcher';
export { GameHeaderBar } from './components/GameHeaderBar';
export {
  SignMediaPresenter,
  type SignPresenterMediaMode,
} from './components/SignMediaPresenter';
export {
  buildGuessSignDeck,
  evaluateGuessSignAnswer,
  type GuessSignHintData,
  type GuessSignOption,
  type GuessSignQuestion,
  resolveReadableSignLabel,
} from './engines/guessSignEngine';
export {
  type ActiveGameState,
  type ActiveGameStatus,
  type AttemptOutcome,
  type EngineBuildConfig,
  type EngineBuildResult,
  type RoundAttemptRecord,
} from './engines/types';
export {
  createSeededRng,
  pickDistractorsSameOrAny,
  type PickDistractorsResult,
  selectSignPool,
  type SelectSignPoolResult,
  shuffleItems,
  type SeededRng,
} from './engines/utils';
export {
  type PracticeHubSegment,
  usePracticeHub,
} from './hooks/usePracticeHub';
export {
  useGameTimer,
  type UseGameTimerOptions,
  type UseGameTimerResult,
} from './hooks/useGameTimer';
export {
  ActiveGameScreen,
  type ActiveGameScreenProps,
} from './screens/ActiveGameScreen';
export {
  CameraPracticePlaceholderScreen,
  type CameraPracticeMode,
  type CameraPracticePlaceholderScreenProps,
} from './screens/CameraPracticePlaceholderScreen';
export {
  PracticeHubScreen,
  type PracticeHubScreenProps,
} from './screens/PracticeHubScreen';
export {
  buildCameraHref,
  buildGameHref,
  buildGameRouteConfig,
  type BuildGameRouteInput,
  type CameraCategoryEntry,
  type CameraRouteConfig,
  evaluatePreGamePool,
  type EvaluatePreGamePoolInput,
  type GameRouteConfig,
  getCameraEligibleCategories,
  getDifficultyOption,
  getMinigameDefinition,
  getRequiredSignCount,
  getTimerSecondsForDifficulty,
  isPracticeActivityMode,
  parseBooleanFlag,
  parseDifficulty,
  parseFilterScope,
  parseGameRouteParams,
  parseQuestionCount,
  type PreGameFilterScope,
  type PreGamePoolEvaluation,
} from './utils/preGameConfig';
