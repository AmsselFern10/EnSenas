import rawSeed from '../../../assets/catalog/seed.json';
import type {
  ArticuloCultural,
  Categoria,
  DirectorioApoyo,
  MultimediaSena,
  PreguntaFrecuente,
  Recurso,
  Sena,
  TipoActividad,
} from '@/data/supabase/types';
import { readJsonStorage, STORAGE_KEYS, writeJsonStorage } from './asyncStorageKeys';

export interface DictionaryCachePayload {
  version: string;
  categorias: Categoria[];
  senas: Sena[];
  multimedia_senas: MultimediaSena[];
  tipos_actividad: TipoActividad[];
  articulos_culturales: ArticuloCultural[];
}

export interface FullSeedBundle extends DictionaryCachePayload {
  directorio_apoyo: DirectorioApoyo[];
  preguntas_frecuentes: PreguntaFrecuente[];
  recursos: Recurso[];
}

const seedBundle = rawSeed as unknown as FullSeedBundle;

export function getBundledSeed(): FullSeedBundle {
  return seedBundle;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function sanitizeCategoria(raw: unknown): Categoria | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.id !== 'string' ||
    !raw.id.trim() ||
    typeof raw.nombre !== 'string' ||
    !raw.nombre.trim() ||
    (raw.grupo !== 'BASICAS' && raw.grupo !== 'INTERACCION' && raw.grupo !== 'ENTORNO') ||
    typeof raw.icono !== 'string' ||
    typeof raw.orden !== 'number' ||
    typeof raw.activo !== 'boolean'
  ) {
    return null;
  }
  return raw as unknown as Categoria;
}

function sanitizeSena(raw: unknown): Sena | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.id !== 'string' ||
    !raw.id.trim() ||
    typeof raw.categoria_id !== 'string' ||
    !raw.categoria_id.trim() ||
    typeof raw.glosa !== 'string' ||
    !raw.glosa.trim() ||
    typeof raw.nombre_comun !== 'string' ||
    (raw.tipo !== 'ESTATICA' && raw.tipo !== 'DINAMICA') ||
    typeof raw.configuracion_mano !== 'string' ||
    typeof raw.punto_articulacion !== 'string' ||
    typeof raw.orientacion_palma !== 'string' ||
    typeof raw.movimiento_trazo !== 'string' ||
    typeof raw.orden_en_categoria !== 'number' ||
    typeof raw.soporta_camara !== 'boolean' ||
    typeof raw.activo !== 'boolean'
  ) {
    return null;
  }
  return raw as unknown as Sena;
}

const OBSOLETE_DEMO_MEDIA_IDS = new Set([
  '70000000-0000-4000-8000-000000000001',
  '70000000-0000-4000-8000-000000000002',
  '70000000-0000-4000-8000-000000000003',
]);

function sanitizeMultimedia(raw: unknown): MultimediaSena | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.id !== 'string' ||
    !raw.id.trim() ||
    OBSOLETE_DEMO_MEDIA_IDS.has(raw.id) ||
    typeof raw.sena_id !== 'string' ||
    !raw.sena_id.trim() ||
    (raw.tipo_recurso !== 'VIDEO' && raw.tipo_recurso !== 'AVATAR' && raw.tipo_recurso !== 'IMAGEN') ||
    typeof raw.etiqueta !== 'string' ||
    typeof raw.storage_path !== 'string' ||
    !raw.storage_path.trim() ||
    typeof raw.tamano_bytes !== 'number' ||
    !Number.isFinite(raw.tamano_bytes) ||
    raw.tamano_bytes <= 0 ||
    typeof raw.orden !== 'number' ||
    typeof raw.activo !== 'boolean'
  ) {
    return null;
  }
  return raw as unknown as MultimediaSena;
}

function sanitizeDirectorio(raw: unknown): DirectorioApoyo | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.id !== 'string' ||
    !raw.id.trim() ||
    typeof raw.nombre !== 'string' ||
    !raw.nombre.trim() ||
    typeof raw.activo !== 'boolean'
  ) {
    return null;
  }
  return raw as unknown as DirectorioApoyo;
}

function sanitizeFaq(raw: unknown): PreguntaFrecuente | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.id !== 'string' ||
    !raw.id.trim() ||
    typeof raw.pregunta !== 'string' ||
    !raw.pregunta.trim() ||
    typeof raw.respuesta !== 'string' ||
    typeof raw.activo !== 'boolean'
  ) {
    return null;
  }
  return raw as unknown as PreguntaFrecuente;
}

function sanitizeRecurso(raw: unknown): Recurso | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.id !== 'string' ||
    !raw.id.trim() ||
    typeof raw.slug !== 'string' ||
    !raw.slug.trim() ||
    typeof raw.titulo !== 'string' ||
    !raw.titulo.trim() ||
    typeof raw.tipo_recurso !== 'string' ||
    typeof raw.es_local_bundle !== 'boolean' ||
    typeof raw.orden !== 'number' ||
    typeof raw.activo !== 'boolean'
  ) {
    return null;
  }
  return raw as unknown as Recurso;
}

function sanitizeArticulo(raw: unknown): ArticuloCultural | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.id !== 'string' ||
    !raw.id.trim() ||
    typeof raw.slug !== 'string' ||
    !raw.slug.trim() ||
    typeof raw.titulo !== 'string' ||
    !raw.titulo.trim() ||
    typeof raw.cuerpo_markdown !== 'string' ||
    typeof raw.activo !== 'boolean'
  ) {
    return null;
  }
  return raw as unknown as ArticuloCultural;
}

function sanitizeArray<T>(raw: unknown, guard: (item: unknown) => T | null): T[] {
  if (!Array.isArray(raw)) return [];
  const valid: T[] = [];
  for (const item of raw) {
    const clean = guard(item);
    if (clean) valid.push(clean);
  }
  return valid;
}

function isValidDictionaryCache(data: unknown): data is DictionaryCachePayload {
  if (!isRecord(data)) return false;
  const categorias = sanitizeArray(data.categorias, sanitizeCategoria);
  const senas = sanitizeArray(data.senas, sanitizeSena);
  return (
    categorias.length > 0 &&
    senas.length > 0 &&
    Array.isArray(data.multimedia_senas) &&
    Array.isArray(data.tipos_actividad) &&
    Array.isArray(data.articulos_culturales)
  );
}

function mergeSeedRowsById<T extends { id: string; activo?: boolean }>(
  existing: readonly T[],
  bundled: readonly T[],
): T[] {
  const map = new Map<string, T>();
  for (const row of existing) {
    map.set(row.id, row);
  }
  for (const row of bundled) {
    const prev = map.get(row.id);
    // Preserva bajas lógicas/tombstones locales al subir seed.version para no
    // resucitar contenido ya eliminado en la nube.
    if (prev && prev.activo === false) {
      continue;
    }
    map.set(row.id, row);
  }
  return Array.from(map.values());
}

/**
 * Hidrata en 0 ms desde assets/catalog/seed.json si los caches locales están vacíos,
 * desactualizados respecto a la versión empaquetada o presentan datos corruptos.
 */
export async function ensureSeedHydrated(): Promise<FullSeedBundle> {
  const [dict, dir, faq, rec] = await Promise.all([
    readJsonStorage<unknown>(STORAGE_KEYS.DICTIONARY_CACHE, null),
    readJsonStorage<unknown>(STORAGE_KEYS.DIRECTORY_CACHE, null),
    readJsonStorage<unknown>(STORAGE_KEYS.FAQ_LOCAL, null),
    readJsonStorage<unknown>(STORAGE_KEYS.RECURSOS_CACHE, null),
  ]);

  const tasks: Promise<void>[] = [];

  const hasValidDict = isValidDictionaryCache(dict);
  const needsSeedVersionUpgrade =
    hasValidDict && dict.version !== seedBundle.version;

  let dictionaryPayload: DictionaryCachePayload;
  if (!hasValidDict) {
    dictionaryPayload = {
      version: seedBundle.version,
      categorias: seedBundle.categorias,
      senas: seedBundle.senas,
      multimedia_senas: seedBundle.multimedia_senas,
      tipos_actividad: seedBundle.tipos_actividad,
      articulos_culturales: seedBundle.articulos_culturales,
    };
    tasks.push(writeJsonStorage(STORAGE_KEYS.DICTIONARY_CACHE, dictionaryPayload));
  } else {
    const cleanCategorias = sanitizeArray(dict.categorias, sanitizeCategoria);
    const cleanSenas = sanitizeArray(dict.senas, sanitizeSena);
    const cleanMedia = sanitizeArray(dict.multimedia_senas, sanitizeMultimedia);
    const cleanArticles = sanitizeArray(dict.articulos_culturales, sanitizeArticulo);

    if (needsSeedVersionUpgrade) {
      const existingIds = new Set(cleanMedia.map((m) => m.id));
      const existingOrderKeys = new Set(
        cleanMedia.map((m) => `${m.sena_id}:${m.orden}`),
      );
      const missingSeedMedia = seedBundle.multimedia_senas.filter(
        (item) =>
          !existingIds.has(item.id) &&
          !existingOrderKeys.has(`${item.sena_id}:${item.orden}`),
      );
      const existingTipos = Array.isArray(dict.tipos_actividad)
        ? dict.tipos_actividad
        : [];
      const existingCodigos = new Set(existingTipos.map((t) => t.codigo));
      const missingTipos = seedBundle.tipos_actividad.filter(
        (t) => !existingCodigos.has(t.codigo),
      );
      dictionaryPayload = {
        ...dict,
        version: seedBundle.version,
        categorias: mergeSeedRowsById(cleanCategorias, seedBundle.categorias),
        senas: mergeSeedRowsById(cleanSenas, seedBundle.senas),
        multimedia_senas: [...cleanMedia, ...missingSeedMedia],
        tipos_actividad: [...existingTipos, ...missingTipos],
        articulos_culturales: mergeSeedRowsById(
          cleanArticles,
          seedBundle.articulos_culturales,
        ),
      };
      tasks.push(writeJsonStorage(STORAGE_KEYS.DICTIONARY_CACHE, dictionaryPayload));
    } else {
      dictionaryPayload = {
        ...dict,
        categorias: cleanCategorias,
        senas: cleanSenas,
        multimedia_senas: cleanMedia,
        articulos_culturales: cleanArticles,
      };
      if (
        cleanCategorias.length !== dict.categorias.length ||
        cleanSenas.length !== dict.senas.length ||
        cleanMedia.length !== dict.multimedia_senas.length ||
        cleanArticles.length !== dict.articulos_culturales.length
      ) {
        tasks.push(writeJsonStorage(STORAGE_KEYS.DICTIONARY_CACHE, dictionaryPayload));
      }
    }
  }

  const cleanDir = sanitizeArray(dir, sanitizeDirectorio);
  let directoryPayload: DirectorioApoyo[];
  if (!Array.isArray(dir)) {
    directoryPayload = seedBundle.directorio_apoyo;
    tasks.push(writeJsonStorage(STORAGE_KEYS.DIRECTORY_CACHE, directoryPayload));
  } else if (needsSeedVersionUpgrade) {
    directoryPayload = mergeSeedRowsById(cleanDir, seedBundle.directorio_apoyo);
    tasks.push(writeJsonStorage(STORAGE_KEYS.DIRECTORY_CACHE, directoryPayload));
  } else {
    directoryPayload = cleanDir;
    if (cleanDir.length !== dir.length) {
      tasks.push(writeJsonStorage(STORAGE_KEYS.DIRECTORY_CACHE, directoryPayload));
    }
  }

  const cleanFaq = sanitizeArray(faq, sanitizeFaq);
  let faqPayload: PreguntaFrecuente[];
  if (!Array.isArray(faq)) {
    faqPayload = seedBundle.preguntas_frecuentes;
    tasks.push(writeJsonStorage(STORAGE_KEYS.FAQ_LOCAL, faqPayload));
  } else if (needsSeedVersionUpgrade) {
    faqPayload = mergeSeedRowsById(cleanFaq, seedBundle.preguntas_frecuentes);
    tasks.push(writeJsonStorage(STORAGE_KEYS.FAQ_LOCAL, faqPayload));
  } else {
    faqPayload = cleanFaq;
    if (cleanFaq.length !== faq.length) {
      tasks.push(writeJsonStorage(STORAGE_KEYS.FAQ_LOCAL, faqPayload));
    }
  }

  const cleanRecursos = sanitizeArray(rec, sanitizeRecurso);
  let recursosPayload: Recurso[];
  if (!Array.isArray(rec)) {
    recursosPayload = seedBundle.recursos;
    tasks.push(writeJsonStorage(STORAGE_KEYS.RECURSOS_CACHE, recursosPayload));
  } else if (needsSeedVersionUpgrade) {
    recursosPayload = mergeSeedRowsById(cleanRecursos, seedBundle.recursos);
    tasks.push(writeJsonStorage(STORAGE_KEYS.RECURSOS_CACHE, recursosPayload));
  } else {
    recursosPayload = cleanRecursos;
    if (cleanRecursos.length !== rec.length) {
      tasks.push(writeJsonStorage(STORAGE_KEYS.RECURSOS_CACHE, recursosPayload));
    }
  }

  if (tasks.length > 0) {
    await Promise.all(tasks);
  }

  return {
    ...dictionaryPayload,
    directorio_apoyo: directoryPayload,
    preguntas_frecuentes: faqPayload,
    recursos: recursosPayload,
  };
}
