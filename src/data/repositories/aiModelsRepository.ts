import type { ModelKind } from '@/ai/tfliteRunner';
import {
  aiModelCache,
  type CachedAiModelEntry,
} from '@/data/local/aiModelCache';
import { checkIsWifiConnection } from '@/data/local/networkAdapter';
import { buildR2PublicUrl } from '@/data/local/r2PublicUrl';
import { isSupabaseConfigured, supabase } from '@/data/supabase/client';
import { withQueryTimeout } from '@/data/supabase/queryTimeout';
import type { TipoModeloIA, VersionModeloIA } from '@/data/supabase/types';

export interface BundledModelSpec {
  kind: ModelKind;
  tipoModelo: TipoModeloIA;
  displayName: string;
  versionCodigo: string;
  sha256: string;
  sizeBytes: number;
  labels: readonly string[];
  assetPath: string;
}

/**
 * Fallback embebido de fábrica en `assets/models/`. Garantiza operación
 * 100 % offline desde el primer arranque sin red.
 */
export const BUNDLED_AI_MODELS: Readonly<
  Partial<Record<ModelKind, BundledModelSpec>>
> = {
  static_alphabet: {
    kind: 'static_alphabet',
    tipoModelo: 'ESTATICO_ALFABETO',
    displayName: 'Alfabeto (estático)',
    versionCodigo: '1.0.0',
    sha256: 'bd32eb386c6091e2ded9e30298cc2edddb644097b9871719fc357dbd54ac0c42',
    sizeBytes: 79576,
    labels: [
      'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'K', 'L',
      'M', 'N', 'O', 'P', 'Q', 'R', 'T', 'U', 'V', 'W', 'Y',
    ],
    assetPath: 'assets/models/modelo_estatico_alfabeto_fp16.tflite',
  },
  static_numbers: {
    kind: 'static_numbers',
    tipoModelo: 'ESTATICO_NUMEROS',
    displayName: 'Números (estático)',
    versionCodigo: '1.0.0',
    sha256: 'da020110b3be0a8a85c8471849f512683bbac7055282407ac00053324c8b5b7a',
    sizeBytes: 33348,
    labels: ['0', '1', '2', '3', '4', '5'],
    assetPath: 'assets/models/modelo_estatico_numeros_fp16.tflite',
  },
  dynamic: {
    kind: 'dynamic',
    tipoModelo: 'DINAMICO',
    displayName: 'Alfabeto y números (dinámico)',
    versionCodigo: '1.0.0',
    sha256: '2642e12aede5c66354a771911f86348522240868c0d7c77b1f310c591708932e',
    sizeBytes: 446132,
    labels: [
      '6', '7', '8', '9', '10', '11', '12', '13', '14', '15',
      '16', '17', '18', '19', '20', '30', '40', '50', '60', '70',
      '80', '90', '100', '1000', '1000000',
      'CH', 'ENE', 'J', 'LL', 'RR', 'S', 'X', 'Z',
      '_ESTATICA', '_TRANSICION',
    ],
    assetPath: 'assets/models/modelo_dinamico_fp16.tflite',
  },
};

export const TIPO_MODELO_TO_KIND: Readonly<
  Partial<Record<TipoModeloIA, ModelKind>>
> = {
  ESTATICO_ALFABETO: 'static_alphabet',
  ESTATICO_NUMEROS: 'static_numbers',
  DINAMICO: 'dynamic',
  CORTESIA_CUERPO: 'courtesy_body',
};

export interface ResolvedAiModel {
  kind: ModelKind;
  versionId: string | null;
  versionCodigo: string | null;
  modelSource: string | null;
  labels: string[];
  sha256: string | null;
  sizeBytes: number;
  source: 'ota_cache' | 'bundled' | 'unavailable';
}

export interface AiModelOverviewItem {
  kind: ModelKind;
  displayName: string;
  versionCodigo: string;
  sizeBytes: number;
  source: 'ota_cache' | 'bundled';
}

export interface AiModelSyncResult {
  status:
    | 'updated'
    | 'up_to_date'
    | 'skipped_cellular'
    | 'offline'
    | 'error';
  updatedKinds: ModelKind[];
  failedKinds: ModelKind[];
}

export interface AiModelsRepositoryDeps {
  cache?: typeof aiModelCache;
  checkWifi?: () => Promise<boolean | null>;
  fetchActiveRemote?: () => Promise<VersionModeloIA[]>;
  buildUrl?: (path: string, updatedAt?: string) => string | null;
}

async function defaultFetchActiveRemote(): Promise<VersionModeloIA[]> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase no configurado.');
  }
  const res = await withQueryTimeout(
    supabase
      .from('versiones_modelo_ia')
      .select(
        'id, version_codigo, tipo_modelo, modelo_path, modelo_sha256, labels_path, num_clases, tamano_bytes, es_vigente, created_at, updated_at',
      )
      .eq('es_vigente', true),
    10_000,
    'versiones_modelo_ia',
  );
  if (res.error) throw res.error;
  return (res.data ?? []) as VersionModeloIA[];
}

export function createAiModelsRepository(deps: AiModelsRepositoryDeps = {}) {
  const cache = deps.cache ?? aiModelCache;
  const checkWifi = deps.checkWifi ?? checkIsWifiConnection;
  const fetchActiveRemote = deps.fetchActiveRemote ?? defaultFetchActiveRemote;
  const buildUrl =
    deps.buildUrl ??
    ((path: string, updatedAt?: string) =>
      buildR2PublicUrl('modelos-ia', path, updatedAt));

  async function resolveModelForInference(
    kind: ModelKind,
  ): Promise<ResolvedAiModel> {
    const cached: CachedAiModelEntry | null = await cache.getCachedModel(kind);
    if (cached) {
      return {
        kind,
        versionId: cached.versionId,
        versionCodigo: cached.versionCodigo,
        modelSource: cached.modelUri,
        labels: [...cached.labels],
        sha256: cached.sha256,
        sizeBytes: cached.sizeBytes,
        source: 'ota_cache',
      };
    }

    const bundled = BUNDLED_AI_MODELS[kind];
    if (bundled) {
      return {
        kind,
        versionId: null,
        versionCodigo: bundled.versionCodigo,
        modelSource: bundled.assetPath,
        labels: [...bundled.labels],
        sha256: bundled.sha256,
        sizeBytes: bundled.sizeBytes,
        source: 'bundled',
      };
    }

    return {
      kind,
      versionId: null,
      versionCodigo: null,
      modelSource: null,
      labels: [],
      sha256: null,
      sizeBytes: 0,
      source: 'unavailable',
    };
  }

  async function getModelsOverview(): Promise<{
    items: AiModelOverviewItem[];
    otaBytes: number;
    bundledBytes: number;
  }> {
    const kinds: ModelKind[] = ['static_alphabet', 'static_numbers', 'dynamic'];
    const items: AiModelOverviewItem[] = [];
    let otaBytes = 0;
    let bundledBytes = 0;

    for (const kind of kinds) {
      const bundled = BUNDLED_AI_MODELS[kind];
      if (!bundled) continue;
      const resolved = await resolveModelForInference(kind);
      const source = resolved.source === 'ota_cache' ? 'ota_cache' : 'bundled';
      if (source === 'ota_cache') otaBytes += resolved.sizeBytes;
      else bundledBytes += resolved.sizeBytes;
      items.push({
        kind,
        displayName: bundled.displayName,
        versionCodigo: resolved.versionCodigo ?? bundled.versionCodigo,
        sizeBytes: resolved.sizeBytes,
        source,
      });
    }

    return { items, otaBytes, bundledBytes };
  }

  async function syncActiveModels(options?: {
    wifiOnly?: boolean;
    force?: boolean;
    signal?: AbortSignal;
  }): Promise<AiModelSyncResult> {
    const wifiOnly = options?.wifiOnly ?? true;
    const force = options?.force ?? false;

    if (wifiOnly && !force) {
      const isWifi = await checkWifi();
      if (isWifi === false) {
        return {
          status: 'skipped_cellular',
          updatedKinds: [],
          failedKinds: [],
        };
      }
    }

    let remoteModels: VersionModeloIA[];
    try {
      remoteModels = await fetchActiveRemote();
    } catch {
      return {
        status: 'offline',
        updatedKinds: [],
        failedKinds: [],
      };
    }

    const updatedKinds: ModelKind[] = [];
    const failedKinds: ModelKind[] = [];

    for (const remote of remoteModels) {
      const kind = TIPO_MODELO_TO_KIND[remote.tipo_modelo];
      if (!kind) continue;

      const remoteSha = remote.modelo_sha256.trim().toLowerCase();
      const cached = await cache.getCachedModel(kind);
      const bundled = BUNDLED_AI_MODELS[kind];

      if (cached && cached.sha256 === remoteSha) continue;
      if (!cached && bundled && bundled.sha256 === remoteSha) continue;

      const modelUrl = buildUrl(remote.modelo_path, remote.updated_at);
      const labelsUrl = buildUrl(remote.labels_path, remote.updated_at);
      if (!modelUrl || !labelsUrl) {
        failedKinds.push(kind);
        continue;
      }

      try {
        await cache.installOrUpdateModel(
          {
            kind,
            versionId: remote.id,
            versionCodigo: remote.version_codigo,
            expectedSha256: remoteSha,
            expectedNumClasses: remote.num_clases,
            modelUrl,
            labelsUrl,
            updatedAt: remote.updated_at,
          },
          { signal: options?.signal },
        );
        updatedKinds.push(kind);
      } catch {
        failedKinds.push(kind);
      }
    }

    if (updatedKinds.length > 0) {
      return { status: 'updated', updatedKinds, failedKinds };
    }
    if (failedKinds.length > 0) {
      return { status: 'error', updatedKinds, failedKinds };
    }
    return { status: 'up_to_date', updatedKinds, failedKinds };
  }

  return {
    resolveModelForInference,
    getModelsOverview,
    syncActiveModels,
  };
}

export const aiModelsRepository = createAiModelsRepository();
