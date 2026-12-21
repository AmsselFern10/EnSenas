import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/data/local/asyncStorageKeys';
import { clearPrivateUserLocalData } from '@/data/local/privateUserData';

const mockDeleteIn = jest.fn();
const mockDeleteEq = jest.fn();
const mockUpsert = jest.fn();
const mockSelectLimit = jest.fn();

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
      getAllKeys: jest.fn(async () => Object.keys(store)),
      clear: jest.fn(async () => {
        store = {};
      }),
    },
  };
});

jest.mock('@/data/supabase/client', () => ({
  supabase: {
    from: jest.fn(() => ({
      delete: () => ({
        eq: (col: string, val: string) => {
          mockDeleteEq(col, val);
          return {
            eq: (col2: string, val2: string) => {
              mockDeleteEq(col2, val2);
              return Promise.resolve({ error: { message: 'offline' } });
            },
            in: (col2: string, vals: string[]) => {
              mockDeleteIn(col2, vals);
              return Promise.resolve({ error: null });
            },
          };
        },
      }),
      upsert: (rows: unknown) => {
        mockUpsert(rows);
        return Promise.resolve({ error: null });
      },
      select: () => ({
        eq: () => ({
          limit: () => mockSelectLimit(),
        }),
      }),
    })),
    storage: {
      from: () => ({
        getPublicUrl: (path: string) => ({
          data: { publicUrl: `https://cdn.example.com/${path}` },
        }),
      }),
    },
  },
}));

import { dictionaryRepository } from '@/data/repositories/dictionaryRepository';

describe('dictionaryRepository — cola offline de favoritos', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    mockSelectLimit.mockResolvedValue({ data: [], error: null });
  });

  test('baja de favorito sin conexión no resucita al sincronizar con la nube', async () => {
    await AsyncStorage.setItem(
      STORAGE_KEYS.FAVORITES_CACHE,
      JSON.stringify(['sena-1', 'sena-2']),
    );

    // Usuario quita sena-1 mientras la red falla (mock delete .eq .eq devuelve error)
    const afterRemove = await dictionaryRepository.toggleFavorite(
      'sena-1',
      'user-1',
      true,
    );
    expect(afterRemove).toEqual(['sena-2']);

    const pendingBefore = await dictionaryRepository.getPendingFavoriteOps();
    expect(pendingBefore).toHaveLength(1);
    expect(pendingBefore[0]).toMatchObject({ senaId: 'sena-1', op: 'REMOVE' });

    // Al reconectar, la nube aún devuelve sena-1 en el SELECT hipotético
    mockSelectLimit.mockResolvedValue({
      data: [{ sena_id: 'sena-1' }, { sena_id: 'sena-2' }],
      error: null,
    });

    // drainPendingFavorites ejecuta DELETE .in(['sena-1']) con éxito
    const synced = await dictionaryRepository.syncFavoritesFromCloud('user-1');
    expect(mockDeleteIn).toHaveBeenCalledWith('sena_id', ['sena-1']);
    expect(synced).toEqual(['sena-2']);

    // Verificar que sena-1 no resucitó localmente si ya fue removido en local
    // y si el DELETE falla, sena-1 también se excluye del merge
    await AsyncStorage.setItem(
      STORAGE_KEYS.FAVORITES_PENDING_OPS,
      JSON.stringify([
        { senaId: 'sena-1', op: 'REMOVE', updatedAt: '2026-12-19T00:00:00Z' },
      ]),
    );
    mockDeleteIn.mockClear();
    const stillRemoved = await dictionaryRepository.drainPendingFavorites('user-1');
    expect(stillRemoved).toHaveLength(0);
  });

  test('sanea entradas corruptas en @favorites_cache', async () => {
    await AsyncStorage.setItem(
      STORAGE_KEYS.FAVORITES_CACHE,
      JSON.stringify(['sena-1', '', null, 123, 'sena-1', '  sena-2  ']),
    );
    expect(await dictionaryRepository.getFavorites()).toEqual(['sena-1', 'sena-2']);
  });

  test('clearPrivateUserLocalData elimina @favorites_pending_ops al cerrar sesión', async () => {
    await AsyncStorage.setItem(STORAGE_KEYS.FAVORITES_CACHE, JSON.stringify(['sena-1']));
    await AsyncStorage.setItem(
      STORAGE_KEYS.FAVORITES_PENDING_OPS,
      JSON.stringify([{ senaId: 'sena-1', op: 'ADD', updatedAt: '2026-12-19T00:00:00Z' }]),
    );
    await AsyncStorage.setItem(STORAGE_KEYS.DOWNLOADED_RESOURCES_INDEX, '{"doc-1":{}}');

    await clearPrivateUserLocalData();

    expect(await AsyncStorage.getItem(STORAGE_KEYS.FAVORITES_CACHE)).toBeNull();
    expect(await AsyncStorage.getItem(STORAGE_KEYS.FAVORITES_PENDING_OPS)).toBeNull();
    // Descargas manuales públicas no deben borrarse por cerrar sesión
    expect(await AsyncStorage.getItem(STORAGE_KEYS.DOWNLOADED_RESOURCES_INDEX)).toBe(
      '{"doc-1":{}}',
    );
  });
});
