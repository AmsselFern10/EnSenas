import { AdminHttpError } from './http.ts';

export const STALE_UPDATE_CODE = 'STALE_UPDATE';
export const STALE_UPDATE_MESSAGE =
  'Otro administrador modificó este registro mientras lo editabas. Recarga los datos más recientes antes de guardar.';

export function staleUpdateError(): AdminHttpError {
  return new AdminHttpError(409, STALE_UPDATE_CODE, STALE_UPDATE_MESSAGE);
}
