import AsyncStorage from '@react-native-async-storage/async-storage';
import { dictionaryRepository } from '@/data/repositories/dictionaryRepository';
import {
  buildCategoryMap,
  categorySupportsCamera,
  countSignsByCategory,
  DICTIONARY_FILTER_OPTIONS,
  filterCategories,
  filterSigns,
  normalizeSearchText,
  shouldShowRedundantSubtitle,
} from '@/features/dictionary';
import { useDictionaryStore } from '@/store/useDictionaryStore';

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

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: jest.fn(() => jest.fn()),
    fetch: jest.fn(async () => ({ isConnected: false, isInternetReachable: false })),
  },
}));

describe('Paso 5.1 — Lógica pura de búsqueda, filtros y catálogo del Diccionario LSN', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  test('normalizeSearchText elimina tildes, diacríticos, mayúsculas y espacios extra', () => {
    expect(normalizeSearchText('  CORTESÍA   Y   SalUdOs  ')).toBe(
      'cortesia y saludos',
    );
    expect(normalizeSearchText('NúMeRoS')).toBe('numeros');
    expect(normalizeSearchText('Árbol ñandú')).toBe('arbol nandu');
  });

  test('el catálogo semilla carga 100 % offline con las 10 categorías canónicas (5 con cámara / 5 sin cámara)', async () => {
    const catalog = await dictionaryRepository.loadLocalCatalog();
    expect(catalog.categorias).toHaveLength(10);
    expect(catalog.senas.length).toBeGreaterThanOrEqual(13);

    const cameraSupported = catalog.categorias.filter((cat) =>
      categorySupportsCamera(cat.id, catalog.senas),
    );
    const dictionaryOnly = catalog.categorias.filter(
      (cat) => !categorySupportsCamera(cat.id, catalog.senas),
    );

    expect(cameraSupported.map((c) => c.nombre)).toEqual([
      'Alfabeto',
      'Números',
      'Saludos y normas de cortesía',
      'Estados y emociones',
      'Colores',
    ]);
    expect(dictionaryOnly.map((c) => c.nombre)).toEqual([
      'Configuración de mano',
      'Familia',
      'Lugares y orientación',
      'Transporte',
      'Aula y clases',
    ]);
  });

  test('filterSigns filtra de forma insensible a tildes por glosa, nombre común, definición y categoría', async () => {
    const catalog = await dictionaryRepository.loadLocalCatalog();

    // Sin tildes contra "AUTOBÚS" / "Bus / Autobús"
    const byAccentlessName = filterSigns({
      senas: catalog.senas,
      categorias: catalog.categorias,
      favorites: [],
      query: 'autobus',
    });
    expect(byAccentlessName.map((s) => s.glosa)).toContain('BUS');

    // Por nombre de categoría con tildes omitidas ("cortesia")
    const byCategory = filterSigns({
      senas: catalog.senas,
      categorias: catalog.categorias,
      favorites: [],
      query: 'cortesia',
    });
    expect(byCategory.map((s) => s.glosa)).toEqual(['HOLA', 'GRACIAS']);

    // Por texto en definición ("dactilologico" sin tilde)
    const byDefinition = filterSigns({
      senas: catalog.senas,
      categorias: catalog.categorias,
      favorites: [],
      query: 'dactilologico',
    });
    expect(byDefinition.map((s) => s.glosa)).toEqual([
      'LETRA A',
      'LETRA B',
      'LETRA C',
    ]);
  });

  test('filterCategories y filterSigns respetan los grupos (Todas, Favoritas, Básicas, Interacción, Entorno)', async () => {
    const catalog = await dictionaryRepository.loadLocalCatalog();
    expect(DICTIONARY_FILTER_OPTIONS.map((o) => o.value)).toEqual([
      'TODAS',
      'FAVORITAS',
      'BASICAS',
      'INTERACCION',
      'ENTORNO',
    ]);

    const favorites = ['20000000-0000-4000-8000-000000000006']; // GRACIAS (Saludos)
    const favCategories = filterCategories({
      categorias: catalog.categorias,
      senas: catalog.senas,
      favorites,
      group: 'FAVORITAS',
    });
    expect(favCategories).toHaveLength(1);
    expect(favCategories[0].nombre).toBe('Saludos y normas de cortesía');
    expect(
      countSignsByCategory(favCategories[0].id, catalog.senas, new Set(favorites)),
    ).toBe(1);

    const basicCats = filterCategories({
      categorias: catalog.categorias,
      senas: catalog.senas,
      favorites,
      group: 'BASICAS',
    });
    expect(basicCats.every((c) => c.grupo === 'BASICAS')).toBe(true);

    const emptyFavs = filterCategories({
      categorias: catalog.categorias,
      senas: catalog.senas,
      favorites: [],
      group: 'FAVORITAS',
    });
    expect(emptyFavs).toHaveLength(0);
  });

  test('shouldShowRedundantSubtitle evita duplicar glosa y nombre común idénticos (Mayer)', async () => {
    expect(shouldShowRedundantSubtitle('LETRA A', 'Letra A')).toBe(false);
    expect(shouldShowRedundantSubtitle('GRACIAS', 'Gracias')).toBe(false);
    expect(shouldShowRedundantSubtitle('BUS', 'Bus / Autobús')).toBe(true);
    expect(shouldShowRedundantSubtitle('MANO ABIERTA', 'Mano abierta (base)')).toBe(
      true,
    );

    const catalog = await dictionaryRepository.loadLocalCatalog();
    const map = buildCategoryMap(catalog.categorias);
    expect(map.get('10000000-0000-4000-8000-000000000001')?.nombre).toBe('Alfabeto');
  });

  test('useDictionaryStore gestiona favoritos locales 100 % offline sin conexión', async () => {
    await useDictionaryStore.getState().hydrateCatalog();
    expect(useDictionaryStore.getState().hydrated).toBe(true);

    const targetId = '20000000-0000-4000-8000-000000000005';
    await useDictionaryStore.getState().toggleFavorite(targetId, null, false);
    expect(useDictionaryStore.getState().favorites).toContain(targetId);

    await useDictionaryStore.getState().toggleFavorite(targetId, null, false);
    expect(useDictionaryStore.getState().favorites).not.toContain(targetId);
  });
});
