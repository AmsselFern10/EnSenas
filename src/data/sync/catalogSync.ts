import { readJsonStorage, STORAGE_KEYS, writeJsonStorage } from '@/data/local/asyncStorageKeys';
import { lruVideoCache } from '@/data/local/lruVideoCache';
import {
  type DictionaryCachePayload,
  ensureSeedHydrated,
} from '@/data/local/seedLoader';
import { supabase } from '@/data/supabase/client';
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

export interface CatalogDeltaResult {
  updated: boolean;
  appliedCount: number;
  removedMediaCount: number;
  ultimaSync: string;
}

export interface CatalogRemoteSource {
  fetchUpdatedSince(ultimaSyncIso: string): Promise<{
    categorias: Categoria[];
    senas: Sena[];
    multimedia_senas: MultimediaSena[];
    tipos_actividad: TipoActividad[];
    articulos_culturales: ArticuloCultural[];
    directorio_apoyo: DirectorioApoyo[];
    preguntas_frecuentes: PreguntaFrecuente[];
    recursos: Recurso[];
  }>;
}

function createSupabaseCatalogSource(): CatalogRemoteSource {
  return {
    async fetchUpdatedSince(ultimaSyncIso: string) {
      if (!supabase) {
        throw new Error('Supabase no configurado.');
      }

      const [catRes, senasRes, mediaRes, actRes, artRes, dirRes, faqRes, recRes] =
        await Promise.all([
          supabase.from('categorias').select('*').gt('updated_at', ultimaSyncIso),
          supabase.from('senas').select('*').gt('updated_at', ultimaSyncIso),
          supabase.from('multimedia_senas').select('*').gt('updated_at', ultimaSyncIso),
          supabase.from('tipos_actividad').select('*').order('orden', { ascending: true }),
          supabase.from('articulos_culturales').select('*').gt('updated_at', ultimaSyncIso),
          supabase.from('directorio_apoyo').select('*').gt('updated_at', ultimaSyncIso),
          supabase.from('preguntas_frecuentes').select('*').gt('updated_at', ultimaSyncIso),
          supabase.from('recursos').select('*').gt('updated_at', ultimaSyncIso),
        ]);

      const firstError =
        catRes.error ||
        senasRes.error ||
        mediaRes.error ||
        actRes.error ||
        artRes.error ||
        dirRes.error ||
        faqRes.error ||
        recRes.error;

      if (firstError) {
        throw new Error(firstError.message);
      }

      return {
        categorias: catRes.data ?? [],
        senas: senasRes.data ?? [],
        multimedia_senas: mediaRes.data ?? [],
        tipos_actividad: actRes.data ?? [],
        articulos_culturales: artRes.data ?? [],
        directorio_apoyo: dirRes.data ?? [],
        preguntas_frecuentes: faqRes.data ?? [],
        recursos: recRes.data ?? [],
      };
    },
  };
}

function mergeById<T extends { id: string }>(existing: readonly T[], deltas: readonly T[]): T[] {
  if (deltas.length === 0) return [...existing];
  const map = new Map<string, T>();
  for (const item of existing) {
    map.set(item.id, item);
  }
  for (const delta of deltas) {
    map.set(delta.id, delta);
  }
  return Array.from(map.values());
}

function maxIsoTimestamp(current: string, candidates: readonly string[]): string {
  let latest = current;
  for (const iso of candidates) {
    if (iso && iso > latest) {
      latest = iso;
    }
  }
  return latest;
}

export async function syncCatalogWithTombstones(
  remoteSource: CatalogRemoteSource = createSupabaseCatalogSource(),
  removeMediaFn: (paths: readonly string[]) => Promise<void> = lruVideoCache.removeCachedMedia,
): Promise<CatalogDeltaResult> {
  const hydrated = await ensureSeedHydrated();
  const ultimaSync = await readJsonStorage<string>(
    STORAGE_KEYS.ULTIMA_SYNC,
    '1970-01-01T00:00:00Z',
  );

  const delta = await remoteSource.fetchUpdatedSince(ultimaSync);

  const appliedCount =
    delta.categorias.length +
    delta.senas.length +
    delta.multimedia_senas.length +
    delta.articulos_culturales.length +
    delta.directorio_apoyo.length +
    delta.preguntas_frecuentes.length +
    delta.recursos.length;

  const deactivatedMediaPaths = delta.multimedia_senas
    .filter((m) => !m.activo)
    .map((m) => m.storage_path);

  if (deactivatedMediaPaths.length > 0) {
    await removeMediaFn(deactivatedMediaPaths);
  }

  const nextDict: DictionaryCachePayload = {
    version: hydrated.version,
    categorias: mergeById(hydrated.categorias, delta.categorias),
    senas: mergeById(hydrated.senas, delta.senas),
    multimedia_senas: mergeById(hydrated.multimedia_senas, delta.multimedia_senas),
    tipos_actividad:
      delta.tipos_actividad.length > 0 ? delta.tipos_actividad : hydrated.tipos_actividad,
    articulos_culturales: mergeById(
      hydrated.articulos_culturales,
      delta.articulos_culturales,
    ),
  };

  const nextDir = mergeById(hydrated.directorio_apoyo, delta.directorio_apoyo);
  const nextFaq = mergeById(hydrated.preguntas_frecuentes, delta.preguntas_frecuentes);
  const nextRec = mergeById(hydrated.recursos, delta.recursos);

  const nextUltimaSync = maxIsoTimestamp(ultimaSync, [
    ...delta.categorias.map((x) => x.updated_at),
    ...delta.senas.map((x) => x.updated_at),
    ...delta.multimedia_senas.map((x) => x.updated_at),
    ...delta.articulos_culturales.map((x) => x.updated_at),
    ...delta.directorio_apoyo.map((x) => x.updated_at),
    ...delta.preguntas_frecuentes.map((x) => x.updated_at),
    ...delta.recursos.map((x) => x.updated_at),
  ]);

  await Promise.all([
    writeJsonStorage(STORAGE_KEYS.DICTIONARY_CACHE, nextDict),
    writeJsonStorage(STORAGE_KEYS.DIRECTORY_CACHE, nextDir),
    writeJsonStorage(STORAGE_KEYS.FAQ_LOCAL, nextFaq),
    writeJsonStorage(STORAGE_KEYS.RECURSOS_CACHE, nextRec),
    writeJsonStorage(STORAGE_KEYS.ULTIMA_SYNC, nextUltimaSync),
  ]);

  return {
    updated: appliedCount > 0 || delta.tipos_actividad.length > 0,
    appliedCount,
    removedMediaCount: deactivatedMediaPaths.length,
    ultimaSync: nextUltimaSync,
  };
}
