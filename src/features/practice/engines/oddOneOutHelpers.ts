import type { Sena } from '@/data/supabase/types';
import type { EngineBuildConfig } from './types';
import {
  resolveReadableSignLabel,
  type SeededRng,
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

export interface BoardDraft {
  base: Sena[];
  intruders: Sena[];
  criterionKind: OddOneOutCriterionKind;
  usedDifficultyFallback: boolean;
  usedPoolFallback: boolean;
}

export interface BuildContext {
  difficulty: EngineBuildConfig['difficulty'];
  rng: SeededRng;
  universe: readonly Sena[];
  usageCount: Map<string, number>;
  usedIntruderIds: Set<string>;
  lastIntruderId: string | null;
}


export function normalizeKey(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function categoryKey(sign: Sena): string {
  return typeof sign.categoria_id === 'string' ? sign.categoria_id.trim() : '';
}

export function handshapeKey(sign: Sena): string {
  return normalizeKey(sign.configuracion_mano);
}

export function palmKey(sign: Sena): string {
  return normalizeKey(sign.orientacion_palma);
}

export function signTipoKey(sign: Sena): string {
  return sign.tipo === 'ESTATICA' || sign.tipo === 'DINAMICA' ? sign.tipo : '';
}

export function orderCandidates(
  candidates: readonly Sena[],
  ctx: BuildContext,
): Sena[] {
  return shuffleItems(candidates, ctx.rng).sort(
    (a, b) => (ctx.usageCount.get(a.id) ?? 0) - (ctx.usageCount.get(b.id) ?? 0),
  );
}

export function glosaKey(sign: Sena): string {
  const normalized = normalizeKey(sign.glosa);
  if (normalized) return normalized;
  return normalizeKey(resolveReadableSignLabel(sign));
}

export function pickDistinct(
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

export function pickWithVariety(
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

export function pickMultipleWithVariety(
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

export function groupByKey(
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

export function orderGroupsByUsage(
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

export function formatIntruderLabels(intruders: readonly Sena[]): string {
  const labels = intruders.map((sign) => `«${resolveReadableSignLabel(sign)}»`);
  if (labels.length === 0) return '«Seña diferente»';
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} y ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')} y ${labels[labels.length - 1]}`;
}

export function buildCriterionSummary(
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

export function buildHintData(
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

export function detectCriterionKind(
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
