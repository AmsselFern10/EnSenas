import AsyncStorage from '@react-native-async-storage/async-storage';
import * as supabaseClientModule from '@/data/supabase/client';
import {
  DEFAULT_APP_PREFERENCES,
  profileRepository,
} from '@/data/repositories/profileRepository';
import { syncRepository } from '@/data/repositories/syncRepository';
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

jest.mock('@/data/supabase/client', () => {
  const state: { supabase: unknown } = { supabase: null };
  return {
    __esModule: true,
    __state: state,
    get supabase() {
      return state.supabase;
    },
    get isSupabaseConfigured() {
      return Boolean(state.supabase);
    },
  };
});

interface FakeSupabaseController {
  upsertCalls: Array<{ table: string; payload: Record<string, unknown> }>;
  upsertError: { message: string } | null;
  selectResponse: { data: unknown; error: unknown };
  updateError: { code?: string; message?: string; status?: number } | null;
  setSupabase: () => void;
}

function createFakeSupabase(): FakeSupabaseController {
  const controller: FakeSupabaseController = {
    upsertCalls: [],
    upsertError: null,
    selectResponse: { data: null, error: null },
    updateError: null,
    setSupabase: () => {},
  };
  const fakeSupabase = {
    auth: {
      signOut: jest.fn(async () => ({ error: null })),
    },
    from: (table: string) => ({
      upsert: (payload: Record<string, unknown>) => {
        controller.upsertCalls.push({ table, payload });
        return Promise.resolve({ error: controller.upsertError });
      },
      select: () => ({
        eq: () => ({
          maybeSingle: () => Promise.resolve(controller.selectResponse),
        }),
      }),
      update: () => ({
        eq: () => Promise.resolve({ error: controller.updateError }),
      }),
    }),
  };
  controller.setSupabase = () => {
    const clientModule = supabaseClientModule as unknown as {
      __state: { supabase: unknown };
    };
    clientModule.__state.supabase = fakeSupabase;
  };
  return controller;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  useSyncStore.setState({
    isOnline: true,
    pendingQueueCount: 0,
    isSyncing: false,
    lastSyncAt: null,
    lastCatalogSyncAt: null,
    lastError: null,
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Preferencias offline-first y sincronización resiliente', () => {
  test('un cambio offline queda marcado dirty y no se pisa al resolver la nube', async () => {
    const fake = createFakeSupabase();
    fake.setSupabase();
    fake.upsertError = { message: 'network request failed' };

    const offlinePrefs = {
      ...DEFAULT_APP_PREFERENCES,
      tema: 'OSCURO' as const,
      text_scale: 'EXTRA_GRANDE' as const,
    };
    const saved = await profileRepository.savePreferences(
      offlinePrefs,
      'user-1',
      true,
    );
    expect(saved.tema).toBe('OSCURO');
    expect(await profileRepository.isLocalPreferencesDirty()).toBe(true);

    fake.upsertError = null;
    fake.selectResponse = {
      data: {
        tema: 'CLARO',
        camera_mirror_mode: false,
        camera_ghost_overlay: false,
        camera_show_landmarks: false,
        camera_hold_time_ms: 1000,
        text_scale: 'NORMAL',
        high_contrast: false,
        haptics_enabled: false,
        sound_effects_enabled: false,
        recordatorio_racha: false,
      },
      error: null,
    };
    fake.upsertCalls.length = 0;

    const synced = await profileRepository.syncPreferencesFromCloud('user-1');
    expect(synced.tema).toBe('OSCURO');
    expect(synced.text_scale).toBe('EXTRA_GRANDE');
    expect(fake.upsertCalls).toHaveLength(0);
    expect(await profileRepository.isLocalPreferencesDirty()).toBe(true);
  });

  test('un error de lectura en la nube no dispara upsert innecesario', async () => {
    const fake = createFakeSupabase();
    fake.setSupabase();
    fake.upsertError = null;

    const localPrefs = {
      ...DEFAULT_APP_PREFERENCES,
      tema: 'CLARO' as const,
    };
    await profileRepository.savePreferences(localPrefs, 'user-1', true);
    expect(await profileRepository.isLocalPreferencesDirty()).toBe(false);
    fake.upsertCalls.length = 0;
    fake.selectResponse = {
      data: null,
      error: { message: 'network request failed' },
    };

    const synced = await profileRepository.syncPreferencesFromCloud('user-1');
    expect(synced.tema).toBe('CLARO');
    expect(fake.upsertCalls).toHaveLength(0);
  });

  test('syncNow reintenta subir preferencias pendientes cuando vuelve la conexión', async () => {
    const fake = createFakeSupabase();
    fake.setSupabase();
    fake.upsertError = { message: 'offline' };
    await profileRepository.savePreferences(
      { ...DEFAULT_APP_PREFERENCES, tema: 'OSCURO' },
      'user-1',
      true,
    );
    expect(await profileRepository.isLocalPreferencesDirty()).toBe(true);

    fake.upsertError = null;
    fake.upsertCalls.length = 0;
    jest.spyOn(syncRepository, 'syncCatalog').mockResolvedValue(null);
    jest.spyOn(syncRepository, 'drainPracticeQueue').mockResolvedValue({
      syncedCount: 0,
      quarantinedCount: 0,
      remainingCount: 0,
      stoppedByNetworkOrAuth: false,
    });
    useSyncStore.setState({
      isOnline: true,
      isSyncing: false,
      lastCatalogSyncAt: Date.now(),
    });

    await useSyncStore.getState().syncNow(true);
    expect(fake.upsertCalls.length).toBeGreaterThan(0);
    expect(fake.upsertCalls[0]?.payload.tema).toBe('OSCURO');
    expect(await profileRepository.isLocalPreferencesDirty()).toBe(false);
    expect(useSyncStore.getState().lastError).toBeNull();
  });

  test('updateAlias distingue errores 401, 403, 429, 5xx y validación sin enmascararlos', async () => {
    const fake = createFakeSupabase();
    fake.setSupabase();

    fake.updateError = { status: 401, message: 'JWT expired' };
    await expect(profileRepository.updateAlias('user-1', 'Nuevo')).rejects.toThrow(
      'sesión expiró',
    );

    fake.updateError = { code: '42501', message: 'permission denied' };
    await expect(profileRepository.updateAlias('user-1', 'Nuevo')).rejects.toThrow(
      'No tienes permiso',
    );

    fake.updateError = { status: 429, message: 'Too many requests' };
    await expect(profileRepository.updateAlias('user-1', 'Nuevo')).rejects.toThrow(
      'varios intentos seguidos',
    );

    fake.updateError = { status: 503, message: 'Service unavailable' };
    await expect(profileRepository.updateAlias('user-1', 'Nuevo')).rejects.toThrow(
      'servicio no está disponible',
    );

    fake.updateError = { code: '23514', message: 'alias check constraint' };
    await expect(profileRepository.updateAlias('user-1', 'Nuevo')).rejects.toThrow(
      'entre 2 y 40',
    );

    fake.updateError = null;
    await expect(profileRepository.updateAlias('user-1', '  Nuevo   Alias ')).resolves.toBe(
      'Nuevo Alias',
    );
  });
});
