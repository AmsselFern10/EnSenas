import type { Categoria, Sena } from '@/data/supabase/types';
import { getDailySignIndex, toManaguaDateKey } from '@/utils/dates';

export interface DailySignItem {
  dateKey: string;
  sena: Sena;
  glosa: string;
  nombreComun: string;
  categoryId: string;
  categoryName: string;
  soportaCamara: boolean;
  tipo: Sena['tipo'];
}

export interface SelectDailySignInput {
  senas: readonly Sena[];
  categorias: readonly Categoria[];
  referenceNow?: Date | string | number;
}

/**
 * Selecciona determinísticamente la «Seña del día» 100 % offline usando
 * únicamente la fecha local en zona horaria America/Managua (UTC-6).
 */
export function selectDailySign({
  senas,
  categorias,
  referenceNow = new Date(),
}: SelectDailySignInput): DailySignItem | null {
  const activeCategoryIds = new Set(
    categorias.filter((cat) => cat.activo).map((cat) => cat.id),
  );
  const activeSenas = senas
    .filter((item) => item.activo && activeCategoryIds.has(item.categoria_id))
    .slice()
    .sort((a, b) => {
      const catCmp = a.categoria_id.localeCompare(b.categoria_id);
      if (catCmp !== 0) return catCmp;
      if (a.orden_en_categoria !== b.orden_en_categoria) {
        return a.orden_en_categoria - b.orden_en_categoria;
      }
      const glosaCmp = a.glosa.localeCompare(b.glosa);
      if (glosaCmp !== 0) return glosaCmp;
      return a.id.localeCompare(b.id);
    });

  if (activeSenas.length === 0) {
    return null;
  }

  const index = getDailySignIndex(activeSenas.length, referenceNow);
  const sena = activeSenas[index];
  if (!sena) {
    return null;
  }

  const categoria = categorias.find((cat) => cat.id === sena.categoria_id);

  return {
    dateKey: toManaguaDateKey(referenceNow),
    sena,
    glosa: sena.glosa.trim().toUpperCase(),
    nombreComun: sena.nombre_comun.trim(),
    categoryId: sena.categoria_id,
    categoryName: categoria?.nombre ?? 'Catálogo LSN',
    soportaCamara: sena.soporta_camara,
    tipo: sena.tipo,
  };
}
