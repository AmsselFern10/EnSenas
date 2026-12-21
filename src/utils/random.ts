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
