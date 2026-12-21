import { createSeededRng, shuffleItems } from '@/utils/random';
import { normalizeSearchText } from '@/utils/text';
import type {
  CulturalQuizQuestion,
  CulturalQuizQuestionType,
} from '../types';

export const CULTURAL_QUIZ_ROUND_SIZE = 3;

const QUIZ_QUESTION_TYPES: readonly CulturalQuizQuestionType[] = [
  'multiple_choice',
  'true_false',
  'fill_blank',
];

export interface QuizAttemptOption {
  id: string;
  text: string;
  isCorrect: boolean;
}

export interface QuizAttemptQuestion {
  id: string;
  type: CulturalQuizQuestionType;
  sourceId: string;
  prompt: string;
  options: readonly QuizAttemptOption[];
  correctOptionId: string;
  explanation: string;
}

export interface CulturalQuizAttempt {
  sectionSlug: string;
  attemptNumber: number;
  questions: readonly QuizAttemptQuestion[];
  signature: string;
}

export interface BuildCulturalQuizAttemptInput {
  sectionSlug: string;
  bank: readonly CulturalQuizQuestion[];
  previousSignature?: string | null;
  roundSize?: number;
  seed?: number | string;
  attemptNumber?: number;
}

export interface QuizOptionEvaluation {
  isCorrect: boolean;
  selectedOption: QuizAttemptOption | null;
  correctOption: QuizAttemptOption | null;
  explanation: string;
}

export const CULTURAL_QUIZ_TYPE_LABELS: Record<CulturalQuizQuestionType, string> = {
  multiple_choice: 'Elige la respuesta',
  true_false: 'Verdadero o falso',
  fill_blank: 'Completa la frase',
};

function readRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function normalizeQuestionType(raw: unknown): CulturalQuizQuestionType {
  if (
    raw === 'multiple_choice' ||
    raw === 'true_false' ||
    raw === 'fill_blank'
  ) {
    return raw;
  }
  return 'multiple_choice';
}

/**
 * Normaliza preguntas del catálogo local (`pregunta/opciones/indice_correcto/
 * explicacion`) o del banco base (`prompt/options/correctIndex/explanation/type`),
 * descartando entradas corruptas o incompletas sin lanzar excepciones.
 */
export function normalizeQuizQuestions(
  raw: unknown,
  idPrefix = 'cultura',
): CulturalQuizQuestion[] {
  if (!Array.isArray(raw)) return [];
  const result: CulturalQuizQuestion[] = [];
  const seenIds = new Set<string>();

  raw.forEach((item, index) => {
    const record = readRecord(item);
    if (!record) return;

    const rawPrompt =
      typeof record.prompt === 'string'
        ? record.prompt
        : typeof record.pregunta === 'string'
          ? record.pregunta
          : '';
    const prompt = rawPrompt.trim();
    if (!prompt) return;

    const type = normalizeQuestionType(record.type);

    let rawOptions = Array.isArray(record.options)
      ? record.options
      : Array.isArray(record.opciones)
        ? record.opciones
        : [];
    if (type === 'true_false' && rawOptions.length === 0) {
      rawOptions = ['Verdadero', 'Falso'];
    }

    const rawCorrect =
      typeof record.correctIndex === 'number'
        ? record.correctIndex
        : typeof record.indice_correcto === 'number'
          ? record.indice_correcto
          : Number.NaN;
    if (
      !Number.isInteger(rawCorrect) ||
      rawCorrect < 0 ||
      rawCorrect >= rawOptions.length
    ) {
      return;
    }

    // Q-01: resolver la opción correcta ANTES de filtrar vacíos/duplicados
    // para que el índice no se desplace silenciosamente.
    const rawCorrectOption = rawOptions[rawCorrect];
    if (typeof rawCorrectOption !== 'string') return;
    const rawCorrectText = rawCorrectOption.trim();
    if (!rawCorrectText) return;
    const correctOptionKey = normalizeSearchText(rawCorrectText);

    const cleanedOptions: string[] = [];
    const seenOptions = new Set<string>();
    let cleanedCorrectIndex = -1;
    for (const option of rawOptions) {
      if (typeof option !== 'string') continue;
      const text = option.trim();
      if (!text) continue;
      const key = normalizeSearchText(text);
      if (seenOptions.has(key)) continue;
      seenOptions.add(key);
      if (key === correctOptionKey && cleanedCorrectIndex < 0) {
        cleanedCorrectIndex = cleanedOptions.length;
      }
      cleanedOptions.push(text);
    }
    if (cleanedOptions.length < 2 || cleanedCorrectIndex < 0) return;

    const rawExplanation =
      typeof record.explanation === 'string'
        ? record.explanation
        : typeof record.explicacion === 'string'
          ? record.explicacion
          : '';
    const explanation =
      rawExplanation.trim() ||
      'Revisa este punto con calma y vuelve a intentarlo cuando quieras.';

    const rawId = typeof record.id === 'string' ? record.id.trim() : '';
    let id = rawId || `${idPrefix}-${index + 1}`;
    if (seenIds.has(id)) {
      let suffix = 2;
      while (seenIds.has(`${id}-${suffix}`)) suffix += 1;
      id = `${id}-${suffix}`;
    }
    seenIds.add(id);

    result.push({
      id,
      type,
      prompt,
      options: cleanedOptions,
      correctIndex: cleanedCorrectIndex,
      explanation,
    });
  });

  return result;
}

/**
 * Combina el banco curado local con las preguntas del artículo del catálogo,
 * sin duplicar preguntas equivalentes.
 */
export function mergeQuizBank(
  baseQuestions: readonly CulturalQuizQuestion[],
  catalogQuiz: unknown,
  idPrefix = 'catalogo',
): CulturalQuizQuestion[] {
  const normalizedBase = normalizeQuizQuestions(baseQuestions, `${idPrefix}-base`);
  const normalizedCatalog = normalizeQuizQuestions(catalogQuiz, idPrefix);
  const merged: CulturalQuizQuestion[] = [];
  const seenIds = new Set<string>();
  const seenPrompts = new Set<string>();

  for (const question of [...normalizedBase, ...normalizedCatalog]) {
    const promptKey = normalizeSearchText(question.prompt);
    if (seenIds.has(question.id) || seenPrompts.has(promptKey)) continue;
    seenIds.add(question.id);
    seenPrompts.add(promptKey);
    merged.push(question);
  }

  return merged;
}

export function buildQuizSignature(
  questions: readonly QuizAttemptQuestion[],
): string {
  return questions
    .map(
      (question) =>
        `${question.sourceId}:${question.options
          .map((option) => normalizeSearchText(option.text))
          .join('|')}`,
    )
    .join('||');
}

/**
 * Selecciona una ronda variada: primero procura incluir un representante de
 * cada formato disponible (selección, verdadero/falso y completar frase) y
 * completa los espacios restantes con preguntas mezcladas del banco.
 */
function selectRoundQuestions(
  pool: readonly CulturalQuizQuestion[],
  count: number,
  rng: () => number,
): CulturalQuizQuestion[] {
  const buckets = new Map<CulturalQuizQuestionType, CulturalQuizQuestion[]>();
  for (const type of QUIZ_QUESTION_TYPES) {
    buckets.set(type, []);
  }
  for (const question of pool) {
    const type = question.type ?? 'multiple_choice';
    buckets.get(type)?.push(question);
  }

  const shuffledBuckets = new Map<CulturalQuizQuestionType, CulturalQuizQuestion[]>();
  for (const type of QUIZ_QUESTION_TYPES) {
    shuffledBuckets.set(type, shuffleItems(buckets.get(type) ?? [], rng));
  }

  const availableTypes = QUIZ_QUESTION_TYPES.filter(
    (type) => (buckets.get(type)?.length ?? 0) > 0,
  );

  const selected: CulturalQuizQuestion[] = [];
  const usedIds = new Set<string>();

  for (const type of shuffleItems(availableTypes, rng)) {
    if (selected.length >= count) break;
    const next = shuffledBuckets.get(type)?.shift();
    if (next && !usedIds.has(next.id)) {
      selected.push(next);
      usedIds.add(next.id);
    }
  }

  if (selected.length < count) {
    const remaining = shuffleItems(
      pool.filter((question) => !usedIds.has(question.id)),
      rng,
    );
    for (const question of remaining) {
      if (selected.length >= count) break;
      selected.push(question);
      usedIds.add(question.id);
    }
  }

  return shuffleItems(selected, rng);
}

function composeAttempt(
  pool: readonly CulturalQuizQuestion[],
  count: number,
  rng: () => number,
): { questions: QuizAttemptQuestion[]; signature: string } {
  const selected = selectRoundQuestions(pool, count, rng);
  const questions: QuizAttemptQuestion[] = selected.map((question, index) => {
    const type = question.type ?? 'multiple_choice';
    const rawOptions: QuizAttemptOption[] = question.options.map(
      (text, optionIndex) => ({
        id: `${question.id}-opt-${optionIndex}`,
        text,
        isCorrect: optionIndex === question.correctIndex,
      }),
    );
    const shuffledOptions =
      type === 'true_false' ? rawOptions : shuffleItems(rawOptions, rng);
    const correctOption =
      shuffledOptions.find((option) => option.isCorrect) ?? null;
    return {
      id: `${question.id}-attempt-q-${index + 1}`,
      type,
      sourceId: question.id,
      prompt: question.prompt,
      options: shuffledOptions,
      correctOptionId: correctOption?.id ?? shuffledOptions[0]?.id ?? '',
      explanation: question.explanation,
    };
  });
  return { questions, signature: buildQuizSignature(questions) };
}

function rotateQuestionOptionsToVary(
  questions: readonly QuizAttemptQuestion[],
): QuizAttemptQuestion[] {
  let targetIndex = questions.findIndex(
    (question) =>
      question.type !== 'true_false' && question.options.length >= 2,
  );
  if (targetIndex < 0) {
    targetIndex = questions.findIndex((question) => question.options.length >= 2);
  }
  if (targetIndex < 0) return [...questions];

  return questions.map((question, index) => {
    if (index !== targetIndex) return question;
    const rotated = [
      question.options[question.options.length - 1],
      ...question.options.slice(0, question.options.length - 1),
    ];
    return { ...question, options: rotated };
  });
}

/**
 * Construye un intento de Quiz corto con dinámicas variadas:
 * - Ronda de 3 preguntas combinando selección, verdadero/falso y completar frase
 *   cuando el banco ofrece esos formatos.
 * - Mezcla preguntas y opciones en cada intento (en verdadero/falso conserva el
 *   orden claro de los dos botones).
 * - Evita repetir exactamente la firma del intento anterior cuando hay alternativas.
 */
export function buildCulturalQuizAttempt(
  input: BuildCulturalQuizAttemptInput,
): CulturalQuizAttempt {
  const requestedRound = Number(input.roundSize);
  const roundSize =
    Number.isFinite(requestedRound) && requestedRound >= 1
      ? Math.floor(requestedRound)
      : CULTURAL_QUIZ_ROUND_SIZE;

  const pool = normalizeQuizQuestions(input.bank, `${input.sectionSlug}-banco`);
  const uniquePool: CulturalQuizQuestion[] = [];
  const seenPrompts = new Set<string>();
  for (const question of pool) {
    const key = normalizeSearchText(question.prompt);
    if (seenPrompts.has(key)) continue;
    seenPrompts.add(key);
    uniquePool.push(question);
  }

  const attemptNumber =
    typeof input.attemptNumber === 'number' &&
    Number.isFinite(input.attemptNumber) &&
    input.attemptNumber >= 1
      ? Math.floor(input.attemptNumber)
      : 1;

  if (uniquePool.length === 0) {
    return {
      sectionSlug: input.sectionSlug,
      attemptNumber,
      questions: [],
      signature: '',
    };
  }

  const count = Math.min(roundSize, uniquePool.length);
  const rng = createSeededRng(input.seed);
  let composed = composeAttempt(uniquePool, count, rng);

  const previousSignature =
    typeof input.previousSignature === 'string'
      ? input.previousSignature
      : '';

  if (previousSignature && composed.signature === previousSignature) {
    for (let retry = 0; retry < 12; retry += 1) {
      const candidate = composeAttempt(uniquePool, count, rng);
      if (candidate.signature !== previousSignature) {
        composed = candidate;
        break;
      }
    }

    if (composed.signature === previousSignature && uniquePool.length > count) {
      const rotatedPool = [...uniquePool.slice(1), uniquePool[0]];
      const rotatedCandidate = composeAttempt(rotatedPool, count, rng);
      if (rotatedCandidate.signature !== previousSignature) {
        composed = rotatedCandidate;
      }
    }

    if (composed.signature === previousSignature) {
      const rotatedQuestions = rotateQuestionOptionsToVary(composed.questions);
      composed = {
        questions: rotatedQuestions,
        signature: buildQuizSignature(rotatedQuestions),
      };
    }
  }

  return {
    sectionSlug: input.sectionSlug,
    attemptNumber,
    questions: composed.questions,
    signature: composed.signature,
  };
}

/**
 * Evalúa una opción seleccionada sin lanzar excepciones ante IDs inesperados.
 */
export function evaluateQuizOption(
  question: QuizAttemptQuestion,
  selectedOptionId: string | null | undefined,
): QuizOptionEvaluation {
  const normalizedId =
    typeof selectedOptionId === 'string' ? selectedOptionId.trim() : '';
  const selectedOption =
    question.options.find((option) => option.id === normalizedId) ?? null;
  const correctOption =
    question.options.find((option) => option.isCorrect) ??
    question.options.find((option) => option.id === question.correctOptionId) ??
    null;
  const isCorrect = Boolean(
    selectedOption &&
      (selectedOption.id === question.correctOptionId || selectedOption.isCorrect),
  );
  return {
    isCorrect,
    selectedOption,
    correctOption,
    explanation: question.explanation,
  };
}

export type CulturalQuizPhase = 'preparing' | 'active' | 'completed' | 'error';

export interface CulturalQuizReducerState {
  phase: CulturalQuizPhase;
  attempt: CulturalQuizAttempt | null;
  currentIndex: number;
  selectedOptionId: string | null;
  isAnswered: boolean;
  correctCount: number;
  lastResult: { score: number; total: number } | null;
}

export const INITIAL_CULTURAL_QUIZ_STATE: CulturalQuizReducerState = {
  phase: 'preparing',
  attempt: null,
  currentIndex: 0,
  selectedOptionId: null,
  isAnswered: false,
  correctCount: 0,
  lastResult: null,
};

export type CulturalQuizAction =
  | { type: 'START'; attempt: CulturalQuizAttempt }
  | { type: 'START_ERROR' }
  | { type: 'SELECT_OPTION'; optionId: string }
  | { type: 'NEXT' };

/**
 * Máquina de estados pura e inmutable del quiz corto: impide responder dos
 * veces, sumar puntos duplicados o avanzar fuera de rango.
 */
export function culturalQuizReducer(
  state: CulturalQuizReducerState,
  action: CulturalQuizAction,
): CulturalQuizReducerState {
  switch (action.type) {
    case 'START': {
      if (!action.attempt || action.attempt.questions.length === 0) {
        return {
          ...INITIAL_CULTURAL_QUIZ_STATE,
          phase: 'error',
        };
      }
      return {
        phase: 'active',
        attempt: action.attempt,
        currentIndex: 0,
        selectedOptionId: null,
        isAnswered: false,
        correctCount: 0,
        lastResult: null,
      };
    }
    case 'START_ERROR':
      return {
        ...INITIAL_CULTURAL_QUIZ_STATE,
        phase: 'error',
      };
    case 'SELECT_OPTION': {
      if (
        state.phase !== 'active' ||
        !state.attempt ||
        state.isAnswered ||
        state.selectedOptionId !== null
      ) {
        return state;
      }
      const question = state.attempt.questions[state.currentIndex];
      if (!question) return state;
      const evaluation = evaluateQuizOption(question, action.optionId);
      if (!evaluation.selectedOption) return state;
      return {
        ...state,
        selectedOptionId: action.optionId,
        isAnswered: true,
        correctCount: evaluation.isCorrect
          ? state.correctCount + 1
          : state.correctCount,
      };
    }
    case 'NEXT': {
      if (
        state.phase !== 'active' ||
        !state.attempt ||
        !state.isAnswered ||
        state.currentIndex < 0 ||
        state.currentIndex >= state.attempt.questions.length
      ) {
        return state;
      }
      const total = state.attempt.questions.length;
      if (state.currentIndex + 1 >= total) {
        return {
          ...state,
          phase: 'completed',
          lastResult: {
            score: state.correctCount,
            total,
          },
        };
      }
      return {
        ...state,
        currentIndex: state.currentIndex + 1,
        selectedOptionId: null,
        isAnswered: false,
      };
    }
    default:
      return state;
  }
}

