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
  selectSignPool,
  shuffleItems,
} from './utils';
import {
  type BoardDraft,
  type BuildContext,
  buildCriterionSummary,
  buildHintData,
  categoryKey,
  detectCriterionKind,
  glosaKey,
  groupByKey,
  handshapeKey,
  type OddOneOutCriterionKind,
  type OddOneOutHintData,
  type OddOneOutOption,
  type OddOneOutQuestion,
  orderGroupsByUsage,
  palmKey,
  pickDistinct,
  pickMultipleWithVariety,
  pickWithVariety,
  signTipoKey,
} from './oddOneOutHelpers';

export type {
  OddOneOutCriterionKind,
  OddOneOutHintData,
  OddOneOutOption,
  OddOneOutQuestion,
};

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
      const allDiffHandshape = combinedIntruders.every((sign) => {
        const candidateHandshape = handshapeKey(sign);
        return (
          candidateHandshape.length > 0 && candidateHandshape !== baseHandshape
        );
      });
      const allDiffPalm =
        baseSharesPalm &&
        combinedIntruders.every((sign) => {
          const candidatePalm = palmKey(sign);
          return candidatePalm.length > 0 && candidatePalm !== basePalm;
        });
      const resolvedCriterion: OddOneOutCriterionKind = allDiffHandshape
        ? 'HANDSHAPE'
        : allDiffPalm
          ? 'PALM_ORIENTATION'
          : 'SIGN_TYPE';
      return {
        base,
        intruders: combinedIntruders,
        criterionKind: resolvedCriterion,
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

