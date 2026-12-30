export {
  DEFAULT_GAME_DIFFICULTY,
  DEFAULT_QUESTION_COUNT,
  DIFFICULTY_OPTIONS,
  type DifficultyOption,
  FILTERED_QUESTION_COUNT_OPTIONS,
  type GameDifficulty,
  LESSON_ROADMAP_PREVIEW,
  type LessonRoadmapNode,
  MINIGAME_DEFINITIONS,
  type MinigameDefinition,
  type PracticeActivityMode,
  QUESTION_COUNT_OPTIONS,
  type QuestionCount,
  type TimerSeconds,
} from './constants/practiceModes';
export {
  CameraCategorySheet,
} from './components/CameraCategorySheet';
export {
  ConstructiveFeedbackFooter,
} from './components/ConstructiveFeedbackFooter';
export {
  buildResultsCorrectItems,
  buildResultsReviewItems,
  ResultsSummaryView,
  type ResultsReviewSignItem,
  type ResultsSummaryViewProps,
} from './components/ResultsSummaryView';
export {
  GameBoardDispatcher,
  type GameBoardSlotProps,
} from './components/GameBoardDispatcher';
export { GameHeaderBar } from './components/GameHeaderBar';
export {
  buildMediaFallbackChain,
  SignMediaPresenter,
  type ResolvedMediaCandidate,
  type SignMediaLoadState,
  type SignMediaPresenterProps,
  type SignPresenterMediaMode,
} from './components/SignMediaPresenter';
export {
  StreakDetailModal,
  type StreakDetailModalProps,
} from './components/StreakDetailModal';
export {
  buildFingerspellingDeck,
  evaluateFingerspellingAnswer,
  type FingerspellingDirection,
  type FingerspellingHintData,
  type FingerspellingQuestion,
  isAlphabetLetterEntry,
  type LetterPlacementValidation,
  normalizeFingerspellingWord,
  type SpellingTile,
  tokenizeLsnWord,
  validateLetterPlacement,
} from './engines/fingerspellingEngine';
export {
  buildGuessSignDeck,
  evaluateGuessSignAnswer,
  type GuessSignHintData,
  type GuessSignOption,
  type GuessSignQuestion,
  resolveReadableSignLabel,
} from './engines/guessSignEngine';
export {
  buildMatchPairsDeck,
  evaluatePairSelection,
  formatPairSummary,
  getPairLabelTexts,
  type MatchCard,
  type MatchCardVariant,
  type MatchPairEntry,
  type MatchPairsBuildOptions,
  type MatchPairsRound,
  type MatchRoundType,
  type PairLabelTexts,
  type PairSelectionEvaluation,
  summarizeBoardAttempts,
} from './engines/matchPairsEngine';
export {
  buildOddOneOutDeck,
  evaluateOddOneOutAnswer,
  type OddOneOutCriterionKind,
  type OddOneOutHintData,
  type OddOneOutOption,
  type OddOneOutQuestion,
} from './engines/oddOneOutEngine';
export {
  buildReverseAssociationDeck,
  evaluateReverseAssociationAnswer,
  getStimulusDisplayTexts,
  type ReverseAssociationHintData,
  type ReverseAssociationOption,
  type ReverseAssociationQuestion,
  type ReverseAssociationStimulus,
} from './engines/reverseAssociationEngine';
export {
  buildTrueFalseDeck,
  evaluateTrueFalseAnswer,
  formatClaimSummary,
  getClaimDisplayTexts,
  type TrueFalseClaimDisplay,
  type TrueFalseHintData,
  type TrueFalseQuestion,
} from './engines/trueFalseEngine';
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
  resolveEngineRoundCount,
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
  buildCompletedPracticeEvent,
  computeStreakUpdate,
  createGamePersistenceGuard,
  type BuildCompletedPracticeEventInput,
  type GamePersistenceGuard,
  type GamePersistenceResult,
  type GamePersistenceSnapshot,
  persistCompletedPracticeSession,
  type PersistCompletedPracticeSessionInput,
  resolveManaguaDateKey,
  runCompletionPersistenceOnce,
  type StreakState,
  type StreakUpdateReason,
  type StreakUpdateResult,
  useGamePersistence,
  type UseGamePersistenceParams,
} from './hooks/useGamePersistence';
export {
  useGameTimer,
  type UseGameTimerOptions,
  type UseGameTimerResult,
} from './hooks/useGameTimer';
export {
  ActiveGameScreen,
  type ActiveGameScreenProps,
} from './screens/ActiveGameScreen';
export type { CameraPracticeMode } from '@/ai/contract';
export {
  CameraHudOverlay,
  type CameraHudOverlayProps,
} from './components/CameraHudOverlay';
export {
  ConfidenceProgressBar,
  type ConfidenceProgressBarProps,
} from './components/ConfidenceProgressBar';
export {
  HAND_CONNECTIONS,
  HandLandmarksOverlay,
  type HandLandmarksOverlayProps,
} from './components/HandLandmarksOverlay';
export {
  SpellingBufferBar,
  type SpellingBufferBarProps,
} from './components/SpellingBufferBar';
export {
  type CameraModelPlan,
  formatCameraModeSubtitle,
  formatDisplayGlosa,
  formatModelSourceBadge,
  hasTrainedCameraModel,
  normalizeGlosaForMatch,
  resolveCameraModelPlan,
} from './utils/cameraSessionConfig';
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
  getAllowedQuestionCounts,
  getCameraEligibleCategories,
  getDifficultyOption,
  getMinigameDefinition,
  getRequiredSignCount,
  getTimerSecondsForDifficulty,
  isCameraCategoryEligible,
  isCameraSignEligible,
  isPracticeActivityMode,
  parseBooleanFlag,
  parseCameraPracticeMode,
  parseDifficulty,
  parseFilterScope,
  parseGameRouteParams,
  parseQuestionCount,
  type PreGameFilterScope,
  type PreGamePoolEvaluation,
  resolveCameraAccess,
  type CameraAccessBlockReason,
  type CameraAccessResult,
  type ResolveCameraAccessInput,
} from './utils/preGameConfig';
export {
  type ResolveStreakStatusInput,
  resolveStreakStatus,
  type StreakImageFileName,
  type StreakStatusInfo,
  type StreakStatusKey,
} from './utils/streakStatus';
