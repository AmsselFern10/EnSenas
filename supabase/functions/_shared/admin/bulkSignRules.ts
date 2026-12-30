/**
 * Reglas puras de validación para operaciones masivas y filtros de
 * completitud del catálogo de señas. El servidor siempre revalida en Edge y
 * en la RPC transaccional.
 */

import { isValidIsoDateStrict } from './tabularImport.ts';

export const MAX_BULK_SENAS = 500;

export const BULK_SENA_OPERATIONS = [
  'SOPORTA_CAMARA',
  'VALIDADA_EN',
  'REASIGNAR_CATEGORIA',
  'ACTIVO',
] as const;
export type BulkSenaOperation = (typeof BULK_SENA_OPERATIONS)[number];

export const COMPLETITUD_TYPES = [
  'sin_multimedia',
  'sin_validar',
  'camara_sin_modelo',
] as const;
export type CompletitudType = (typeof COMPLETITUD_TYPES)[number];

export interface BulkSenaRequestInput {
  scope: 'SELECTION' | 'CATEGORY';
  ids?: string[];
  categoria_id?: string;
  operacion: BulkSenaOperation;
  valor_boolean?: boolean;
  fecha?: string;
  categoria_destino_id?: string;
  motivo?: string;
}

export type BulkSenaRequestValidation =
  | { ok: true }
  | { ok: false; code: string; message: string };

export function isCompletitudType(
  value: string | null | undefined,
): value is CompletitudType {
  return (
    typeof value === 'string' &&
    (COMPLETITUD_TYPES as readonly string[]).includes(value)
  );
}

export function validateBulkSenaRequest(
  input: BulkSenaRequestInput,
): BulkSenaRequestValidation {
  if (input.scope === 'SELECTION') {
    const uniqueIds = new Set(input.ids ?? []);
    if (uniqueIds.size === 0) {
      return {
        ok: false,
        code: 'BULK_EMPTY',
        message: 'Selecciona al menos una seña para aplicar la acción masiva.',
      };
    }
    if (uniqueIds.size > MAX_BULK_SENAS) {
      return {
        ok: false,
        code: 'BULK_TOO_LARGE',
        message: `La operación supera el máximo seguro de ${MAX_BULK_SENAS} señas por transacción.`,
      };
    }
  } else if (!input.categoria_id) {
    return {
      ok: false,
      code: 'CATEGORY_REQUIRED',
      message: 'Debes indicar la categoría sobre la que se aplicará la acción masiva.',
    };
  }

  if (input.operacion === 'SOPORTA_CAMARA' || input.operacion === 'ACTIVO') {
    if (typeof input.valor_boolean !== 'boolean') {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'Debes indicar el valor booleano de la operación masiva.',
      };
    }
  }
  if (input.operacion === 'ACTIVO' && (input.motivo ?? '').trim().length < 3) {
    return {
      ok: false,
      code: 'MOTIVO_REQUERIDO',
      message:
        'Indica un motivo de al menos 3 caracteres para el cambio de visibilidad masivo.',
    };
  }
  if (input.operacion === 'VALIDADA_EN') {
    if (!input.fecha || !isValidIsoDateStrict(input.fecha)) {
      return {
        ok: false,
        code: 'INVALID_DATE',
        message:
          'La fecha de validación debe ser una fecha real en formato YYYY-MM-DD.',
      };
    }
  }
  if (
    input.operacion === 'REASIGNAR_CATEGORIA' &&
    !input.categoria_destino_id
  ) {
    return {
      ok: false,
      code: 'CATEGORY_REQUIRED',
      message: 'Selecciona una categoría destino para reasignar las señas.',
    };
  }
  return { ok: true };
}
