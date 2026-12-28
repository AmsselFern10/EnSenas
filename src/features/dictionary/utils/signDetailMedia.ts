import type { Categoria, MultimediaSena, Sena, TipoRecursoMedia } from '@/data/supabase/types';

export type SignMediaTabKind = 'video' | 'avatar' | 'image';

export interface SignMediaTab {
  id: string;
  kind: SignMediaTabKind;
  label: string;
  media: MultimediaSena;
}

export interface StokoeParameterItem {
  id: 'handshape' | 'location' | 'orientation' | 'movement';
  label: string;
  value: string;
}

function mapMediaKind(tipo: TipoRecursoMedia): SignMediaTabKind {
  switch (tipo) {
    case 'VIDEO':
      return 'video';
    case 'AVATAR':
      return 'avatar';
    case 'IMAGEN':
      return 'image';
  }
}

function getDefaultMediaLabel(tipo: TipoRecursoMedia, indexInKind: number): string {
  switch (tipo) {
    case 'VIDEO':
      return indexInKind === 1 ? 'Video demostrativo' : `Video ${indexInKind}`;
    case 'AVATAR':
      return indexInKind === 1 ? 'Avatar 3D' : `Avatar ${indexInKind}`;
    case 'IMAGEN':
      return indexInKind === 1 ? 'Imagen referencial' : `Imagen ${indexInKind}`;
  }
}

/**
 * Ordena los recursos multimedia activos reales de una seña
 * (es_principal primero, luego orden) para generar píldoras limpias sin pestañas vacías.
 */
export function buildSignMediaTabs(
  senaId: string,
  allMedia: readonly MultimediaSena[],
): SignMediaTab[] {
  const activeForSign = allMedia
    .filter((item) => item.activo && item.sena_id === senaId)
    .slice()
    .sort((a, b) => {
      if (a.es_principal !== b.es_principal) {
        return a.es_principal ? -1 : 1;
      }
      if (a.orden !== b.orden) {
        return a.orden - b.orden;
      }
      return a.id.localeCompare(b.id);
    });

  if (activeForSign.length === 0) {
    return [];
  }

  const countByType: Record<TipoRecursoMedia, number> = {
    VIDEO: 0,
    AVATAR: 0,
    IMAGEN: 0,
  };
  const usedLabels = new Set<string>();

  return activeForSign.map((item) => {
    countByType[item.tipo_recurso] += 1;
    const rawLabel = item.etiqueta.trim();
    const baseLabel =
      rawLabel || getDefaultMediaLabel(item.tipo_recurso, countByType[item.tipo_recurso]);
    const label = dedupeMediaLabel(baseLabel, usedLabels);
    return {
      id: item.id,
      kind: mapMediaKind(item.tipo_recurso),
      label,
      media: item,
    };
  });
}

/**
 * Garantiza etiquetas únicas entre píldoras multimedia: si dos recursos
 * comparten exactamente el mismo texto, añade un sufijo incremental numérico
 * (`Video 1`, `Video 2`, …).
 */
function dedupeMediaLabel(base: string, used: Set<string>): string {
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  const match = base.match(/^(.*?)(\d+)$/);
  const stem = match ? match[1] : `${base} `;
  let n = match ? Number(match[2]) + 1 : 2;
  let candidate = `${stem}${n}`.trim();
  while (used.has(candidate)) {
    n += 1;
    candidate = `${stem}${n}`.trim();
  }
  used.add(candidate);
  return candidate;
}

export interface SignSiblingsInfo {
  prevSignId: string | null;
  nextSignId: string | null;
  currentIndex: number;
  totalCount: number;
}

function getSortedCategorySiblings(
  sena: Sena,
  allSenas: readonly Sena[],
): Sena[] {
  return allSenas
    .filter((item) => item.activo && item.categoria_id === sena.categoria_id)
    .slice()
    .sort((a, b) => {
      if (a.orden_en_categoria !== b.orden_en_categoria) {
        return a.orden_en_categoria - b.orden_en_categoria;
      }
      return a.id.localeCompare(b.id);
    });
}

function getVisiblePoolSiblings(
  sena: Sena,
  visiblePool: readonly Sena[],
): Sena[] {
  const seen = new Set<string>();
  const siblings: Sena[] = [];
  for (const item of visiblePool) {
    if (!item || item.activo !== true || seen.has(item.id)) continue;
    seen.add(item.id);
    siblings.push(item);
  }
  if (!siblings.some((item) => item.id === sena.id)) {
    return [];
  }
  return siblings;
}

export function resolveSignSiblings(
  sena: Sena,
  allSenas: readonly Sena[],
  visiblePool?: readonly Sena[],
): SignSiblingsInfo {
  const poolSiblings = visiblePool
    ? getVisiblePoolSiblings(sena, visiblePool)
    : [];
  const siblings =
    poolSiblings.length > 0
      ? poolSiblings
      : getSortedCategorySiblings(sena, allSenas);
  const index = siblings.findIndex((item) => item.id === sena.id);

  if (index < 0 || siblings.length === 0) {
    return {
      prevSignId: null,
      nextSignId: null,
      currentIndex: 0,
      totalCount: 0,
    };
  }

  return {
    prevSignId: index > 0 ? siblings[index - 1].id : null,
    nextSignId: index < siblings.length - 1 ? siblings[index + 1].id : null,
    currentIndex: index + 1,
    totalCount: siblings.length,
  };
}

export function resolveSignPositionLabel(
  sena: Sena,
  allSenas: readonly Sena[],
  category: Categoria | null,
  visiblePool?: readonly Sena[],
): string {
  const categoryName = category?.nombre ?? 'Diccionario LSN';
  const { currentIndex, totalCount } = resolveSignSiblings(
    sena,
    allSenas,
    visiblePool,
  );
  if (currentIndex <= 0 || totalCount <= 0) {
    return categoryName;
  }
  return `${categoryName} · ${currentIndex}/${totalCount}`;
}

export function buildStokoeParameters(sena: Sena): StokoeParameterItem[] {
  return [
    {
      id: 'handshape',
      label: 'Configuración manual',
      value: sena.configuracion_mano,
    },
    {
      id: 'location',
      label: 'Ubicación',
      value: sena.punto_articulacion,
    },
    {
      id: 'orientation',
      label: 'Orientación de palma',
      value: sena.orientacion_palma,
    },
    {
      id: 'movement',
      label: 'Movimiento',
      value: sena.movimiento_trazo,
    },
  ];
}
