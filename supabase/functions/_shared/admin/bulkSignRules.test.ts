import { assertEquals } from 'jsr:@std/assert@1';
import {
  COMPLETITUD_TYPES,
  MAX_BULK_SENAS,
  isCompletitudType,
  validateBulkSenaRequest,
} from './bulkSignRules.ts';

Deno.test('acciones masivas: exige selección o categoría y respeta el límite de 500', () => {
  assertEquals(
    validateBulkSenaRequest({
      scope: 'SELECTION',
      ids: [],
      operacion: 'SOPORTA_CAMARA',
      valor_boolean: true,
    }).ok,
    false,
  );
  assertEquals(
    validateBulkSenaRequest({
      scope: 'CATEGORY',
      operacion: 'VALIDADA_EN',
      fecha: '2026-12-22',
    }).ok,
    false,
  );
  const tooMany = Array.from({ length: MAX_BULK_SENAS + 1 }, (_, i) => `id-${i}`);
  const result = validateBulkSenaRequest({
    scope: 'SELECTION',
    ids: tooMany,
    operacion: 'SOPORTA_CAMARA',
    valor_boolean: false,
  });
  assertEquals(result.ok, false);
  if (!result.ok) assertEquals(result.code, 'BULK_TOO_LARGE');
});

Deno.test('acciones masivas: valida fecha real, motivo obligatorio y categoría destino', () => {
  const badDate = validateBulkSenaRequest({
    scope: 'SELECTION',
    ids: ['a'],
    operacion: 'VALIDADA_EN',
    fecha: '2026-02-31',
  });
  assertEquals(badDate.ok, false);
  if (!badDate.ok) assertEquals(badDate.code, 'INVALID_DATE');

  const noReason = validateBulkSenaRequest({
    scope: 'SELECTION',
    ids: ['a'],
    operacion: 'ACTIVO',
    valor_boolean: false,
    motivo: 'no',
  });
  assertEquals(noReason.ok, false);
  if (!noReason.ok) assertEquals(noReason.code, 'MOTIVO_REQUERIDO');

  const valid = validateBulkSenaRequest({
    scope: 'CATEGORY',
    categoria_id: 'cat-1',
    operacion: 'ACTIVO',
    valor_boolean: false,
    motivo: 'Revisión con especialista LSN',
  });
  assertEquals(valid.ok, true);

  const missingTarget = validateBulkSenaRequest({
    scope: 'SELECTION',
    ids: ['a'],
    operacion: 'REASIGNAR_CATEGORIA',
  });
  assertEquals(missingTarget.ok, false);
  if (!missingTarget.ok) assertEquals(missingTarget.code, 'CATEGORY_REQUIRED');
});

Deno.test('completitud: allowlist de filtros del semáforo', () => {
  assertEquals([...COMPLETITUD_TYPES], [
    'sin_multimedia',
    'sin_validar',
    'camara_sin_modelo',
  ]);
  assertEquals(isCompletitudType('sin_multimedia'), true);
  assertEquals(isCompletitudType('otro'), false);
  assertEquals(isCompletitudType(null), false);
});
