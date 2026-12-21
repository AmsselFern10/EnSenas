import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking } from 'react-native';
import { STORAGE_KEYS } from '@/data/local/asyncStorageKeys';
import { communityRepository } from '@/data/repositories/communityRepository';
import type { DirectorioApoyo } from '@/data/supabase/types';
import {
  buildGoogleMapsDirectionsUrl,
  buildMapSpiderfyOffsets,
  buildTelUrlFromPhone,
  calculateHaversineKm,
  clampMapTransform,
  clusterNearbyMapPins,
  computeMapClusterFocus,
  type DirectorySocialChannel,
  escapePostgrestFilter,
  filterAndSortDirectoryEntries,
  formatApproxDistance,
  getDynamicDepartmentOptions,
  isValidGeoCoordinate,
  isWithinNicaraguaBounds,
  type LocationProvider,
  MAP_CLUSTER_RADIUS_PX,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  MAP_PIN_HIT_SIZE,
  MAP_PIN_MIN_SEPARATION_PX,
  MAP_SPIDERFY_RADIUS_PX,
  MAP_PROJECTION_PADDING,
  MAP_VIEWBOX_HEIGHT,
  MAP_VIEWBOX_WIDTH,
  openSafeExternalUrl,
  openSafeTelUrl,
  projectGeoToMapPoint,
  requestCurrentLocationOnce,
  sanitizeDirectoryEntries,
  sanitizeHttpsUrl,
  sanitizePhoneNumber,
  sanitizeSocialChannels,
  sanitizeTelUrl,
  separateNearbyMapPins,
} from '@/features/community';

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

jest.mock('expo-clipboard', () => ({
  __esModule: true,
  setStringAsync: jest.fn(async () => true),
}));

function makeRawRow(overrides: Partial<DirectorioApoyo> = {}): DirectorioApoyo {
  return {
    id: 'inst-1',
    nombre: 'Asociación Nacional de Sordos de Nicaragua (ANSNIC)',
    tipo: 'ASOCIACION_SORDOS',
    departamento: 'Managua',
    municipio: 'Managua',
    direccion: 'Contiguo a rotonda referencial',
    telefono: '+50522220000',
    latitud: 12.136389,
    longitud: -86.251389,
    verificado_en: '2026-12-15',
    activo: true,
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
    ...overrides,
  };
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

describe('Mapa y Directorio — 1. Sanitización y respaldo offline en @directory_cache', () => {
  test('respalda lectura offline en @directory_cache y tolera JSON corrupto o vacío', async () => {
    await AsyncStorage.setItem(STORAGE_KEYS.DIRECTORY_CACHE, '{json-corrupto');
    const fromSeed = await communityRepository.loadCachedDirectoryEntries();
    expect(Array.isArray(fromSeed)).toBe(true);
    expect(fromSeed.length).toBeGreaterThanOrEqual(2);

    const sanitizedSeed = sanitizeDirectoryEntries(fromSeed);
    expect(sanitizedSeed.length).toBeGreaterThanOrEqual(2);
    for (const item of sanitizedSeed) {
      expect(item.telefono).toBeNull();
      expect(item.hasValidCoordinates).toBe(true);
    }
  });

  test('descarta inactivos, IDs duplicados y coordenadas inválidas o (0,0)', () => {
    const messy: unknown[] = [
      null,
      'corrupto',
      makeRawRow({ id: '' }),
      makeRawRow({ id: 'inactiva', activo: false }),
      makeRawRow({ id: 'dup-1', nombre: 'Primera' }),
      makeRawRow({ id: 'dup-1', nombre: 'Duplicada ignorada' }),
      makeRawRow({
        id: 'sin-coords-cero',
        nombre: 'Punto cero en océano',
        latitud: 0,
        longitud: 0,
      }),
      makeRawRow({
        id: 'coords-texto',
        nombre: 'Coordenadas corruptas',
        latitud: '12.1' as unknown as number,
        longitud: Number.NaN,
      }),
      makeRawRow({
        id: 'fuera-rango',
        nombre: 'Fuera de rango',
        latitud: 95,
        longitud: -200,
      }),
    ];

    const clean = sanitizeDirectoryEntries(messy);
    expect(clean.map((i) => i.id)).toEqual([
      'dup-1',
      'sin-coords-cero',
      'coords-texto',
      'fuera-rango',
    ]);
    expect(clean[0]?.nombre).toBe('Primera');
    expect(clean[0]?.hasValidCoordinates).toBe(true);
    expect(clean[1]?.hasValidCoordinates).toBe(false);
    expect(clean[1]?.latitud).toBeNull();
    expect(clean[2]?.hasValidCoordinates).toBe(false);
    expect(clean[3]?.hasValidCoordinates).toBe(false);

    expect(isValidGeoCoordinate(12.136, -86.251)).toBe(true);
    expect(isValidGeoCoordinate(0, 0)).toBe(false);
    expect(isValidGeoCoordinate(Number.POSITIVE_INFINITY, -86)).toBe(false);
  });
});

describe('Mapa y Directorio — 2. Proyección geográfica, separación de pines y clamp de vista', () => {
  test('proyecta dentro del lienzo y separa de forma determinista pines coincidentes', () => {
    const pManagua = projectGeoToMapPoint(12.136389, -86.251389);
    const pJinotepe = projectGeoToMapPoint(11.84962, -86.19903);

    expect(pManagua.x).toBeGreaterThanOrEqual(28);
    expect(pManagua.x).toBeLessThanOrEqual(MAP_VIEWBOX_WIDTH - 28);
    expect(pManagua.y).toBeLessThan(pJinotepe.y);

    const instA = sanitizeDirectoryEntries([
      makeRawRow({ id: 'p1', latitud: 12.136, longitud: -86.251 }),
    ])[0]!;
    const instB = sanitizeDirectoryEntries([
      makeRawRow({ id: 'p2', latitud: 12.136, longitud: -86.251 }),
    ])[0]!;
    const instC = sanitizeDirectoryEntries([
      makeRawRow({ id: 'p3', latitud: 12.1365, longitud: -86.2512 }),
    ])[0]!;

    const separated = separateNearbyMapPins(
      [
        { institution: instA, x: pManagua.x, y: pManagua.y },
        { institution: instB, x: pManagua.x, y: pManagua.y },
        { institution: instC, x: pManagua.x + 1, y: pManagua.y + 1 },
      ],
      MAP_PIN_MIN_SEPARATION_PX,
      MAP_VIEWBOX_WIDTH,
      MAP_VIEWBOX_HEIGHT,
      28,
    );

    expect(separated).toHaveLength(3);
    for (let i = 0; i < separated.length; i += 1) {
      for (let j = i + 1; j < separated.length; j += 1) {
        const dist = Math.hypot(
          separated[i]!.x - separated[j]!.x,
          separated[i]!.y - separated[j]!.y,
        );
        expect(dist).toBeGreaterThanOrEqual(MAP_PIN_MIN_SEPARATION_PX - 0.5);
      }
    }
  });

  test('limita estrictamente zoom y pan para que el mapa nunca salga de pantalla', () => {
    const resetZoom = clampMapTransform({ zoom: 0.4, panX: 500, panY: -500 }, 320, 240);
    expect(resetZoom).toEqual({ zoom: MAP_MIN_ZOOM, panX: 0, panY: 0 });

    const maxZoom = clampMapTransform({ zoom: 10, panX: 9999, panY: -9999 }, 320, 240);
    expect(maxZoom.zoom).toBe(MAP_MAX_ZOOM);
    const maxPanX = ((MAP_MAX_ZOOM - 1) * 320) / 2;
    const maxPanY = ((MAP_MAX_ZOOM - 1) * 240) / 2;
    expect(Math.abs(maxZoom.panX)).toBeLessThanOrEqual(Math.ceil(maxPanX));
    expect(Math.abs(maxZoom.panY)).toBeLessThanOrEqual(Math.ceil(maxPanY));
  });
});

describe('Mapa y Directorio — 3. Haversine, más cercana y filtros sin tildes', () => {
  test('calcula distancia Haversine, ordena por cercanía y deja sin coordenadas al final', () => {
    const entries = sanitizeDirectoryEntries([
      makeRawRow({
        id: 'managua',
        nombre: 'Centro Managua',
        departamento: 'Managua',
        municipio: 'Managua',
        latitud: 12.136389,
        longitud: -86.251389,
      }),
      makeRawRow({
        id: 'jinotepe',
        nombre: 'Escuela Jinotepe',
        tipo: 'ESCUELA_ESPECIAL',
        departamento: 'Carazo',
        municipio: 'Jinotepe',
        latitud: 11.84962,
        longitud: -86.19903,
      }),
      makeRawRow({
        id: 'sin-coords',
        nombre: 'Centro León',
        tipo: 'INSTITUCION_APOYO',
        departamento: 'León',
        municipio: 'León',
        latitud: null,
        longitud: null,
      }),
    ]);

    const nearJinotepe = calculateHaversineKm(11.85, -86.2, 11.84962, -86.19903);
    expect(nearJinotepe).not.toBeNull();
    expect(nearJinotepe!).toBeLessThan(1);
    expect(formatApproxDistance(nearJinotepe)).toBe('< 1 km aprox.');
    expect(formatApproxDistance(12.34)).toBe('12.3 km aprox.');

    const sorted = filterAndSortDirectoryEntries({
      entries,
      typeFilter: 'ALL',
      departmentFilter: 'ALL',
      query: '',
      userLocation: { latitude: 11.85, longitude: -86.2 },
    });

    expect(sorted.nearestInstitutionId).toBe('jinotepe');
    expect(sorted.items.map((i) => i.institution.id)).toEqual([
      'jinotepe',
      'managua',
      'sin-coords',
    ]);
    expect(sorted.items[0]?.isNearest).toBe(true);
    expect(sorted.items[1]?.isNearest).toBe(false);
    expect(sorted.items[2]?.distanceKm).toBeNull();
    expect(sorted.items[2]?.distanceLabel).toBeNull();
  });

  test('filtra por texto sin tildes/mayúsculas, por tipo y departamentos dinámicos', () => {
    const entries = sanitizeDirectoryEntries([
      makeRawRow({
        id: 'm1',
        nombre: 'Asociación de Managua',
        tipo: 'ASOCIACION_SORDOS',
        departamento: 'Managua',
        municipio: 'Managua',
      }),
      makeRawRow({
        id: 'c1',
        nombre: 'Escuela Educación Especial',
        tipo: 'ESCUELA_ESPECIAL',
        departamento: 'Carazo',
        municipio: 'Jinotepe',
      }),
    ]);

    expect(getDynamicDepartmentOptions(entries)).toEqual(['ALL', 'Carazo', 'Managua']);

    const byQuery = filterAndSortDirectoryEntries({
      entries,
      typeFilter: 'ALL',
      departmentFilter: 'ALL',
      query: '  educacion  ',
      userLocation: null,
    });
    expect(byQuery.items.map((i) => i.institution.id)).toEqual(['c1']);

    const byTypeAndDept = filterAndSortDirectoryEntries({
      entries,
      typeFilter: 'ASOCIACION_SORDOS',
      departmentFilter: 'Managua',
      query: '',
      userLocation: null,
    });
    expect(byTypeAndDept.items.map((i) => i.institution.id)).toEqual(['m1']);
  });
});

describe('Mapa y Directorio — 4. Seguridad de enlaces de redes sociales y Google Maps', () => {
  test('acepta únicamente https:// en redes sociales y rechaza esquemas inseguros o malformados', () => {
    expect(sanitizeHttpsUrl('https://www.facebook.com/ansnic')).toBe(
      'https://www.facebook.com/ansnic',
    );
    expect(sanitizeHttpsUrl('http://ejemplo.com')).toBeNull();
    expect(sanitizeHttpsUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeHttpsUrl('data:text/html,hola')).toBeNull();
    expect(sanitizeHttpsUrl('tel:+50522220000')).toBeNull();
    expect(sanitizeHttpsUrl('')).toBeNull();
    expect(sanitizeHttpsUrl('https://sinpunto')).toBeNull();

    const unsafeList: DirectorySocialChannel[] = [
      { platform: 'facebook', label: 'Facebook', url: 'https://facebook.com/ansnic' },
      { platform: 'instagram', label: 'Instagram', url: 'http://instagram.com/inseguro' },
      { platform: 'web', label: 'Web', url: 'javascript:void(0)' },
    ];
    expect(sanitizeSocialChannels(unsafeList)).toEqual([
      { platform: 'facebook', label: 'Facebook', url: 'https://facebook.com/ansnic' },
    ]);
  });

  test('construye enlace seguro de Google Maps con coordenadas o respaldo de dirección sin llamadas telefónicas', async () => {
    const [withCoords, onlyAddress] = sanitizeDirectoryEntries([
      makeRawRow({
        id: 'geo',
        latitud: 12.136389,
        longitud: -86.251389,
      }),
      makeRawRow({
        id: 'addr',
        latitud: null,
        longitud: null,
        direccion: 'Barrio Central 2 cuadras al sur',
        municipio: 'Jinotepe',
        departamento: 'Carazo',
      }),
    ]);

    const urlGeo = buildGoogleMapsDirectionsUrl(withCoords!);
    expect(urlGeo).toBe(
      'https://www.google.com/maps/search/?api=1&query=12.136389%2C-86.251389',
    );
    const urlAddr = buildGoogleMapsDirectionsUrl(onlyAddress!);
    expect(urlAddr).toContain('https://www.google.com/maps/search/?api=1&query=');
    expect(urlAddr).toContain('Jinotepe');

    // M-01: el teléfono se conserva sanitizado para permitir la acción Llamar
    expect(withCoords?.telefono).toBe('+50522220000');
    expect(onlyAddress?.telefono).toBe('+50522220000');
    expect(sanitizePhoneNumber('  +505 2222-0000 ')).toBe('+505 2222-0000');
    expect(sanitizePhoneNumber('tel:+50522220000')).toBeNull();
    expect(sanitizePhoneNumber('abc+505')).toBeNull();
    expect(sanitizeTelUrl('tel:+505 2222-0000')).toBe('tel:+50522220000');
    expect(sanitizeTelUrl('javascript:alert(1)')).toBeNull();
    expect(buildTelUrlFromPhone('+505 2222-0000')).toBe('tel:+50522220000');

    const canOpenSpy = jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    const openSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue();

    const opened = await openSafeExternalUrl(urlGeo);
    expect(opened.ok).toBe(true);
    expect(openSpy).toHaveBeenCalledWith(urlGeo);

    const blocked = await openSafeExternalUrl('tel:+50522220000');
    expect(blocked.ok).toBe(false);

    openSpy.mockClear();
    const safeCall = await openSafeTelUrl('+505 2222-0000');
    expect(safeCall.ok).toBe(true);
    expect(openSpy).toHaveBeenCalledWith('tel:+50522220000');
    const badCall = await openSafeTelUrl('javascript:alert(1)');
    expect(badCall.ok).toBe(false);

    canOpenSpy.mockRestore();
    openSpy.mockRestore();
  });

  test('M-03: valida límites de Nicaragua, padding unificado 24 y excluye coordenadas fuera del mapa', () => {
    expect(MAP_PROJECTION_PADDING).toBe(24);
    expect(isWithinNicaraguaBounds(12.136389, -86.251389)).toBe(true);
    expect(isWithinNicaraguaBounds(11.84962, -86.19903)).toBe(true);
    // Error de signo en longitud: válido globalmente, fuera de Nicaragua
    expect(isValidGeoCoordinate(12.13, 86.25)).toBe(true);
    expect(isWithinNicaraguaBounds(12.13, 86.25)).toBe(false);
    expect(isWithinNicaraguaBounds(0, 0)).toBe(false);

    const projected = projectGeoToMapPoint(12.136389, -86.251389);
    expect(projected.x).toBeGreaterThanOrEqual(MAP_PROJECTION_PADDING);
    expect(projected.y).toBeGreaterThanOrEqual(MAP_PROJECTION_PADDING);

    const [inNicaragua, outside] = sanitizeDirectoryEntries([
      makeRawRow({ id: 'ni', latitud: 12.13, longitud: -86.25, telefono: null }),
      makeRawRow({ id: 'fuera', latitud: 12.13, longitud: 86.25, telefono: null }),
    ]);
    expect(inNicaragua?.hasValidCoordinates).toBe(true);
    expect(outside?.hasValidCoordinates).toBe(true);
    expect(isWithinNicaraguaBounds(outside?.latitud, outside?.longitud)).toBe(
      false,
    );
  });

  test('M-05/M-04: escapa filtros PostgREST y agrupa pines cercanos en clústeres', () => {
    expect(escapePostgrestFilter(' 50%_a,b(c) ')).toBe('50\\%\\_a\\,b\\(c\\)');

    const instA = sanitizeDirectoryEntries([
      makeRawRow({ id: 'c1', latitud: 12.136, longitud: -86.251 }),
    ])[0]!;
    const instB = sanitizeDirectoryEntries([
      makeRawRow({ id: 'c2', latitud: 12.137, longitud: -86.252 }),
    ])[0]!;
    const instC = sanitizeDirectoryEntries([
      makeRawRow({ id: 'c3', latitud: 11.85, longitud: -86.2 }),
    ])[0]!;
    const clusters = clusterNearbyMapPins(
      [
        { institution: instA, x: 100, y: 100 },
        { institution: instB, x: 104, y: 103 },
        { institution: instC, x: 220, y: 180 },
      ],
      MAP_PIN_MIN_SEPARATION_PX,
    );
    expect(clusters).toHaveLength(2);
    expect(clusters[0]?.items.map((i) => i.institution.id)).toEqual(['c1', 'c2']);
    expect(clusters[1]?.items).toHaveLength(1);
  });

  test('agrupa por distancia en píxeles de pantalla multiplicando por scale y usa pin táctil de 44 dp', () => {
    expect(MAP_PIN_HIT_SIZE).toBe(44);
    const instA = sanitizeDirectoryEntries([
      makeRawRow({ id: 's1', latitud: 12.136, longitud: -86.251 }),
    ])[0]!;
    const instB = sanitizeDirectoryEntries([
      makeRawRow({ id: 's2', latitud: 12.137, longitud: -86.252 }),
    ])[0]!;
    const pins = [
      { institution: instA, x: 100, y: 100 },
      { institution: instB, x: 130, y: 100 },
    ];

    // Distancia base 30 px < 38: se agrupan en zoom 1.
    expect(
      clusterNearbyMapPins(pins, MAP_CLUSTER_RADIUS_PX, 1),
    ).toHaveLength(1);
    // A scale 1.5 la distancia en pantalla es 45 px >= 38: se separan.
    const separated = clusterNearbyMapPins(pins, MAP_CLUSTER_RADIUS_PX, 1.5);
    expect(separated).toHaveLength(2);
    expect(separated.map((cluster) => cluster.items.length)).toEqual([1, 1]);
  });

  test('calcula zoom animado al bounding box y spiderfy radial para coordenadas iguales', () => {
    const instA = sanitizeDirectoryEntries([
      makeRawRow({ id: 'f1', latitud: 12.136, longitud: -86.251 }),
    ])[0]!;
    const instB = sanitizeDirectoryEntries([
      makeRawRow({ id: 'f2', latitud: 12.137, longitud: -86.252 }),
    ])[0]!;
    const cluster = {
      id: 'f1',
      x: 150,
      y: 150,
      items: [
        { institution: instA, x: 140, y: 150 },
        { institution: instB, x: 160, y: 150 },
      ],
    };
    const focus = computeMapClusterFocus(cluster, 320, 300, 1);
    expect(focus.canSeparateByZoom).toBe(true);
    expect(focus.target.zoom).toBeGreaterThan(1);
    expect(focus.target.zoom).toBeLessThanOrEqual(MAP_MAX_ZOOM);

    const samePlaceCluster = {
      id: 'same',
      x: 150,
      y: 150,
      items: [
        { institution: instA, x: 150, y: 150 },
        { institution: instB, x: 150, y: 150 },
      ],
    };
    expect(
      computeMapClusterFocus(samePlaceCluster, 320, 300, MAP_MAX_ZOOM)
        .canSeparateByZoom,
    ).toBe(false);

    const offsets = buildMapSpiderfyOffsets(4, MAP_SPIDERFY_RADIUS_PX);
    expect(offsets).toHaveLength(4);
    for (const offset of offsets) {
      expect(Math.hypot(offset.dx, offset.dy)).toBeCloseTo(
        MAP_SPIDERFY_RADIUS_PX,
        4,
      );
    }
    expect(new Set(offsets.map((o) => `${o.dx.toFixed(1)}:${o.dy.toFixed(1)}`)).size).toBe(4);
  });
});

describe('Mapa y Directorio — 5. Adaptador de ubicación opcional', () => {
  test('maneja concedido, denegado temporal, denegado permanente, timeout y cancelación', async () => {
    const grantedProvider: LocationProvider = {
      requestPermission: async () => ({ state: 'granted' }),
      getCurrentCoordinates: async () => ({ latitude: 12.14, longitude: -86.25 }),
    };
    const okRes = await requestCurrentLocationOnce(grantedProvider);
    expect(okRes).toEqual({
      status: 'granted',
      coords: { latitude: 12.14, longitude: -86.25 },
    });

    const tempDeniedProvider: LocationProvider = {
      requestPermission: async () => ({ state: 'denied_temp' }),
      getCurrentCoordinates: async () => null,
    };
    const tempRes = await requestCurrentLocationOnce(tempDeniedProvider);
    expect(tempRes.status).toBe('denied_temp');

    const permDeniedProvider: LocationProvider = {
      requestPermission: async () => ({ state: 'denied_permanent' }),
      getCurrentCoordinates: async () => null,
    };
    const permRes = await requestCurrentLocationOnce(permDeniedProvider);
    expect(permRes.status).toBe('denied_permanent');

    const slowProvider: LocationProvider = {
      requestPermission: async () => ({ state: 'granted' }),
      getCurrentCoordinates: () => new Promise(() => {}),
    };
    const timeoutRes = await requestCurrentLocationOnce(slowProvider, {
      timeoutMs: 25,
    });
    expect(timeoutRes.status).toBe('timeout');

    let cancelled = true;
    const cancelledRes = await requestCurrentLocationOnce(grantedProvider, {
      isCancelled: () => cancelled,
    });
    expect(cancelledRes.status).toBe('error');
  });
});
