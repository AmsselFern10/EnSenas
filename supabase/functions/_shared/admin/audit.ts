import { AdminHttpError } from './http.ts';
import type { AdminServiceClient } from './guard.ts';

export interface AdminAuditInput {
  adminId: string;
  accion: string;
  entidad: string;
  entidadId?: string | null;
  resumenAnterior?: unknown;
  resumenNuevo?: unknown;
  motivo?: string | null;
}

/**
 * Inserta una entrada en la bitácora inmutable. Se usa en toda acción
 * administrativa sensible (W2/W3 y futuras mutaciones de W1).
 */
export async function registrarAuditoriaAdmin(
  service: AdminServiceClient,
  input: AdminAuditInput,
): Promise<void> {
  const { error } = await service.from('bitacora_admin').insert({
    admin_id: input.adminId,
    accion: input.accion,
    entidad: input.entidad,
    entidad_id: input.entidadId ?? null,
    resumen_anterior: input.resumenAnterior ?? null,
    resumen_nuevo: input.resumenNuevo ?? null,
    motivo: input.motivo ?? null,
  });

  if (error) {
    console.error('[admin-audit] insert failed:', error.code);
    throw new AdminHttpError(
      500,
      'AUDIT_WRITE_FAILED',
      'No se pudo registrar la acción en la bitácora administrativa.',
    );
  }
}
