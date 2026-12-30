/**
 * Reglas puras de emparejamiento por glosa para la carga masiva de multimedia.
 * Espejo de `normalizeMediaGlosaKey` en el panel admin.
 */

export interface SenaGlosaOption {
  id: string;
  glosa: string;
  nombre_comun: string;
  categoria_id: string;
  activo: boolean;
}

export interface GlosaMatch {
  sena_id: string;
  glosa: string;
  nombre_comun: string;
  categoria_id: string;
  categoria_nombre: string | null;
  activo: boolean;
}

export interface GlosaResolution {
  coincidencias: Record<string, GlosaMatch | null>;
  ambiguos: string[];
}

export function normalizeMediaGlosaKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveGlosaMatches(
  requestedGlosas: string[],
  senas: SenaGlosaOption[],
  categoriaNombres: Map<string, string>,
): GlosaResolution {
  const senasByKey = new Map<string, SenaGlosaOption[]>();
  for (const sena of senas) {
    const key = normalizeMediaGlosaKey(sena.glosa);
    if (!key) continue;
    const bucket = senasByKey.get(key) ?? [];
    bucket.push(sena);
    senasByKey.set(key, bucket);
  }

  const coincidencias: Record<string, GlosaMatch | null> = {};
  const ambiguos = new Set<string>();

  for (const raw of requestedGlosas) {
    const key = normalizeMediaGlosaKey(raw);
    if (!key) continue;
    const bucket = senasByKey.get(key) ?? [];
    if (bucket.length === 1) {
      const sena = bucket[0]!;
      coincidencias[key] = {
        sena_id: sena.id,
        glosa: sena.glosa,
        nombre_comun: sena.nombre_comun,
        categoria_id: sena.categoria_id,
        categoria_nombre: categoriaNombres.get(sena.categoria_id) ?? null,
        activo: sena.activo,
      };
    } else {
      coincidencias[key] = null;
      if (bucket.length > 1) ambiguos.add(key);
    }
  }

  return { coincidencias, ambiguos: Array.from(ambiguos) };
}
