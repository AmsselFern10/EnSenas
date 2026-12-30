import { VIDEO_PLAYBACK_SPEEDS, type VideoPlaybackSpeed } from '@/core/constants';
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
  type SeededRng,
  selectSignPool,
  shuffleItems,
} from './utils';

export type TrueFalseClaimDisplay = GlosaDisplayPair;

export interface TrueFalseHintData {
  tipo: Sena['tipo'];
  tipoLabel: string;
  suggestion: string;
}

export interface TrueFalseQuestion {
  index: number;
  shownSign: Sena;
  claim: TrueFalseClaimDisplay;
  displayedLabel: string;
  displayedGlosa: string;
  isMatch: boolean;
  actualSign: Sena;
  actualClaim: TrueFalseClaimDisplay;
  usedDifficultyFallback: boolean;
  usedPoolFallback: boolean;
  defaultPlaybackRate: VideoPlaybackSpeed;
  hintData: TrueFalseHintData;
}

/**
 * Principio de no redundancia (Mayer): devuelve la glosa en mayúsculas y
 * omite `secondaryName` cuando coincide con el nombre común al normalizar
 * mayúsculas y tildes (ej. "A"/"A" o "HOLA"/"Hola").
 */
export function getClaimDisplayTexts(sign: Sena): TrueFalseClaimDisplay {
  return getGlosaDisplayPair(sign);
}

export function formatClaimSummary(claim: TrueFalseClaimDisplay): string {
  return claim.secondaryName
    ? `${claim.glosaUpper} (${claim.secondaryName})`
    : claim.glosaUpper;
}

function buildHintData(shownSign: Sena): TrueFalseHintData {
  const isStatic = shownSign.tipo === 'ESTATICA';
  return {
    tipo: shownSign.tipo,
    tipoLabel: isStatic
      ? 'Seña estática (postura sostenida)'
      : 'Seña dinámica (con movimiento)',
    suggestion: isStatic
      ? 'Fíjate en la posición de los dedos y dónde se coloca la mano.'
      : 'Usa el botón 0.5× para seguir el movimiento paso a paso.',
  };
}

function hasStreakAtLeast(sequence: readonly boolean[], maxRun: number): boolean {
  if (sequence.length <= maxRun) return false;
  let run = 1;
  for (let i = 1; i < sequence.length; i += 1) {
    if (sequence[i] === sequence[i - 1]) {
      run += 1;
      if (run > maxRun) return true;
    } else {
      run = 1;
    }
  }
  return false;
}

function buildBalancedTruthSchedule(
  totalRounds: number,
  rng: SeededRng,
): boolean[] {
  if (totalRounds <= 0) return [];
  if (totalRounds === 1) {
    return [rng() >= 0.5];
  }

  const baseHalf = Math.floor(totalRounds / 2);
  const trueCount =
    totalRounds % 2 === 0 ? baseHalf : baseHalf + (rng() >= 0.5 ? 1 : 0);
  const falseCount = totalRounds - trueCount;

  const base: boolean[] = [
    ...Array.from({ length: trueCount }, () => true),
    ...Array.from({ length: falseCount }, () => false),
  ];

  // Garantiza mezcla equilibrada sin rachas largas (> 2 iguales seguidos)
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const candidate = shuffleItems(base, rng);
    if (!hasStreakAtLeast(candidate, 2)) {
      return candidate;
    }
  }

  // Respaldo determinista intercalado si las barajas aleatorias superaron el límite de racha
  const alternated: boolean[] = [];
  let remTrue = trueCount;
  let remFalse = falseCount;
  let nextTrue = trueCount >= falseCount;

  while (remTrue > 0 || remFalse > 0) {
    if (nextTrue && remTrue > 0) {
      alternated.push(true);
      remTrue -= 1;
    } else if (!nextTrue && remFalse > 0) {
      alternated.push(false);
      remFalse -= 1;
    } else if (remTrue > 0) {
      alternated.push(true);
      remTrue -= 1;
    } else if (remFalse > 0) {
      alternated.push(false);
      remFalse -= 1;
    }
    nextTrue = !nextTrue;
  }

  return alternated;
}

function pickFalseClaimSign(
  shownSign: Sena,
  candidatePool: readonly Sena[],
  difficulty: EngineBuildConfig['difficulty'],
  rng: SeededRng,
): { sign: Sena | null; usedDifficultyFallback: boolean } {
  const shownGlosa = normalizeSearchText(shownSign.glosa);
  const distinctPool = candidatePool.filter(
    (c) =>
      c.activo &&
      c.id !== shownSign.id &&
      normalizeSearchText(c.glosa) !== shownGlosa,
  );

  if (distinctPool.length === 0) {
    return { sign: null, usedDifficultyFallback: false };
  }

  if (difficulty === 'FACIL') {
    const picked = pickDistractorsSameOrAny(
      shownSign,
      distinctPool,
      (c) => c.categoria_id !== shownSign.categoria_id,
      1,
      rng,
    );
    return {
      sign: picked.items[0] ?? null,
      usedDifficultyFallback: picked.usedFallback,
    };
  }

  if (difficulty === 'MEDIO') {
    const picked = pickDistractorsSameOrAny(
      shownSign,
      distinctPool,
      (c) => c.categoria_id === shownSign.categoria_id,
      1,
      rng,
    );
    return {
      sign: picked.items[0] ?? null,
      usedDifficultyFallback: picked.usedFallback,
    };
  }

  // DIFICIL: misma configuracion_mano o mismo tipo, priorizando misma categoría
  const shownHandshape = normalizeSearchText(shownSign.configuracion_mano);
  const isSimilar = (c: Sena) =>
    (shownHandshape.length > 0 &&
      normalizeSearchText(c.configuracion_mano) === shownHandshape) ||
    c.tipo === shownSign.tipo;

  const sameCategoryAndSimilar = distinctPool.filter(
    (c) => c.categoria_id === shownSign.categoria_id && isSimilar(c),
  );
  if (sameCategoryAndSimilar.length > 0) {
    return {
      sign: shuffleItems(sameCategoryAndSimilar, rng)[0] ?? null,
      usedDifficultyFallback: false,
    };
  }

  const anySimilar = distinctPool.filter(isSimilar);
  if (anySimilar.length > 0) {
    return {
      sign: shuffleItems(anySimilar, rng)[0] ?? null,
      usedDifficultyFallback: false,
    };
  }

  return {
    sign: shuffleItems(distinctPool, rng)[0] ?? null,
    usedDifficultyFallback: true,
  };
}

/**
 * Construye el mazo equilibrado de VERDADERO_FALSO (Verdadero o falso):
 * - ~50 % verdaderas y ~50 % falsas, evitando rachas largas y repetición consecutiva de seña.
 * - FACIL: en afirmación falsa usa otra categoría y velocidad inicial 0.5×.
 * - MEDIO: en afirmación falsa prioriza la misma categoría (con respaldo) a 1.0×.
 * - DIFICIL: en afirmación falsa usa seña similar (misma configuracion_mano o mismo tipo, priorizando misma categoría) a 1.0×.
 */
export function buildTrueFalseDeck(
  config: EngineBuildConfig,
): EngineBuildResult<TrueFalseQuestion> {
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
  const shownSigns = buildSequenceWithoutConsecutiveRepeats(
    primaryPool,
    targetCount,
    rng,
  );
  const truthSchedule = buildBalancedTruthSchedule(shownSigns.length, rng);

  const fullUniverse =
    sanitizedConfig.allSigns.length > 0 ? sanitizedConfig.allSigns : primaryPool;
  const primaryPoolIds = new Set(primaryPool.map((s) => s.id));
  const defaultPlaybackRate: VideoPlaybackSpeed =
    config.difficulty === 'FACIL'
      ? VIDEO_PLAYBACK_SPEEDS.slow
      : VIDEO_PLAYBACK_SPEEDS.normal;

  let anyDifficultyFallback = false;
  let anyPoolFallback =
    poolSelection.usedPoolFallback || primaryPool.length < targetCount;

  const questions: TrueFalseQuestion[] = shownSigns.map((shownSign, index) => {
    const wantMatch = truthSchedule[index] ?? true;
    const actualClaim = getClaimDisplayTexts(shownSign);

    if (wantMatch) {
      return {
        index,
        shownSign,
        claim: actualClaim,
        displayedLabel: resolveReadableSignLabel(shownSign),
        displayedGlosa: actualClaim.glosaUpper,
        isMatch: true,
        actualSign: shownSign,
        actualClaim,
        usedDifficultyFallback: false,
        usedPoolFallback: poolSelection.usedPoolFallback,
        defaultPlaybackRate,
        hintData: buildHintData(shownSign),
      };
    }

    const shownNormGlosa = normalizeSearchText(shownSign.glosa);
    const hasPrimaryDistinct = primaryPool.some(
      (c) => c.id !== shownSign.id && normalizeSearchText(c.glosa) !== shownNormGlosa,
    );
    const candidatePool = hasPrimaryDistinct ? primaryPool : fullUniverse;
    const pickedFalse = pickFalseClaimSign(
      shownSign,
      candidatePool,
      config.difficulty,
      rng,
    );

    if (!pickedFalse.sign) {
      // Solo existe una seña única en todo el catálogo: degradar limpiamente a verdadera sin mentir
      anyPoolFallback = true;
      return {
        index,
        shownSign,
        claim: actualClaim,
        displayedLabel: resolveReadableSignLabel(shownSign),
        displayedGlosa: actualClaim.glosaUpper,
        isMatch: true,
        actualSign: shownSign,
        actualClaim,
        usedDifficultyFallback: false,
        usedPoolFallback: true,
        defaultPlaybackRate,
        hintData: buildHintData(shownSign),
      };
    }

    const usedForeignClaimPool = !primaryPoolIds.has(pickedFalse.sign.id);
    if (pickedFalse.usedDifficultyFallback) {
      anyDifficultyFallback = true;
    }
    if (usedForeignClaimPool) {
      anyPoolFallback = true;
    }

    const falseClaim = getClaimDisplayTexts(pickedFalse.sign);

    return {
      index,
      shownSign,
      claim: falseClaim,
      displayedLabel: resolveReadableSignLabel(pickedFalse.sign),
      displayedGlosa: falseClaim.glosaUpper,
      isMatch: false,
      actualSign: shownSign,
      actualClaim,
      usedDifficultyFallback: pickedFalse.usedDifficultyFallback,
      usedPoolFallback: poolSelection.usedPoolFallback || usedForeignClaimPool,
      defaultPlaybackRate,
      hintData: buildHintData(shownSign),
    };
  });

  const fallbackReason = poolSelection.fallbackReason
    ? poolSelection.fallbackReason
    : anyPoolFallback
      ? 'Se completaron algunas opciones usando señas de otras categorías.'
      : undefined;

  return {
    questions,
    usedDifficultyFallback: anyDifficultyFallback,
    usedPoolFallback: anyPoolFallback,
    fallbackReason,
  };
}

/**
 * Evalúa la respuesta de Verdadero o Falso tolerando timeout (`null`/`undefined`)
 * y tiempos inválidos (`NaN` / negativos acotados a 0).
 */
export function evaluateTrueFalseAnswer(
  question: TrueFalseQuestion,
  userChoice: boolean | null | undefined,
  tiempoMs: number,
): RoundAttemptRecord {
  const safeTiempoMs =
    Number.isFinite(tiempoMs) && tiempoMs >= 0 ? Math.round(tiempoMs) : 0;
  const realSummary = formatClaimSummary(question.actualClaim);
  const correctAnswerLabel = question.isMatch
    ? `Verdadero · ${realSummary}`
    : `Falsa · En realidad es ${realSummary}`;

  if (userChoice === null || userChoice === undefined) {
    return {
      senaId: question.shownSign.id,
      glosa: question.actualClaim.glosaUpper,
      resultado: 'TIMEOUT',
      tiempoMs: safeTiempoMs,
      correctAnswerLabel,
      isReviewCandidate: true,
    };
  }

  const isCorrect = userChoice === question.isMatch;

  return {
    senaId: question.shownSign.id,
    glosa: question.actualClaim.glosaUpper,
    resultado: isCorrect ? 'ACIERTO' : 'FALLO',
    tiempoMs: safeTiempoMs,
    correctAnswerLabel,
    selectedAnswerLabel: userChoice ? 'Verdadero' : 'Falso',
    isReviewCandidate: !isCorrect,
  };
}
