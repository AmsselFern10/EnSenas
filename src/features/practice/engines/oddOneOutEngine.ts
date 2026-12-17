import type { Sena } from '@/data/supabase/types';
import type {
  EngineBuildConfig,
  EngineBuildResult,
  RoundAttemptRecord,
} from './types';
import {
  createSeededRng,
  resolveEngineRoundCount,
  resolveReadableSignLabel,
  sanitizeUniqueSigns,
  type SeededRng,
  selectSignPool,
  shuffleItems,
} from './utils';

export type OddOneOutCriterionKind =
  | 'CATEGORY'
  | 'HANDSHAPE'
  | 'PALM_ORIENTATION'
  | 'SIGN_TYPE'
  | 'GENERIC';

export interface OddOneOutOption {
  id: string;
  sign: Sena;
  revealLabel: string;
}

export interface OddOneOutHintData {
  title: string;
  suggestion: string;
}

export interface OddOneOutQuestion {
  questionId: string;
  index: number;
  options: OddOneOutOption[];
  intruderSignId: string;
  intruderSignIds: string[];
  baseGroupIds: string[];
  criterionKind: OddOneOutCriterionKind;
  criterionSummary: string;
  usedDifficultyFallback: boolean;
  usedPoolFallback: boolean;
  hintData: OddOneOutHintData;
}

interface BoardDraft {
  base: Sena[];
  intruders: Sena[];
  criterionKind: OddOneOutCriterionKind;
  usedDifficultyFallback: boolean;
  usedPoolFallback: boolean;
}

interface BuildContext {
  difficulty: EngineBuildConfig['difficulty'];
  rng: SeededRng;
  universe: readonly Sena[];
  usageCount: Map<string, number>;
  usedIntruderIds: Set<string>;
  lastIntruderId: string | null;
}

function normalizeKey(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function categoryKey(sign: Sena): string {
  return typeof sign.categoria_id === 'string' ? sign.categoria_id.trim() : '';
}

function handshapeKey(sign: Sena): string {
  return normalizeKey(sign.configuracion_mano);
}

function palmKey(sign: Sena): string {
  return normalizeKey(sign.orientacion_palma);
}

function signTipoKey(sign: Sena): string {
  return sign.tipo === 'ESTATICA' || sign.tipo === 'DINAMICA' ? sign.tipo : '';
}

function orderCandidates(
  candidates: readonly Sena[],
  ctx: BuildContext,
): Sena[] {
  return shuffleItems(candidates, ctx.rng).sort(
    (a, b) => (ctx.usageCount.get(a.id) ?? 0) - (ctx.usageCount.get(b.id) ?? 0),
  );
}

function glosaKey(sign: Sena): string {
  const normalized = normalizeKey(sign.glosa);
  if (normalized) return normalized;
  return normalizeKey(resolveReadableSignLabel(sign));
}

function pickDistinct(
  group: readonly Sena[],
  count: number,
  ctx: BuildContext,
  excludedIds?: ReadonlySet<string>,
  excludedGlosas?: ReadonlySet<string>,
): Sena[] {
  const ordered = orderCandidates(group, ctx);
  const picked: Sena[] = [];
  const seenIds = new Set<string>(excludedIds);
  const seenGlosas = new Set<string>(excludedGlosas);

  for (const candidate of ordered) {
    if (seenIds.has(candidate.id)) continue;
    const gKey = glosaKey(candidate);
    if (gKey && seenGlosas.has(gKey)) continue;
    seenIds.add(candidate.id);
    if (gKey) seenGlosas.add(gKey);
    picked.push(candidate);
    if (picked.length === count) break;
  }

  return picked;
}

function pickWithVariety(
  candidates: readonly Sena[],
  ctx: BuildContext,
  excludedIds?: ReadonlySet<string>,
  excludedGlosas?: ReadonlySet<string>,
): Sena | null {
  const filtered = candidates.filter((sign) => {
    if (excludedIds?.has(sign.id)) return false;
    const gKey = glosaKey(sign);
    if (gKey && excludedGlosas?.has(gKey)) return false;
    return true;
  });
  if (filtered.length === 0) return null;
  const shuffled = shuffleItems(filtered, ctx.rng);

  const fresh = shuffled.find(
    (sign) =>
      sign.id !== ctx.lastIntruderId && !ctx.usedIntruderIds.has(sign.id),
  );
  if (fresh) return fresh;

  const notConsecutive = shuffled.find((sign) => sign.id !== ctx.lastIntruderId);
  if (notConsecutive) return notConsecutive;

  const unused = shuffled.find((sign) => !ctx.usedIntruderIds.has(sign.id));
  if (unused) return unused;

  return shuffled[0] ?? null;
}

function pickMultipleWithVariety(
  candidates: readonly Sena[],
  count: number,
  ctx: BuildContext,
  excludedIds: ReadonlySet<string>,
  excludedGlosas: ReadonlySet<string>,
): Sena[] {
  const picked: Sena[] = [];
  const seenIds = new Set<string>(excludedIds);
  const seenGlosas = new Set<string>(excludedGlosas);

  for (let i = 0; i < count; i += 1) {
    const next = pickWithVariety(candidates, ctx, seenIds, seenGlosas);
    if (!next) break;
    seenIds.add(next.id);
    const gKey = glosaKey(next);
    if (gKey) seenGlosas.add(gKey);
    picked.push(next);
  }

  return picked;
}

function groupByKey(
  signs: readonly Sena[],
  keyFn: (sign: Sena) => string,
): Map<string, Sena[]> {
  const groups = new Map<string, Sena[]>();
  for (const sign of signs) {
    const key = keyFn(sign);
    if (!key) continue;
    const existing = groups.get(key);
    if (existing) {
      existing.push(sign);
    } else {
      groups.set(key, [sign]);
    }
  }
  return groups;
}

function orderGroupsByUsage(
  groups: readonly Sena[][],
  ctx: BuildContext,
): Sena[][] {
  return shuffleItems(groups, ctx.rng)
    .map((group) => ({
      group,
      usage: group.reduce(
        (total, sign) => total + (ctx.usageCount.get(sign.id) ?? 0),
        0,
      ),
    }))
    .sort((a, b) => a.usage - b.usage)
    .map((entry) => entry.group);
}

function formatIntruderLabels(intruders: readonly Sena[]): string {
  const labels = intruders.map((sign) => `«${resolveReadableSignLabel(sign)}»`);
  if (labels.length === 0) return '«Seña diferente»';
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} y ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')} y ${labels[labels.length - 1]}`;
}

function buildCriterionSummary(
  kind: OddOneOutCriterionKind,
  base: readonly Sena[],
  intruders: readonly Sena[],
): string {
  const firstIntruder = intruders[0];
  const isPlural = intruders.length > 1;
  const baseLabel = base.length === 4 ? 'cuatro' : 'tres';
  const intruderClause = isPlural
    ? 'las dos que no pertenecen'
    : 'la que no pertenece';
  const baseHandshape = base[0]?.configuracion_mano?.trim() ?? '';
  const intruderHandshape = firstIntruder?.configuracion_mano?.trim() ?? '';
  const baseIsStatic = base.every((sign) => sign.tipo === 'ESTATICA');
  const baseIsDynamic = base.every((sign) => sign.tipo === 'DINAMICA');

  switch (kind) {
    case 'CATEGORY':
      return isPlural
        ? `Las ${baseLabel} señas del grupo pertenecen a la misma categoría del diccionario; ${intruderClause} son de otra categoría.`
        : `Las ${baseLabel} señas del grupo pertenecen a la misma categoría del diccionario; la que no pertenece es de otra categoría.`;
    case 'HANDSHAPE':
      if (isPlural) {
        if (baseHandshape) {
          return `Las ${baseLabel} señas del grupo comparten la misma forma de mano («${baseHandshape}»); las dos que no pertenecen usan otra forma o dirección.`;
        }
        return `Las ${baseLabel} señas del grupo comparten la misma forma de mano; las dos que no pertenecen usan otra forma.`;
      }
      if (baseHandshape && intruderHandshape) {
        return `Las ${baseLabel} señas del grupo comparten la misma forma de mano («${baseHandshape}»); la que no pertenece usa otra forma («${intruderHandshape}»).`;
      }
      return `Las ${baseLabel} señas del grupo comparten la misma forma de mano; la que no pertenece usa una forma distinta.`;
    case 'PALM_ORIENTATION':
      return isPlural
        ? `Las ${baseLabel} señas del grupo comparten la misma orientación de la palma; las dos que no pertenecen tienen otra orientación.`
        : `Las ${baseLabel} señas del grupo comparten la misma orientación de la palma; la que no pertenece tiene una orientación distinta.`;
    case 'SIGN_TYPE':
      if (!isPlural && baseIsStatic && firstIntruder?.tipo === 'DINAMICA') {
        return `Las ${baseLabel} señas del grupo son estáticas (sin movimiento); la que no pertenece es dinámica (con movimiento).`;
      }
      if (!isPlural && baseIsDynamic && firstIntruder?.tipo === 'ESTATICA') {
        return `Las ${baseLabel} señas del grupo son dinámicas (con movimiento); la que no pertenece es estática (sin movimiento).`;
      }
      return isPlural
        ? `Las ${baseLabel} señas del grupo comparten el mismo tipo de seña; las dos que no pertenecen son de otro tipo.`
        : `Las ${baseLabel} señas del grupo comparten el mismo tipo de seña; la que no pertenece es de otro tipo.`;
    case 'GENERIC':
    default:
      if (isPlural) {
        return `Las señas ${formatIntruderLabels(intruders)} son las que no comparten la característica del grupo.`;
      }
      return `La seña ${formatIntruderLabels(intruders)} es la que no comparte la característica del grupo.`;
  }
}

function buildHintData(
  kind: OddOneOutCriterionKind,
  baseCount: number,
  intruderCount: number,
): OddOneOutHintData {
  const totalLabel = baseCount + intruderCount === 6 ? 'seis' : 'cuatro';
  const groupLabel = baseCount === 4 ? 'cuatro' : 'tres';
  const isPlural = intruderCount > 1;

  switch (kind) {
    case 'CATEGORY':
      return {
        title: 'Fíjate en el tema',
        suggestion: isPlural
          ? `Piensa en lo que significa cada seña: ${groupLabel} de ellas pertenecen a un mismo tema.`
          : `Piensa en lo que significa cada seña: ${groupLabel} de ellas pertenecen a un mismo tema.`,
      };
    case 'HANDSHAPE':
      return {
        title: 'Fíjate en la mano',
        suggestion: `Observa la forma de la mano: ${groupLabel} de las ${totalLabel} señas comparten la misma configuración.`,
      };
    case 'PALM_ORIENTATION':
      return {
        title: 'Fíjate en la palma',
        suggestion: `Observa hacia dónde apunta la palma: ${groupLabel} de las ${totalLabel} señas comparten esa orientación.`,
      };
    case 'SIGN_TYPE':
      return {
        title: 'Fíjate en el movimiento',
        suggestion: `Revisa si cada seña es una postura quieta o tiene movimiento: ${groupLabel} comparten esa cualidad.`,
      };
    case 'GENERIC':
    default:
      return {
        title: `Compara las ${totalLabel}`,
        suggestion: `Mira con calma cada tarjeta y busca qué tienen en común ${groupLabel} de ellas.`,
      };
  }
}

function detectCriterionKind(
  base: readonly Sena[],
  intruder: Sena,
): OddOneOutCriterionKind {
  if (base.length === 0) return 'GENERIC';

  const baseCategories = new Set(base.map(categoryKey));
  const intruderCategory = categoryKey(intruder);
  if (
    baseCategories.size === 1 &&
    intruderCategory.length > 0 &&
    !baseCategories.has(intruderCategory)
  ) {
    return 'CATEGORY';
  }

  const baseHandshapes = new Set(base.map(handshapeKey));
  const intruderHandshape = handshapeKey(intruder);
  if (
    baseHandshapes.size === 1 &&
    intruderHandshape.length > 0 &&
    !baseHandshapes.has(intruderHandshape)
  ) {
    return 'HANDSHAPE';
  }

  const basePalms = new Set(base.map(palmKey));
  const intruderPalm = palmKey(intruder);
  if (
    basePalms.size === 1 &&
    intruderPalm.length > 0 &&
    !basePalms.has(intruderPalm)
  ) {
    return 'PALM_ORIENTATION';
  }

  const baseTipos = new Set(base.map(signTipoKey));
  if (
    baseTipos.size === 1 &&
    signTipoKey(intruder).length > 0 &&
    !baseTipos.has(signTipoKey(intruder))
  ) {
    return 'SIGN_TYPE';
  }

  return 'GENERIC';
}

function tryHardSixBoard(
  ctx: BuildContext,
  basePool: readonly Sena[],
  usedExtendedPool: boolean,
): BoardDraft | null {
  const handshapeGroups = groupByKey(basePool, (sign) => {
    const category = categoryKey(sign);
    const handshape = handshapeKey(sign);
    if (!category || !handshape) return '';
    return `${category}::${handshape}`;
  });

  const eligibleGroups = orderGroupsByUsage(
    Array.from(handshapeGroups.values()).filter((group) => group.length >= 4),
    ctx,
  );

  for (const group of eligibleGroups) {
    const base = pickDistinct(group, 4, ctx);
    if (base.length < 4) continue;

    const baseCategory = categoryKey(base[0]);
    const baseHandshape = handshapeKey(base[0]);
    const basePalm = palmKey(base[0]);
    const baseSharesPalm =
      basePalm.length > 0 && base.every((sign) => palmKey(sign) === basePalm);
    const baseIds = new Set(base.map((sign) => sign.id));
    const baseGlosas = new Set(base.map(glosaKey).filter(Boolean));
    const sameCategoryCandidates = ctx.universe.filter(
      (sign) => categoryKey(sign) === baseCategory && !baseIds.has(sign.id),
    );

    const diffHandshape = sameCategoryCandidates.filter((sign) => {
      const candidateHandshape = handshapeKey(sign);
      return (
        candidateHandshape.length > 0 && candidateHandshape !== baseHandshape
      );
    });

    const handshapeIntruders = pickMultipleWithVariety(
      diffHandshape,
      2,
      ctx,
      baseIds,
      baseGlosas,
    );
    if (handshapeIntruders.length === 2) {
      return {
        base,
        intruders: handshapeIntruders,
        criterionKind: 'HANDSHAPE',
        usedDifficultyFallback: false,
        usedPoolFallback: usedExtendedPool,
      };
    }

    if (baseSharesPalm) {
      const diffPalm = sameCategoryCandidates.filter((sign) => {
        const candidatePalm = palmKey(sign);
        return candidatePalm.length > 0 && candidatePalm !== basePalm;
      });
      const palmIntruders = pickMultipleWithVariety(
        diffPalm,
        2,
        ctx,
        baseIds,
        baseGlosas,
      );
      if (palmIntruders.length === 2) {
        return {
          base,
          intruders: palmIntruders,
          criterionKind: 'PALM_ORIENTATION',
          usedDifficultyFallback: false,
          usedPoolFallback: usedExtendedPool,
        };
      }
    }

    const diffEither = sameCategoryCandidates.filter((sign) => {
      const candidateHandshape = handshapeKey(sign);
      const candidatePalm = palmKey(sign);
      const hasDiffHandshape =
        candidateHandshape.length > 0 && candidateHandshape !== baseHandshape;
      const hasDiffPalm =
        baseSharesPalm &&
        candidatePalm.length > 0 &&
        candidatePalm !== basePalm;
      return hasDiffHandshape || hasDiffPalm;
    });
    const combinedIntruders = pickMultipleWithVariety(
      diffEither,
      2,
      ctx,
      baseIds,
      baseGlosas,
    );
    if (combinedIntruders.length === 2) {
      return {
        base,
        intruders: combinedIntruders,
        criterionKind: 'HANDSHAPE',
        usedDifficultyFallback: false,
        usedPoolFallback: usedExtendedPool,
      };
    }
  }

  return null;
}

function tryHardFourBoard(
  ctx: BuildContext,
  basePool: readonly Sena[],
  usedExtendedPool: boolean,
): BoardDraft | null {
  const handshapeGroups = groupByKey(basePool, (sign) => {
    const category = categoryKey(sign);
    const handshape = handshapeKey(sign);
    if (!category || !handshape) return '';
    return `${category}::${handshape}`;
  });

  const eligibleGroups = orderGroupsByUsage(
    Array.from(handshapeGroups.values()).filter((group) => group.length >= 3),
    ctx,
  );

  for (const group of eligibleGroups) {
    const base = pickDistinct(group, 3, ctx);
    if (base.length < 3) continue;

    const baseCategory = categoryKey(base[0]);
    const baseHandshape = handshapeKey(base[0]);
    const baseIds = new Set(base.map((sign) => sign.id));
    const baseGlosas = new Set(base.map(glosaKey).filter(Boolean));
    const sameCategoryCandidates = ctx.universe.filter(
      (sign) => categoryKey(sign) === baseCategory && !baseIds.has(sign.id),
    );

    const diffHandshape = sameCategoryCandidates.filter((sign) => {
      const candidateHandshape = handshapeKey(sign);
      return (
        candidateHandshape.length > 0 && candidateHandshape !== baseHandshape
      );
    });

    const handshapeIntruder = pickWithVariety(
      diffHandshape,
      ctx,
      baseIds,
      baseGlosas,
    );
    if (handshapeIntruder) {
      return {
        base,
        intruders: [handshapeIntruder],
        criterionKind: 'HANDSHAPE',
        usedDifficultyFallback: true,
        usedPoolFallback: usedExtendedPool,
      };
    }

    const basePalm = palmKey(base[0]);
    const baseSharesPalm =
      basePalm.length > 0 && base.every((sign) => palmKey(sign) === basePalm);
    if (baseSharesPalm) {
      const diffPalm = sameCategoryCandidates.filter((sign) => {
        const candidatePalm = palmKey(sign);
        return candidatePalm.length > 0 && candidatePalm !== basePalm;
      });
      const palmIntruder = pickWithVariety(
        diffPalm,
        ctx,
        baseIds,
        baseGlosas,
      );
      if (palmIntruder) {
        return {
          base,
          intruders: [palmIntruder],
          criterionKind: 'PALM_ORIENTATION',
          usedDifficultyFallback: true,
          usedPoolFallback: usedExtendedPool,
        };
      }
    }
  }

  return null;
}

function tryEasyBoard(
  ctx: BuildContext,
  basePool: readonly Sena[],
  usedExtendedPool: boolean,
): BoardDraft | null {
  const categoryGroups = Array.from(
    groupByKey(basePool, categoryKey).values(),
  ).filter((group) => group.length >= 3);

  if (categoryGroups.length === 0) return null;

  const uniformGroups: { group: Sena[]; tipo: string }[] = [];
  const mixedGroups: Sena[][] = [];

  for (const categoryGroup of categoryGroups) {
    const byTipo = groupByKey(categoryGroup, signTipoKey);
    for (const tipoGroup of byTipo.values()) {
      if (tipoGroup.length >= 3) {
        uniformGroups.push({
          group: tipoGroup,
          tipo: signTipoKey(tipoGroup[0]),
        });
      }
    }
    mixedGroups.push(categoryGroup);
  }

  const orderedUniform = shuffleItems(uniformGroups, ctx.rng)
    .map((entry) => ({
      entry,
      usage: entry.group.reduce(
        (total, sign) => total + (ctx.usageCount.get(sign.id) ?? 0),
        0,
      ),
    }))
    .sort((a, b) => a.usage - b.usage)
    .map((weighted) => weighted.entry);

  const orderedMixed = orderGroupsByUsage(mixedGroups, ctx);

  const attempts: { group: readonly Sena[]; forcedTipo: string | null }[] = [
    ...orderedUniform.map((entry) => ({
      group: entry.group as readonly Sena[],
      forcedTipo: entry.tipo,
    })),
    ...orderedMixed.map((group) => ({
      group: group as readonly Sena[],
      forcedTipo: null,
    })),
  ];

  for (const attempt of attempts) {
    const base = pickDistinct(attempt.group, 3, ctx);
    if (base.length < 3) continue;

    const baseCategory = categoryKey(base[0]);
    const baseIds = new Set(base.map((sign) => sign.id));
    const baseGlosas = new Set(base.map(glosaKey).filter(Boolean));
    const resolvedTipo =
      attempt.forcedTipo ??
      (base.every((sign) => signTipoKey(sign) === signTipoKey(base[0]))
        ? signTipoKey(base[0])
        : null);

    const otherCategory = ctx.universe.filter((sign) => {
      const candidateCategory = categoryKey(sign);
      return (
        candidateCategory.length > 0 && candidateCategory !== baseCategory
      );
    });

    const preferred = resolvedTipo
      ? otherCategory.filter((sign) => sign.tipo !== resolvedTipo)
      : otherCategory;

    let intruder = pickWithVariety(preferred, ctx, baseIds, baseGlosas);
    if (!intruder && resolvedTipo) {
      intruder = pickWithVariety(otherCategory, ctx, baseIds, baseGlosas);
    }

    if (intruder) {
      return {
        base,
        intruders: [intruder],
        criterionKind: 'CATEGORY',
        usedDifficultyFallback: false,
        usedPoolFallback: usedExtendedPool,
      };
    }
  }

  return null;
}

function tryMediumBoard(
  ctx: BuildContext,
  basePool: readonly Sena[],
  usedExtendedPool: boolean,
): BoardDraft | null {
  const categoryGroups = Array.from(
    groupByKey(basePool, categoryKey).values(),
  ).filter((group) => group.length >= 3);

  const orderedGroups = orderGroupsByUsage(categoryGroups, ctx);

  for (const group of orderedGroups) {
    const base = pickDistinct(group, 3, ctx);
    if (base.length < 3) continue;

    const baseCategory = categoryKey(base[0]);
    const baseIds = new Set(base.map((sign) => sign.id));
    const baseGlosas = new Set(base.map(glosaKey).filter(Boolean));
    const otherCategory = ctx.universe.filter((sign) => {
      const candidateCategory = categoryKey(sign);
      return (
        candidateCategory.length > 0 && candidateCategory !== baseCategory
      );
    });

    const intruder = pickWithVariety(otherCategory, ctx, baseIds, baseGlosas);
    if (intruder) {
      return {
        base,
        intruders: [intruder],
        criterionKind: 'CATEGORY',
        usedDifficultyFallback: false,
        usedPoolFallback: usedExtendedPool,
      };
    }
  }

  return null;
}

function tryAttributeGroups(
  ctx: BuildContext,
  groups: Map<string, Sena[]>,
  isIntruderMatch: (base: readonly Sena[], candidate: Sena) => boolean,
  criterionKind: OddOneOutCriterionKind,
): BoardDraft | null {
  const eligible = orderGroupsByUsage(
    Array.from(groups.values()).filter((group) => group.length >= 3),
    ctx,
  );

  for (const group of eligible) {
    const base = pickDistinct(group, 3, ctx);
    if (base.length < 3) continue;

    const baseIds = new Set(base.map((sign) => sign.id));
    const baseGlosas = new Set(base.map(glosaKey).filter(Boolean));
    const candidates = ctx.universe.filter(
      (sign) => !baseIds.has(sign.id) && isIntruderMatch(base, sign),
    );
    const intruder = pickWithVariety(candidates, ctx, baseIds, baseGlosas);

    if (intruder) {
      return {
        base,
        intruders: [intruder],
        criterionKind,
        usedDifficultyFallback: true,
        usedPoolFallback: true,
      };
    }
  }

  return null;
}

function buildGenericFallbackBoard(ctx: BuildContext): BoardDraft | null {
  if (ctx.universe.length < 4) return null;

  const byCategory = tryAttributeGroups(
    ctx,
    groupByKey(ctx.universe, categoryKey),
    (base, candidate) => {
      const baseCategory = categoryKey(base[0]);
      const candidateCategory = categoryKey(candidate);
      return (
        base.every((sign) => categoryKey(sign) === baseCategory) &&
        candidateCategory.length > 0 &&
        candidateCategory !== baseCategory
      );
    },
    'CATEGORY',
  );
  if (byCategory) return byCategory;

  const byHandshape = tryAttributeGroups(
    ctx,
    groupByKey(ctx.universe, handshapeKey),
    (base, candidate) => {
      const baseHandshape = handshapeKey(base[0]);
      const candidateHandshape = handshapeKey(candidate);
      return (
        base.every((sign) => handshapeKey(sign) === baseHandshape) &&
        candidateHandshape.length > 0 &&
        candidateHandshape !== baseHandshape
      );
    },
    'HANDSHAPE',
  );
  if (byHandshape) return byHandshape;

  const byPalm = tryAttributeGroups(
    ctx,
    groupByKey(ctx.universe, palmKey),
    (base, candidate) => {
      const basePalm = palmKey(base[0]);
      const candidatePalm = palmKey(candidate);
      return (
        base.every((sign) => palmKey(sign) === basePalm) &&
        candidatePalm.length > 0 &&
        candidatePalm !== basePalm
      );
    },
    'PALM_ORIENTATION',
  );
  if (byPalm) return byPalm;

  const byTipo = tryAttributeGroups(
    ctx,
    groupByKey(ctx.universe, signTipoKey),
    (base, candidate) => {
      const baseTipo = signTipoKey(base[0]);
      const candidateTipo = signTipoKey(candidate);
      return (
        base.every((sign) => signTipoKey(sign) === baseTipo) &&
        candidateTipo.length > 0 &&
        candidateTipo !== baseTipo
      );
    },
    'SIGN_TYPE',
  );
  if (byTipo) return byTipo;

  const four = pickDistinct(ctx.universe, 4, ctx);
  if (four.length < 4) return null;

  const intruder = pickWithVariety(four, ctx) ?? four[3];
  const base = four.filter((sign) => sign.id !== intruder.id).slice(0, 3);
  if (base.length < 3) return null;

  return {
    base,
    intruders: [intruder],
    criterionKind: detectCriterionKind(base, intruder),
    usedDifficultyFallback: true,
    usedPoolFallback: true,
  };
}

/**
 * Construye el mazo de SELECCIONA_DIFERENTE (Encuentra el diferente):
 * - Cada pregunta muestra 4 opciones mezcladas: 3 señas del grupo base y 1 intrusa.
 * - FACIL: 3 base de la misma categoría (preferiblemente del mismo tipo) + 1 intrusa
 *   de otra categoría y distinto tipo (si no existe, de otra categoría).
 * - MEDIO: 3 base de la misma categoría + 1 intrusa de otra categoría.
 * - DIFICIL: 3 base de la misma categoría y misma configuracion_mano + 1 intrusa de la
 *   misma categoría con distinta configuracion_mano u orientacion_palma; si el catálogo
 *   local no alcanza, degrada a MEDIO marcando `usedDifficultyFallback: true`.
 * - Con `filterScope === 'CATEGORY'`, las 3 base pertenecen a `categoryId` y la intrusa
 *   se toma de otra categoría de `allSigns` en FACIL y MEDIO.
 * - Tolera datos inválidos, duplicados y pools insuficientes sin lanzar excepciones.
 */
export function buildOddOneOutDeck(
  config: EngineBuildConfig,
): EngineBuildResult<OddOneOutQuestion> {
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
      usedPoolFallback: true,
      fallbackReason:
        poolSelection.fallbackReason ??
        'No hay señas activas disponibles para formar el grupo.',
    };
  }

  const universe = sanitizeUniqueSigns([
    ...sanitizedConfig.allSigns,
    ...cleanSigns,
  ]);

  if (universe.length < 4) {
    return {
      questions: [],
      usedDifficultyFallback: false,
      usedPoolFallback: true,
      fallbackReason:
        'Se necesitan al menos cuatro señas distintas para formar el grupo.',
    };
  }

  const rawCategoryId =
    typeof sanitizedConfig.categoryId === 'string'
      ? sanitizedConfig.categoryId.trim()
      : '';
  const isCategoryScope =
    sanitizedConfig.filterScope === 'CATEGORY' && rawCategoryId.length > 0;

  const primaryBasePool = isCategoryScope
    ? primaryPool.filter((sign) => categoryKey(sign) === rawCategoryId)
    : primaryPool;
  const extendedBasePool = isCategoryScope
    ? universe.filter((sign) => categoryKey(sign) === rawCategoryId)
    : universe;
  const hasExtendedBase = extendedBasePool.length > primaryBasePool.length;

  const ctx: BuildContext = {
    difficulty: sanitizedConfig.difficulty,
    rng,
    universe,
    usageCount: new Map<string, number>(),
    usedIntruderIds: new Set<string>(),
    lastIntruderId: null,
  };

  const totalRounds = resolveEngineRoundCount(
    sanitizedConfig.questionCount,
    sanitizedConfig.filterScope,
  );
  const questions: OddOneOutQuestion[] = [];
  let anyDifficultyFallback = false;
  let anyPoolFallback = poolSelection.usedPoolFallback;

  for (let index = 0; index < totalRounds; index += 1) {
    let draft: BoardDraft | null = null;

    if (ctx.difficulty === 'DIFICIL') {
      draft = tryHardSixBoard(ctx, primaryBasePool, false);
      if (!draft && hasExtendedBase) {
        draft = tryHardSixBoard(ctx, extendedBasePool, true);
      }
      if (!draft) {
        draft =
          tryHardFourBoard(ctx, primaryBasePool, false) ??
          (hasExtendedBase
            ? tryHardFourBoard(ctx, extendedBasePool, true)
            : null);
      }
      if (!draft) {
        const mediumDraft =
          tryMediumBoard(ctx, primaryBasePool, false) ??
          (hasExtendedBase
            ? tryMediumBoard(ctx, extendedBasePool, true)
            : null);
        if (mediumDraft) {
          draft = { ...mediumDraft, usedDifficultyFallback: true };
        }
      }
    } else if (ctx.difficulty === 'FACIL') {
      draft = tryEasyBoard(ctx, primaryBasePool, false);
      if (!draft && hasExtendedBase) {
        draft = tryEasyBoard(ctx, extendedBasePool, true);
      }
    } else {
      draft = tryMediumBoard(ctx, primaryBasePool, false);
      if (!draft && hasExtendedBase) {
        draft = tryMediumBoard(ctx, extendedBasePool, true);
      }
    }

    if (!draft) {
      draft = buildGenericFallbackBoard(ctx);
    }
    if (!draft) break;

    const baseIds = new Set(draft.base.map((sign) => sign.id));
    if (
      draft.base.length < 3 ||
      draft.intruders.length < 1 ||
      draft.intruders.some((intruder) => baseIds.has(intruder.id))
    ) {
      break;
    }

    const optionSigns = shuffleItems([...draft.base, ...draft.intruders], rng);
    const seenOptionIds = new Set<string>();
    const seenOptionGlosas = new Set<string>();
    const uniqueOptionSigns = optionSigns.filter((sign) => {
      if (seenOptionIds.has(sign.id)) return false;
      const gKey = glosaKey(sign);
      if (gKey && seenOptionGlosas.has(gKey)) return false;
      seenOptionIds.add(sign.id);
      if (gKey) seenOptionGlosas.add(gKey);
      return true;
    });
    const expectedCount = draft.base.length + draft.intruders.length;
    if (uniqueOptionSigns.length !== expectedCount) {
      anyPoolFallback = true;
      continue;
    }

    for (const sign of uniqueOptionSigns) {
      ctx.usageCount.set(sign.id, (ctx.usageCount.get(sign.id) ?? 0) + 1);
    }
    const intruderSignIds = draft.intruders.map((sign) => sign.id);
    for (const id of intruderSignIds) {
      ctx.usedIntruderIds.add(id);
    }
    ctx.lastIntruderId = intruderSignIds[0] ?? null;

    const questionUsedPoolFallback =
      poolSelection.usedPoolFallback || draft.usedPoolFallback;
    if (draft.usedDifficultyFallback) {
      anyDifficultyFallback = true;
    }
    if (questionUsedPoolFallback) {
      anyPoolFallback = true;
    }

    const options: OddOneOutOption[] = uniqueOptionSigns.map((sign) => ({
      id: sign.id,
      sign,
      revealLabel: resolveReadableSignLabel(sign),
    }));

    questions.push({
      questionId: `odd-r${index + 1}`,
      index,
      options,
      intruderSignId: intruderSignIds[0] ?? '',
      intruderSignIds,
      baseGroupIds: draft.base.map((sign) => sign.id),
      criterionKind: draft.criterionKind,
      criterionSummary: buildCriterionSummary(
        draft.criterionKind,
        draft.base,
        draft.intruders,
      ),
      usedDifficultyFallback: draft.usedDifficultyFallback,
      usedPoolFallback: questionUsedPoolFallback,
      hintData: buildHintData(
        draft.criterionKind,
        draft.base.length,
        draft.intruders.length,
      ),
    });
  }

  const fallbackReason = poolSelection.fallbackReason
    ? poolSelection.fallbackReason
    : anyPoolFallback
      ? 'Se ajustaron algunas rondas con las señas disponibles del catálogo.'
      : undefined;

  return {
    questions,
    usedDifficultyFallback: anyDifficultyFallback,
    usedPoolFallback: anyPoolFallback,
    fallbackReason,
  };
}

/**
 * Evalúa la respuesta de SELECCIONA_DIFERENTE con tolerancia total a fallos:
 * - `selectedSignId === null`, vacío o solo espacios -> TIMEOUT.
 * - Coincide con `intruderSignId` -> ACIERTO; cualquier otro valor (incluido un ID
 *   inesperado o corrupto) -> FALLO seguro sin excepciones.
 * - `tiempoMs` no finito o negativo -> acotado a `0`.
 */
export function evaluateOddOneOutAnswer(
  question: OddOneOutQuestion,
  selectedSignId: string | null,
  tiempoMs: number,
): RoundAttemptRecord {
  const safeTiempoMs =
    Number.isFinite(tiempoMs) && tiempoMs >= 0 ? Math.round(tiempoMs) : 0;

  const options = Array.isArray(question.options) ? question.options : [];
  const rawIntruderIds =
    Array.isArray(question.intruderSignIds) && question.intruderSignIds.length > 0
      ? question.intruderSignIds
      : [question.intruderSignId];
  const validIntruderIds = Array.from(
    new Set(
      rawIntruderIds
        .filter((id): id is string => typeof id === 'string')
        .map((id) => id.trim())
        .filter((id) => id.length > 0),
    ),
  );
  const validIntruderSet = new Set(validIntruderIds);

  const normalizedSelection =
    typeof selectedSignId === 'string' ? selectedSignId.trim() : '';
  const matchedIntruderId =
    normalizedSelection.length > 0 && validIntruderSet.has(normalizedSelection)
      ? normalizedSelection
      : (validIntruderIds[0] ?? '');

  const intruderOptions = options.filter((option) =>
    validIntruderSet.has(option.id),
  );
  const primaryIntruderOption =
    options.find((option) => option.id === matchedIntruderId) ??
    intruderOptions[0] ??
    null;
  const intruderSign = primaryIntruderOption?.sign ?? null;
  const intruderLabels = intruderOptions.map((option) =>
    option.revealLabel
      ? option.revealLabel
      : resolveReadableSignLabel(option.sign),
  );
  const formattedIntruderLabels =
    intruderLabels.length > 1
      ? intruderLabels.length === 2
        ? `«${intruderLabels[0]}» y «${intruderLabels[1]}»`
        : `${intruderLabels.slice(0, -1).map((l) => `«${l}»`).join(', ')} y «${intruderLabels[intruderLabels.length - 1]}»`
      : `«${intruderLabels[0] ?? (intruderSign ? resolveReadableSignLabel(intruderSign) : 'Seña diferente')}»`;

  const criterion =
    typeof question.criterionSummary === 'string' &&
    question.criterionSummary.trim().length > 0
      ? question.criterionSummary.trim()
      : 'Es la seña que no pertenece al grupo.';
  const correctAnswerLabel =
    intruderLabels.length > 1
      ? `Las que no pertenecen son ${formattedIntruderLabels}. ${criterion}`
      : `La que no pertenece es ${formattedIntruderLabels}. ${criterion}`;
  const rawGlosa =
    typeof intruderSign?.glosa === 'string' && intruderSign.glosa.trim().length > 0
      ? intruderSign.glosa.trim()
      : matchedIntruderId || 'SEÑA';
  const glosa = rawGlosa.toUpperCase();
  const recordSenaId = matchedIntruderId || options[0]?.id || '';

  if (!normalizedSelection) {
    return {
      senaId: recordSenaId,
      glosa,
      resultado: 'TIMEOUT',
      tiempoMs: safeTiempoMs,
      correctAnswerLabel,
      isReviewCandidate: true,
    };
  }

  const isCorrect = validIntruderSet.has(normalizedSelection);
  const selectedOption =
    options.find((option) => option.id === normalizedSelection) ?? null;

  return {
    senaId: recordSenaId,
    glosa,
    resultado: isCorrect ? 'ACIERTO' : 'FALLO',
    tiempoMs: safeTiempoMs,
    correctAnswerLabel,
    selectedAnswerLabel: selectedOption?.revealLabel,
    isReviewCandidate: !isCorrect,
  };
}
