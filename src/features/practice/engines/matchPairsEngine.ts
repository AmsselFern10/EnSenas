import type { Sena } from '@/data/supabase/types';
import { normalizeSearchText } from '@/utils/text';
import type { EngineBuildConfig, EngineBuildResult, RoundAttemptRecord } from './types';
import {
  createSeededRng,
  getGlosaDisplayPair,
  type GlosaDisplayPair,
  resolveEngineRoundCount,
  resolveReadableSignLabel,
  sanitizeUniqueSigns,
  type SeededRng,
  selectSignPool,
  shuffleItems,
} from './utils';

export type PairLabelTexts = GlosaDisplayPair;

export type MatchCardVariant = 'media' | 'label';

export type MatchRoundType = 'media-label' | 'media-media';

export interface MatchPairsBuildOptions {
  hardPairCount?: 4 | 5;
}

export interface MatchCard {
  cardId: string;
  pairKey: string;
  variant: MatchCardVariant;
  sign: Sena;
  labelTexts: PairLabelTexts;
}

export interface MatchPairEntry {
  pairKey: string;
  sign: Sena;
  labelTexts: PairLabelTexts;
}

export interface MatchPairsRound {
  roundId: string;
  roundIndex: number;
  roundType: MatchRoundType;
  pairCount: 1 | 2 | 3 | 4 | 5;
  pairs: MatchPairEntry[];
  cards: MatchCard[];
  usedDifficultyFallback: boolean;
  usedPoolFallback: boolean;
  hintPairKey: string;
}

export type PairSelectionEvaluation =
  | 'match'
  | 'mismatch'
  | 'same_card'
  | 'same_variant'
  | 'invalid';

/**
 * Principio de no redundancia (Mayer): devuelve `{ glosaUpper, secondaryName }`.
 * Omite `secondaryName` cuando coincide con la glosa al normalizar tildes y
 * mayúsculas, y usa `glosa` como respaldo seguro si falta el nombre común.
 */
export function getPairLabelTexts(sign: Sena): PairLabelTexts {
  return getGlosaDisplayPair(sign);
}

export function formatPairSummary(labelTexts: PairLabelTexts): string {
  return labelTexts.secondaryName
    ? `${labelTexts.glosaUpper} (${labelTexts.secondaryName})`
    : labelTexts.glosaUpper;
}

function getLabelUniquenessKey(sign: Sena, labelTexts: PairLabelTexts): string {
  const displayCombo = labelTexts.secondaryName
    ? `${labelTexts.glosaUpper} ${labelTexts.secondaryName}`
    : labelTexts.glosaUpper;
  return normalizeSearchText(displayCombo);
}

function canJoinBoard(candidate: Sena, chosen: readonly Sena[]): boolean {
  const candidateGlosa = normalizeSearchText(candidate.glosa);
  const candidateLabel = getPairLabelTexts(candidate);
  const candidateLabelKey = getLabelUniquenessKey(candidate, candidateLabel);
  const candidateReadable = normalizeSearchText(resolveReadableSignLabel(candidate));

  for (const existing of chosen) {
    if (existing.id === candidate.id) return false;
    if (normalizeSearchText(existing.glosa) === candidateGlosa) return false;
    const existingLabel = getPairLabelTexts(existing);
    if (getLabelUniquenessKey(existing, existingLabel) === candidateLabelKey) {
      return false;
    }
    if (normalizeSearchText(resolveReadableSignLabel(existing)) === candidateReadable) {
      return false;
    }
  }
  return true;
}

function collectDistinctSigns(pool: readonly Sena[]): Sena[] {
  const distinct: Sena[] = [];
  for (const sena of pool) {
    if (canJoinBoard(sena, distinct)) {
      distinct.push(sena);
    }
  }
  return distinct;
}

function orderByLeastUsed(
  candidates: readonly Sena[],
  usageCount: ReadonlyMap<string, number>,
  rng: SeededRng,
): Sena[] {
  const shuffled = shuffleItems(candidates, rng);
  return shuffled.sort(
    (a, b) => (usageCount.get(a.id) ?? 0) - (usageCount.get(b.id) ?? 0),
  );
}

function buildSignature(signs: readonly Sena[]): string {
  return signs
    .map((s) => s.id)
    .sort()
    .join('|');
}

function pickBoardSigns(
  orderedPool: readonly Sena[],
  pairCount: 1 | 2 | 3 | 4 | 5,
  difficulty: EngineBuildConfig['difficulty'],
  rng: SeededRng,
): { signs: Sena[]; usedDifficultyFallback: boolean } {
  if (orderedPool.length === 0) {
    return { signs: [], usedDifficultyFallback: false };
  }

  const chosen: Sena[] = [];
  let usedDifficultyFallback = false;

  if (difficulty === 'FACIL') {
    const anchor = orderedPool[0];
    chosen.push(anchor);

    while (chosen.length < pairCount) {
      const diffCategory = orderedPool.find(
        (c) =>
          canJoinBoard(c, chosen) &&
          chosen.every((prev) => prev.categoria_id !== c.categoria_id),
      );
      if (diffCategory) {
        chosen.push(diffCategory);
        continue;
      }

      const fallback = orderedPool.find((c) => canJoinBoard(c, chosen));
      if (!fallback) break;
      chosen.push(fallback);
      usedDifficultyFallback = true;
    }

    return { signs: chosen, usedDifficultyFallback };
  }

  if (difficulty === 'DIFICIL') {
    // 1) Intentar formar grupo completo por configuracion_mano compartida
    const byHandshape = new Map<string, Sena[]>();
    for (const sena of orderedPool) {
      const hs = normalizeSearchText(sena.configuracion_mano);
      if (!hs) continue;
      const list = byHandshape.get(hs) ?? [];
      if (canJoinBoard(sena, list)) {
        list.push(sena);
        byHandshape.set(hs, list);
      }
    }

    let bestHandshapeGroup: Sena[] | null = null;
    for (const group of byHandshape.values()) {
      if (group.length >= pairCount) {
        bestHandshapeGroup = group.slice(0, pairCount);
        break;
      }
    }

    if (bestHandshapeGroup) {
      return { signs: bestHandshapeGroup, usedDifficultyFallback: false };
    }

    // 2) Intentar formar grupo completo de señas DINAMICA
    const dynamicGroup = collectDistinctSigns(
      orderedPool.filter((s) => s.tipo === 'DINAMICA'),
    );
    if (dynamicGroup.length >= pairCount) {
      return {
        signs: dynamicGroup.slice(0, pairCount),
        usedDifficultyFallback: false,
      };
    }

    // 3) Mejor grupo parcial (mayor configuracion_mano compartida o dinámicas) + respaldo limpio
    let largestPartialHandshape: Sena[] = [];
    for (const group of byHandshape.values()) {
      if (group.length > largestPartialHandshape.length) {
        largestPartialHandshape = group;
      }
    }

    const bestSeedGroup =
      dynamicGroup.length >= largestPartialHandshape.length
        ? dynamicGroup
        : largestPartialHandshape;

    for (const sena of bestSeedGroup) {
      if (chosen.length >= pairCount) break;
      if (canJoinBoard(sena, chosen)) {
        chosen.push(sena);
      }
    }

    while (chosen.length < pairCount) {
      const nextFallback = orderedPool.find((c) => canJoinBoard(c, chosen));
      if (!nextFallback) break;
      chosen.push(nextFallback);
      usedDifficultyFallback = true;
    }

    return { signs: chosen, usedDifficultyFallback };
  }

  // MEDIO (estándar MVP: hasta 3 pares variados)
  for (const candidate of orderedPool) {
    if (chosen.length >= pairCount) break;
    if (canJoinBoard(candidate, chosen)) {
      chosen.push(candidate);
    }
  }

  return { signs: chosen, usedDifficultyFallback: false };
}

/**
 * Construye los tableros de EMPAREJA_SENA (Encuentra el par):
 * - Rondas estrictas: 3, 6 o 10 tableros según `config.questionCount` y filtro activo.
 * - FACIL: 3 pares (6 cartas), siempre 'media-label' (Seña ↔ Palabra).
 * - MEDIO: 3 pares (6 cartas), intercalado 'media-label' / 'media-media'.
 * - DIFICIL: 4 pares (8 cartas por defecto; opcional 5 con `hardPairCount: 5`), intercalado 'media-label' / 'media-media'.
 * - Si faltan señas en el pool, degrada limpiamente (`usedPoolFallback: true`) sin duplicar señas.
 */
export function buildMatchPairsDeck(
  config: EngineBuildConfig,
  options?: MatchPairsBuildOptions,
): EngineBuildResult<MatchPairsRound> {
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
  const distinctPrimary = collectDistinctSigns(primaryPool);

  if (distinctPrimary.length === 0) {
    return {
      questions: [],
      usedDifficultyFallback: false,
      usedPoolFallback: poolSelection.usedPoolFallback,
      fallbackReason: poolSelection.fallbackReason,
    };
  }

  const hardPairCount: 4 | 5 = options?.hardPairCount === 5 ? 5 : 4;
  const desiredPairCount: 3 | 4 | 5 =
    config.difficulty === 'DIFICIL' ? hardPairCount : 3;
  const effectivePairCount = Math.min(
    desiredPairCount,
    Math.max(1, distinctPrimary.length),
  ) as 1 | 2 | 3 | 4 | 5;

  const lackedEnoughSigns = distinctPrimary.length < desiredPairCount;
  const totalRounds = resolveEngineRoundCount(
    sanitizedConfig.questionCount,
    sanitizedConfig.filterScope,
  );
  const usageCount = new Map<string, number>();

  let anyDifficultyFallback = false;
  let prevSignature: string | null = null;
  const rounds: MatchPairsRound[] = [];

  for (let roundIndex = 0; roundIndex < totalRounds; roundIndex += 1) {
    const roundType: MatchRoundType =
      config.difficulty === 'FACIL'
        ? 'media-label'
        : roundIndex % 2 === 0
          ? 'media-label'
          : 'media-media';

    const ordered = orderByLeastUsed(distinctPrimary, usageCount, rng);
    let selection = pickBoardSigns(
      ordered,
      effectivePairCount,
      config.difficulty,
      rng,
    );

    // Evitar repetir exactamente el mismo conjunto de pares en tableros consecutivos si hay variedad
    if (
      prevSignature !== null &&
      distinctPrimary.length > effectivePairCount &&
      buildSignature(selection.signs) === prevSignature
    ) {
      for (let shift = 1; shift < ordered.length; shift += 1) {
        const rotated = [...ordered.slice(shift), ...ordered.slice(0, shift)];
        const alt = pickBoardSigns(
          rotated,
          effectivePairCount,
          config.difficulty,
          rng,
        );
        if (
          alt.signs.length === selection.signs.length &&
          buildSignature(alt.signs) !== prevSignature
        ) {
          selection = alt;
          break;
        }
      }
    }

    if (selection.usedDifficultyFallback) {
      anyDifficultyFallback = true;
    }

    const roundSigns = selection.signs;
    prevSignature = buildSignature(roundSigns);

    for (const sena of roundSigns) {
      usageCount.set(sena.id, (usageCount.get(sena.id) ?? 0) + 1);
    }

    const roundId = `match-r${roundIndex + 1}`;
    const pairs: MatchPairEntry[] = roundSigns.map((sign) => ({
      pairKey: sign.id,
      sign,
      labelTexts: getPairLabelTexts(sign),
    }));

    const rawCards: MatchCard[] = [];
    for (const entry of pairs) {
      if (roundType === 'media-media') {
        rawCards.push({
          cardId: `${roundId}-${entry.pairKey}-a`,
          pairKey: entry.pairKey,
          variant: 'media',
          sign: entry.sign,
          labelTexts: entry.labelTexts,
        });
        rawCards.push({
          cardId: `${roundId}-${entry.pairKey}-b`,
          pairKey: entry.pairKey,
          variant: 'media',
          sign: entry.sign,
          labelTexts: entry.labelTexts,
        });
      } else {
        rawCards.push({
          cardId: `${roundId}:${entry.pairKey}:media`,
          pairKey: entry.pairKey,
          variant: 'media',
          sign: entry.sign,
          labelTexts: entry.labelTexts,
        });
        rawCards.push({
          cardId: `${roundId}:${entry.pairKey}:label`,
          pairKey: entry.pairKey,
          variant: 'label',
          sign: entry.sign,
          labelTexts: entry.labelTexts,
        });
      }
    }

    const cards = shuffleItems(rawCards, rng);
    const pairCount = Math.min(5, Math.max(1, pairs.length)) as 1 | 2 | 3 | 4 | 5;

    rounds.push({
      roundId,
      roundIndex,
      roundType,
      pairCount,
      pairs,
      cards,
      usedDifficultyFallback: selection.usedDifficultyFallback,
      usedPoolFallback: poolSelection.usedPoolFallback || lackedEnoughSigns,
      hintPairKey: pairs[0]?.pairKey ?? '',
    });
  }

  const usedPoolFallback = poolSelection.usedPoolFallback || lackedEnoughSigns;
  const fallbackReason = poolSelection.fallbackReason
    ? poolSelection.fallbackReason
    : lackedEnoughSigns
      ? `Solo había ${distinctPrimary.length} ${
          distinctPrimary.length === 1 ? 'seña disponible' : 'señas disponibles'
        }; se ajustaron los pares por tablero.`
      : undefined;

  return {
    questions: rounds,
    usedDifficultyFallback: anyDifficultyFallback,
    usedPoolFallback,
    fallbackReason,
  };
}

function isValidMatchCard(card: MatchCard | null | undefined): card is MatchCard {
  if (!card) return false;
  if (typeof card.cardId !== 'string' || card.cardId.trim().length === 0) return false;
  if (typeof card.pairKey !== 'string' || card.pairKey.trim().length === 0) return false;
  return card.variant === 'media' || card.variant === 'label';
}

/**
 * Evalúa la selección de dos cartas en Encuentra el par sin penalizar ni
 * lanzar excepciones ante toques en la misma carta, mismo tipo (en `'media-label'`)
 * o datos inválidos. En `'media-media'` evalúa directamente si coinciden.
 */
export function evaluatePairSelection(
  cardA: MatchCard | null | undefined,
  cardB: MatchCard | null | undefined,
  roundType: MatchRoundType = 'media-label',
): PairSelectionEvaluation {
  if (!isValidMatchCard(cardA) || !isValidMatchCard(cardB)) {
    return 'invalid';
  }
  if (cardA.cardId === cardB.cardId) {
    return 'same_card';
  }
  if (roundType === 'media-label' && cardA.variant === cardB.variant) {
    return 'same_variant';
  }
  if (cardA.pairKey === cardB.pairKey) {
    return 'match';
  }
  return 'mismatch';
}

/**
 * Resume un tablero de Encuentra el par generando exactamente un
 * `RoundAttemptRecord` único por cada par (`ACIERTO`, `FALLO` o `TIMEOUT`).
 */
export function summarizeBoardAttempts(
  round: MatchPairsRound,
  matchedPairKeys: readonly string[],
  mismatchedPairKeys: readonly string[],
  timedOut: boolean,
  tiempoMs: number,
): RoundAttemptRecord[] {
  const safeTiempoMs =
    Number.isFinite(tiempoMs) && tiempoMs >= 0 ? Math.round(tiempoMs) : 0;

  const matchedSet = new Set(matchedPairKeys);
  const mismatchedSet = new Set(mismatchedPairKeys);
  const seenPairs = new Set<string>();
  const records: RoundAttemptRecord[] = [];

  for (const pair of round.pairs) {
    if (!pair || !pair.pairKey || seenPairs.has(pair.pairKey)) continue;
    seenPairs.add(pair.pairKey);

    const isMatched = matchedSet.has(pair.pairKey);
    const hadMismatch = mismatchedSet.has(pair.pairKey);

    let resultado: RoundAttemptRecord['resultado'];
    if (!isMatched) {
      resultado = timedOut ? 'TIMEOUT' : 'FALLO';
    } else if (hadMismatch) {
      resultado = 'FALLO';
    } else {
      resultado = 'ACIERTO';
    }

    const correctAnswerLabel = formatPairSummary(pair.labelTexts);

    records.push({
      senaId: pair.sign.id,
      glosa: pair.labelTexts.glosaUpper,
      resultado,
      tiempoMs: safeTiempoMs,
      correctAnswerLabel,
      selectedAnswerLabel: isMatched ? correctAnswerLabel : undefined,
      isReviewCandidate: resultado !== 'ACIERTO',
    });
  }

  return records;
}
