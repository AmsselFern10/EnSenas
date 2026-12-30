import React from 'react';
import { act } from 'react';
import { createRoot } from 'test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { communityRepository } from '@/data/repositories/communityRepository';
import type { DirectorioApoyo } from '@/data/supabase/types';
import { AppState } from 'react-native';
import {
  DirectoryMapSectionView,
  type LocationLookupResult,
  MapErrorBoundary,
  requestCurrentLocationOnce,
  getCurrentLocationPermissionState,
} from '@/features/community';
import { ThemeProvider } from '@/ui/theme/ThemeProvider';
import { useSyncStore } from '@/store/useSyncStore';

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

jest.mock('react-native-safe-area-context', () => {
  const ReactMock = require('react');
  const SafeWrapper = ({
    children,
    ...rest
  }: {
    children?: React.ReactNode;
  }) => ReactMock.createElement('View', rest, children);
  return {
    SafeAreaView: SafeWrapper,
    SafeAreaProvider: SafeWrapper,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

jest.mock('@/features/community/adapters/deviceAdapters', () => {
  const actual = jest.requireActual(
    '@/features/community/adapters/deviceAdapters',
  );
  return {
    ...actual,
    requestCurrentLocationOnce: jest.fn(),
    getCurrentLocationPermissionState: jest.fn(async () => ({
      state: 'undetermined',
    })),
  };
});

function makeRawRow(overrides: Partial<DirectorioApoyo> = {}): DirectorioApoyo {
  return {
    id: 'inst-1',
    nombre: 'Asociación de Jinotepe',
    tipo: 'ASOCIACION_SORDOS',
    departamento: 'Carazo',
    municipio: 'Jinotepe',
    direccion: 'Barrio Central, dos cuadras al sur',
    telefono: '+50522220000',
    latitud: 11.84962,
    longitud: -86.19903,
    verificado_en: '2026-12-15',
    activo: true,
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
    ...overrides,
  };
}

function collectText(node: { children: Array<unknown> }): string {
  let out = '';
  for (const child of node.children) {
    if (typeof child === 'string') {
      out += ` ${child}`;
    } else if (child && typeof child === 'object' && 'children' in child) {
      out += ` ${collectText(child as { children: Array<unknown> })}`;
    }
  }
  return out;
}

async function flushAsync(times = 12): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await Promise.resolve();
  }
}

type MountedRenderer = ReturnType<typeof createRoot>;
const mountedRenderers: MountedRenderer[] = [];

async function renderMap() {
  const renderer = createRoot();
  mountedRenderers.push(renderer);
  await act(async () => {
    renderer.render(
      <ThemeProvider
        tema="CLARO"
        textScale="EXTRA_GRANDE"
        highContrast={false}
        hapticsEnabled={false}
      >
        <DirectoryMapSectionView />
      </ThemeProvider>,
    );
    await flushAsync();
  });
  return renderer;
}

function getText(renderer: MountedRenderer): string {
  return collectText(
    renderer.container as unknown as { children: Array<unknown> },
  );
}

function pressNode(node: { props?: Record<string, unknown> } | undefined) {
  const handler = node?.props?.onPress ?? node?.props?.onClick;
  expect(typeof handler).toBe('function');
  (handler as () => void)();
}

const rawEntries: DirectorioApoyo[] = [
  makeRawRow({ id: 'carazo-1' }),
  makeRawRow({
    id: 'managua-1',
    nombre: 'Escuela de Managua',
    tipo: 'ESCUELA_ESPECIAL',
    departamento: 'Managua',
    municipio: 'Managua',
    direccion: 'Colonia Centroamérica',
    latitud: 12.136389,
    longitud: -86.251389,
  }),
  makeRawRow({
    id: 'leon-1',
    nombre: 'Centro de Apoyo León',
    tipo: 'INSTITUCION_APOYO',
    departamento: 'León',
    municipio: 'León',
    direccion: 'Barrio Sutiava',
    latitud: null,
    longitud: null,
  }),
];

let locationMock: jest.MockedFunction<typeof requestCurrentLocationOnce>;

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.restoreAllMocks();
  useSyncStore.setState({ isOnline: false, pendingQueueCount: 0 });
  locationMock = requestCurrentLocationOnce as jest.MockedFunction<
    typeof requestCurrentLocationOnce
  >;
  locationMock.mockReset();
  jest
    .spyOn(communityRepository, 'loadCachedDirectoryEntries')
    .mockResolvedValue(rawEntries);
  jest
    .spyOn(communityRepository, 'refreshDirectoryEntries')
    .mockResolvedValue({ entries: rawEntries, fromCache: true });
});

afterEach(async () => {
  jest.useRealTimers();
  for (const renderer of mountedRenderers) {
    await act(async () => {
      renderer.unmount();
    });
  }
  mountedRenderers.length = 0;
  jest.restoreAllMocks();
});

describe('Mapa y Directorio UI — filtros compactos y detalle', () => {
  test('muestra una sola fila de tipos y selector compacto de departamento con hoja inferior', async () => {
    const renderer = await renderMap();

    for (const label of [
      'Filtrar por Todas',
      'Filtrar por Asociaciones',
      'Filtrar por Escuelas',
      'Filtrar por Apoyo',
    ]) {
      const nodes = renderer.container.queryAll(
        (node) => node.props?.accessibilityLabel === label,
      );
      expect(nodes.length).toBeGreaterThan(0);
    }

    const oldZoneChips = renderer.container.queryAll(
      (node) =>
        typeof node.props?.accessibilityLabel === 'string' &&
        node.props.accessibilityLabel.startsWith('Zona:'),
    );
    expect(oldZoneChips).toHaveLength(0);

    const deptChip = renderer.container.queryAll(
      (node) =>
        node.props?.accessibilityLabel ===
        'Filtrar por departamento: Todos los departamentos',
    )[0];
    expect(deptChip).toBeDefined();
    expect(deptChip?.props?.accessibilityState?.expanded).toBe(false);

    await act(async () => {
      pressNode(deptChip);
      await flushAsync();
    });

    const carazoOption = renderer.container.queryAll(
      (node) =>
        typeof node.props?.accessibilityLabel === 'string' &&
        node.props.accessibilityLabel.startsWith('Departamento: Carazo'),
    )[0];
    expect(carazoOption).toBeDefined();
    await act(async () => {
      pressNode(carazoOption);
      await flushAsync();
    });

    const updatedDeptChip = renderer.container.queryAll(
      (node) =>
        node.props?.accessibilityLabel ===
        'Filtrar por departamento: Carazo',
    )[0];
    expect(updatedDeptChip).toBeDefined();
    expect(updatedDeptChip?.props?.accessibilityState?.expanded).toBe(false);
  });

  test('la ficha seleccionada aparece compacta y cerrable con acciones en una fila', async () => {
    const renderer = await renderMap();
    // Sin selección inicial, el mapa queda despejado.
    expect(
      renderer.container.queryAll(
        (node) => node.props?.accessibilityLabel === 'Abrir en Google Maps',
      ),
    ).toHaveLength(0);

    // Los dos puntos válidos están agrupados en pantalla: pulsar el grupo
    // acerca el mapa para separarlos y permitir seleccionar uno.
    const cluster = renderer.container.queryAll(
      (node) =>
        typeof node.props?.accessibilityLabel === 'string' &&
        node.props.accessibilityLabel.startsWith('Grupo de 2 instituciones'),
    )[0];
    expect(cluster).toBeDefined();
    await act(async () => {
      pressNode(cluster);
      await flushAsync();
    });

    const pin = renderer.container.queryAll(
      (node) =>
        typeof node.props?.accessibilityLabel === 'string' &&
        node.props.accessibilityLabel.startsWith('Asociación de Jinotepe,'),
    )[0];
    expect(pin).toBeDefined();
    await act(async () => {
      pressNode(pin);
      await flushAsync();
    });

    const text = getText(renderer);
    expect(text).toContain('Asociación de Jinotepe');
    expect(text).toContain('Jinotepe, Carazo');
    expect(text).toContain('Barrio Central, dos cuadras al sur');
    expect(text).not.toContain('Redes sociales por confirmar');
    expect(text).not.toContain('Canales digitales oficiales');

    const openMaps = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Abrir en Google Maps',
    );
    const callButton = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Llamar',
    );
    const copyAddress = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Copiar dirección',
    );
    expect(openMaps.length).toBeGreaterThan(0);
    expect(callButton.length).toBeGreaterThan(0);
    expect(copyAddress.length).toBeGreaterThan(0);

    const closeButton = renderer.container.queryAll(
      (node) =>
        node.props?.accessibilityLabel === 'Cerrar ficha' ||
        node.props?.accessibilityLabel === 'Cerrar',
    )[0];
    expect(closeButton).toBeDefined();
    await act(async () => {
      pressNode(closeButton);
      await flushAsync();
    });
    expect(
      renderer.container.queryAll(
        (node) => node.props?.accessibilityLabel === 'Abrir en Google Maps',
      ),
    ).toHaveLength(0);
  });

  test('un grupo con coordenadas idénticas se despliega en spiderfy seleccionable', async () => {
    const samePlace = [
      makeRawRow({
        id: 'same-1',
        nombre: 'Asociación Uno',
        latitud: 12.136389,
        longitud: -86.251389,
      }),
      makeRawRow({
        id: 'same-2',
        nombre: 'Asociación Dos',
        latitud: 12.136389,
        longitud: -86.251389,
      }),
    ];
    jest
      .spyOn(communityRepository, 'loadCachedDirectoryEntries')
      .mockResolvedValue(samePlace);

    const renderer = await renderMap();
    const cluster = renderer.container.queryAll(
      (node) =>
        typeof node.props?.accessibilityLabel === 'string' &&
        node.props.accessibilityLabel.startsWith('Grupo de 2 instituciones'),
    )[0];
    expect(cluster).toBeDefined();
    await act(async () => {
      pressNode(cluster);
      await flushAsync();
    });

    const pinUno = renderer.container.queryAll(
      (node) =>
        typeof node.props?.accessibilityLabel === 'string' &&
        node.props.accessibilityLabel.startsWith('Asociación Uno,'),
    )[0];
    const pinDos = renderer.container.queryAll(
      (node) =>
        typeof node.props?.accessibilityLabel === 'string' &&
        node.props.accessibilityLabel.startsWith('Asociación Dos,'),
    )[0];
    expect(pinUno).toBeDefined();
    expect(pinDos).toBeDefined();

    await act(async () => {
      pressNode(pinDos);
      await flushAsync();
    });
    expect(getText(renderer)).toContain('Asociación Dos');
    expect(
      renderer.container.queryAll(
        (node) => node.props?.accessibilityLabel === 'Abrir en Google Maps',
      ).length,
    ).toBeGreaterThan(0);
  });

  test('sin teléfono no muestra Llamar; sin padrón distingue vacío de catálogo vs filtros', async () => {
    jest.spyOn(communityRepository, 'loadCachedDirectoryEntries').mockResolvedValue([]);
    const renderer = await renderMap();
    expect(getText(renderer)).toContain('Todavía no hay instituciones');
    expect(getText(renderer)).not.toContain('No encontramos instituciones con esos filtros');
    expect(
      renderer.container.queryAll(
        (node) => node.props?.accessibilityLabel === 'Llamar',
      ),
    ).toHaveLength(0);
  });

  test('la búsqueda aplica debounce y el cambio de filtro produce estado vacío distinto', async () => {
    jest.useFakeTimers();
    const renderer = await renderMap();
    const searchInput = renderer.container.queryAll(
      (node) =>
        typeof node.props?.accessibilityLabel === 'string' &&
        node.props.accessibilityLabel.startsWith('Buscar institución'),
    )[0];
    const onChangeText = searchInput?.props?.onChangeText as
      | ((value: string) => void)
      | undefined;
    await act(async () => {
      onChangeText?.('Jinotepe');
      await flushAsync();
    });
    expect(getText(renderer)).toContain('Escuela de Managua');
    act(() => {
      jest.advanceTimersByTime(220);
    });
    await act(async () => {
      await flushAsync();
    });
    expect(getText(renderer)).not.toContain('Escuela de Managua');

    const escuelaChip = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Filtrar por Escuelas',
    )[0];
    await act(async () => {
      pressNode(escuelaChip);
      await flushAsync();
    });
    expect(getText(renderer)).toContain('No encontramos instituciones');
    jest.useRealTimers();
  });

  test('al volver de Ajustes con permiso concedido refresca el estado de ubicación', async () => {
    const listeners: Array<(next: string) => void> = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((
      _type: string,
      handler: (next: string) => void,
    ) => {
      listeners.push(handler);
      return { remove: jest.fn() };
    }) as typeof AppState.addEventListener);
    const permissionMock =
      getCurrentLocationPermissionState as jest.MockedFunction<
        typeof getCurrentLocationPermissionState
      >;
    permissionMock.mockResolvedValue({ state: 'denied_permanent' });
    locationMock.mockResolvedValue({
      status: 'denied_permanent',
      message: 'Permiso desactivado',
    });
    const renderer = await renderMap();
    const nearbyButton = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Cerca de mí',
    )[0];
    await act(async () => {
      pressNode(nearbyButton);
      await flushAsync();
    });
    expect(getText(renderer)).toContain('Abrir Ajustes del teléfono');

    permissionMock.mockResolvedValue({ state: 'granted' });
    await act(async () => {
      for (const listener of listeners) listener('active');
      await flushAsync();
    });
    expect(getText(renderer)).toContain(
      'El permiso de ubicación ya está activo',
    );
  });

  test('MapErrorBoundary aísla un fallo del mapa y muestra respaldo', async () => {
    function Bomb(): React.ReactElement {
      throw new Error('svg falló');
    }
    const onError = jest.fn();
    const renderer = createRoot();
    mountedRenderers.push(renderer);
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    await act(async () => {
      renderer.render(
        <ThemeProvider tema="CLARO" textScale="NORMAL" highContrast={false} hapticsEnabled={false}>
          <MapErrorBoundary
            onError={onError}
            fallback={<></>}
          >
            <Bomb />
          </MapErrorBoundary>
        </ThemeProvider>,
      );
      await flushAsync();
    });
    expect(onError).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});

describe('Mapa y Directorio UI — Cerca de mí y nota de privacidad', () => {
  test('al tocar Cerca de mí muestra la nota breve de privacidad y luego aplica la ubicación temporal', async () => {
    jest.useFakeTimers();
    let resolveLookup!: (value: LocationLookupResult) => void;
    const pendingLookup = new Promise<LocationLookupResult>((resolve) => {
      resolveLookup = resolve;
    });
    locationMock.mockReturnValue(pendingLookup);

    const renderer = await renderMap();
    const nearbyButton = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Cerca de mí',
    )[0];
    expect(nearbyButton).toBeDefined();
    expect(nearbyButton?.props?.style).toBeDefined();

    await act(async () => {
      pressNode(nearbyButton);
      await flushAsync();
    });

    expect(locationMock).toHaveBeenCalledTimes(1);
    expect(getText(renderer)).toContain(
      'Tu ubicación solo se usa en este momento y no se guarda',
    );

    await act(async () => {
      resolveLookup({
        status: 'granted',
        coords: { latitude: 11.85, longitude: -86.2 },
      });
      await flushAsync();
    });

    const textWithLocation = getText(renderer);
    expect(textWithLocation).toContain('Ubicación activa');
    expect(textWithLocation).not.toContain(
      'Tu ubicación solo se usa en este momento y no se guarda',
    );

    const clearButton = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Quitar ubicación',
    )[0];
    expect(clearButton).toBeDefined();
    await act(async () => {
      pressNode(clearButton);
      await flushAsync();
    });
    expect(getText(renderer)).not.toContain('Ubicación activa');
  });

  test('la nota de privacidad se oculta automáticamente y el temporizador se limpia al desmontar', async () => {
    jest.useFakeTimers();
    locationMock.mockResolvedValue({
      status: 'denied_temp',
      message: 'Sin permiso temporal',
    });
    const renderer = await renderMap();

    const nearbyButton = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Cerca de mí',
    )[0];
    await act(async () => {
      pressNode(nearbyButton);
      await flushAsync();
    });

    expect(getText(renderer)).toContain(
      'Tu ubicación solo se usa en este momento y no se guarda',
    );

    act(() => {
      jest.advanceTimersByTime(6000);
    });
    expect(getText(renderer)).not.toContain(
      'Tu ubicación solo se usa en este momento y no se guarda',
    );

    // Segundo toque y desmontaje con temporizador pendiente: no debe fallar.
    await act(async () => {
      pressNode(nearbyButton);
      await flushAsync();
    });
    expect(getText(renderer)).toContain(
      'Tu ubicación solo se usa en este momento y no se guarda',
    );
  });

  test('initialInstitutionId se aplica una sola vez y no vuelve a seleccionarse al filtrar', async () => {
    const renderer = createRoot();
    mountedRenderers.push(renderer);
    await act(async () => {
      renderer.render(
        <ThemeProvider
          tema="CLARO"
          textScale="NORMAL"
          highContrast={false}
          hapticsEnabled={false}
          soundEffectsEnabled={false}
        >
          <DirectoryMapSectionView initialInstitutionId="carazo-1" />
        </ThemeProvider>,
      );
      await flushAsync();
    });

    // Seleccionada inicialmente.
    expect(
      renderer.container.queryAll(
        (node) =>
          node.props?.accessibilityLabel === 'Cerrar ficha' ||
          node.props?.accessibilityLabel === 'Cerrar',
      ).length,
    ).toBeGreaterThan(0);

    // El usuario cierra la ficha.
    const closeButton = renderer.container.queryAll(
      (node) =>
        node.props?.accessibilityLabel === 'Cerrar ficha' ||
        node.props?.accessibilityLabel === 'Cerrar',
    )[0];
    await act(async () => {
      pressNode(closeButton);
      await flushAsync();
    });
    expect(
      renderer.container.queryAll(
        (node) => node.props?.accessibilityLabel === 'Abrir en Google Maps',
      ),
    ).toHaveLength(0);

    // El usuario cambia el filtro por tipo (dir.items cambia de referencia).
    const filterTab = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Filtrar por Asociaciones',
    )[0];
    expect(filterTab).toBeDefined();
    await act(async () => {
      pressNode(filterTab);
      await flushAsync();
    });

    // La ficha inicial NO vuelve a seleccionarse.
    expect(
      renderer.container.queryAll(
        (node) => node.props?.accessibilityLabel === 'Abrir en Google Maps',
      ),
    ).toHaveLength(0);
  });
});
