import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createLruVideoCache,
  type LruFileSystemAdapter,
  MIN_FREE_DISK_RESERVE_BYTES,
  sanitizeMediaStoragePath,
} from '@/data/local/lruVideoCache';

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

function createInMemoryFs(
  fileSizes: Record<string, number>,
  options?: { availableDiskBytes?: number | null },
): {
  adapter: LruFileSystemAdapter;
  files: Map<string, number>;
  downloadCalls: number;
} {
  const files = new Map<string, number>();
  const state = { downloadCalls: 0 };

  const adapter: LruFileSystemAdapter = {
    async ensureCacheDir() {},
    async fileExists(uri: string) {
      return files.has(uri);
    },
    async getFileSize(uri: string) {
      return files.get(uri) ?? 0;
    },
    async deleteFile(uri: string) {
      files.delete(uri);
    },
    async getAvailableDiskBytes() {
      return options?.availableDiskBytes ?? null;
    },
    async listCacheFiles() {
      return Array.from(files.keys());
    },
    async downloadToCache(_remoteUrl: string, storagePath: string) {
      state.downloadCalls += 1;
      const uri = `file:///cache/${storagePath}`;
      const sizeBytes = fileSizes[storagePath] ?? 10;
      files.set(uri, sizeBytes);
      return { uri, sizeBytes, mimeType: 'video/mp4' };
    },
  };

  return {
    adapter,
    files,
    get downloadCalls() {
      return state.downloadCalls;
    },
  };
}

describe('lruVideoCache — cuota estricta, seguridad y resiliencia', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  test('desaloja el archivo menos usado recientemente cuando supera la cuota', async () => {
    let clock = 1000;
    const { adapter, files } = createInMemoryFs({
      'a.mp4': 40,
      'b.mp4': 40,
      'c.mp4': 30,
    });
    const cache = createLruVideoCache(adapter, 80, () => {
      clock += 10;
      return clock;
    });

    await cache.cacheRemoteMedia({
      storagePath: 'a.mp4',
      remoteUrl: 'https://cdn.local/a.mp4',
      expectedSizeBytes: 40,
    });
    await cache.cacheRemoteMedia({
      storagePath: 'b.mp4',
      remoteUrl: 'https://cdn.local/b.mp4',
      expectedSizeBytes: 40,
    });

    // Tocar 'a.mp4' para que 'b.mp4' pase a ser el menos usado recientemente
    const hitA = await cache.getCachedMediaUri('a.mp4');
    expect(hitA).toBe('file:///cache/a.mp4');

    // Guardar 'c.mp4' (30 bytes): 40 + 40 + 30 > 80 -> debe desalojar 'b.mp4'
    await cache.cacheRemoteMedia({
      storagePath: 'c.mp4',
      remoteUrl: 'https://cdn.local/c.mp4',
      expectedSizeBytes: 30,
    });

    expect(files.has('file:///cache/b.mp4')).toBe(false);
    expect(files.has('file:///cache/a.mp4')).toBe(true);
    expect(files.has('file:///cache/c.mp4')).toBe(true);

    const stats = await cache.getCacheStats();
    expect(stats.usedBytes).toBe(70);
    expect(stats.fileCount).toBe(2);
  });

  test('rechaza archivos individuales mayores a la cuota máxima', async () => {
    const { adapter } = createInMemoryFs({ 'huge.mp4': 100 });
    const cache = createLruVideoCache(adapter, 80);

    await expect(
      cache.cacheRemoteMedia({
        storagePath: 'huge.mp4',
        remoteUrl: 'https://cdn.local/huge.mp4',
        expectedSizeBytes: 100,
      }),
    ).rejects.toThrow();
  });

  test('rechaza path traversal, extensiones prohibidas y URLs no HTTPS', async () => {
    expect(sanitizeMediaStoragePath('../secret.mp4')).toBeNull();
    expect(sanitizeMediaStoragePath('folder\\file.mp4')).toBeNull();
    expect(sanitizeMediaStoragePath('script.exe')).toBeNull();
    expect(sanitizeMediaStoragePath('alfabeto/a.mp4')).toBe('alfabeto/a.mp4');

    const { adapter } = createInMemoryFs({ 'a.mp4': 20 });
    const cache = createLruVideoCache(adapter, 80);

    await expect(
      cache.cacheRemoteMedia({
        storagePath: '../a.mp4',
        remoteUrl: 'https://cdn.local/a.mp4',
        expectedSizeBytes: 20,
      }),
    ).rejects.toThrow();

    await expect(
      cache.cacheRemoteMedia({
        storagePath: 'a.mp4',
        remoteUrl: 'http://insecure.local/a.mp4',
        expectedSizeBytes: 20,
      }),
    ).rejects.toThrow();
  });

  test('purga archivos de 0 bytes en lectura e invalida cuando updatedAt es más reciente', async () => {
    const { adapter, files } = createInMemoryFs({ 'a.mp4': 25 });
    const cache = createLruVideoCache(adapter, 80);

    await cache.cacheRemoteMedia({
      storagePath: 'a.mp4',
      remoteUrl: 'https://cdn.local/a.mp4',
      expectedSizeBytes: 25,
      updatedAt: '2026-12-01T00:00:00Z',
    });

    // Simular archivo corrupto de 0 bytes
    files.set('file:///cache/a.mp4', 0);
    expect(await cache.getCachedMediaUri('a.mp4')).toBeNull();
    expect(files.has('file:///cache/a.mp4')).toBe(false);

    // Guardar de nuevo y verificar invalidación por updatedAt
    await cache.cacheRemoteMedia({
      storagePath: 'a.mp4',
      remoteUrl: 'https://cdn.local/a.mp4',
      expectedSizeBytes: 25,
      updatedAt: '2026-12-01T00:00:00Z',
    });
    expect(
      await cache.getCachedMediaUri('a.mp4', '2026-12-10T00:00:00Z'),
    ).toBeNull();
    expect(files.has('file:///cache/a.mp4')).toBe(false);
  });

  test('deduplica descargas simultáneas del mismo archivo y valida espacio libre', async () => {
    const fs = createInMemoryFs({ 'a.mp4': 20 });
    const cache = createLruVideoCache(fs.adapter, 80);

    const [u1, u2] = await Promise.all([
      cache.cacheRemoteMedia({
        storagePath: 'a.mp4',
        remoteUrl: 'https://cdn.local/a.mp4',
        expectedSizeBytes: 20,
      }),
      cache.cacheRemoteMedia({
        storagePath: 'a.mp4',
        remoteUrl: 'https://cdn.local/a.mp4',
        expectedSizeBytes: 20,
      }),
    ]);

    expect(u1).toBe(u2);
    expect(fs.downloadCalls).toBe(1);

    const tightFs = createInMemoryFs(
      { 'b.mp4': 20 },
      { availableDiskBytes: MIN_FREE_DISK_RESERVE_BYTES - 1 },
    );
    const tightCache = createLruVideoCache(tightFs.adapter, 80);
    await expect(
      tightCache.cacheRemoteMedia({
        storagePath: 'b.mp4',
        remoteUrl: 'https://cdn.local/b.mp4',
        expectedSizeBytes: 20,
      }),
    ).rejects.toThrow();
  });

  test('reconcileCache elimina archivos huérfanos en disco y entradas rotas', async () => {
    const { adapter, files } = createInMemoryFs({ 'a.mp4': 25, 'b.mp4': 25 });
    const cache = createLruVideoCache(adapter, 80);

    await cache.cacheRemoteMedia({
      storagePath: 'a.mp4',
      remoteUrl: 'https://cdn.local/a.mp4',
      expectedSizeBytes: 25,
    });
    await cache.cacheRemoteMedia({
      storagePath: 'b.mp4',
      remoteUrl: 'https://cdn.local/b.mp4',
      expectedSizeBytes: 25,
    });

    // Huérfano en disco + archivo 'b.mp4' truncado a 0 bytes
    files.set('file:///cache/orphan.tmp', 50);
    files.set('file:///cache/b.mp4', 0);

    const res = await cache.reconcileCache();
    expect(res.removedEntries).toBe(1);
    expect(res.removedFiles).toBe(1);
    expect(files.has('file:///cache/orphan.tmp')).toBe(false);
    expect(files.has('file:///cache/b.mp4')).toBe(false);
    expect(files.has('file:///cache/a.mp4')).toBe(true);
  });

  test('clearMediaCache vacía los archivos manteniendo intacto el resto de almacenamiento', async () => {
    const { adapter, files } = createInMemoryFs({ 'a.mp4': 25 });
    const cache = createLruVideoCache(adapter, 80);
    await AsyncStorage.setItem('@practice_stats', '{"totalSeconds":120}');
    await AsyncStorage.setItem('@downloaded_resources_index', '{"doc-1":{}}');

    await cache.cacheRemoteMedia({
      storagePath: 'a.mp4',
      remoteUrl: 'https://cdn.local/a.mp4',
      expectedSizeBytes: 25,
    });

    await cache.clearMediaCache();
    expect(files.size).toBe(0);
    expect((await cache.getCacheStats()).usedBytes).toBe(0);
    expect(await AsyncStorage.getItem('@practice_stats')).toBe('{"totalSeconds":120}');
    expect(await AsyncStorage.getItem('@downloaded_resources_index')).toBe('{"doc-1":{}}');
  });
});
