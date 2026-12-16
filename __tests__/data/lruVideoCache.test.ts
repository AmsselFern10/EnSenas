import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createLruVideoCache,
  type LruFileSystemAdapter,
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

function createInMemoryFs(fileSizes: Record<string, number>): {
  adapter: LruFileSystemAdapter;
  files: Map<string, number>;
} {
  const files = new Map<string, number>();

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
    async downloadToCache(_remoteUrl: string, storagePath: string) {
      const uri = `file:///cache/${storagePath}`;
      const sizeBytes = fileSizes[storagePath] ?? 10;
      files.set(uri, sizeBytes);
      return { uri, sizeBytes };
    },
  };

  return { adapter, files };
}

describe('lruVideoCache — cuota estricta y reemplazo LRU', () => {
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

  test('clearMediaCache vacía los archivos manteniendo intacto el resto de almacenamiento', async () => {
    const { adapter, files } = createInMemoryFs({ 'a.mp4': 25 });
    const cache = createLruVideoCache(adapter, 80);
    await AsyncStorage.setItem('@practice_stats', '{"totalSeconds":120}');

    await cache.cacheRemoteMedia({
      storagePath: 'a.mp4',
      remoteUrl: 'https://cdn.local/a.mp4',
      expectedSizeBytes: 25,
    });

    await cache.clearMediaCache();
    expect(files.size).toBe(0);
    expect((await cache.getCacheStats()).usedBytes).toBe(0);
    expect(await AsyncStorage.getItem('@practice_stats')).toBe('{"totalSeconds":120}');
  });
});
