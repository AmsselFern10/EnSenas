import type { Sena } from '@/data/supabase/types';
import { normalizeSearchText } from '@/utils/text';
import type { QuestionCount } from '../constants/practiceModes';
import type { PreGameFilterScope } from '../utils/preGameConfig';
import type { EngineBuildConfig } from './types';

/**
 * Normaliza la cantidad de rondas para cualquier motor:
 * - `10` únicamente cuando `filterScope === 'ALL'`; en otros filtros normaliza a `3` (o `6` si vino > 7).
 * - Soporta `3`, `6` y `10` de forma estricta.
 */
export function resolveEngineRoundCount(
  rawQuestionCount: unknown,
  filterScope: PreGameFilterScope = 'ALL',
): QuestionCount {
  if (rawQuestionCount === 10 || rawQuestionCount === '10') {
    return filterScope === 'ALL' ? 10 : 3;
  }
  if (rawQuestionCount === 6 || rawQuestionCount === '6') return 6;
  if (rawQuestionCount === 3 || rawQuestionCount === '3') return 3;

  const numeric = Number(rawQuestionCount);
  if (Number.isFinite(numeric)) {
    if (numeric >= 8) {
      return filterScope === 'ALL' ? 10 : 6;
    }
    if (numeric >= 5) {
      return 6;
    }
  }
  return 3;
}

/**
 * Normaliza cadenas para búsqueda o comparación segura en motores.
 */
export type SeededRng = () => number;

const INVALID_LABEL_TOKENS = new Set(['null', 'undefined', 'nan']);

export interface GlosaDisplayPair {
  glosaUpper: string;
  secondaryName: string | null;
}

function cleanReadableToken(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || INVALID_LABEL_TOKENS.has(trimmed.toLowerCase())) return '';
  return trimmed;
}

/**
 * Principio de no redundancia (Mayer): devuelve la glosa en mayúsculas y
 * omite `secondaryName` cuando el nombre común coincide con la glosa al
 * normalizar mayúsculas y tildes (p. ej. "A"/"A" o "HOLA"/"Hola").
 */
export function getGlosaDisplayPair(sena: Sena): GlosaDisplayPair {
  const rawGlosa = cleanReadableToken(sena.glosa);
  const rawName = cleanReadableToken(sena.nombre_comun);

  const glosaUpper = (rawGlosa || rawName || 'SEÑA LSN').toUpperCase();
  if (!rawName) {
    return { glosaUpper, secondaryName: null };
  }

  const sameNormalized =
    normalizeSearchText(rawName) === normalizeSearchText(glosaUpper);

  return {
    glosaUpper,
    secondaryName: sameNormalized ? null : rawName,
  };
}

/**
 * Devuelve una etiqueta legible garantizada a partir de `nombre_comun` con
 * respaldo seguro en `glosa` (nunca `"undefined"`, `"null"` o cadena vacía).
 */
export function resolveReadableSignLabel(sena: Sena): string {
  const rawCommon = cleanReadableToken(sena.nombre_comun);
  if (rawCommon) {
    return rawCommon;
  }

  const rawGlosa = cleanReadableToken(sena.glosa);
  if (rawGlosa) {
    return rawGlosa;
  }

  return 'Seña LSN';
}

export function sanitizeUniqueSigns(signs: readonly Sena[]): Sena[] {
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

export function buildSequenceWithoutConsecutiveRepeats(
  pool: readonly Sena[],
  questionCount: number,
  rng: SeededRng,
): Sena[] {
  if (pool.length === 0 || questionCount <= 0) return [];

  const result: Sena[] = [];
  let lastId: string | null = null;

  while (result.length < questionCount) {
    const batch = shuffleItems(pool, rng);
    if (batch.length > 1 && lastId && batch[0].id === lastId) {
      const tmp = batch[0];
      batch[0] = batch[1];
      batch[1] = tmp;
    }

    for (const item of batch) {
      if (result.length >= questionCount) break;
      result.push(item);
      lastId = item.id;
    }
  }

  return result;
}

function hashStringSeed(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Generador pseudoaleatorio determinista (Mulberry32) cuando se provee semilla,
 * ideal para pruebas unitarias reproducibles; si no se especifica semilla, usa
 * una semilla aleatoria estándar.
 */
export function createSeededRng(seed?: number | string): SeededRng {
  let state: number;
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    state = seed >>> 0;
  } else if (typeof seed === 'string' && seed.length > 0) {
    state = hashStringSeed(seed);
  } else {
    state = (Math.random() * 0xffffffff) >>> 0;
  }

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Mezcla elementos mediante Fisher-Yates sin mutar el arreglo original.
 */
export function shuffleItems<T>(
  items: readonly T[],
  rng: SeededRng = createSeededRng(),
): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export interface SelectSignPoolResult {
  pool: Sena[];
  usedPoolFallback: boolean;
  fallbackReason?: string;
}

/**
 * Selecciona el conjunto elegible de señas activas según `filterScope`.
 * Si `fillWithAll === true` y el filtro específico aporta menos de `questionCount`
 * o resulta insuficiente, completa sin duplicar IDs desde `allSigns`.
 */
export function selectSignPool(config: EngineBuildConfig): SelectSignPoolResult {
  const activePool = config.signs.filter((s) => s.activo);
  const activeAll = config.allSigns.filter((s) => s.activo);
  const favoritesSet = new Set(config.favoriteIds);

  let scoped: Sena[];
  if (config.filterScope === 'FAVORITES') {
    const fromSigns = activePool.filter((s) => favoritesSet.has(s.id));
    scoped =
      fromSigns.length > 0
        ? fromSigns
        : activeAll.filter((s) => favoritesSet.has(s.id));
  } else if (config.filterScope === 'CATEGORY') {
    if (!config.categoryId) {
      scoped = [];
    } else {
      const fromSigns = activePool.filter(
        (s) => s.categoria_id === config.categoryId,
      );
      scoped =
        fromSigns.length > 0
          ? fromSigns
          : activeAll.filter((s) => s.categoria_id === config.categoryId);
    }
  } else {
    scoped = activePool.length > 0 ? activePool : activeAll;
  }

  const seenIds = new Set<string>();
  const uniqueScoped: Sena[] = [];
  for (const sena of scoped) {
    if (!seenIds.has(sena.id)) {
      seenIds.add(sena.id);
      uniqueScoped.push(sena);
    }
  }

  if (!config.fillWithAll) {
    return {
      pool: uniqueScoped,
      usedPoolFallback: false,
    };
  }

  const addedFromAll: Sena[] = [];
  for (const candidate of activeAll) {
    if (!seenIds.has(candidate.id)) {
      seenIds.add(candidate.id);
      addedFromAll.push(candidate);
    }
  }

  if (addedFromAll.length === 0) {
    return {
      pool: uniqueScoped,
      usedPoolFallback: false,
    };
  }

  return {
    pool: [...uniqueScoped, ...addedFromAll],
    usedPoolFallback: true,
    fallbackReason:
      uniqueScoped.length === 0
        ? 'El filtro seleccionado no tenía señas; se usó todo el catálogo disponible.'
        : 'Se completó la ronda con señas de otras categorías.',
  };
}

export interface PickDistractorsResult {
  items: Sena[];
  usedFallback: boolean;
}

/**
 * Elige `count` distractores distintos a `target`, priorizando aquellos que cumplen
 * `preferredPredicate` (p. ej. misma categoría o misma dificultad) y completando
 * desde `pool` general si el subconjunto preferido no alcanza.
 */
export function pickDistractorsSameOrAny(
  target: Sena,
  pool: readonly Sena[],
  preferredPredicate: (candidate: Sena) => boolean,
  count: number,
  rng: SeededRng = createSeededRng(),
): PickDistractorsResult {
  if (count <= 0) {
    return { items: [], usedFallback: false };
  }

  const targetNormGlosa = normalizeSearchText(target.glosa);
  const seenIds = new Set<string>([target.id]);
  const seenGlosas = new Set<string>([targetNormGlosa]);

  const candidates = pool.filter((s) => {
    if (!s.activo || seenIds.has(s.id)) return false;
    const normGlosa = normalizeSearchText(s.glosa);
    return normGlosa.length > 0 && !seenGlosas.has(normGlosa);
  });

  const preferred = shuffleItems(
    candidates.filter((s) => preferredPredicate(s)),
    rng,
  );
  const chosen: Sena[] = [];

  for (const item of preferred) {
    if (chosen.length >= count) break;
    const normGlosa = normalizeSearchText(item.glosa);
    if (!seenIds.has(item.id) && !seenGlosas.has(normGlosa)) {
      seenIds.add(item.id);
      seenGlosas.add(normGlosa);
      chosen.push(item);
    }
  }

  let usedFallback = false;
  if (chosen.length < count) {
    const rest = shuffleItems(
      candidates.filter((s) => !seenIds.has(s.id)),
      rng,
    );
    for (const item of rest) {
      if (chosen.length >= count) break;
      const normGlosa = normalizeSearchText(item.glosa);
      if (!seenIds.has(item.id) && !seenGlosas.has(normGlosa)) {
        seenIds.add(item.id);
        seenGlosas.add(normGlosa);
        chosen.push(item);
        usedFallback = true;
      }
    }
  }

  return {
    items: chosen,
    usedFallback,
  };
}
