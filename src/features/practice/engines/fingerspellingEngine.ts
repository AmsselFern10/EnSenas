import type { Sena } from '@/data/supabase/types';
import {
  hasLsnAlphabetVector,
  isLsnDynamicLetter,
  LSN_ALPHABET_KEYS,
  type LsnAlphabetKey,
  resolveLsnAlphabetTokenFromSign,
} from '@/ui/components/LsnAlphabetVector';
import type { EngineBuildConfig, EngineBuildResult, RoundAttemptRecord } from './types';
import {
  buildSequenceWithoutConsecutiveRepeats,
  createSeededRng,
  resolveEngineRoundCount,
  resolveReadableSignLabel,
  sanitizeUniqueSigns,
  type SeededRng,
  selectSignPool,
  shuffleItems,
} from './utils';

const ENYE_SENTINEL = 'QENYEQ';
const INVALID_WORD_TOKENS = new Set(['null', 'undefined', 'nan']);

export type FingerspellingDirection = 'WORD_TO_SIGNS' | 'SIGNS_TO_WORD';

export interface SpellingTile {
  tileId: string;
  letter: string;
  isDistractor: boolean;
  isDynamic: boolean;
  hasVector: boolean;
  signId?: string;
}

export interface FingerspellingHintData {
  letterCount: number;
  firstLetter: string;
  rhythmTip: string;
}

export interface FingerspellingQuestion {
  questionId: string;
  direction: FingerspellingDirection;
  targetSign: Sena;
  targetWord: string;
  expectedSequence: LsnAlphabetKey[];
  tilePool: SpellingTile[];
  usedDifficultyFallback: boolean;
  usedPoolFallback: boolean;
  hintData: FingerspellingHintData;
}

export interface LetterPlacementValidation {
  valid: boolean;
  reason?: 'empty_letter' | 'already_placed' | 'slot_full' | 'invalid_tile';
  nextLetters?: string[];
}

/**
 * Normaliza una palabra o glosa para dactilología:
 * - Conserva `Ñ` explícitamente y remueve tildes diacríticas de vocales (`Á -> A`, etc.).
 * - Toma el término principal antes de `/` y elimina espacios, guiones o símbolos no alfanuméricos.
 */
export function normalizeFingerspellingWord(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || INVALID_WORD_TOKENS.has(trimmed.toLowerCase())) return '';

  const primarySegment = trimmed.split('/')[0] ?? trimmed;
  const preserved = primarySegment
    .replace(/ñ/g, ENYE_SENTINEL)
    .replace(/Ñ/g, ENYE_SENTINEL);
  const clean = preserved
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(new RegExp(ENYE_SENTINEL, 'g'), 'Ñ')
    .replace(/[^A-ZÑ0-9]/g, '');

  return clean;
}

/**
 * Tokeniza una palabra en grafías oficiales del alfabeto LSN (`A..Z`, `Ñ`, `CH`, `LL`, `RR`).
 * Ejemplo: `"OCHO"` → `['O', 'CH', 'O']`, `"NIÑO"` → `['N', 'I', 'Ñ', 'O']`.
 */
export function tokenizeLsnWord(raw: unknown): LsnAlphabetKey[] {
  const word = normalizeFingerspellingWord(raw);
  if (!word || /\d/.test(word)) return [];

  const tokens: LsnAlphabetKey[] = [];
  let i = 0;
  while (i < word.length) {
    const pair = word.slice(i, i + 2);
    if (pair === 'CH' || pair === 'LL' || pair === 'RR') {
      tokens.push(pair);
      i += 2;
      continue;
    }
    const single = word[i];
    if (single && hasLsnAlphabetVector(single)) {
      tokens.push(single);
    } else {
      return [];
    }
    i += 1;
  }
  return tokens;
}

function buildAlphabetSignMap(signs: readonly Sena[]): Map<LsnAlphabetKey, string> {
  const map = new Map<LsnAlphabetKey, string>();
  for (const sena of signs) {
    if (!sena.activo) continue;
    const token = resolveLsnAlphabetTokenFromSign(sena);
    if (token && !map.has(token)) {
      map.set(token, sena.id);
    }
  }
  return map;
}

interface CandidateWordEntry {
  sign: Sena;
  word: string;
  tokens: LsnAlphabetKey[];
}

/**
 * Excluye las 30 entradas del alfabeto LSN (incluyendo `LETRA CH`, `LETRA LL`,
 * `LETRA RR` y `LETRA ENE` / `Letra Ñ (Eñe)`) para que nunca salgan como palabras a deletrear.
 */
export function isAlphabetLetterEntry(sena: Sena): boolean {
  const raw = typeof sena.glosa === 'string' ? sena.glosa.trim().toLowerCase() : '';
  if (/^letra\s+/i.test(raw)) return true;
  const resolved = resolveLsnAlphabetTokenFromSign(sena);
  if (resolved !== null && raw.length <= 9) {
    return true;
  }
  return false;
}

function extractEligibleWordEntries(pool: readonly Sena[]): CandidateWordEntry[] {
  const seenWords = new Set<string>();
  const entries: CandidateWordEntry[] = [];

  for (const sena of pool) {
    if (isAlphabetLetterEntry(sena)) continue;
    const fromGlosa = normalizeFingerspellingWord(sena.glosa);
    const word =
      fromGlosa.length > 0
        ? fromGlosa
        : normalizeFingerspellingWord(resolveReadableSignLabel(sena));
    if (word.length < 2 || /\d/.test(word) || seenWords.has(word)) continue;

    const tokens = tokenizeLsnWord(word);
    // Excluir grafías individuales (p. ej. "CH", "LL", "RR") y palabras sin vectores válidos
    if (tokens.length < 2) continue;

    seenWords.add(word);
    entries.push({ sign: sena, word, tokens });
  }

  return entries;
}

function isPreferredForDifficulty(
  wordLength: number,
  difficulty: EngineBuildConfig['difficulty'],
): boolean {
  switch (difficulty) {
    case 'FACIL':
      return wordLength >= 3 && wordLength <= 4;
    case 'MEDIO':
      return wordLength >= 4 && wordLength <= 7;
    case 'DIFICIL':
      return wordLength >= 6;
  }
}

function getDistractorTargetCount(
  difficulty: EngineBuildConfig['difficulty'],
  wordLength: number,
): number {
  switch (difficulty) {
    case 'FACIL':
      return 0;
    case 'MEDIO':
      return 2;
    case 'DIFICIL':
      return wordLength >= 6 ? 4 : 3;
  }
}

function pickDistractorLetters(
  expectedSequence: readonly LsnAlphabetKey[],
  count: number,
  rng: SeededRng,
): { letters: LsnAlphabetKey[]; usedFallback: boolean } {
  if (count <= 0) {
    return { letters: [], usedFallback: false };
  }

  const wordLetters = new Set<string>(expectedSequence);
  const unused = shuffleItems(
    LSN_ALPHABET_KEYS.filter((ch) => !wordLetters.has(ch)),
    rng,
  );

  if (unused.length >= count) {
    return { letters: unused.slice(0, count), usedFallback: false };
  }

  const chosen = unused.slice();
  const remaining = shuffleItems(LSN_ALPHABET_KEYS, rng);
  for (const ch of remaining) {
    if (chosen.length >= count) break;
    chosen.push(ch);
  }

  return { letters: chosen, usedFallback: true };
}

function shuffleAvoidSolvedOrder(
  tiles: readonly SpellingTile[],
  expectedSequence: readonly string[],
  rng: SeededRng,
): SpellingTile[] {
  let best = shuffleItems(tiles, rng);
  if (expectedSequence.length <= 1 || best.length <= 1) {
    return best;
  }

  const expectedJoined = expectedSequence.join('');
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const candidate = shuffleItems(tiles, rng);
    const nonDistractorsJoined = candidate
      .filter((t) => !t.isDistractor)
      .map((t) => t.letter)
      .join('');
    if (nonDistractorsJoined !== expectedJoined) {
      return candidate;
    }
    best = candidate;
  }

  // Intercambiar dos fichas si tras barajar aún quedó en orden literal
  if (
    best.filter((t) => !t.isDistractor).map((t) => t.letter).join('') ===
    expectedJoined
  ) {
    const copy = best.slice();
    const first = copy[0];
    const last = copy[copy.length - 1];
    if (first && last && first.letter !== last.letter) {
      copy[0] = last;
      copy[copy.length - 1] = first;
      return copy;
    }
  }

  return best;
}

/**
 * Construye el mazo bidireccional alternado para `DACTILOLOGIA_ORDEN` (Dactilología):
 * - Alterna equilibradamente entre `WORD_TO_SIGNS` (Palabra → Vectores validados LSN)
 *   y `SIGNS_TO_WORD` (Vectores validados LSN → Letras, sin revelar la glosa).
 * - Tokeniza respetando dígrafos LSN (`CH`, `LL`, `RR`) y `Ñ`.
 * - FACIL: palabras cortas (3–4 grafías) con 0 distractoras.
 * - MEDIO: longitud media (4–7 grafías) con 2 distractoras.
 * - DIFICIL: palabras largas (>= 6 grafías) con 3–4 distractoras y fallback limpio.
 */
export function buildFingerspellingDeck(
  config: EngineBuildConfig,
): EngineBuildResult<FingerspellingQuestion> {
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
  let allEntries = extractEligibleWordEntries(primaryPool);
  let usedGlobalWordFallback = false;

  if (allEntries.length === 0 && sanitizedConfig.allSigns.length > 0) {
    const globalEntries = extractEligibleWordEntries(sanitizedConfig.allSigns);
    if (globalEntries.length > 0) {
      allEntries = globalEntries;
      usedGlobalWordFallback = true;
    }
  }

  if (allEntries.length === 0) {
    return {
      questions: [],
      usedDifficultyFallback: false,
      usedPoolFallback: true,
      fallbackReason: poolSelection.fallbackReason,
    };
  }

  const targetCount = resolveEngineRoundCount(
    sanitizedConfig.questionCount,
    sanitizedConfig.filterScope,
  );
  const entryBySignId = new Map(allEntries.map((e) => [e.sign.id, e]));

  const preferredSigns = allEntries
    .filter((e) => isPreferredForDifficulty(e.tokens.length, config.difficulty))
    .map((e) => e.sign);
  const fallbackSigns = allEntries
    .filter((e) => !isPreferredForDifficulty(e.tokens.length, config.difficulty))
    .map((e) => e.sign);

  let anyDifficultyFallback = preferredSigns.length === 0;
  let orderedSelectionPool: Sena[];

  if (preferredSigns.length >= targetCount) {
    orderedSelectionPool = preferredSigns;
  } else if (preferredSigns.length > 0 && fallbackSigns.length > 0) {
    // Priorizar las palabras del nivel y completar sin repetir hasta cubrir el pool disponible
    orderedSelectionPool = [
      ...shuffleItems(preferredSigns, rng),
      ...shuffleItems(fallbackSigns, rng),
    ];
    anyDifficultyFallback = true;
  } else {
    orderedSelectionPool = allEntries.map((e) => e.sign);
    if (preferredSigns.length === 0) {
      anyDifficultyFallback = true;
    }
  }

  let selectedSigns: Sena[];
  if (orderedSelectionPool.length >= targetCount) {
    selectedSigns =
      preferredSigns.length >= targetCount
        ? shuffleItems(orderedSelectionPool, rng).slice(0, targetCount)
        : orderedSelectionPool.slice(0, targetCount);
  } else {
    selectedSigns = buildSequenceWithoutConsecutiveRepeats(
      orderedSelectionPool,
      targetCount,
      rng,
    );
  }

  const fullUniverse =
    sanitizedConfig.allSigns.length > 0 ? sanitizedConfig.allSigns : primaryPool;
  const alphabetSignMap = buildAlphabetSignMap(fullUniverse);

  const questions: FingerspellingQuestion[] = selectedSigns.map((sign, index) => {
    const questionId = `spell-q${index + 1}`;
    const direction: FingerspellingDirection =
      index % 2 === 0 ? 'WORD_TO_SIGNS' : 'SIGNS_TO_WORD';
    const matchedEntry = entryBySignId.get(sign.id);
    const targetWord =
      matchedEntry?.word || normalizeFingerspellingWord(sign.glosa);
    const expectedSequence =
      matchedEntry?.tokens ?? tokenizeLsnWord(targetWord);

    const distractorCount = getDistractorTargetCount(
      config.difficulty,
      expectedSequence.length,
    );
    const distractorResult = pickDistractorLetters(
      expectedSequence,
      distractorCount,
      rng,
    );
    if (distractorResult.usedFallback) {
      anyDifficultyFallback = true;
    }

    const baseTiles: SpellingTile[] = expectedSequence.map((letter, idx) => ({
      tileId: `${questionId}-req-${idx}`,
      letter,
      isDistractor: false,
      isDynamic: isLsnDynamicLetter(letter),
      hasVector: hasLsnAlphabetVector(letter),
      signId: alphabetSignMap.get(letter),
    }));

    const distractorTiles: SpellingTile[] = distractorResult.letters.map(
      (letter, idx) => ({
        tileId: `${questionId}-dist-${idx}`,
        letter,
        isDistractor: true,
        isDynamic: isLsnDynamicLetter(letter),
        hasVector: hasLsnAlphabetVector(letter),
        signId: alphabetSignMap.get(letter),
      }),
    );

    const tilePool = shuffleAvoidSolvedOrder(
      [...baseTiles, ...distractorTiles],
      expectedSequence,
      rng,
    );

    const hasDigraph = expectedSequence.some((t) => t.length === 2);

    return {
      questionId,
      direction,
      targetSign: sign,
      targetWord,
      expectedSequence,
      tilePool,
      usedDifficultyFallback:
        !isPreferredForDifficulty(expectedSequence.length, config.difficulty) ||
        distractorResult.usedFallback,
      usedPoolFallback: poolSelection.usedPoolFallback,
      hintData: {
        letterCount: expectedSequence.length,
        firstLetter: expectedSequence[0] ?? '',
        rhythmTip:
          direction === 'WORD_TO_SIGNS'
            ? hasDigraph
              ? 'Recuerda que CH, LL y RR tienen un solo vector propio en LSN.'
              : 'Observa las flechas en las señas dinámicas antes de elegir.'
            : hasDigraph
              ? 'Esta palabra incluye un dígrafo (CH, LL o RR) como una sola ficha.'
              : 'Toca cualquier vector para verlo ampliado y retira una casilla tocándola.',
      },
    };
  });

  const usedPoolFallback =
    poolSelection.usedPoolFallback ||
    usedGlobalWordFallback ||
    allEntries.length < targetCount;

  return {
    questions,
    usedDifficultyFallback: anyDifficultyFallback,
    usedPoolFallback,
    fallbackReason: poolSelection.fallbackReason,
  };
}

/**
 * Valida la colocación segura de una ficha del banco en la siguiente ranura disponible.
 */
export function validateLetterPlacement(
  question: FingerspellingQuestion,
  currentPlacedTiles: readonly SpellingTile[],
  candidateTile: SpellingTile | null | undefined,
): LetterPlacementValidation {
  if (
    !candidateTile ||
    typeof candidateTile.tileId !== 'string' ||
    candidateTile.tileId.trim().length === 0
  ) {
    return { valid: false, reason: 'invalid_tile' };
  }

  const normalizedLetter = normalizeFingerspellingWord(candidateTile.letter);
  if (!normalizedLetter) {
    return { valid: false, reason: 'empty_letter' };
  }

  const belongsToPool = question.tilePool.some(
    (tile) => tile.tileId === candidateTile.tileId,
  );
  if (!belongsToPool) {
    return { valid: false, reason: 'invalid_tile' };
  }

  if (currentPlacedTiles.some((t) => t.tileId === candidateTile.tileId)) {
    return { valid: false, reason: 'already_placed' };
  }

  if (currentPlacedTiles.length >= question.expectedSequence.length) {
    return { valid: false, reason: 'slot_full' };
  }

  return {
    valid: true,
    nextLetters: [
      ...currentPlacedTiles.map((t) => normalizeFingerspellingWord(t.letter)),
      normalizedLetter,
    ],
  };
}

/**
 * Evalúa la secuencia armada de dactilología tolerando `null` (`TIMEOUT`)
 * y tiempos inválidos (`NaN` o negativos acotados a `0`).
 */
export function evaluateFingerspellingAnswer(
  question: FingerspellingQuestion,
  assembledLetters: readonly string[] | null | undefined,
  tiempoMs: number,
): RoundAttemptRecord {
  const safeTiempoMs =
    Number.isFinite(tiempoMs) && tiempoMs >= 0 ? Math.round(tiempoMs) : 0;
  const correctAnswerLabel = question.targetWord;

  if (assembledLetters === null || assembledLetters === undefined) {
    return {
      senaId: question.targetSign.id,
      glosa: question.targetWord,
      resultado: 'TIMEOUT',
      tiempoMs: safeTiempoMs,
      correctAnswerLabel,
      isReviewCandidate: true,
    };
  }

  const normalizedAssembled = assembledLetters
    .map((item) => normalizeFingerspellingWord(item))
    .filter((item) => item.length > 0);

  const isExactMatch =
    normalizedAssembled.length === question.expectedSequence.length &&
    normalizedAssembled.every(
      (ch, idx) => ch === question.expectedSequence[idx],
    );

  return {
    senaId: question.targetSign.id,
    glosa: question.targetWord,
    resultado: isExactMatch ? 'ACIERTO' : 'FALLO',
    tiempoMs: safeTiempoMs,
    correctAnswerLabel,
    selectedAnswerLabel:
      normalizedAssembled.length > 0 ? normalizedAssembled.join('') : undefined,
    isReviewCandidate: !isExactMatch,
  };
}
