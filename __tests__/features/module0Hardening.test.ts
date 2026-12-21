import AsyncStorage from '@react-native-async-storage/async-storage';
import * as supabaseClientModule from '@/data/supabase/client';
import {
  authRepository,
  sanitizeLocalSession,
} from '@/data/repositories/authRepository';
import { STORAGE_KEYS } from '@/data/local/asyncStorageKeys';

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
    get SUPABASE_AUTH_STORAGE_KEY() {
      return 'sb-test-auth-token';
    },
  };
});

function setFakeSupabase(fake: unknown) {
  const clientModule = supabaseClientModule as unknown as {
    __state: { supabase: unknown };
  };
  clientModule.__state.supabase = fake;
}

async function writeSession(session: unknown) {
  await AsyncStorage.setItem(STORAGE_KEYS.USER_SESSION, JSON.stringify(session));
}

const AUTH_SESSION = {
  mode: 'auth',
  userId: 'user-a',
  alias: 'Cuenta A',
  email: 'a@ejemplo.com',
};

beforeEach(async () => {
  await AsyncStorage.clear();
  const clientModule = supabaseClientModule as unknown as {
    __state: { supabase: unknown };
  };
  clientModule.__state.supabase = null;
});

describe('Endurecimiento Módulo 0 — sesión, offline y recuperación', () => {
  test('valida tipos runtime de onboarding y sesión local', async () => {
    expect(sanitizeLocalSession({})).toBeNull();
    expect(sanitizeLocalSession({ mode: 'auth', userId: '', alias: 'A' })).toBeNull();
    expect(
      sanitizeLocalSession({ mode: 'guest', userId: 'g1', alias: 'Invitado' }),
    ).toEqual({
      mode: 'guest',
      userId: 'g1',
      alias: 'Invitado',
      email: null,
    });

    await AsyncStorage.setItem(STORAGE_KEYS.ONBOARDING_SEEN, '"false"');
    await expect(authRepository.getOnboardingSeen()).resolves.toBe(false);
    await AsyncStorage.setItem(STORAGE_KEYS.USER_SESSION, '{}');
    await expect(authRepository.getLocalSession()).resolves.toBeNull();
  });

  test('error de red en getUser conserva la sesión local sin needsReauth', async () => {
    await writeSession(AUTH_SESSION);
    setFakeSupabase({
      auth: {
        getUser: jest.fn(async () => ({
          data: { user: null },
          error: {
            name: 'AuthRetryableFetchError',
            status: 0,
            message: 'Network request failed',
          },
        })),
      },
    });

    const session = await authRepository.refreshAuthStatusOfflineSafe();
    expect(session?.mode).toBe('auth');
    expect(session?.needsReauth).toBeUndefined();
  });

  test('401 real degrada a needsReauth sin borrar datos locales', async () => {
    await writeSession(AUTH_SESSION);
    await AsyncStorage.setItem(STORAGE_KEYS.PRACTICE_STATS, '{"totalSeconds":10}');
    setFakeSupabase({
      auth: {
        getUser: jest.fn(async () => ({
          data: { user: null },
          error: { name: 'AuthApiError', status: 401, message: 'JWT expired' },
        })),
      },
    });

    const session = await authRepository.refreshAuthStatusOfflineSafe();
    expect(session?.needsReauth).toBe(true);
    expect(await AsyncStorage.getItem(STORAGE_KEYS.PRACTICE_STATS)).toContain(
      'totalSeconds',
    );
  });

  test('signOut usa ámbito local, limpia sesión y no crea invitado persistido', async () => {
    await writeSession(AUTH_SESSION);
    const signOut = jest.fn(async () => ({ error: null }));
    setFakeSupabase({ auth: { signOut } });

    await authRepository.signOut();

    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
    await expect(authRepository.getLocalSession()).resolves.toBeNull();
  });

  test('recuperación intercambia código y actualiza contraseña con timeout', async () => {
    const exchangeCodeForSession = jest.fn(async () => ({
      data: { session: {}, user: {} },
      error: null,
    }));
    const updateUser = jest.fn(async () => ({ data: { user: {} }, error: null }));
    setFakeSupabase({
      auth: { exchangeCodeForSession, updateUser },
    });

    await expect(
      authRepository.completeRecoveryFromUrl('ensenas://reset-password?code=abc123'),
    ).resolves.toBe(true);
    expect(exchangeCodeForSession).toHaveBeenCalledWith('abc123');

    await expect(authRepository.updatePassword('nuevaClave123')).resolves.toBeUndefined();
    expect(updateUser).toHaveBeenCalledWith({ password: 'nuevaClave123' });
  });
});
