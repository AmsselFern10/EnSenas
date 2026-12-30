import { readJsonStorage, STORAGE_KEYS, writeJsonStorage } from '@/data/local/asyncStorageKeys';
import { lruVideoCache } from '@/data/local/lruVideoCache';
import { resourceDownloads } from '@/data/local/resourceDownloads';
import {
  type DictionaryCachePayload,
  ensureSeedHydrated,
} from '@/data/local/seedLoader';
import { supabase } from '@/data/supabase/client';
import { withQueryTimeout } from '@/data/supabase/queryTimeout';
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

export type CatalogTombstoneTable =
  | 'categorias'
  | 'senas'
  | 'multimedia_senas'
  | 'recursos'
  | 'articulos_culturales'
  | 'directorio_apoyo'
  | 'preguntas_frecuentes';

export interface CatalogTombstone {
  tabla: CatalogTombstoneTable;
  id: string;
  updated_at: string;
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
    tombstones?: CatalogTombstone[];
  }>;
}

const CATALOG_SYNC_TIMEOUT_MS = 12_000;
const CATALOG_TABLE_LIMIT = 500;

const VALID_TOMBSTONE_TABLES = new Set<CatalogTombstoneTable>([
  'categorias',
  'senas',
  'multimedia_senas',
  'recursos',
  'articulos_culturales',
  'directorio_apoyo',
  'preguntas_frecuentes',
]);

async function fetchCatalogTombstones(
  ultimaSyncIso: string,
): Promise<CatalogTombstone[] | null> {
  if (!supabase) return null;
  try {
    const rpcClient = supabase as unknown as {
      rpc: (
        fn: string,
        args: Record<string, unknown>,
      ) => Promise<{ data: unknown; error: unknown }>;
    };
    if (typeof rpcClient.rpc !== 'function') return null;
    const result = await withQueryTimeout(
      rpcClient.rpc('obtener_tombstones_catalogo', {
        p_desde: ultimaSyncIso,
      }),
      CATALOG_SYNC_TIMEOUT_MS,
    );
    if (result.error || !Array.isArray(result.data)) return null;
    const tombstones: CatalogTombstone[] = [];
    for (const row of result.data) {
      if (!row || typeof row !== 'object') continue;
      const record = row as Record<string, unknown>;
      const tabla = record.tabla;
      const id = record.id;
      const updatedAt = record.updated_at;
      if (
        typeof tabla === 'string' &&
        VALID_TOMBSTONE_TABLES.has(tabla as CatalogTombstoneTable) &&
        typeof id === 'string' &&
        id.trim().length > 0 &&
        typeof updatedAt === 'string' &&
        updatedAt.trim().length > 0
      ) {
        tombstones.push({
          tabla: tabla as CatalogTombstoneTable,
          id: id.trim(),
          updated_at: updatedAt.trim(),
        });
      }
    }
    return tombstones;
  } catch {
    return null;
  }
}

export const CATALOG_SELECTS = {
  categorias: 'id, nombre, grupo, icono, orden, activo, created_at, updated_at',
  senas:
    'id, categoria_id, glosa, nombre_comun, tipo, definicion, contexto_uso, advertencia, configuracion_mano, punto_articulacion, orientacion_palma, movimiento_trazo, orden_en_categoria, soporta_camara, validada_en, activo, created_at, updated_at',
  multimedia_senas:
    'id, sena_id, tipo_recurso, etiqueta, storage_path, poster_path, mime_type, duracion_ms, tamano_bytes, es_referencial, es_principal, orden, activo, created_at, updated_at',
  tipos_actividad: 'codigo, nombre, requiere_camara, activo, orden',
  articulos_culturales:
    'id, slug, tipo, titulo, subtitulo, cuerpo_markdown, portada_path, fuente_referencia, quiz_jsonb, revisado_en, orden, activo, visible_en_app, created_at, updated_at',
  directorio_apoyo:
    'id, nombre, tipo, departamento, municipio, direccion, telefono, latitud, longitud, verificado_en, activo, created_at, updated_at',
  preguntas_frecuentes:
    'id, tema, pregunta, respuesta, sena_id, articulo_id, institucion_id, recurso_id, orden, activo, created_at, updated_at',
  recursos:
    'id, slug, titulo, descripcion, tipo_recurso, storage_path, url_externa, mime_type, thumbnail_path, es_local_bundle, tamano_bytes, orden, activo, created_at, updated_at',
} as const;

type IncrementalCatalogTable =
  | 'categorias'
  | 'senas'
  | 'multimedia_senas'
  | 'articulos_culturales'
  | 'directorio_apoyo'
  | 'preguntas_frecuentes'
  | 'recursos';

const MAX_DELTA_PAGES = 20;

async function fetchTableDeltasPaginated<T extends { id: string; updated_at: string }>(
  table: IncrementalCatalogTable,
  selectColumns: string,
  ultimaSyncIso: string,
): Promise<T[]> {
  if (!supabase) return [];
  const accumulated: T[] = [];
  let cursorUpdatedAt = ultimaSyncIso;
  let cursorId: string | null = null;

  for (let pageIndex = 0; pageIndex < MAX_DELTA_PAGES; pageIndex += 1) {
    let query = supabase
      .from(table)
      .select(selectColumns)
      .order('updated_at', { ascending: true })
      .order('id', { ascending: true })
      .limit(CATALOG_TABLE_LIMIT);

    if (cursorId) {
      query = query.or(
        `updated_at.gt.${cursorUpdatedAt},and(updated_at.eq.${cursorUpdatedAt},id.gt.${cursorId})`,
      );
    } else {
      query = query.gt('updated_at', cursorUpdatedAt);
    }

    const res = await withQueryTimeout(
      query,
      CATALOG_SYNC_TIMEOUT_MS,
      'La sincronización del catálogo tardó demasiado.',
    );

    if (res.error) {
      throw new Error(res.error.message);
    }

    const rows = Array.isArray(res.data) ? (res.data as unknown as T[]) : [];
    accumulated.push(...rows);

    if (rows.length < CATALOG_TABLE_LIMIT) {
      break;
    }

    const last = rows[rows.length - 1];
    cursorUpdatedAt = last.updated_at;
    cursorId = last.id;
  }

  return accumulated;
}

function createSupabaseCatalogSource(): CatalogRemoteSource {
  return {
    async fetchUpdatedSince(ultimaSyncIso: string) {
      if (!supabase) {
        throw new Error('Supabase no configurado.');
      }

      const [
        categorias,
        senas,
        multimedia_senas,
        actRes,
        articulos_culturales,
        directorio_apoyo,
        preguntas_frecuentes,
        recursos,
      ] = await Promise.all([
        fetchTableDeltasPaginated<Categoria>('categorias', CATALOG_SELECTS.categorias, ultimaSyncIso),
        fetchTableDeltasPaginated<Sena>('senas', CATALOG_SELECTS.senas, ultimaSyncIso),
        fetchTableDeltasPaginated<MultimediaSena>(
          'multimedia_senas',
          CATALOG_SELECTS.multimedia_senas,
          ultimaSyncIso,
        ),
        withQueryTimeout(
          supabase
            .from('tipos_actividad')
            .select(CATALOG_SELECTS.tipos_actividad)
            .order('orden', { ascending: true })
            .order('codigo', { ascending: true })
            .limit(100),
          CATALOG_SYNC_TIMEOUT_MS,
          'La sincronización del catálogo tardó demasiado.',
        ),
        fetchTableDeltasPaginated<ArticuloCultural>(
          'articulos_culturales',
          CATALOG_SELECTS.articulos_culturales,
          ultimaSyncIso,
        ),
        fetchTableDeltasPaginated<DirectorioApoyo>(
          'directorio_apoyo',
          CATALOG_SELECTS.directorio_apoyo,
          ultimaSyncIso,
        ),
        fetchTableDeltasPaginated<PreguntaFrecuente>(
          'preguntas_frecuentes',
          CATALOG_SELECTS.preguntas_frecuentes,
          ultimaSyncIso,
        ),
        fetchTableDeltasPaginated<Recurso>('recursos', CATALOG_SELECTS.recursos, ultimaSyncIso),
      ]);

      if (actRes.error) {
        throw new Error(actRes.error.message);
      }

      const tombstones = await fetchCatalogTombstones(ultimaSyncIso);
      if (tombstones === null) {
        throw new Error(
          'No se pudieron consultar las bajas del catálogo; se reintentará en la próxima sincronización.',
        );
      }

      return {
        categorias,
        senas,
        multimedia_senas,
        tipos_actividad: actRes.data ?? [],
        articulos_culturales,
        directorio_apoyo,
        preguntas_frecuentes,
        recursos,
        tombstones,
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

function applyCatalogTombstones<T extends { id: string; activo: boolean; updated_at: string }>(
  rows: readonly T[],
  tombstones: readonly CatalogTombstone[],
): T[] {
  if (tombstones.length === 0) return [...rows];
  const byId = new Map(tombstones.map((item) => [item.id, item]));
  return rows.map((row) => {
    const tombstone = byId.get(row.id);
    if (!tombstone || !row.activo) return row;
    return {
      ...row,
      activo: false,
      updated_at: tombstone.updated_at,
    };
  });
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

  const tombstones = Array.isArray(delta.tombstones) ? delta.tombstones : [];
  const categoriaTombstones = tombstones.filter((item) => item.tabla === 'categorias');
  const senaTombstones = tombstones.filter((item) => item.tabla === 'senas');
  const mediaTombstones = tombstones.filter((item) => item.tabla === 'multimedia_senas');
  const recursoTombstones = tombstones.filter((item) => item.tabla === 'recursos');
  const articleTombstones = tombstones.filter(
    (item) => item.tabla === 'articulos_culturales',
  );
  const directoryTombstones = tombstones.filter(
    (item) => item.tabla === 'directorio_apoyo',
  );
  const faqTombstones = tombstones.filter(
    (item) => item.tabla === 'preguntas_frecuentes',
  );

  // Invalidar caché local si un medio se desactivó (delta o tombstone) O si se reemplazó el archivo (updated_at mayor)
  const existingMediaById = new Map(hydrated.multimedia_senas.map((m) => [m.id, m]));
  const mediaTombstoneIds = new Set(mediaTombstones.map((t) => t.id));
  const pathsToInvalidate = new Set<string>();
  const addMediaPaths = (target: Set<string>, media: MultimediaSena | undefined) => {
    if (!media) return;
    if (typeof media.storage_path === 'string' && media.storage_path.trim().length > 0) {
      target.add(media.storage_path);
    }
    if (typeof media.poster_path === 'string' && media.poster_path.trim().length > 0) {
      target.add(media.poster_path);
    }
  };

  for (const m of delta.multimedia_senas) {
    const prev = existingMediaById.get(m.id);
    if (!m.activo) {
      addMediaPaths(pathsToInvalidate, m);
      addMediaPaths(pathsToInvalidate, prev);
    } else if (prev && m.updated_at > prev.updated_at) {
      addMediaPaths(pathsToInvalidate, prev);
      addMediaPaths(pathsToInvalidate, m);
    }
  }
  for (const id of mediaTombstoneIds) {
    addMediaPaths(pathsToInvalidate, existingMediaById.get(id));
  }
  const deactivatedMediaPaths = Array.from(pathsToInvalidate);

  if (deactivatedMediaPaths.length > 0) {
    await removeMediaFn(deactivatedMediaPaths);
  }

  const mergedCategorias = mergeById(hydrated.categorias, delta.categorias);
  const mergedSenas = mergeById(hydrated.senas, delta.senas);
  const mergedMedia = mergeById(hydrated.multimedia_senas, delta.multimedia_senas);
  const mergedArticles = mergeById(
    hydrated.articulos_culturales,
    delta.articulos_culturales,
  );
  const mergedDirectory = mergeById(
    hydrated.directorio_apoyo,
    delta.directorio_apoyo,
  );
  const mergedRecursos = mergeById(hydrated.recursos, delta.recursos);

  const nextDict: DictionaryCachePayload = {
    version: hydrated.version,
    categorias: applyCatalogTombstones(mergedCategorias, categoriaTombstones),
    senas: applyCatalogTombstones(mergedSenas, senaTombstones),
    multimedia_senas: applyCatalogTombstones(mergedMedia, mediaTombstones),
    tipos_actividad: delta.tipos_actividad,
    articulos_culturales: applyCatalogTombstones(
      mergedArticles,
      articleTombstones,
    ),
  };

  const nextDir = applyCatalogTombstones(
    mergedDirectory,
    directoryTombstones,
  );
  const nextFaq = applyCatalogTombstones(
    mergeById(hydrated.preguntas_frecuentes, delta.preguntas_frecuentes),
    faqTombstones,
  );
  const nextRec = applyCatalogTombstones(mergedRecursos, recursoTombstones);

  const nextUltimaSync = maxIsoTimestamp(ultimaSync, [
    ...delta.categorias.map((x) => x.updated_at),
    ...delta.senas.map((x) => x.updated_at),
    ...delta.multimedia_senas.map((x) => x.updated_at),
    ...delta.articulos_culturales.map((x) => x.updated_at),
    ...delta.directorio_apoyo.map((x) => x.updated_at),
    ...delta.preguntas_frecuentes.map((x) => x.updated_at),
    ...delta.recursos.map((x) => x.updated_at),
    ...tombstones.map((x) => x.updated_at),
  ]);

  await Promise.all([
    writeJsonStorage(STORAGE_KEYS.DICTIONARY_CACHE, nextDict),
    writeJsonStorage(STORAGE_KEYS.DIRECTORY_CACHE, nextDir),
    writeJsonStorage(STORAGE_KEYS.FAQ_LOCAL, nextFaq),
    writeJsonStorage(STORAGE_KEYS.RECURSOS_CACHE, nextRec),
    writeJsonStorage(STORAGE_KEYS.ULTIMA_SYNC, nextUltimaSync),
  ]);

  if (delta.recursos.length > 0 || recursoTombstones.length > 0) {
    try {
      await resourceDownloads.reconcileDownloadedResources(nextRec);
    } catch {
      // Un fallo local al limpiar descargas antiguas no debe abortar la sincronización.
    }
  }

  return {
    updated:
      appliedCount > 0 ||
      delta.tipos_actividad.length > 0 ||
      tombstones.length > 0,
    appliedCount,
    removedMediaCount: deactivatedMediaPaths.length,
    ultimaSync: nextUltimaSync,
  };
}
