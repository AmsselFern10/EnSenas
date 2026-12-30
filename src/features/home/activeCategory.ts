import { PRACTICE_RULES } from '@/core/constants';
import type { LocalPracticeStats } from '@/data/repositories/practiceRepository';
import type { Categoria, Sena } from '@/data/supabase/types';
import { hasTrainedCameraModel } from '@/features/practice/utils/cameraSessionConfig';
import { normalizeSearchText } from '@/utils/text';

/**
 * Umbral alineado con la vista SQL v_progreso_senas (aciertos >= 3).
 */
export const MASTERED_SIGN_THRESHOLD = PRACTICE_RULES.masteredSignThreshold;

export interface FirstTimeHeroState {
  kind: 'first_time';
  eyebrow: string;
  title: string;
  description: string;
  ctaLabel: string;
  suggestedCategoryId: string | null;
  suggestedSenaId: string | null;
}

export interface ActiveCategoryHeroState {
  kind: 'active';
  eyebrow: string;
  title: string;
  progressLabel: string;
  masteredCount: number;
  totalCount: number;
  progressRatio: number;
  category: Categoria;
  ctaLabel: string;
}

export type HomeHeroState = FirstTimeHeroState | ActiveCategoryHeroState;

export interface ResolveActiveCategoryInput {
  categorias: readonly Categoria[];
  senas: readonly Sena[];
  stats: LocalPracticeStats;
}

interface CategoryWithSenas {
  category: Categoria;
  senas: Sena[];
}

export function hasUserPracticeProgress(stats: LocalPracticeStats): boolean {
  return (
    stats.practiceDates.length > 0 ||
    stats.totalSeconds > 0 ||
    Object.keys(stats.signStats).length > 0
  );
}

function buildFirstTimeState(categoriesWithSenas: readonly CategoryWithSenas[]): FirstTimeHeroState {
  const starter =
    categoriesWithSenas.find((entry) =>
      normalizeSearchText(entry.category.nombre).includes('saludos'),
    ) ?? categoriesWithSenas[0];

  const firstSena = starter?.senas[0] ?? null;

  return {
    kind: 'first_time',
    eyebrow: 'Primer paso · 1 min',
    title: 'Estudia tu primera seña',
    description: 'Descubre tu primer saludo con demostración visual guiada.',
    ctaLabel: 'Ver primera seña',
    suggestedCategoryId: starter?.category.id ?? null,
    suggestedSenaId: firstSena?.id ?? null,
  };
}

function pickMostEngagedCategory(
  categoriesWithSenas: readonly CategoryWithSenas[],
  stats: LocalPracticeStats,
): CategoryWithSenas {
  let best = categoriesWithSenas[0];
  let bestScore = -1;

  for (const entry of categoriesWithSenas) {
    const score = entry.senas.reduce((acc, sena) => {
      const signStat = stats.signStats[sena.id];
      if (!signStat) return acc;
      return acc + signStat.aciertos + signStat.fallos;
    }, 0);

    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }

  return best;
}

/**
 * Resuelve el bloque focal de Inicio aplicando Zero Dead Screens:
 * - Primera vez (sin historial de práctica): «Estudia tu primera seña».
 * - Categoría con cámara IA real: «X de Y practicadas» (aciertosCamara >= 1).
 * - Categoría sin cámara real: «X de Y exploradas en actividades» (aciertos >= 1).
 */
export function resolveActiveCategoryState({
  categorias,
  senas,
  stats,
}: ResolveActiveCategoryInput): HomeHeroState {
  const activeCategories = categorias
    .filter((cat) => cat.activo)
    .slice()
    .sort((a, b) => a.orden - b.orden);

  const categoriesWithSenas: CategoryWithSenas[] = activeCategories
    .map((category) => ({
      category,
      senas: senas
        .filter((sena) => sena.activo && sena.categoria_id === category.id)
        .slice()
        .sort((a, b) => a.orden_en_categoria - b.orden_en_categoria),
    }))
    .filter((entry) => entry.senas.length > 0);

  if (categoriesWithSenas.length === 0 || !hasUserPracticeProgress(stats)) {
    return buildFirstTimeState(categoriesWithSenas);
  }

  const target =
    (stats.lastActiveCategoryId
      ? categoriesWithSenas.find((entry) => entry.category.id === stats.lastActiveCategoryId)
      : undefined) ?? pickMostEngagedCategory(categoriesWithSenas, stats);

  const cameraSenas = target.senas.filter((sena) => sena.soporta_camara);
  const usesCameraMetric =
    hasTrainedCameraModel(target.category.nombre) && cameraSenas.length > 0;
  const totalCount = usesCameraMetric ? cameraSenas.length : target.senas.length;
  const masteredCount = usesCameraMetric
    ? cameraSenas.filter(
        (sena) => (stats.signStats[sena.id]?.aciertosCamara ?? 0) >= 1,
      ).length
    : target.senas.filter(
        (sena) => (stats.signStats[sena.id]?.aciertos ?? 0) >= 1,
      ).length;
  const progressRatio =
    totalCount > 0 ? Math.min(1, Math.max(0, masteredCount / totalCount)) : 0;

  return {
    kind: 'active',
    eyebrow: `Categoría activa · ${target.category.nombre}`,
    title: target.category.nombre,
    progressLabel: usesCameraMetric
      ? `${masteredCount} de ${totalCount} practicadas`
      : `${masteredCount} de ${totalCount} exploradas en actividades`,
    masteredCount,
    totalCount,
    progressRatio,
    category: target.category,
    ctaLabel: 'Continuar práctica',
  };
}
