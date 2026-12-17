import type { Categoria, Sena } from '@/data/supabase/types';
import {
  DEFAULT_GAME_DIFFICULTY,
  DEFAULT_QUESTION_COUNT,
  DIFFICULTY_OPTIONS,
  FILTERED_QUESTION_COUNT_OPTIONS,
  type GameDifficulty,
  MINIGAME_DEFINITIONS,
  type MinigameDefinition,
  type PracticeActivityMode,
  QUESTION_COUNT_OPTIONS,
  type QuestionCount,
  type TimerSeconds,
} from '../constants/practiceModes';

export type PreGameFilterScope = 'ALL' | 'FAVORITES' | 'CATEGORY';

export interface CameraCategoryEntry {
  category: Categoria;
  signCount: number;
}

export interface EvaluatePreGamePoolInput {
  mode: PracticeActivityMode;
  difficulty?: GameDifficulty;
  filterScope: PreGameFilterScope;
  categoryId?: string;
  senas: readonly Sena[];
  categorias: readonly Categoria[];
  favorites: readonly string[];
}

export interface PreGamePoolEvaluation {
  availableCount: number;
  requiredCount: number;
  isInsufficient: boolean;
  missingCount: number;
  allAvailableCount: number;
  canFillWithAll: boolean;
  poolSigns: Sena[];
}

export interface CameraRouteConfig {
  mode: 'category' | 'sign' | 'spelling';
  categoryId?: string;
  senaId?: string;
  glosa?: string;
}

export interface GameRouteConfig {
  gameMode: PracticeActivityMode;
  filterScope: PreGameFilterScope;
  categoryId?: string;
  questionCount: QuestionCount;
  difficulty: GameDifficulty;
  withTimer: boolean;
  timerSeconds: TimerSeconds;
  fillWithAll: boolean;
}

export function isPracticeActivityMode(value: unknown): value is PracticeActivityMode {
  return (
    typeof value === 'string' &&
    MINIGAME_DEFINITIONS.some((def) => def.code === value)
  );
}

export function getMinigameDefinition(
  mode: PracticeActivityMode,
): MinigameDefinition {
  return (
    MINIGAME_DEFINITIONS.find((def) => def.code === mode) ??
    MINIGAME_DEFINITIONS[0]
  );
}

/**
 * Normaliza la dificultad local; ante cualquier valor ausente o inválido
 * devuelve `'MEDIO'` (estándar MVP).
 */
export function parseDifficulty(raw?: unknown): GameDifficulty {
  if (raw === 'FACIL' || raw === 'MEDIO' || raw === 'DIFICIL') {
    return raw;
  }
  return DEFAULT_GAME_DIFFICULTY;
}

export function getTimerSecondsForDifficulty(
  difficulty: GameDifficulty,
): TimerSeconds {
  const found = DIFFICULTY_OPTIONS.find((opt) => opt.value === difficulty);
  return found?.timerSeconds ?? 15;
}

export function getDifficultyOption(difficulty: GameDifficulty) {
  return (
    DIFFICULTY_OPTIONS.find((opt) => opt.value === difficulty) ??
    DIFFICULTY_OPTIONS[1]
  );
}

/**
 * Calcula el mínimo de señas requerido según el modo y la dificultad local:
 * - ADIVINA_SENA / ASOCIACION_INVERSA: 3 en FACIL, 4 en MEDIO / DIFICIL.
 * - EMPAREJA_SENA: 3 en FACIL / MEDIO, 4 en DIFICIL.
 * - VERDADERO_FALSO: 2 · SELECCIONA_DIFERENTE: 4 · DACTILOLOGIA_ORDEN: 1.
 */
export function getRequiredSignCount(
  mode: PracticeActivityMode,
  difficulty: GameDifficulty = DEFAULT_GAME_DIFFICULTY,
): number {
  switch (mode) {
    case 'ADIVINA_SENA':
    case 'ASOCIACION_INVERSA':
      return difficulty === 'FACIL' ? 3 : 4;
    case 'EMPAREJA_SENA':
      return difficulty === 'DIFICIL' ? 4 : 3;
    case 'VERDADERO_FALSO':
      return 2;
    case 'SELECCIONA_DIFERENTE':
      return 4;
    case 'DACTILOLOGIA_ORDEN':
      return 1;
  }
}

/**
 * Filtra únicamente categorías activas que poseen al menos una seña activa
 * con `soporta_camara === true` para la hoja 2.0C (sin Modo Libre).
 */
export function getCameraEligibleCategories(
  categorias: readonly Categoria[],
  senas: readonly Sena[],
): CameraCategoryEntry[] {
  const countByCategory = new Map<string, number>();

  for (const sena of senas) {
    if (!sena.activo || !sena.soporta_camara) continue;
    countByCategory.set(
      sena.categoria_id,
      (countByCategory.get(sena.categoria_id) ?? 0) + 1,
    );
  }

  return categorias
    .filter((cat) => cat.activo && (countByCategory.get(cat.id) ?? 0) > 0)
    .slice()
    .sort((a, b) => a.orden - b.orden)
    .map((category) => ({
      category,
      signCount: countByCategory.get(category.id) ?? 0,
    }));
}

export function evaluatePreGamePool({
  mode,
  difficulty = DEFAULT_GAME_DIFFICULTY,
  filterScope,
  categoryId,
  senas,
  categorias,
  favorites,
}: EvaluatePreGamePoolInput): PreGamePoolEvaluation {
  const activeCategoryIds = new Set(
    categorias.filter((cat) => cat.activo).map((cat) => cat.id),
  );
  const allEligibleSigns = senas.filter(
    (sena) => sena.activo && activeCategoryIds.has(sena.categoria_id),
  );
  const favoritesSet = new Set(favorites);

  let poolSigns: Sena[];
  if (filterScope === 'FAVORITES') {
    poolSigns = allEligibleSigns.filter((sena) => favoritesSet.has(sena.id));
  } else if (filterScope === 'CATEGORY') {
    poolSigns = categoryId
      ? allEligibleSigns.filter((sena) => sena.categoria_id === categoryId)
      : [];
  } else {
    poolSigns = allEligibleSigns;
  }

  const requiredCount = getRequiredSignCount(mode, difficulty);
  const availableCount = poolSigns.length;
  const allAvailableCount = allEligibleSigns.length;
  const isInsufficient = availableCount < requiredCount;
  const missingCount = Math.max(0, requiredCount - availableCount);
  const canFillWithAll = allAvailableCount >= requiredCount;

  return {
    availableCount,
    requiredCount,
    isInsufficient,
    missingCount,
    allAvailableCount,
    canFillWithAll,
    poolSigns,
  };
}

export function getAllowedQuestionCounts(
  filterScope: PreGameFilterScope,
): readonly QuestionCount[] {
  return filterScope === 'ALL'
    ? QUESTION_COUNT_OPTIONS
    : FILTERED_QUESTION_COUNT_OPTIONS;
}

export function parseQuestionCount(
  raw?: unknown,
  filterScope: PreGameFilterScope = 'ALL',
): QuestionCount {
  if (raw === 10 || raw === '10') {
    return filterScope === 'ALL' ? 10 : DEFAULT_QUESTION_COUNT;
  }
  if (raw === 6 || raw === '6') return 6;
  if (raw === 3 || raw === '3') return 3;
  return DEFAULT_QUESTION_COUNT;
}

export function parseBooleanFlag(raw?: unknown): boolean {
  return raw === true || raw === 'true' || raw === '1' || raw === 1;
}

export function parseFilterScope(raw?: unknown): PreGameFilterScope {
  if (raw === 'FAVORITES' || raw === 'CATEGORY' || raw === 'ALL') {
    return raw;
  }
  return 'ALL';
}

export function buildCameraHref(config: CameraRouteConfig): string {
  const query = new URLSearchParams();
  query.set('mode', config.mode);
  if (config.categoryId) query.set('categoryId', config.categoryId);
  if (config.senaId) query.set('senaId', config.senaId);
  if (config.glosa) query.set('glosa', config.glosa.trim().toUpperCase());
  return `/practice/camera?${query.toString()}`;
}

export interface BuildGameRouteInput {
  gameMode: PracticeActivityMode;
  filterScope: PreGameFilterScope;
  categoryId?: string;
  questionCount: QuestionCount;
  difficulty?: GameDifficulty;
  withTimer: boolean;
  fillWithAll?: boolean;
}

export function buildGameRouteConfig(input: BuildGameRouteInput): GameRouteConfig {
  const difficulty = parseDifficulty(input.difficulty);
  const timerSeconds = getTimerSecondsForDifficulty(difficulty);
  const filterScope = parseFilterScope(input.filterScope);

  return {
    gameMode: input.gameMode,
    filterScope,
    categoryId: filterScope === 'CATEGORY' ? input.categoryId : undefined,
    questionCount: parseQuestionCount(input.questionCount, filterScope),
    difficulty,
    withTimer: Boolean(input.withTimer),
    timerSeconds,
    fillWithAll: Boolean(input.fillWithAll),
  };
}

export function buildGameHref(input: BuildGameRouteInput): string {
  const config = buildGameRouteConfig(input);
  const query = new URLSearchParams();
  query.set('gameMode', config.gameMode);
  query.set('filterScope', config.filterScope);
  if (config.categoryId) {
    query.set('categoryId', config.categoryId);
  }
  query.set('questionCount', String(config.questionCount));
  query.set('difficulty', config.difficulty);
  query.set('withTimer', String(config.withTimer));
  query.set('timerSeconds', String(config.timerSeconds));
  if (config.fillWithAll) {
    query.set('fillWithAll', 'true');
  }
  return `/practice/game?${query.toString()}`;
}

export function parseGameRouteParams(params: {
  gameMode?: unknown;
  filterScope?: unknown;
  categoryId?: unknown;
  questionCount?: unknown;
  difficulty?: unknown;
  withTimer?: unknown;
  fillWithAll?: unknown;
}): GameRouteConfig {
  const gameMode: PracticeActivityMode = isPracticeActivityMode(params.gameMode)
    ? params.gameMode
    : 'ADIVINA_SENA';
  const filterScope = parseFilterScope(params.filterScope);
  const categoryId =
    filterScope === 'CATEGORY' && typeof params.categoryId === 'string' && params.categoryId.trim()
      ? params.categoryId.trim()
      : undefined;
  const difficulty = parseDifficulty(params.difficulty);
  const resolvedFilterScope: PreGameFilterScope =
    categoryId || filterScope !== 'CATEGORY' ? filterScope : 'ALL';

  return {
    gameMode,
    filterScope: resolvedFilterScope,
    categoryId,
    questionCount: parseQuestionCount(params.questionCount, resolvedFilterScope),
    difficulty,
    withTimer: parseBooleanFlag(params.withTimer),
    timerSeconds: getTimerSecondsForDifficulty(difficulty),
    fillWithAll: parseBooleanFlag(params.fillWithAll),
  };
}
