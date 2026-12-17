import type { Sena } from '@/data/supabase/types';
import type { EngineBuildConfig } from './types';

export type SeededRng = () => number;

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

  const targetGlosa = target.glosa.trim().toUpperCase();
  const seenIds = new Set<string>([target.id]);
  const seenGlosas = new Set<string>([targetGlosa]);

  const candidates = pool.filter((s) => {
    if (!s.activo || seenIds.has(s.id)) return false;
    const glosa = s.glosa.trim().toUpperCase();
    return !seenGlosas.has(glosa);
  });

  const preferred = shuffleItems(
    candidates.filter((s) => preferredPredicate(s)),
    rng,
  );
  const chosen: Sena[] = [];

  for (const item of preferred) {
    if (chosen.length >= count) break;
    const glosa = item.glosa.trim().toUpperCase();
    if (!seenIds.has(item.id) && !seenGlosas.has(glosa)) {
      seenIds.add(item.id);
      seenGlosas.add(glosa);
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
      const glosa = item.glosa.trim().toUpperCase();
      if (!seenIds.has(item.id) && !seenGlosas.has(glosa)) {
        seenIds.add(item.id);
        seenGlosas.add(glosa);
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
