import {
  isCameraEnabledCategoryName,
  type CameraPracticeMode,
} from '@/ai/contract';
import type { Categoria, MultimediaSena, Sena } from '@/data/supabase/types';
import { normalizeSearchText } from '@/utils/text';
import {
  isAlphabetLetterEntry,
  tokenizeLsnWord,
} from '../engines/fingerspellingEngine';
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
  multimedia?: readonly MultimediaSena[];
}

export interface PreGamePoolEvaluation {
  availableCount: number;
  requiredCount: number;
  isInsufficient: boolean;
  missingCount: number;
  allAvailableCount: number;
  canFillWithAll: boolean;
  poolSigns: Sena[];
  mediaReadyCount?: number;
  hasUsableMedia?: boolean;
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
 * Filtra únicamente categorías activas de la lista oficial de 5 categorías
 * que poseen al menos una seña activa con `soporta_camara === true` para la
 * hoja 2.0C (sin Modo Libre).
 */
export function getCameraEligibleCategories(
  categorias: readonly Categoria[],
  senas: readonly Sena[],
): CameraCategoryEntry[] {
  const countByCategory = new Map<string, number>();

  for (const sena of senas) {
    if (sena.activo !== true || sena.soporta_camara !== true) continue;
    countByCategory.set(
      sena.categoria_id,
      (countByCategory.get(sena.categoria_id) ?? 0) + 1,
    );
  }

  return categorias
    .filter(
      (cat) =>
        cat.activo === true &&
        isCameraEnabledCategoryName(cat.nombre) &&
        (countByCategory.get(cat.id) ?? 0) > 0,
    )
    .slice()
    .sort((a, b) => a.orden - b.orden)
    .map((category) => ({
      category,
      signCount: countByCategory.get(category.id) ?? 0,
    }));
}

export function isCameraCategoryEligible(
  category: Categoria,
  senas: readonly Sena[],
): boolean {
  if (category.activo !== true || !isCameraEnabledCategoryName(category.nombre)) {
    return false;
  }
  return senas.some(
    (sena) =>
      sena.activo === true &&
      sena.categoria_id === category.id &&
      sena.soporta_camara === true,
  );
}

export function isCameraSignEligible(
  sena: Sena,
  categorias: readonly Categoria[],
): boolean {
  if (sena.activo !== true || sena.soporta_camara !== true) return false;
  const category = categorias.find(
    (cat) => cat.id === sena.categoria_id && cat.activo === true,
  );
  return Boolean(
    category &&
      isCameraEnabledCategoryName(category.nombre) &&
      isCameraCategoryEligible(category, [sena]),
  );
}

export function parseCameraPracticeMode(raw?: unknown): CameraPracticeMode {
  if (raw === 'category' || raw === 'spelling' || raw === 'sign') {
    return raw;
  }
  return 'sign';
}

export type CameraAccessBlockReason =
  | 'loading'
  | 'category_not_found'
  | 'category_not_enabled'
  | 'category_no_camera_signs'
  | 'sign_not_found'
  | 'sign_not_enabled';

export type CameraAccessResult =
  | {
      allowed: true;
      mode: CameraPracticeMode;
      category: Categoria;
      sign: Sena | null;
      displayGlosa: string;
    }
  | {
      allowed: false;
      mode: CameraPracticeMode;
      reason: CameraAccessBlockReason;
    };

export interface ResolveCameraAccessInput {
  mode?: string;
  categoryId?: string;
  senaId?: string;
  glosa?: string;
  categorias: readonly Categoria[];
  senas: readonly Sena[];
  hydrated: boolean;
}

/**
 * Valida que una ruta de cámara apunte a una categoría oficial habilitada y,
 * cuando aplica, a una seña activa con `soporta_camara === true`.
 */
export function resolveCameraAccess({
  mode,
  categoryId,
  senaId,
  glosa,
  categorias,
  senas,
  hydrated,
}: ResolveCameraAccessInput): CameraAccessResult {
  const resolvedMode = parseCameraPracticeMode(mode);
  if (!hydrated) {
    return { allowed: false, mode: resolvedMode, reason: 'loading' };
  }
  const cleanGlosa = typeof glosa === 'string' ? glosa.trim().toUpperCase() : '';

  if (resolvedMode === 'sign') {
    const cleanSignId = typeof senaId === 'string' ? senaId.trim() : '';
    const sign = cleanSignId
      ? senas.find((item) => item.id === cleanSignId && item.activo === true) ??
        null
      : null;
    if (!sign) {
      return { allowed: false, mode: resolvedMode, reason: 'sign_not_found' };
    }
    const category = categorias.find(
      (cat) => cat.id === sign.categoria_id && cat.activo === true,
    );
    if (!category) {
      return { allowed: false, mode: resolvedMode, reason: 'category_not_found' };
    }
    if (
      sign.soporta_camara !== true ||
      !isCameraCategoryEligible(category, senas)
    ) {
      return {
        allowed: false,
        mode: resolvedMode,
        reason: 'sign_not_enabled',
      };
    }
    return {
      allowed: true,
      mode: resolvedMode,
      category,
      sign,
      displayGlosa:
        cleanGlosa || sign.glosa.trim().toUpperCase() || 'PRÁCTICA CON CÁMARA',
    };
  }

  if (resolvedMode === 'spelling') {
    const category = categorias.find(
      (cat) =>
        cat.activo === true &&
        normalizeSearchText(cat.nombre) === 'alfabeto' &&
        isCameraEnabledCategoryName(cat.nombre),
    );
    if (!category) {
      return {
        allowed: false,
        mode: resolvedMode,
        reason: 'category_not_enabled',
      };
    }
    if (!isCameraCategoryEligible(category, senas)) {
      return {
        allowed: false,
        mode: resolvedMode,
        reason: 'category_no_camera_signs',
      };
    }
    return {
      allowed: true,
      mode: resolvedMode,
      category,
      sign: null,
      displayGlosa: cleanGlosa || 'DELETREO LSN',
    };
  }

  const cleanCategoryId = typeof categoryId === 'string' ? categoryId.trim() : '';
  const category = cleanCategoryId
    ? categorias.find((cat) => cat.id === cleanCategoryId) ?? null
    : null;
  if (!category || category.activo !== true) {
    return { allowed: false, mode: resolvedMode, reason: 'category_not_found' };
  }
  if (!isCameraEnabledCategoryName(category.nombre)) {
    return {
      allowed: false,
      mode: resolvedMode,
      reason: 'category_not_enabled',
    };
  }
  if (!isCameraCategoryEligible(category, senas)) {
    return {
      allowed: false,
      mode: resolvedMode,
      reason: 'category_no_camera_signs',
    };
  }
  return {
    allowed: true,
    mode: resolvedMode,
    category,
    sign: null,
    displayGlosa: cleanGlosa || category.nombre.toUpperCase(),
  };
}

export function evaluatePreGamePool({
  mode,
  difficulty = DEFAULT_GAME_DIFFICULTY,
  filterScope,
  categoryId,
  senas,
  categorias,
  favorites,
  multimedia,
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

  let eligibleForMode = poolSigns;
  let allEligibleForMode = allEligibleSigns;
  if (mode === 'DACTILOLOGIA_ORDEN') {
    const isSpellable = (sena: Sena) =>
      !isAlphabetLetterEntry(sena) && tokenizeLsnWord(sena.glosa).length >= 2;
    eligibleForMode = poolSigns.filter(isSpellable);
    allEligibleForMode = allEligibleSigns.filter(isSpellable);
  }

  const requiredCount = getRequiredSignCount(mode, difficulty);
  const availableCount = eligibleForMode.length;
  const allAvailableCount = allEligibleForMode.length;
  const isInsufficient = availableCount < requiredCount;
  const missingCount = Math.max(0, requiredCount - availableCount);
  const canFillWithAll = allAvailableCount >= requiredCount;

  let mediaReadyCount = 0;
  if (Array.isArray(multimedia) && multimedia.length > 0) {
    const activeMediaSignIds = new Set(
      multimedia
        .filter((item) => item.activo && !item.es_referencial)
        .map((item) => item.sena_id),
    );
    mediaReadyCount = poolSigns.filter((sena) =>
      activeMediaSignIds.has(sena.id),
    ).length;
  }

  return {
    availableCount,
    requiredCount,
    isInsufficient,
    missingCount,
    allAvailableCount,
    canFillWithAll,
    poolSigns,
    ...(Array.isArray(multimedia)
      ? {
          mediaReadyCount,
          hasUsableMedia: mediaReadyCount > 0,
        }
      : {}),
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
