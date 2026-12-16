import fs from 'node:fs';
import path from 'node:path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ONBOARDING_SLIDES, createAuthUseCases } from '@/features/auth';
import { resolveInitialRoute } from '@/features/home';
import { authRepository } from '@/data/repositories/authRepository';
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

describe('Flujo Módulo 0 — Splash, Onboarding (4 láminas) y Acceso (Paso 4.2)', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useSessionStore.setState({
      session: null,
      onboardingSeen: false,
      hydrated: false,
      loading: false,
      migrating: false,
      error: null,
    });
  });

  test('ONBOARDING_SLIDES define exactamente 4 láminas válidas y sin la palabra aprender/aprende', () => {
    expect(ONBOARDING_SLIDES).toHaveLength(4);
    expect(ONBOARDING_SLIDES.map((s) => s.title)).toEqual([
      'Estudia a tu ritmo',
      'Practica con tu cámara',
      'Refuerza jugando',
      'Comunícate con respeto',
    ]);

    for (const slide of ONBOARDING_SLIDES) {
      expect(slide.image).toBeTruthy();
      expect(slide.subtitle.toLowerCase()).not.toMatch(/\baprender?\b/);
      expect(slide.title.toLowerCase()).not.toMatch(/\baprender?\b/);
    }
  });

  test('activos renombrados en assets/media existen en disco', () => {
    const mediaDir = path.resolve(__dirname, '../../assets/media');
    const expectedFiles = [
      'icono_app.png',
      'icono_app_adaptativo.png',
      'icono_splash.png',
      'Onboarding_01.webp',
      'Onboarding_02.webp',
      'Onboarding_03.webp',
      'Onboarding_04.webp',
      'Bienvenido.webp',
      'Hola.webp',
    ];

    for (const file of expectedFiles) {
      expect(fs.existsSync(path.join(mediaDir, file))).toBe(true);
    }
  });

  test('flujo completo Splash -> Onboarding -> Acceso -> Invitado 1 toque 100 % offline', async () => {
    // 1. Primera apertura: aún no vio onboarding ni tiene sesión
    await useSessionStore.getState().hydrateSession();
    let state = useSessionStore.getState();
    expect(
      resolveInitialRoute({ onboardingSeen: state.onboardingSeen, session: state.session }),
    ).toBe('/(auth)/onboarding');

    // 2. Usuario completa o salta onboarding
    await useSessionStore.getState().completeOnboarding();
    state = useSessionStore.getState();
    expect(state.onboardingSeen).toBe(true);
    expect(
      resolveInitialRoute({ onboardingSeen: state.onboardingSeen, session: state.session }),
    ).toBe('/(auth)/access');

    // 3. Entrada en 1 toque como invitado sin internet
    const authActions = createAuthUseCases({
      isOnline: () => false,
      completeOnboarding: () => useSessionStore.getState().completeOnboarding(),
      enterAsGuest: () => useSessionStore.getState().enterAsGuest(),
      signInWithEmail: () => Promise.resolve(),
      signUpWithEmail: () => Promise.resolve(),
      signInWithGoogle: () => Promise.resolve(),
      sendPasswordReset: () => Promise.resolve(),
      migrateGuestProgress: () => Promise.resolve(true),
      clearError: () => useSessionStore.getState().clearError(),
    });

    const guestResult = await authActions.enterAsGuest();
    expect(guestResult.status).toBe('guest');
    if (guestResult.status === 'guest') {
      expect(guestResult.session.mode).toBe('guest');
      expect(guestResult.session.userId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
    }

    // 4. Reapertura posterior conserva UUID local y entra directo a /(tabs)
    await useSessionStore.getState().hydrateSession();
    state = useSessionStore.getState();
    expect(
      resolveInitialRoute({ onboardingSeen: state.onboardingSeen, session: state.session }),
    ).toBe('/(tabs)');
    const storedSession = await authRepository.getLocalSession();
    expect(storedSession?.userId).toBe(state.session?.userId);
  });

  test('hydrateSession nunca congela Splash (hydrated=true) si falla la lectura de AsyncStorage', async () => {
    jest
      .spyOn(authRepository, 'getOnboardingSeen')
      .mockRejectedValueOnce(new Error('Storage failure'));

    await useSessionStore.getState().hydrateSession();
    const state = useSessionStore.getState();

    expect(state.hydrated).toBe(true);
    expect(state.onboardingSeen).toBe(false);
    expect(state.session).toBeNull();
    expect(
      resolveInitialRoute({ onboardingSeen: state.onboardingSeen, session: state.session }),
    ).toBe('/(auth)/onboarding');
  });
});
