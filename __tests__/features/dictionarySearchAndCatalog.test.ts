import AsyncStorage from '@react-native-async-storage/async-storage';
import { VIDEO_PLAYBACK_SPEEDS } from '@/core/constants';
import { STORAGE_KEYS } from '@/data/local/asyncStorageKeys';
import { ensureSeedHydrated } from '@/data/local/seedLoader';
import { dictionaryRepository } from '@/data/repositories/dictionaryRepository';
import type { MultimediaSena } from '@/data/supabase/types';
import {
  buildCategoryMap,
  buildSignMediaTabs,
  buildStokoeParameters,
  categorySupportsCamera,
  countSignsByCategory,
  DICTIONARY_FILTER_OPTIONS,
  filterCategories,
  filterSigns,
  getCategoryClassification,
  normalizeSearchText,
  resolveSignPositionLabel,
  resolveSignSiblings,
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

  test('el catálogo semilla carga 100 % offline con las 11 categorías oficiales (7 base + 4 complementarias)', async () => {
    const catalog = await dictionaryRepository.loadLocalCatalog();
    expect(catalog.categorias).toHaveLength(11);
    expect(catalog.senas.length).toBeGreaterThanOrEqual(14);

    const baseCats = catalog.categorias.filter(
      (cat) => getCategoryClassification(cat) === 'BASE',
    );
    const compCats = catalog.categorias.filter(
      (cat) => getCategoryClassification(cat) === 'COMPLEMENTARIAS',
    );

    expect(baseCats.map((c) => c.nombre)).toEqual([
      'Configuración de la mano',
      'Alfabeto',
      'Números',
      'Saludos y normas de cortesía',
      'Familia y personas',
      'Estados de ánimo',
      'Tiempo y días',
    ]);
    expect(compCats.map((c) => c.nombre)).toEqual([
      'Lugares',
      'Colores',
      'Transporte',
      'Aula',
    ]);

    const cameraSupported = catalog.categorias.filter((cat) =>
      categorySupportsCamera(cat.id, catalog.senas),
    );
    expect(cameraSupported.map((c) => c.nombre)).toEqual([
      'Alfabeto',
      'Números',
      'Saludos y normas de cortesía',
      'Familia y personas',
      'Estados de ánimo',
    ]);
    expect(cameraSupported.map((c) => c.nombre)).not.toContain('Colores');
    expect(
      catalog.senas.find((s) => s.glosa === 'AZUL')?.soporta_camara,
    ).toBe(false);
    expect(
      catalog.senas.find((s) => s.glosa === 'FAMILIA')?.soporta_camara,
    ).toBe(true);
  });

  test('filterSigns filtra en < 100 ms sin tildes por glosa, nombre común, definición y categoría', async () => {
    const catalog = await dictionaryRepository.loadLocalCatalog();

    const startedAt = Date.now();
    // Sin tildes contra "AUTOBÚS" / "Bus / Autobús"
    const byAccentlessName = filterSigns({
      senas: catalog.senas,
      categorias: catalog.categorias,
      favorites: [],
      query: 'autobus',
    });
    const elapsedMs = Date.now() - startedAt;
    expect(elapsedMs).toBeLessThan(100);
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

  test('filterCategories y filterSigns respetan Todas, Favoritas, Base, Complementarias y Con cámara', async () => {
    const catalog = await dictionaryRepository.loadLocalCatalog();
    expect(DICTIONARY_FILTER_OPTIONS.map((o) => o.value)).toEqual([
      'TODAS',
      'FAVORITAS',
      'BASE',
      'COMPLEMENTARIAS',
      'CON_CAMARA',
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

    const baseFiltered = filterCategories({
      categorias: catalog.categorias,
      senas: catalog.senas,
      favorites,
      group: 'BASE',
    });
    expect(baseFiltered).toHaveLength(7);

    const compFiltered = filterCategories({
      categorias: catalog.categorias,
      senas: catalog.senas,
      favorites,
      group: 'COMPLEMENTARIAS',
    });
    expect(compFiltered).toHaveLength(4);

    // Con cámara excluye toda seña con soporta_camara = false
    const cameraOnlySigns = filterSigns({
      senas: catalog.senas,
      categorias: catalog.categorias,
      favorites,
      group: 'CON_CAMARA',
    });
    expect(cameraOnlySigns.length).toBeGreaterThan(0);
    expect(cameraOnlySigns.every((s) => s.soporta_camara === true)).toBe(true);
    expect(cameraOnlySigns.map((s) => s.glosa)).not.toContain('HOY');
    expect(cameraOnlySigns.map((s) => s.glosa)).not.toContain('BUS');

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

  test('el filtro Favoritas devuelve directamente las señas marcadas sin encerrarlas en categorías', async () => {
    const catalog = await dictionaryRepository.loadLocalCatalog();
    const favIds = [
      '20000000-0000-4000-8000-000000000001', // LETRA A
      '20000000-0000-4000-8000-000000000006', // GRACIAS
    ];

    const directFavorites = filterSigns({
      senas: catalog.senas,
      categorias: catalog.categorias,
      favorites: favIds,
      group: 'FAVORITAS',
    });

    expect(directFavorites.map((s) => s.glosa)).toEqual(['LETRA A', 'GRACIAS']);
  });

  test('Paso 5.2 — buildSignMediaTabs ordena medios activos con respaldo offline y calcula Stokoe/posición', async () => {
    const catalog = await dictionaryRepository.loadLocalCatalog();
    const letraA = catalog.senas.find(
      (s) => s.id === '20000000-0000-4000-8000-000000000001',
    );
    expect(letraA).toBeDefined();
    if (!letraA) return;

    const alfabeto =
      catalog.categorias.find((c) => c.id === letraA.categoria_id) ?? null;

    expect(resolveSignPositionLabel(letraA, catalog.senas, alfabeto)).toBe(
      'Alfabeto · 1/3',
    );
    expect(buildStokoeParameters(letraA)).toHaveLength(4);
    expect(VIDEO_PLAYBACK_SPEEDS).toEqual({
      normal: 1.0,
      medium: 0.75,
      slow: 0.5,
    });

    // Sin medios remotos -> arreglo vacío (visor usa guía limpia sin píldoras)
    expect(buildSignMediaTabs(letraA.id, [])).toEqual([]);

    // Con medios remotos -> es_principal primero y orden ascendente (sin pestaña sintética)
    const sampleMedia: MultimediaSena[] = [
      {
        id: 'm-img',
        sena_id: letraA.id,
        tipo_recurso: 'IMAGEN',
        etiqueta: 'Esquema',
        storage_path: 'letra-a/esquema.webp',
        duracion_ms: null,
        tamano_bytes: 12000,
        es_referencial: true,
        es_principal: false,
        orden: 2,
        activo: true,
        created_at: '2026-12-15T00:00:00Z',
        updated_at: '2026-12-15T00:00:00Z',
      },
      {
        id: 'm-vid',
        sena_id: letraA.id,
        tipo_recurso: 'VIDEO',
        etiqueta: 'Video demostrativo',
        storage_path: 'letra-a/video1.mp4',
        duracion_ms: 2500,
        tamano_bytes: 250000,
        es_referencial: true,
        es_principal: true,
        orden: 1,
        activo: true,
        created_at: '2026-12-15T00:00:00Z',
        updated_at: '2026-12-15T00:00:00Z',
      },
      {
        id: 'm-off',
        sena_id: letraA.id,
        tipo_recurso: 'VIDEO',
        etiqueta: 'Inactivo',
        storage_path: 'letra-a/old.mp4',
        duracion_ms: 1500,
        tamano_bytes: 150000,
        es_referencial: true,
        es_principal: false,
        orden: 0,
        activo: false,
        created_at: '2026-12-15T00:00:00Z',
        updated_at: '2026-12-15T00:00:00Z',
      },
    ];

    const tabs = buildSignMediaTabs(letraA.id, sampleMedia);
    expect(tabs.map((t) => t.id)).toEqual(['m-vid', 'm-img']);
  });

  test('resolveSignSiblings calcula anterior/siguiente e índice dentro de la categoría', async () => {
    const catalog = await dictionaryRepository.loadLocalCatalog();
    const letraA = catalog.senas.find((s) => s.glosa === 'LETRA A');
    const letraB = catalog.senas.find((s) => s.glosa === 'LETRA B');
    const letraC = catalog.senas.find((s) => s.glosa === 'LETRA C');

    expect(letraA).toBeDefined();
    expect(letraB).toBeDefined();
    expect(letraC).toBeDefined();
    if (!letraA || !letraB || !letraC) return;

    expect(resolveSignSiblings(letraA, catalog.senas)).toEqual({
      prevSignId: null,
      nextSignId: letraB.id,
      currentIndex: 1,
      totalCount: 3,
    });
    expect(resolveSignSiblings(letraB, catalog.senas)).toEqual({
      prevSignId: letraA.id,
      nextSignId: letraC.id,
      currentIndex: 2,
      totalCount: 3,
    });
    expect(resolveSignSiblings(letraC, catalog.senas)).toEqual({
      prevSignId: letraB.id,
      nextSignId: null,
      currentIndex: 3,
      totalCount: 3,
    });
  });

  test('ensureSeedHydrated actualiza categorías (11) y multimedia_senas de LETRA A al subir versión desde 1.0.0', async () => {
    const baseCatalog = await dictionaryRepository.loadLocalCatalog();
    await AsyncStorage.setItem(
      STORAGE_KEYS.DICTIONARY_CACHE,
      JSON.stringify({
        ...baseCatalog,
        version: '1.0.0',
        multimedia_senas: [],
      }),
    );

    const upgraded = await ensureSeedHydrated();
    expect(upgraded.version).toBe('1.0.3');
    expect(upgraded.categorias).toHaveLength(11);
    expect(upgraded.senas.some((s) => s.glosa === 'HOY')).toBe(true);
    expect(
      upgraded.senas.find((s) => s.glosa === 'AZUL')?.soporta_camara,
    ).toBe(false);
    expect(
      upgraded.senas.find((s) => s.glosa === 'FAMILIA')?.soporta_camara,
    ).toBe(true);

    const tabs = buildSignMediaTabs(
      '20000000-0000-4000-8000-000000000001',
      upgraded.multimedia_senas,
    );
    expect(tabs.map((tab) => tab.label)).toEqual([
      'Video 1',
      'Avatar 1',
      'Imagen 1',
    ]);
  });

  test('resolveMediaUri no realiza llamadas de red cuando allowNetwork es false (modo avión)', async () => {
    const uri = await dictionaryRepository.resolveMediaUri(
      {
        id: 'm-offline-test',
        sena_id: '20000000-0000-4000-8000-000000000001',
        tipo_recurso: 'VIDEO',
        etiqueta: 'Video 1',
        storage_path: 'alfabeto/letra-a/no-cacheado.mp4',
        duracion_ms: 2000,
        tamano_bytes: 100000,
        es_referencial: true,
        es_principal: true,
        orden: 1,
        activo: true,
        created_at: '2026-12-16T00:00:00Z',
        updated_at: '2026-12-16T00:00:00Z',
      },
      { allowNetwork: false },
    );
    expect(uri).toBeNull();
  });
});
