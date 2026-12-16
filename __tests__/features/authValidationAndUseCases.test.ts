import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  type AuthUseCaseDeps,
  createAuthUseCases,
  mapAuthErrorMessage,
  normalizeAlias,
  normalizeEmail,
  validateAlias,
  validateEmail,
  validateLoginForm,
  validatePassword,
  validatePasswordResetForm,
  validateRegisterForm,
} from '@/features/auth';
import { syncRepository } from '@/data/repositories/syncRepository';
import { dictionaryRepository } from '@/data/repositories/dictionaryRepository';
import { profileRepository } from '@/data/repositories/profileRepository';
import { useSessionStore } from '@/store/useSessionStore';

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

function makeDeps(overrides: Partial<AuthUseCaseDeps> = {}): AuthUseCaseDeps {
  return {
    isOnline: () => true,
    completeOnboarding: jest.fn(async () => {}),
    enterAsGuest: jest.fn(async () => ({
      mode: 'guest' as const,
      userId: 'guest-1',
      alias: 'Aprendiz invitado',
      email: null,
    })),
    signInWithEmail: jest.fn(async () => {}),
    signUpWithEmail: jest.fn(async () => {}),
    signInWithGoogle: jest.fn(async () => {}),
    sendPasswordReset: jest.fn(async () => {}),
    migrateGuestProgress: jest.fn(async () => true),
    clearError: jest.fn(),
    ...overrides,
  };
}

describe('Validaciones, errores accesibles y casos de uso de Auth (Paso 4.1)', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.restoreAllMocks();
  });

  test('validadores aplican reglas de alias (2-40), correo y contraseña (>= 6)', () => {
    expect(validateAlias('')).toContain('Escribe tu nombre o alias');
    expect(validateAlias('A')).toContain('al menos 2 caracteres');
    expect(validateAlias('x'.repeat(41))).toContain('no puede superar los 40 caracteres');
    expect(validateAlias('  Amssel Picado  ')).toBeNull();

    expect(validateEmail('')).toContain('Escribe tu correo');
    expect(validateEmail('correo-sin-dominio')).toContain('formato no parece válido');
    expect(validateEmail('con espacio@ejemplo.com')).toContain('formato no parece válido');
    expect(validateEmail('  AMSSEL@Ejemplo.COM  ')).toBeNull();
    expect(normalizeEmail('  AMSSEL@Ejemplo.COM  ')).toBe('amssel@ejemplo.com');
    expect(normalizeAlias('  Juan   Carlos  ')).toBe('Juan Carlos');
    expect(validateAlias('    ')).toContain('Escribe tu nombre o alias');

    expect(validatePassword('')).toContain('Escribe tu contraseña');
    expect(validatePassword('12345')).toContain('al menos 6 caracteres');
    expect(validatePassword('secreta1')).toBeNull();

    const loginInvalid = validateLoginForm({ email: 'malo', password: '123' });
    expect(loginInvalid.valid).toBe(false);
    expect(loginInvalid.errors.email).toBeDefined();
    expect(loginInvalid.errors.password).toBeDefined();

    const regValid = validateRegisterForm({
      alias: 'Elena R.',
      email: 'elena@ejemplo.com',
      password: 'clave segura',
    });
    expect(regValid.valid).toBe(true);

    expect(validatePasswordResetForm('invalido').valid).toBe(false);
    expect(validatePasswordResetForm('ok@ejemplo.com').valid).toBe(true);
  });

  test('mapAuthErrorMessage traduce errores técnicos a español claro sin tecnicismos', () => {
    expect(mapAuthErrorMessage(new Error('Invalid login credentials'))).toContain(
      'no coinciden',
    );
    expect(mapAuthErrorMessage(new Error('Email not confirmed'))).toContain(
      'no ha sido verificado',
    );
    expect(mapAuthErrorMessage(new Error('User already registered'))).toContain(
      'ya tiene una cuenta',
    );
    expect(mapAuthErrorMessage(new Error('Network request failed'))).toContain(
      'internet',
    );
    expect(mapAuthErrorMessage(new Error('Inicio de sesión con Google cancelado.'))).toContain(
      'cancelado',
    );
    expect(mapAuthErrorMessage(new Error('Too many requests'))).toContain('intentos');
    expect(mapAuthErrorMessage(new Error('Email link is invalid or has expired'))).toContain(
      'expiró',
    );
    expect(mapAuthErrorMessage(new Error('AuthApiError: unexpected failure'))).not.toContain(
      'AuthApiError',
    );
  });

  test('loginWithEmail y registerWithEmail normalizan correo/alias y evitan doble envío concurrente', async () => {
    let releaseLogin: () => void = () => {};
    const signInSpy = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          releaseLogin = resolve;
        }),
    );
    const deps = makeDeps({ signInWithEmail: signInSpy });
    const useCases = createAuthUseCases(deps);

    const firstCall = useCases.loginWithEmail({
      email: '  Amssel.Picado@EJEMPLO.com ',
      password: 'password123',
    });
    const secondCall = useCases.loginWithEmail({
      email: '  Amssel.Picado@EJEMPLO.com ',
      password: 'password123',
    });

    expect(signInSpy).toHaveBeenCalledTimes(1);
    expect(signInSpy).toHaveBeenCalledWith('amssel.picado@ejemplo.com', 'password123');
    releaseLogin();

    const [r1, r2] = await Promise.all([firstCall, secondCall]);
    expect(r1.status).toBe('authenticated');
    expect(r2.status).toBe('authenticated');

    const regDeps = makeDeps();
    await createAuthUseCases(regDeps).registerWithEmail({
      alias: '  Mateo   Varela  ',
      email: ' MATEO@Ejemplo.COM ',
      password: 'clave segura',
    });
    expect(regDeps.signUpWithEmail).toHaveBeenCalledWith(
      'Mateo Varela',
      'mateo@ejemplo.com',
      'clave segura',
    );
  });

  test('requestPasswordReset normaliza el correo y evita envíos concurrentes duplicados', async () => {
    let releaseReset: () => void = () => {};
    const sendResetSpy = jest
      .fn<Promise<void>, [string]>()
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            releaseReset = resolve;
          }),
      )
      .mockResolvedValue(undefined);
    const useCases = createAuthUseCases(makeDeps({ sendPasswordReset: sendResetSpy }));

    const first = useCases.requestPasswordReset('  USER@Ejemplo.COM ');
    const second = useCases.requestPasswordReset('user@ejemplo.com');
    expect(sendResetSpy).toHaveBeenCalledTimes(1);
    expect(sendResetSpy).toHaveBeenCalledWith('user@ejemplo.com');
    releaseReset();

    const [r1, r2] = await Promise.all([first, second]);
    expect(r1.status).toBe('sent');
    expect(r2.status).toBe('sent');

    const third = await useCases.requestPasswordReset('user@ejemplo.com');
    expect(third.status).toBe('sent');
    expect(sendResetSpy).toHaveBeenCalledTimes(2);
  });

  test('enterAsGuest funciona 100 % offline en 1 toque', async () => {
    const deps = makeDeps({ isOnline: () => false });
    const useCases = createAuthUseCases(deps);

    const res = await useCases.enterAsGuest();
    expect(res.status).toBe('guest');
    expect(deps.completeOnboarding).toHaveBeenCalledTimes(1);
    expect(deps.enterAsGuest).toHaveBeenCalledTimes(1);
  });

  test('loginWithEmail y requestPasswordReset bloquean sin internet con mensaje claro', async () => {
    const deps = makeDeps({ isOnline: () => false });
    const useCases = createAuthUseCases(deps);

    const loginRes = await useCases.loginWithEmail({
      email: 'usuario@ejemplo.com',
      password: 'password123',
    });
    expect(loginRes.status).toBe('offline');
    expect(deps.signInWithEmail).not.toHaveBeenCalled();

    const resetRes = await useCases.requestPasswordReset('usuario@ejemplo.com');
    expect(resetRes.status).toBe('offline');
    expect(deps.sendPasswordReset).not.toHaveBeenCalled();
  });

  test('registerWithEmail distingue confirmación de correo pendiente de errores reales', async () => {
    const deps = makeDeps({
      signUpWithEmail: jest.fn(async () => {
        throw new Error(
          'Te enviamos un correo de confirmación. Verifica tu bandeja para activar tu cuenta.',
        );
      }),
    });
    const useCases = createAuthUseCases(deps);

    const res = await useCases.registerWithEmail({
      alias: 'Mateo V.',
      email: 'mateo@ejemplo.com',
      password: 'clave segura',
    });
    expect(res.status).toBe('confirmation_required');
  });

  test('continueWithGoogle distingue cancelación de error y éxito', async () => {
    const cancelDeps = makeDeps({
      signInWithGoogle: jest.fn(async () => {
        throw new Error('Inicio de sesión con Google cancelado.');
      }),
    });
    const cancelRes = await createAuthUseCases(cancelDeps).continueWithGoogle();
    expect(cancelRes.status).toBe('cancelled');

    const okDeps = makeDeps();
    const okRes = await createAuthUseCases(okDeps).continueWithGoogle();
    expect(okRes.status).toBe('authenticated');
    expect(okDeps.completeOnboarding).toHaveBeenCalledTimes(1);
  });

  test('useSessionStore.migrateGuestProgress es idempotente ante llamadas concurrentes', async () => {
    const drainSpy = jest
      .spyOn(syncRepository, 'drainPracticeQueue')
      .mockResolvedValue({
        syncedCount: 1,
        quarantinedCount: 0,
        remainingCount: 0,
        stoppedByNetworkOrAuth: false,
      });
    const favSpy = jest
      .spyOn(dictionaryRepository, 'syncFavoritesFromCloud')
      .mockResolvedValue([]);
    const prefSpy = jest
      .spyOn(profileRepository, 'syncPreferencesFromCloud')
      .mockResolvedValue({
        tema: 'SISTEMA',
        camera_mirror_mode: true,
        camera_ghost_overlay: true,
        camera_show_landmarks: true,
        camera_hold_time_ms: 1500,
        text_scale: 'NORMAL',
        high_contrast: false,
        haptics_enabled: true,
        sound_effects_enabled: true,
        recordatorio_racha: false,
      });

    useSessionStore.setState({
      session: {
        mode: 'auth',
        userId: 'auth-user-1',
        alias: 'Amssel',
        email: 'amssel@ejemplo.com',
      },
    });

    const [a, b] = await Promise.all([
      useSessionStore.getState().migrateGuestProgress(),
      useSessionStore.getState().migrateGuestProgress(),
    ]);

    expect(a).toBe(true);
    expect(b).toBe(true);
    expect(drainSpy).toHaveBeenCalledTimes(1);
    expect(favSpy).toHaveBeenCalledTimes(1);
    expect(prefSpy).toHaveBeenCalledTimes(1);
  });
});
