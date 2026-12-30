import type { Sena } from '@/data/supabase/types';
import { normalizeSearchText } from '@/utils/text';
import type { EngineBuildConfig, EngineBuildResult, RoundAttemptRecord } from './types';
import {
  buildSequenceWithoutConsecutiveRepeats,
  createSeededRng,
  getGlosaDisplayPair,
  type GlosaDisplayPair,
  pickDistractorsSameOrAny,
  resolveEngineRoundCount,
  resolveReadableSignLabel,
  sanitizeUniqueSigns,
  selectSignPool,
  shuffleItems,
} from './utils';

export type ReverseAssociationStimulus = GlosaDisplayPair;

export interface ReverseAssociationOption {
  id: string;
  sign: Sena;
  revealLabel: string;
  isCorrect: boolean;
}

export interface ReverseAssociationHintData {
  tipo: Sena['tipo'];
  tipoLabel: string;
  suggestion: string;
}

export interface ReverseAssociationQuestion {
  index: number;
  targetSign: Sena;
  stimulus: ReverseAssociationStimulus;
  options: ReverseAssociationOption[];
  correctSignId: string;
  usedDifficultyFallback: boolean;
  usedPoolFallback: boolean;
  hintData: ReverseAssociationHintData;
}

/**
 * Principio de no redundancia (Mayer): devuelve la glosa en mayúsculas y
 * omite `secondaryName` cuando el nombre común coincide con la glosa al
 * normalizar mayúsculas y tildes (p. ej. "A"/"A" o "HOLA"/"Hola").
 */
export function getStimulusDisplayTexts(sign: Sena): ReverseAssociationStimulus {
  return getGlosaDisplayPair(sign);
}

function buildHintData(target: Sena): ReverseAssociationHintData {
  const isStatic = target.tipo === 'ESTATICA';
  return {
    tipo: target.tipo,
    tipoLabel: isStatic
      ? 'Seña estática (postura sostenida)'
      : 'Seña dinámica (con movimiento)',
    suggestion:
      'Observa la postura general de los dedos y la dirección de la seña antes de elegir.',
  };
}

/**
 * Construye el mazo de preguntas para ASOCIACION_INVERSA (Asociación inversa):
 * - FACIL: 3 tarjetas visuales con distractores de otra categoría.
 * - MEDIO: 4 tarjetas visuales con distractores de la misma categoría (con fallback).
 * - DIFICIL: 4 tarjetas visuales con distractores de la misma categoría o misma configuracion_mano (con fallback).
 */
export function buildReverseAssociationDeck(
  config: EngineBuildConfig,
): EngineBuildResult<ReverseAssociationQuestion> {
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

  const targets = buildSequenceWithoutConsecutiveRepeats(
    primaryPool,
    targetCount,
    rng,
  );

  const fullUniverse =
    sanitizedConfig.allSigns.length > 0 ? sanitizedConfig.allSigns : primaryPool;
  const primaryPoolIds = new Set(primaryPool.map((s) => s.id));
  const needsGlobalForOptions = primaryPool.length < optionCount;
  const distractorPool = needsGlobalForOptions ? fullUniverse : primaryPool;

  let anyDifficultyFallback = false;
  let anyPoolFallback =
    poolSelection.usedPoolFallback || primaryPool.length < targetCount;

  const questions: ReverseAssociationQuestion[] = targets.map((target, index) => {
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

    const seenIds = new Set<string>([target.id]);
    const seenNormGlosas = new Set<string>([normalizeSearchText(target.glosa)]);

    const rawOptions: ReverseAssociationOption[] = [
      {
        id: target.id,
        sign: target,
        revealLabel: resolveReadableSignLabel(target),
        isCorrect: true,
      },
    ];

    for (const dist of distractors) {
      const normGlosa = normalizeSearchText(dist.glosa);
      if (seenIds.has(dist.id) || seenNormGlosas.has(normGlosa)) continue;
      seenIds.add(dist.id);
      seenNormGlosas.add(normGlosa);
      rawOptions.push({
        id: dist.id,
        sign: dist,
        revealLabel: resolveReadableSignLabel(dist),
        isCorrect: false,
      });
    }

    const options = shuffleItems(rawOptions, rng);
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
      stimulus: getStimulusDisplayTexts(target),
      options,
      correctSignId: target.id,
      usedDifficultyFallback: questionUsedDifficultyFallback,
      usedPoolFallback: questionUsedPoolFallback,
      hintData: buildHintData(target),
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
 * Evalúa la respuesta de ASOCIACION_INVERSA con tolerancia total a fallos:
 * - `selectedSignId === null` o cadena vacía -> TIMEOUT.
 * - `selectedSignId` inexistente en `options` -> FALLO seguro sin excepciones.
 * - `tiempoMs` negativo o NaN -> acotado a `0`.
 */
export function evaluateReverseAssociationAnswer(
  question: ReverseAssociationQuestion,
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
    correctOption?.revealLabel ?? resolveReadableSignLabel(question.targetSign);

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
      selectedAnswerLabel: matchedOption?.revealLabel,
      isReviewCandidate: true,
    };
  }

  return {
    senaId: question.targetSign.id,
    glosa,
    resultado: 'ACIERTO',
    tiempoMs: safeTimeMs,
    correctAnswerLabel,
    selectedAnswerLabel: matchedOption.revealLabel,
    isReviewCandidate: false,
  };
}
