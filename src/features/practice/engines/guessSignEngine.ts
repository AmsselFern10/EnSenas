import type { Sena } from '@/data/supabase/types';
import {
  VIDEO_PLAYBACK_SPEEDS,
  type VideoPlaybackSpeed,
} from '@/core/constants';
import { normalizeSearchText } from '@/utils/text';
import type { EngineBuildConfig, EngineBuildResult, RoundAttemptRecord } from './types';
import {
  createSeededRng,
  pickDistractorsSameOrAny,
  resolveEngineRoundCount,
  selectSignPool,
  shuffleItems,
} from './utils';

export interface GuessSignOption {
  id: string;
  label: string;
  glosa: string;
}

export interface GuessSignHintData {
  tipo: Sena['tipo'];
  tipoLabel: string;
  suggestion: string;
}

export interface GuessSignQuestion {
  index: number;
  targetSign: Sena;
  options: GuessSignOption[];
  correctSignId: string;
  usedDifficultyFallback: boolean;
  usedPoolFallback: boolean;
  hintData: GuessSignHintData;
  defaultPlaybackRate: VideoPlaybackSpeed;
}

const INVALID_LABEL_TOKENS = new Set(['null', 'undefined', 'nan']);

/**
 * Devuelve una etiqueta legible garantizada a partir de `nombre_comun` con
 * respaldo seguro en `glosa` (nunca `"undefined"`, `"null"` o cadena vacía).
 */
export function resolveReadableSignLabel(sena: Sena): string {
  const rawCommon =
    typeof sena.nombre_comun === 'string' ? sena.nombre_comun.trim() : '';
  if (rawCommon && !INVALID_LABEL_TOKENS.has(rawCommon.toLowerCase())) {
    return rawCommon;
  }

  const rawGlosa = typeof sena.glosa === 'string' ? sena.glosa.trim() : '';
  if (rawGlosa && !INVALID_LABEL_TOKENS.has(rawGlosa.toLowerCase())) {
    return rawGlosa;
  }

  return 'Seña LSN';
}

function sanitizeUniqueSigns(signs: readonly Sena[]): Sena[] {
  const seenIds = new Set<string>();
  const clean: Sena[] = [];

  for (const sena of signs) {
    if (!sena || !sena.activo) continue;
    const id = typeof sena.id === 'string' ? sena.id.trim() : '';
    const glosa = typeof sena.glosa === 'string' ? sena.glosa.trim() : '';
    if (!id || !glosa || seenIds.has(id)) continue;
    seenIds.add(id);
    clean.push(sena);
  }

  return clean;
}

function buildHintData(target: Sena): GuessSignHintData {
  const isStatic = target.tipo === 'ESTATICA';
  return {
    tipo: target.tipo,
    tipoLabel: isStatic
      ? 'Seña estática (postura sostenida)'
      : 'Seña dinámica (con movimiento)',
    suggestion:
      'Observa la configuración de la mano y prueba la velocidad 0.5× si necesitas ver el detalle.',
  };
}

function buildSequenceWithoutConsecutiveRepeats(
  pool: readonly Sena[],
  questionCount: number,
  rng: () => number,
): Sena[] {
  if (pool.length === 0 || questionCount <= 0) return [];

  const result: Sena[] = [];
  let lastId: string | null = null;

  while (result.length < questionCount) {
    const batch = shuffleItems(pool, rng);
    if (batch.length > 1 && lastId && batch[0].id === lastId) {
      const swapIdx = 1;
      const tmp = batch[0];
      batch[0] = batch[swapIdx];
      batch[swapIdx] = tmp;
    }

    for (const item of batch) {
      if (result.length >= questionCount) break;
      result.push(item);
      lastId = item.id;
    }
  }

  return result;
}

function buildUniqueOptions(
  target: Sena,
  distractors: readonly Sena[],
  rng: () => number,
): GuessSignOption[] {
  const targetGlosa = target.glosa.trim().toUpperCase();
  const targetLabel = resolveReadableSignLabel(target);

  const usedIds = new Set<string>([target.id]);
  const usedLabels = new Set<string>([normalizeSearchText(targetLabel)]);

  const options: GuessSignOption[] = [
    {
      id: target.id,
      label: targetLabel,
      glosa: targetGlosa,
    },
  ];

  for (const cand of distractors) {
    if (usedIds.has(cand.id)) continue;
    const baseLabel = resolveReadableSignLabel(cand);
    const glosa = cand.glosa.trim().toUpperCase();
    const normBase = normalizeSearchText(baseLabel);

    let finalLabel = baseLabel;
    if (usedLabels.has(normBase)) {
      const glosaDiffers =
        glosa.length > 0 && normalizeSearchText(glosa) !== normBase;
      if (!glosaDiffers) {
        continue;
      }
      const disambiguated = `${baseLabel} (${glosa})`;
      if (usedLabels.has(normalizeSearchText(disambiguated))) {
        continue;
      }
      finalLabel = disambiguated;
    }

    usedIds.add(cand.id);
    usedLabels.add(normalizeSearchText(finalLabel));
    options.push({
      id: cand.id,
      label: finalLabel,
      glosa,
    });
  }

  return shuffleItems(options, rng);
}

/**
 * Construye el mazo de preguntas para ADIVINA_SENA (Adivina la seña):
 * - FACIL: 3 opciones, distractores de otra categoría y velocidad 0.5× por defecto.
 * - MEDIO: 4 opciones, distractores de la misma categoría (con fallback), 1.0×.
 * - DIFICIL: 4 opciones, distractores de la misma categoría o misma configuracion_mano (con fallback), 1.0×.
 */
export function buildGuessSignDeck(
  config: EngineBuildConfig,
): EngineBuildResult<GuessSignQuestion> {
  const rng = createSeededRng(config.seed);
  const cleanSigns = sanitizeUniqueSigns(config.signs);
  const cleanAllSigns = sanitizeUniqueSigns(config.allSigns);

  const sanitizedConfig: EngineBuildConfig = {
    ...config,
    signs: cleanSigns,
    allSigns: cleanAllSigns.length > 0 ? cleanAllSigns : cleanSigns,
  };

  const poolSelection = selectSignPool(sanitizedConfig);
  const primaryPool = sanitizeUniqueSigns(poolSelection.pool);

  if (primaryPool.length === 0) {
    return {
      questions: [],
      usedDifficultyFallback: false,
      usedPoolFallback: poolSelection.usedPoolFallback,
      fallbackReason: poolSelection.fallbackReason,
    };
  }

  const targetCount = resolveEngineRoundCount(
    sanitizedConfig.questionCount,
    sanitizedConfig.filterScope,
  );
  const optionCount = config.difficulty === 'FACIL' ? 3 : 4;
  const distractorCountNeeded = optionCount - 1;
  const defaultPlaybackRate: VideoPlaybackSpeed =
    config.difficulty === 'FACIL'
      ? VIDEO_PLAYBACK_SPEEDS.slow
      : VIDEO_PLAYBACK_SPEEDS.normal;

  const targets = buildSequenceWithoutConsecutiveRepeats(
    primaryPool,
    targetCount,
    rng,
  );

  // Universo para elegir distractores: primero primaryPool, luego respaldo global si faltan opciones únicas
  const fullUniverse =
    sanitizedConfig.allSigns.length > 0 ? sanitizedConfig.allSigns : primaryPool;
  const primaryPoolIds = new Set(primaryPool.map((s) => s.id));
  const needsGlobalForOptions = primaryPool.length < optionCount;

  const distractorPool = needsGlobalForOptions
    ? fullUniverse
    : primaryPool;

  let anyDifficultyFallback = false;
  let anyPoolFallback =
    poolSelection.usedPoolFallback || primaryPool.length < targetCount;

  const questions: GuessSignQuestion[] = targets.map((target, index) => {
    const targetHandshape = normalizeSearchText(target.configuracion_mano);

    let preferredPredicate: (candidate: Sena) => boolean;
    if (config.difficulty === 'FACIL') {
      preferredPredicate = (c) => c.categoria_id !== target.categoria_id;
    } else if (config.difficulty === 'MEDIO') {
      preferredPredicate = (c) => c.categoria_id === target.categoria_id;
    } else {
      preferredPredicate = (c) =>
        c.categoria_id === target.categoria_id ||
        (targetHandshape.length > 0 &&
          normalizeSearchText(c.configuracion_mano) === targetHandshape);
    }

    const pickedPrimary = pickDistractorsSameOrAny(
      target,
      distractorPool,
      preferredPredicate,
      distractorCountNeeded,
      rng,
    );

    let distractors = pickedPrimary.items;
    let questionUsedDifficultyFallback = pickedPrimary.usedFallback;
    let questionUsedPoolFallback = poolSelection.usedPoolFallback;

    if (
      needsGlobalForOptions &&
      distractors.some((d) => !primaryPoolIds.has(d.id))
    ) {
      questionUsedPoolFallback = true;
    }

    // Si dentro de primaryPool no alcanzaron distractores con etiqueta distinta, completa desde fullUniverse
    if (distractors.length < distractorCountNeeded && distractorPool !== fullUniverse) {
      const pickedGlobal = pickDistractorsSameOrAny(
        target,
        fullUniverse,
        preferredPredicate,
        distractorCountNeeded,
        rng,
      );
      distractors = pickedGlobal.items;
      questionUsedDifficultyFallback = pickedGlobal.usedFallback;
      questionUsedPoolFallback = true;
    }

    const options = buildUniqueOptions(target, distractors, rng);

    if (options.length < optionCount) {
      questionUsedPoolFallback = true;
    }

    if (questionUsedDifficultyFallback) {
      anyDifficultyFallback = true;
    }
    if (questionUsedPoolFallback) {
      anyPoolFallback = true;
    }

    return {
      index,
      targetSign: target,
      options,
      correctSignId: target.id,
      usedDifficultyFallback: questionUsedDifficultyFallback,
      usedPoolFallback: questionUsedPoolFallback,
      hintData: buildHintData(target),
      defaultPlaybackRate,
    };
  });

  return {
    questions,
    usedDifficultyFallback: anyDifficultyFallback,
    usedPoolFallback: anyPoolFallback,
    fallbackReason: poolSelection.fallbackReason,
  };
}

/**
 * Evalúa la respuesta de una ronda de ADIVINA_SENA con tolerancia total a fallos:
 * - `selectedSignId === null` o vacío -> TIMEOUT.
 * - `selectedSignId` fuera de `question.options` -> FALLO seguro sin lanzar error.
 * - `tiempoMs` negativo o NaN -> acotado a `0`.
 */
export function evaluateGuessSignAnswer(
  question: GuessSignQuestion,
  selectedSignId: string | null,
  tiempoMs: number,
): RoundAttemptRecord {
  const safeTimeMs =
    typeof tiempoMs === 'number' && Number.isFinite(tiempoMs) && tiempoMs >= 0
      ? Math.round(tiempoMs)
      : 0;

  const glosa = question.targetSign.glosa.trim().toUpperCase();
  const correctOption = question.options.find(
    (opt) => opt.id === question.correctSignId,
  );
  const correctAnswerLabel =
    correctOption?.label ?? resolveReadableSignLabel(question.targetSign);

  const normalizedSelection =
    typeof selectedSignId === 'string' ? selectedSignId.trim() : '';

  if (!normalizedSelection) {
    return {
      senaId: question.targetSign.id,
      glosa,
      resultado: 'TIMEOUT',
      tiempoMs: safeTimeMs,
      correctAnswerLabel,
      selectedAnswerLabel: undefined,
      isReviewCandidate: true,
    };
  }

  const matchedOption = question.options.find(
    (opt) => opt.id === normalizedSelection,
  );

  if (!matchedOption || matchedOption.id !== question.correctSignId) {
    return {
      senaId: question.targetSign.id,
      glosa,
      resultado: 'FALLO',
      tiempoMs: safeTimeMs,
      correctAnswerLabel,
      selectedAnswerLabel: matchedOption?.label,
      isReviewCandidate: true,
    };
  }

  return {
    senaId: question.targetSign.id,
    glosa,
    resultado: 'ACIERTO',
    tiempoMs: safeTimeMs,
    correctAnswerLabel,
    selectedAnswerLabel: matchedOption.label,
    isReviewCandidate: false,
  };
}
