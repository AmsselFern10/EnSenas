import AsyncStorage from '@react-native-async-storage/async-storage';
import { readJsonStorage, STORAGE_KEYS } from '@/data/local/asyncStorageKeys';
import type { DictionaryCachePayload } from '@/data/local/seedLoader';
import { syncCatalogWithTombstones } from '@/data/sync/catalogSync';
import type { Sena } from '@/data/supabase/types';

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

describe('catalogSync — sincronización incremental y tombstones', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  test('aplica bajas lógicas (activo = false) y elimina del disco la multimedia desactivada', async () => {
    const removedPaths: string[] = [];

    const deactivatedSena: Sena = {
      id: '20000000-0000-4000-8000-000000000001',
      categoria_id: '10000000-0000-4000-8000-000000000001',
      glosa: 'LETRA A',
      nombre_comun: 'Letra A',
      tipo: 'ESTATICA',
      definicion: null,
      contexto_uso: null,
      advertencia: null,
      configuracion_mano: 'Puño',
      punto_articulacion: 'Espacio neutro',
      orientacion_palma: 'Frente',
      movimiento_trazo: 'Fijo',
      orden_en_categoria: 1,
      soporta_camara: true,
      validada_en: null,
      activo: false,
      created_at: '2026-12-15T00:00:00Z',
      updated_at: '2026-12-16T00:00:00Z',
    };

    const result = await syncCatalogWithTombstones(
      {
        async fetchUpdatedSince() {
          return {
            categorias: [],
            senas: [deactivatedSena],
            multimedia_senas: [
              {
                id: '90000000-0000-4000-8000-000000000001',
                sena_id: deactivatedSena.id,
                tipo_recurso: 'VIDEO',
                etiqueta: 'Video 1',
                storage_path: 'alfabeto/letra-a.mp4',
                duracion_ms: 1500,
                tamano_bytes: 120000,
                es_referencial: true,
                es_principal: true,
                orden: 1,
                activo: false,
                created_at: '2026-12-15T00:00:00Z',
                updated_at: '2026-12-16T00:05:00Z',
              },
            ],
            tipos_actividad: [],
            articulos_culturales: [],
            directorio_apoyo: [],
            preguntas_frecuentes: [],
            recursos: [],
          };
        },
      },
      async (paths) => {
        removedPaths.push(...paths);
      },
    );

    expect(result.updated).toBe(true);
    expect(result.removedMediaCount).toBe(1);
    expect(result.ultimaSync).toBe('2026-12-16T00:05:00Z');
    expect(removedPaths).toEqual(['alfabeto/letra-a.mp4']);

    const dict = await readJsonStorage<DictionaryCachePayload | null>(
      STORAGE_KEYS.DICTIONARY_CACHE,
      null,
    );
    const updatedSena = dict?.senas.find((s) => s.id === deactivatedSena.id);
    expect(updatedSena?.activo).toBe(false);
  });

  test('aplica tombstones ligeros de articulos_culturales y directorio sin exponer contenido', async () => {
    const result = await syncCatalogWithTombstones({
      async fetchUpdatedSince() {
        return {
          categorias: [],
          senas: [],
          multimedia_senas: [],
          tipos_actividad: [],
          articulos_culturales: [],
          directorio_apoyo: [],
          preguntas_frecuentes: [],
          recursos: [],
          tombstones: [
            {
              tabla: 'articulos_culturales',
              id: '30000000-0000-4000-8000-000000000001',
              updated_at: '2026-12-17T00:00:00Z',
            },
            {
              tabla: 'directorio_apoyo',
              id: '40000000-0000-4000-8000-000000000001',
              updated_at: '2026-12-17T00:00:00Z',
            },
          ],
        };
      },
    });
    expect(result.updated).toBe(true);
    expect(result.ultimaSync).toBe('2026-12-17T00:00:00Z');
    const dict = await readJsonStorage<DictionaryCachePayload | null>(
      STORAGE_KEYS.DICTIONARY_CACHE,
      null,
    );
    expect(
      dict?.articulos_culturales.find(
        (a) => a.id === '30000000-0000-4000-8000-000000000001',
      )?.activo,
    ).toBe(false);
    const dir = await readJsonStorage<Array<{ id: string; activo: boolean }>>(
      STORAGE_KEYS.DIRECTORY_CACHE,
      [],
    );
    expect(dir.find((d) => d.id === '40000000-0000-4000-8000-000000000001')?.activo).toBe(
      false,
    );
  });
});
