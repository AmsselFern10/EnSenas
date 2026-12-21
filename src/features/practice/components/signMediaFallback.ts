import type { MultimediaSena } from '@/data/supabase/types';

export type SignPresenterMediaMode = 'video' | 'image' | 'auto';

export type SignMediaLoadState =
  | 'loading'
  | 'ready'
  | 'wifi_blocked'
  | 'error'
  | 'fallback';

export type ResolvedMediaCandidate =
  | {
      kind: 'video' | 'avatar' | 'image';
      key: string;
      media: MultimediaSena;
      esReferencial: boolean;
    }
  | {
      kind: 'poster';
      key: string;
      storagePath: string;
      updatedAt?: string;
      esReferencial: boolean;
    };


/**
 * Construye una cadena ordenada de respaldo multimedia según el modo del juego:
 * - `'video'` / `'auto'`: VIDEO -> AVATAR -> IMAGEN -> poster_path.
 * - `'image'`: IMAGEN -> poster_path (evita montar decodificadores de video en cuadrículas).
 */
export function buildMediaFallbackChain(
  senaId: string,
  allMedia: readonly MultimediaSena[],
  mediaMode: SignPresenterMediaMode,
): ResolvedMediaCandidate[] {
  const active = allMedia
    .filter((m) => m.activo && m.sena_id === senaId)
    .slice()
    .sort((a, b) => {
      if (a.es_principal !== b.es_principal) return a.es_principal ? -1 : 1;
      if (a.orden !== b.orden) return a.orden - b.orden;
      return a.id.localeCompare(b.id);
    });

  const chain: ResolvedMediaCandidate[] = [];
  const seenKeys = new Set<string>();

  const pushCandidate = (candidate: ResolvedMediaCandidate) => {
    if (seenKeys.has(candidate.key)) return;
    seenKeys.add(candidate.key);
    chain.push(candidate);
  };

  if (mediaMode !== 'image') {
    for (const item of active) {
      if (item.tipo_recurso === 'VIDEO') {
        pushCandidate({
          kind: 'video',
          key: `media:${item.id}:${item.updated_at}`,
          media: item,
          esReferencial: Boolean(item.es_referencial),
        });
      }
    }
    for (const item of active) {
      if (item.tipo_recurso === 'AVATAR') {
        pushCandidate({
          kind: 'avatar',
          key: `media:${item.id}:${item.updated_at}`,
          media: item,
          esReferencial: Boolean(item.es_referencial),
        });
      }
    }
  }

  for (const item of active) {
    if (item.tipo_recurso === 'IMAGEN') {
      pushCandidate({
        kind: 'image',
        key: `media:${item.id}:${item.updated_at}`,
        media: item,
        esReferencial: Boolean(item.es_referencial),
      });
    }
  }

  for (const item of active) {
    if (
      (item.tipo_recurso === 'VIDEO' || item.tipo_recurso === 'AVATAR') &&
      typeof item.poster_path === 'string' &&
      item.poster_path.trim().length > 0
    ) {
      const posterPath = item.poster_path.trim();
      pushCandidate({
        kind: 'poster',
        key: `poster:${posterPath}:${item.updated_at}`,
        storagePath: posterPath,
        updatedAt: item.updated_at,
        esReferencial: Boolean(item.es_referencial),
      });
    }
  }

  return chain;
}
