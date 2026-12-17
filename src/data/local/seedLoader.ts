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

function isValidDictionaryCache(data: unknown): data is DictionaryCachePayload {
  if (!data || typeof data !== 'object') return false;
  const candidate = data as Partial<DictionaryCachePayload>;
  return (
    Array.isArray(candidate.categorias) &&
    candidate.categorias.length > 0 &&
    Array.isArray(candidate.senas) &&
    candidate.senas.length > 0 &&
    Array.isArray(candidate.multimedia_senas) &&
    Array.isArray(candidate.tipos_actividad) &&
    Array.isArray(candidate.articulos_culturales)
  );
}

function mergeSeedRowsById<T extends { id: string }>(
  existing: readonly T[],
  bundled: readonly T[],
): T[] {
  const map = new Map<string, T>();
  for (const row of existing) {
    map.set(row.id, row);
  }
  for (const row of bundled) {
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
  } else if (needsSeedVersionUpgrade) {
    const existingIds = new Set(dict.multimedia_senas.map((m) => m.id));
    const existingOrderKeys = new Set(
      dict.multimedia_senas.map((m) => `${m.sena_id}:${m.orden}`),
    );
    const missingSeedMedia = seedBundle.multimedia_senas.filter(
      (item) =>
        !existingIds.has(item.id) &&
        !existingOrderKeys.has(`${item.sena_id}:${item.orden}`),
    );
    dictionaryPayload = {
      ...dict,
      version: seedBundle.version,
      categorias: mergeSeedRowsById(dict.categorias, seedBundle.categorias),
      senas: mergeSeedRowsById(dict.senas, seedBundle.senas),
      multimedia_senas: [...dict.multimedia_senas, ...missingSeedMedia],
    };
    tasks.push(writeJsonStorage(STORAGE_KEYS.DICTIONARY_CACHE, dictionaryPayload));
  } else {
    dictionaryPayload = dict;
  }

  const directoryPayload = Array.isArray(dir) ? (dir as DirectorioApoyo[]) : seedBundle.directorio_apoyo;
  if (!Array.isArray(dir)) {
    tasks.push(writeJsonStorage(STORAGE_KEYS.DIRECTORY_CACHE, directoryPayload));
  }

  const faqPayload = Array.isArray(faq) ? (faq as PreguntaFrecuente[]) : seedBundle.preguntas_frecuentes;
  if (!Array.isArray(faq)) {
    tasks.push(writeJsonStorage(STORAGE_KEYS.FAQ_LOCAL, faqPayload));
  }

  const recursosPayload = Array.isArray(rec) ? (rec as Recurso[]) : seedBundle.recursos;
  if (!Array.isArray(rec)) {
    tasks.push(writeJsonStorage(STORAGE_KEYS.RECURSOS_CACHE, recursosPayload));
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
