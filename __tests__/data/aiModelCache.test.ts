import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createAiModelCacheManager,
  isValidTfliteMagic,
  type ModelFileSystemAdapter,
  type ModelHashAdapter,
} from '@/data/local/aiModelCache';
import {
  BUNDLED_AI_MODELS,
  createAiModelsRepository,
} from '@/data/repositories/aiModelsRepository';
import type { VersionModeloIA } from '@/data/supabase/types';

jest.mock('@react-native-async-storage/async-storage', () => {
  let store: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key: string) => store[key] ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        store[key] = value;
      }),
      removeItem: jest.fn(async (key: string) => {
        delete store[key];
      }),
      clear: jest.fn(async () => {
        store = {};
      }),
    },
  };
});

jest.mock('expo-file-system', () => ({
  Directory: class {},
  File: class {},
  Paths: { document: 'file:///mock-docs/' },
}));

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digest: jest.fn(async () => new ArrayBuffer(32)),
}));

jest.mock('@/data/supabase/client', () => ({
  __esModule: true,
  supabase: null,
  isSupabaseConfigured: false,
}));

function makeTfliteBytes(seed = 1): Uint8Array {
  const bytes = new Uint8Array(64);
  bytes[4] = 0x54; // T
  bytes[5] = 0x46; // F
  bytes[6] = 0x4c; // L
  bytes[7] = 0x33; // 3
  bytes[8] = seed;
  return bytes;
}

function createInMemoryFs(
  remotePayloads: Record<string, { bytes?: Uint8Array; text?: string }>,
) {
  const files = new Map<string, Uint8Array>();
  const dirs = new Set<string>();
  const deletedDirs: string[] = [];

  const adapter: ModelFileSystemAdapter = {
    async ensureVersionDir(kind, version) {
      const dir = `file:///models/${kind}/${version}`;
      dirs.add(dir);
      return dir;
    },
    async fileExists(uri) {
      return files.has(uri);
    },
    async getFileSize(uri) {
      return files.get(uri)?.length ?? 0;
    },
    async readBytes(uri) {
      const data = files.get(uri);
      if (!data) throw new Error(`missing ${uri}`);
      return data;
    },
    async readText(uri) {
      const data = files.get(uri);
      if (!data) throw new Error(`missing ${uri}`);
      return new TextDecoder().decode(data);
    },
    async deleteFile(uri) {
      files.delete(uri);
    },
    async deleteDirectory(uri) {
      deletedDirs.push(uri);
      dirs.delete(uri);
      for (const key of Array.from(files.keys())) {
        if (key.startsWith(`${uri}/`)) files.delete(key);
      }
    },
    async listKindVersionDirs(kind) {
      const prefix = `file:///models/${kind}/`;
      return Array.from(dirs).filter((d) => d.startsWith(prefix));
    },
    async downloadToTempAndMove({
      remoteUrl,
      dirUri,
      targetFileName,
      validateTemp,
    }) {
      const payload = remotePayloads[remoteUrl];
      if (!payload) throw new Error(`404 ${remoteUrl}`);
      const data =
        payload.bytes ?? new TextEncoder().encode(payload.text ?? '');
      const tempUri = `${dirUri}/${targetFileName}.tmp`;
      const targetUri = `${dirUri}/${targetFileName}`;
      files.set(tempUri, data);
      try {
        if (validateTemp) await validateTemp(tempUri);
        files.set(targetUri, data);
        files.delete(tempUri);
        return { targetUri, sizeBytes: data.length };
      } catch (err) {
        files.delete(tempUri);
        throw err;
      }
    },
  };

  return { adapter, files, dirs, deletedDirs };
}

function makeFakeHash(expectedMap: Map<Uint8Array, string>): ModelHashAdapter {
  return {
    async sha256Hex(bytes) {
      return expectedMap.get(bytes) ?? '0'.repeat(64);
    },
  };
}

describe('Fase 4 — Caché OTA, validación SHA-256 y fallback offline', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  test('isValidTfliteMagic detecta cabecera TFL3 y rechaza payload corrupto', () => {
    expect(isValidTfliteMagic(makeTfliteBytes(7))).toBe(true);
    expect(isValidTfliteMagic(new Uint8Array([1, 2, 3, 4, 0, 0, 0, 0]))).toBe(false);
    expect(isValidTfliteMagic(new Uint8Array(4))).toBe(false);
  });

  test('modo avión primer arranque usa fallback embebido (assets/models/)', async () => {
    const fs = createInMemoryFs({});
    const cache = createAiModelCacheManager(fs.adapter, makeFakeHash(new Map()));
    const repo = createAiModelsRepository({
      cache,
      checkWifi: async () => false,
      fetchActiveRemote: async () => {
        throw new Error('offline');
      },
    });

    const syncRes = await repo.syncActiveModels({ wifiOnly: false });
    expect(syncRes.status).toBe('offline');

    const alpha = await repo.resolveModelForInference('static_alphabet');
    expect(alpha.source).toBe('bundled');
    expect(alpha.versionCodigo).toBe('1.0.0');
    expect(alpha.labels.length).toBe(22);

    const nums = await repo.resolveModelForInference('static_numbers');
    expect(nums.source).toBe('bundled');
    expect(nums.labels.length).toBe(6);

    const dyn = await repo.resolveModelForInference('dynamic');
    expect(dyn.source).toBe('bundled');
    expect(dyn.labels.length).toBe(35);
  });

  test('descarga OTA válida verifica SHA-256, promueve atómico y purga versión antigua', async () => {
    const bytesV1 = makeTfliteBytes(1);
    const bytesV2 = makeTfliteBytes(2);
    const shaV1 = '1'.repeat(64);
    const shaV2 = '2'.repeat(64);
    const hashMap = new Map<Uint8Array, string>([
      [bytesV1, shaV1],
      [bytesV2, shaV2],
    ]);

    const fs = createInMemoryFs({
      'https://ensenas-modelos.afprojects.dev/v1.tflite': { bytes: bytesV1 },
      'https://ensenas-modelos.afprojects.dev/v1.txt': { text: '0\n1\n2\n3\n4\n5\n' },
      'https://ensenas-modelos.afprojects.dev/v2.tflite': { bytes: bytesV2 },
      'https://ensenas-modelos.afprojects.dev/v2.txt': { text: '0\n1\n2\n3\n4\n5\n' },
    });
    const cache = createAiModelCacheManager(fs.adapter, makeFakeHash(hashMap));

    const v1 = await cache.installOrUpdateModel({
      kind: 'static_numbers',
      versionId: 'id-v1',
      versionCodigo: '1.0.1',
      expectedSha256: shaV1,
      expectedNumClasses: 6,
      modelUrl: 'https://ensenas-modelos.afprojects.dev/v1.tflite',
      labelsUrl: 'https://ensenas-modelos.afprojects.dev/v1.txt',
    });
    expect(v1.versionCodigo).toBe('1.0.1');

    const v2 = await cache.installOrUpdateModel({
      kind: 'static_numbers',
      versionId: 'id-v2',
      versionCodigo: '1.0.2',
      expectedSha256: shaV2,
      expectedNumClasses: 6,
      modelUrl: 'https://ensenas-modelos.afprojects.dev/v2.tflite',
      labelsUrl: 'https://ensenas-modelos.afprojects.dev/v2.txt',
    });
    expect(v2.versionCodigo).toBe('1.0.2');
    expect(fs.deletedDirs).toContain('file:///models/static_numbers/1.0.1');
    expect(await cache.getCachedModel('static_numbers')).toMatchObject({
      versionCodigo: '1.0.2',
      sha256: shaV2,
    });
  });

  test('archivo corrupto (SHA-256 inválido o no TFL3) se descarta y conserva intacta la versión previa', async () => {
    const goodBytes = makeTfliteBytes(10);
    const badShaBytes = makeTfliteBytes(99);
    const nonTfliteBytes = new Uint8Array([9, 9, 9, 9, 9, 9, 9, 9, 9]);
    const goodSha = 'a'.repeat(64);
    const expectedBadSha = 'b'.repeat(64);

    const hashMap = new Map<Uint8Array, string>([
      [goodBytes, goodSha],
      [badShaBytes, 'c'.repeat(64)],
      [nonTfliteBytes, expectedBadSha],
    ]);

    const fs = createInMemoryFs({
      'https://ensenas-modelos.afprojects.dev/good.tflite': { bytes: goodBytes },
      'https://ensenas-modelos.afprojects.dev/bad-sha.tflite': { bytes: badShaBytes },
      'https://ensenas-modelos.afprojects.dev/bad-magic.tflite': { bytes: nonTfliteBytes },
      'https://ensenas-modelos.afprojects.dev/labels.txt': { text: '0\n1\n2\n3\n4\n5\n' },
    });
    const cache = createAiModelCacheManager(fs.adapter, makeFakeHash(hashMap));

    await cache.installOrUpdateModel({
      kind: 'static_numbers',
      versionId: 'id-good',
      versionCodigo: '1.0.1',
      expectedSha256: goodSha,
      expectedNumClasses: 6,
      modelUrl: 'https://ensenas-modelos.afprojects.dev/good.tflite',
      labelsUrl: 'https://ensenas-modelos.afprojects.dev/labels.txt',
    });

    await expect(
      cache.installOrUpdateModel({
        kind: 'static_numbers',
        versionId: 'id-bad',
        versionCodigo: '1.0.9',
        expectedSha256: expectedBadSha,
        expectedNumClasses: 6,
        modelUrl: 'https://ensenas-modelos.afprojects.dev/bad-sha.tflite',
        labelsUrl: 'https://ensenas-modelos.afprojects.dev/labels.txt',
      }),
    ).rejects.toThrow(/SHA-256/i);

    await expect(
      cache.installOrUpdateModel({
        kind: 'static_numbers',
        versionId: 'id-magic',
        versionCodigo: '1.0.10',
        expectedSha256: expectedBadSha,
        expectedNumClasses: 6,
        modelUrl: 'https://ensenas-modelos.afprojects.dev/bad-magic.tflite',
        labelsUrl: 'https://ensenas-modelos.afprojects.dev/labels.txt',
      }),
    ).rejects.toThrow(/TensorFlow Lite/i);

    // La versión previa buena sigue intacta y sin archivos .tmp huérfanos
    const active = await cache.getCachedModel('static_numbers');
    expect(active?.versionCodigo).toBe('1.0.1');
    expect(active?.sha256).toBe(goodSha);
    for (const uri of fs.files.keys()) {
      expect(uri.endsWith('.tmp')).toBe(false);
    }
  });

  test('respeta wifi_only_downloads y omite re-descarga cuando SHA-256 coincide con bundled', async () => {
    const fs = createInMemoryFs({});
    const cache = createAiModelCacheManager(fs.adapter, makeFakeHash(new Map()));
    const fetchRemote = jest.fn<Promise<VersionModeloIA[]>, []>(async () => [
      {
        id: 'rem-1',
        version_codigo: '1.0.0',
        tipo_modelo: 'ESTATICO_NUMEROS',
        modelo_path: 'estatico_numeros/1.0.0/m.tflite',
        modelo_sha256: BUNDLED_AI_MODELS.static_numbers!.sha256,
        labels_path: 'estatico_numeros/1.0.0/l.txt',
        num_clases: 6,
        tamano_bytes: 33348,
        es_vigente: true,
        created_at: '2026-12-27T00:00:00Z',
        updated_at: '2026-12-27T00:00:00Z',
      },
    ]);

    const repo = createAiModelsRepository({
      cache,
      checkWifi: async () => false,
      fetchActiveRemote: fetchRemote,
      buildUrl: (p) => `https://ensenas-modelos.afprojects.dev/${p}`,
    });

    const cellular = await repo.syncActiveModels({ wifiOnly: true });
    expect(cellular.status).toBe('skipped_cellular');
    expect(fetchRemote).not.toHaveBeenCalled();

    const forced = await repo.syncActiveModels({ wifiOnly: true, force: true });
    expect(forced.status).toBe('up_to_date');
    expect(fetchRemote).toHaveBeenCalledTimes(1);
  });
});
