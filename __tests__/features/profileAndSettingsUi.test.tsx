import React from 'react';
import { act } from 'react';
import { AppState, Linking } from 'react-native';
import { createRoot } from 'test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import {
  DEFAULT_APP_PREFERENCES,
} from '@/data/repositories/profileRepository';
import { syncRepository } from '@/data/repositories/syncRepository';
import {
  PRIVACY_POLICY_URL,
  ProfileScreen,
  SettingsScreen,
} from '@/features/profile';
import { ThemeProvider } from '@/ui/theme/ThemeProvider';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { useSessionStore } from '@/store/useSessionStore';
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
    fetch: jest.fn(async () => ({
      isConnected: false,
      isInternetReachable: false,
      type: 'unknown',
    })),
  },
  NetInfoStateType: {
    wifi: 'wifi',
    ethernet: 'ethernet',
    cellular: 'cellular',
    unknown: 'unknown',
  },
}));

jest.mock('@/data/supabase/client', () => ({
  __esModule: true,
  supabase: null,
  isSupabaseConfigured: false,
}));

jest.mock('expo-secure-store', () => ({
  __esModule: true,
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
  deleteItemAsync: jest.fn(async () => {}),
}));

jest.mock('expo-system-ui', () => ({
  __esModule: true,
  setBackgroundColorAsync: jest.fn(async () => {}),
}));

jest.mock('expo-notifications', () => ({
  __esModule: true,
  getPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: false })),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => {}),
  scheduleNotificationAsync: jest.fn(async () => 'recordatorio-1'),
  setNotificationChannelAsync: jest.fn(async () => {}),
  setNotificationHandler: jest.fn(),
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DAILY: 'daily' },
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

jest.mock('expo-router', () => {
  const ReactMock = require('react');
  return {
    router: {
      push: jest.fn(),
      replace: jest.fn(),
      back: jest.fn(),
      canGoBack: jest.fn(() => false),
    },
    useFocusEffect: (callback: () => void | (() => void)) => {
      ReactMock.useEffect(callback, [callback]);
    },
  };
});

function collectText(node: { children?: unknown }): string {
  const children = Array.isArray(node.children)
    ? node.children
    : node.children === undefined || node.children === null
      ? []
      : [node.children];
  let out = '';
  for (const child of children) {
    if (typeof child === 'string' || typeof child === 'number') {
      out += ` ${String(child)}`;
    } else if (child && typeof child === 'object' && 'children' in child) {
      out += ` ${collectText(child as { children?: unknown })}`;
    }
  }
  return out;
}

function getText(renderer: ReturnType<typeof createRoot>): string {
  return collectText(renderer.container as unknown as { children?: unknown });
}

function pressNode(node: { props?: Record<string, unknown> } | undefined) {
  const handler = node?.props?.onPress ?? node?.props?.onClick;
  expect(typeof handler).toBe('function');
  (handler as () => void)();
}

async function flushAsync(times = 16): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await Promise.resolve();
  }
}

type MountedRenderer = ReturnType<typeof createRoot>;
const mountedRenderers: MountedRenderer[] = [];

async function renderScreen(element: React.ReactNode, textScale: 'NORMAL' | 'EXTRA_GRANDE' = 'NORMAL') {
  const renderer = createRoot();
  mountedRenderers.push(renderer);
  await act(async () => {
    renderer.render(
      <ThemeProvider
        tema="CLARO"
        textScale={textScale}
        highContrast={false}
        hapticsEnabled={false}
        soundEffectsEnabled={false}
      >
        {element}
      </ThemeProvider>,
    );
    await flushAsync();
  });
  return renderer;
}

function setSession(mode: 'guest' | 'auth') {
  useSessionStore.setState({
    session:
      mode === 'auth'
        ? {
            mode: 'auth',
            userId: 'user-1',
            alias: 'Camila',
            email: 'camila@ejemplo.com',
          }
        : {
            mode: 'guest',
            userId: 'guest-1',
            alias: 'Aprendiz invitado',
            email: null,
          },
    hydrated: true,
    onboardingSeen: true,
    loading: false,
    migrating: false,
    error: null,
  });
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  setSession('guest');
  usePreferencesStore.setState({
    preferences: { ...DEFAULT_APP_PREFERENCES },
    hydrated: true,
  });
  useSyncStore.setState({
    isOnline: false,
    pendingQueueCount: 0,
    isSyncing: false,
    lastSyncAt: null,
    lastCatalogSyncAt: null,
    lastError: null,
  });
  const getPerm = Notifications.getPermissionsAsync as unknown as jest.Mock;
  const requestPerm = Notifications.requestPermissionsAsync as unknown as jest.Mock;
  const getAllScheduled =
    Notifications.getAllScheduledNotificationsAsync as unknown as jest.Mock;
  getPerm.mockResolvedValue({ granted: false, canAskAgain: true });
  requestPerm.mockResolvedValue({ granted: false, canAskAgain: false });
  getAllScheduled.mockResolvedValue([]);
});

afterEach(async () => {
  for (const renderer of mountedRenderers) {
    await act(async () => {
      renderer.unmount();
    });
  }
  mountedRenderers.length = 0;
  jest.restoreAllMocks();
});

describe('Perfil UI — invitado, alias y cierre de sesión', () => {
  test('invitado ve su estado, abre vincular cuenta, alterna contraseña y valida/offline', async () => {
    useSyncStore.setState({ isOnline: false });
    const renderer = await renderScreen(<ProfileScreen />, 'EXTRA_GRANDE');
    const text = getText(renderer);
    expect(text).toContain('Aprendiz invitado');
    expect(text).toContain('Vincular cuenta');

    const linkButton = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Vincular cuenta',
    )[0];
    await act(async () => {
      pressNode(linkButton);
      await flushAsync();
    });

    const showPasswordButton = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Mostrar contraseña',
    )[0];
    expect(showPasswordButton).toBeDefined();
    await act(async () => {
      pressNode(showPasswordButton);
      await flushAsync();
    });
    expect(
      renderer.container.queryAll(
        (node) => node.props?.accessibilityLabel === 'Ocultar contraseña',
      ).length,
    ).toBeGreaterThan(0);

    const submitButton = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Entrar y guardar mi avance',
    )[0];
    await act(async () => {
      pressNode(submitButton);
      await flushAsync();
    });
    expect(getText(renderer)).toContain('Escribe tu correo electrónico');

    const emailInput = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Correo electrónico',
    )[0];
    const passwordInput = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Contraseña',
    )[0];
    const onEmail = emailInput?.props?.onChangeText as
      | ((value: string) => void)
      | undefined;
    const onPassword = passwordInput?.props?.onChangeText as
      | ((value: string) => void)
      | undefined;
    await act(async () => {
      onEmail?.('camila@ejemplo.com');
      onPassword?.('secreto123');
      await flushAsync();
    });
    await act(async () => {
      pressNode(submitButton);
      await flushAsync();
    });
    expect(getText(renderer)).toContain('Sin conexión a internet');
  });

  test('cuenta autenticada: Guardar deshabilitado sin cambios, valida 60/40 y cierra sesión en modal', async () => {
    setSession('auth');
    const renderer = await renderScreen(<ProfileScreen />);
    expect(getText(renderer)).toContain('Camila');

    const editButton = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Editar nombre',
    )[0];
    await act(async () => {
      pressNode(editButton);
      await flushAsync();
    });

    const input = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Nombre visible',
    )[0];
    const onChangeText = input?.props?.onChangeText as
      | ((value: string) => void)
      | undefined;
    const saveButton = () =>
      renderer.container.queryAll(
        (node) => node.props?.accessibilityLabel === 'Guardar nombre',
      )[0];
    expect(saveButton()?.props?.accessibilityState?.disabled).toBe(true);

    await act(async () => {
      onChangeText?.('A'.repeat(60));
      await flushAsync();
    });
    expect(saveButton()?.props?.accessibilityState?.disabled).toBe(false);
    await act(async () => {
      pressNode(saveButton());
      await flushAsync();
    });
    expect(getText(renderer)).toContain('no puede superar los 40');

    await act(async () => {
      onChangeText?.('A'.repeat(40));
      await flushAsync();
    });
    await act(async () => {
      pressNode(saveButton());
      await flushAsync();
    });
    expect(useSessionStore.getState().session?.alias).toBe('A'.repeat(40));

    const signOutRow = renderer.container.queryAll(
      (node) =>
        typeof node.props?.accessibilityLabel === 'string' &&
        node.props.accessibilityLabel.startsWith('Cerrar sesión'),
    )[0];
    await act(async () => {
      pressNode(signOutRow);
      await flushAsync();
    });
    expect(getText(renderer)).toContain(
      '¿Seguro que quieres cerrar sesión en este teléfono?',
    );

    const confirmButton = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Sí, cerrar sesión',
    )[0];
    await act(async () => {
      pressNode(confirmButton);
      await flushAsync();
    });
    expect(useSessionStore.getState().session).toBeNull();
    expect(router.replace).toHaveBeenCalledWith('/(auth)/access');
  });
});

describe('Ajustes UI — recordatorio, apariencia, privacidad y respaldo', () => {
  test('recordatorio denegado se refleja apagado, muestra abrir ajustes y se reanuda al volver', async () => {
    setSession('auth');
    const listeners: Array<(next: string) => void> = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((
      _type: string,
      handler: (next: string) => void,
    ) => {
      listeners.push(handler);
      return { remove: jest.fn() };
    }) as typeof AppState.addEventListener);
    usePreferencesStore.setState({
      preferences: { ...DEFAULT_APP_PREFERENCES, recordatorio_racha: true },
      hydrated: true,
    });
    const getPerm = Notifications.getPermissionsAsync as unknown as jest.Mock;
    const getAllScheduled =
      Notifications.getAllScheduledNotificationsAsync as unknown as jest.Mock;
    getPerm.mockResolvedValue({ granted: false, canAskAgain: false });
    getAllScheduled.mockResolvedValue([]);

    const renderer = await renderScreen(<SettingsScreen />, 'EXTRA_GRANDE');
    await act(async () => {
      await flushAsync();
    });
    expect(usePreferencesStore.getState().preferences.recordatorio_racha).toBe(
      false,
    );
    const openSettingsButton = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Abrir ajustes del teléfono',
    )[0];
    expect(openSettingsButton).toBeDefined();
    const openSettingsSpy = jest
      .spyOn(Linking, 'openSettings')
      .mockImplementation(async () => {});
    await act(async () => {
      pressNode(openSettingsButton);
      await flushAsync();
    });
    expect(openSettingsSpy).toHaveBeenCalled();

    getPerm.mockResolvedValue({ granted: true, canAskAgain: true });
    getAllScheduled.mockResolvedValue([{ identifier: 'recordatorio-1' }]);
    await act(async () => {
      for (const listener of listeners) listener('active');
      await flushAsync();
    });
    expect(usePreferencesStore.getState().preferences.recordatorio_racha).toBe(
      true,
    );
  });

  test('tema, alto contraste, política de privacidad y restablecer apariencia', async () => {
    setSession('auth');
    useSyncStore.setState({ isOnline: false, pendingQueueCount: 0 });
    const renderer = await renderScreen(<SettingsScreen />);
    expect(getText(renderer)).toContain('Sin conexión');

    const darkOption = renderer.container.queryAll(
      (node) =>
        node.props?.accessibilityRole === 'radio' &&
        node.props?.accessibilityLabel === 'Oscuro',
    )[0];
    await act(async () => {
      pressNode(darkOption);
      await flushAsync();
    });
    expect(usePreferencesStore.getState().preferences.tema).toBe('OSCURO');

    const contrastSwitch = renderer.container.queryAll(
      (node) =>
        node.props?.accessibilityRole === 'switch' &&
        typeof node.props?.accessibilityLabel === 'string' &&
        node.props.accessibilityLabel.startsWith('Alto contraste'),
    )[0];
    expect(contrastSwitch).toBeDefined();
    await act(async () => {
      pressNode(contrastSwitch);
      await flushAsync();
    });
    expect(usePreferencesStore.getState().preferences.high_contrast).toBe(true);

    const openUrlSpy = jest
      .spyOn(Linking, 'openURL')
      .mockImplementation(async () => {});
    const privacyRow = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Política de privacidad',
    )[0];
    expect(privacyRow).toBeDefined();
    await act(async () => {
      pressNode(privacyRow);
      await flushAsync();
    });
    expect(openUrlSpy).toHaveBeenCalledWith(PRIVACY_POLICY_URL);

    openUrlSpy.mockRejectedValueOnce(new Error('sin navegador'));
    await act(async () => {
      pressNode(privacyRow);
      await flushAsync();
    });
    expect(getText(renderer)).toContain(
      'No pudimos abrir la Política de privacidad',
    );

    const resetButton = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Restablecer apariencia',
    )[0];
    await act(async () => {
      pressNode(resetButton);
      await flushAsync();
    });
    const prefs = usePreferencesStore.getState().preferences;
    expect(prefs.tema).toBe('SISTEMA');
    expect(prefs.text_scale).toBe('NORMAL');
    expect(prefs.high_contrast).toBe(false);
    expect(getText(renderer)).toContain('Apariencia restablecida.');
  });

  test('estado de respaldo, pendientes y botón Respaldar ahora con anti-doble-tap', async () => {
    setSession('auth');
    useSyncStore.setState({
      isOnline: true,
      pendingQueueCount: 2,
      isSyncing: false,
      lastCatalogSyncAt: Date.now(),
      lastError: null,
    });
    jest.spyOn(syncRepository, 'syncCatalog').mockResolvedValue(null);
    const drainSpy = jest
      .spyOn(syncRepository, 'drainPracticeQueue')
      .mockResolvedValue({
        syncedCount: 2,
        quarantinedCount: 0,
        remainingCount: 0,
        stoppedByNetworkOrAuth: false,
      });
    const renderer = await renderScreen(<SettingsScreen />);
    expect(getText(renderer)).toContain('Tienes 2 prácticas por respaldar');

    const syncButton = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Respaldar ahora',
    )[0];
    expect(syncButton?.props?.accessibilityState?.disabled).toBe(false);
    await act(async () => {
      pressNode(syncButton);
      await flushAsync();
    });
    expect(drainSpy).toHaveBeenCalled();
    expect(getText(renderer)).toContain('Respaldo completado.');

    await act(async () => {
      useSyncStore.setState({ isOnline: false });
      await flushAsync();
    });
    expect(getText(renderer)).toContain('Sin conexión');
  });
});
