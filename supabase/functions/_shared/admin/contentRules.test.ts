import { assertEquals } from 'jsr:@std/assert@1';
import {
  areCoordinatesValid,
  assertFaqSingleTarget,
  isAllowedModerationTransition,
  isSafeHttpsUrl,
  isValidIsoDate,
  isValidResourceStoragePath,
  isValidSlug,
  moderationActionsFor,
  validateQuizJsonb,
} from './contentRules.ts';

Deno.test('slugs: acepta minúsculas con guiones y rechaza mayúsculas/espacios', () => {
  assertEquals(isValidSlug('historia-del-lsn'), true);
  assertEquals(isValidSlug('Historia-LSN'), false);
  assertEquals(isValidSlug('ab'), false);
  assertEquals(isValidSlug('historia--lsn'), false);
  assertEquals(isValidSlug('historia del lsn'), false);
});

Deno.test('fechas ISO: valida fechas reales', () => {
  assertEquals(isValidIsoDate('2026-12-21'), true);
  assertEquals(isValidIsoDate('2026-02-30'), false);
  assertEquals(isValidIsoDate('21-12-2026'), false);
});

Deno.test('URLs: solo HTTPS con hostname válido', () => {
  assertEquals(isSafeHttpsUrl('https://ensenas.org/guia'), true);
  assertEquals(isSafeHttpsUrl('http://ensenas.org/guia'), false);
  assertEquals(isSafeHttpsUrl('javascript:alert(1)'), false);
  assertEquals(isSafeHttpsUrl('https://localhost/guia'), false);
});

Deno.test('rutas R2 de recursos y coordinaciones', () => {
  assertEquals(isValidResourceStoragePath('recursos/guia-1.pdf'), true);
  assertEquals(isValidResourceStoragePath('../recursos/guia.pdf'), false);
  assertEquals(isValidResourceStoragePath('/recursos/guia.pdf'), false);
  assertEquals(isValidResourceStoragePath('recursos/sub/guia.pdf'), false);
  assertEquals(areCoordinatesValid(null, null), true);
  assertEquals(areCoordinatesValid(12.1, null), false);
  assertEquals(areCoordinatesValid(0, 0), false);
  assertEquals(areCoordinatesValid(12.1, -86.2), true);
});

Deno.test('quiz: normaliza preguntas válidas y rechaza índices fuera de rango', () => {
  const ok = validateQuizJsonb([
    {
      pregunta: '¿Cuál es la denominación oficial?',
      opciones: ['LSN', 'Lengua universal'],
      indice_correcto: 0,
      explicacion: 'Es el Lenguaje de Señas Nicaragüense.',
    },
  ]);
  assertEquals(ok.errors, []);
  assertEquals(ok.questions?.length, 1);

  const bad = validateQuizJsonb([
    {
      pregunta: 'Pregunta inválida',
      opciones: ['A', 'B'],
      indice_correcto: 3,
      explicacion: 'x',
    },
  ]);
  assertEquals(bad.questions, null);
  assertEquals(bad.errors.length > 0, true);
  assertEquals(validateQuizJsonb(null), { questions: null, errors: [] });
});

Deno.test('FAQ: máximo un destino', () => {
  assertEquals(assertFaqSingleTarget({}), true);
  assertEquals(assertFaqSingleTarget({ sena_id: 'a' }), true);
  assertEquals(
    assertFaqSingleTarget({ sena_id: 'a', articulo_id: 'b' }),
    false,
  );
});

Deno.test('moderación: respeta máquina de estados con ELIMINADO terminal', () => {
  assertEquals(isAllowedModerationTransition('ACTIVO', 'OCULTO_PREVENTIVO'), true);
  assertEquals(isAllowedModerationTransition('ACTIVO', 'ELIMINADO'), true);
  assertEquals(isAllowedModerationTransition('OCULTO_PREVENTIVO', 'ACTIVO'), true);
  assertEquals(isAllowedModerationTransition('OCULTO_PREVENTIVO', 'ELIMINADO'), true);
  assertEquals(isAllowedModerationTransition('ELIMINADO', 'ACTIVO'), false);
  assertEquals(isAllowedModerationTransition('ELIMINADO', 'OCULTO_PREVENTIVO'), false);
  assertEquals(isAllowedModerationTransition('ACTIVO', 'ACTIVO'), false);
  assertEquals(moderationActionsFor('ELIMINADO'), []);
  assertEquals(moderationActionsFor('ACTIVO'), ['OCULTO_PREVENTIVO', 'ELIMINADO']);
});
