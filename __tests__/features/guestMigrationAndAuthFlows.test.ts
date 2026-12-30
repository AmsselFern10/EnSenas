import AsyncStorage from '@react-native-async-storage/async-storage';
import { authRepository } from '@/data/repositories/authRepository';
import { dictionaryRepository } from '@/data/repositories/dictionaryRepository';
import { practiceRepository } from '@/data/repositories/practiceRepository';
import { profileRepository } from '@/data/repositories/profileRepository';
import { syncRepository } from '@/data/repositories/syncRepository';
import { enqueuePracticeEvent, getOfflineSyncQueue } from '@/data/sync/syncWorker';
import { createAuthUseCases } from '@/features/auth';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { usePracticeStore } from '@/store/usePracticeStore';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';
import { toManaguaDateKey } from '@/utils/dates';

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
    fetch: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
  },
}));

describe('Paso 4.3 — Migración idempotente Invitado -> Cuenta, Correo y Google OAuth', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.restoreAllMocks();
    useSessionStore.setState({
      session: null,
      onboardingSeen: true,
      hydrated: true,
      loading: false,
      migrating: false,
      error: null,
    });
    useSyncStore.setState({ isOnline: true, pendingQueueCount: 0 });
  });

  test('migra progreso local, favoritos, racha y cola offline al entrar con correo sin duplicar', async () => {
    await useDictionaryStore.getState().hydrateCatalog();
    await usePracticeStore.getState().hydratePractice(false);

    // 1. Sesión invitado con progreso local y favorito
    await useSessionStore.getState().enterAsGuest();
    await useDictionaryStore
      .getState()
      .toggleFavorite('20000000-0000-4000-8000-000000000001', null, false);

    const todayIso = new Date().toISOString();
    await usePracticeStore.getState().recordSession(
      {
        id: 'evt-guest-1',
        tipo_actividad: 'ADIVINA_SENA',
        categoria_id: '10000000-0000-4000-8000-000000000001',
        ocurrio_en: todayIso,
        duracion_segundos: 45,
        con_temporizador: false,
        dispositivo_modelo: 'Pixel_Test',
        intentos: [
          {
            id: 'att-guest-1',
            sena_id: '20000000-0000-4000-8000-000000000001',
            resultado: 'ACIERTO',
            tiempo_ms: 1100,
            confianza_ia: null,
            version_modelo_id: null,
            ocurrio_en: todayIso,
          },
        ],
      },
      false,
    );

    expect(await getOfflineSyncQueue()).toHaveLength(1);
    expect(usePracticeStore.getState().summary.racha_actual).toBe(1);

    // 2. Autenticación por correo -> dispara migración automática e idempotente
    jest.spyOn(authRepository, 'signInWithEmail').mockResolvedValue({
      mode: 'auth',
      userId: 'auth-user-email',
      alias: 'Amssel Picado',
      email: 'amssel@ejemplo.com',
    });
    const drainSpy = jest
      .spyOn(syncRepository, 'drainPracticeQueue')
      .mockImplementation(async () => {
        await AsyncStorage.setItem('@offline_sync_queue', JSON.stringify([]));
        return {
          syncedCount: 1,
          quarantinedCount: 0,
          remainingCount: 0,
          stoppedByNetworkOrAuth: false,
        };
      });
    const favSyncSpy = jest
      .spyOn(dictionaryRepository, 'syncFavoritesFromCloud')
      .mockResolvedValue([
        '20000000-0000-4000-8000-000000000001',
        '20000000-0000-4000-8000-000000000004',
      ]);
    jest.spyOn(profileRepository, 'syncPreferencesFromCloud').mockResolvedValue({
      tema: 'SISTEMA',
      camera_mirror_mode: true,
      camera_ghost_overlay: true,
      camera_show_landmarks: true,
      camera_hold_time_ms: 1500,
      text_scale: 'NORMAL',
      high_contrast: false,
      haptics_enabled: true,
      sound_effects_enabled: true,
      recordatorio_racha: true,
    });
    jest.spyOn(practiceRepository, 'fetchProfileSummary').mockResolvedValue({
      senas_practicadas: 1,
      senas_dominadas: 0,
      racha_actual: 1,
      tiempo_total_segundos: 45,
    });

    await useSessionStore.getState().signInWithEmail('amssel@ejemplo.com', 'clave123');

    expect(useSessionStore.getState().session?.mode).toBe('auth');
    expect(drainSpy).toHaveBeenCalledTimes(1);
    expect(favSyncSpy).toHaveBeenCalledWith('auth-user-email');
    expect(useDictionaryStore.getState().favorites).toContain(
      '20000000-0000-4000-8000-000000000001',
    );
    expect(usePracticeStore.getState().summary.racha_actual).toBe(1);
    expect(await getOfflineSyncQueue()).toHaveLength(0);
  });

  test('migra quiz cultural de invitado a la clave de usuario y re-owna la cola pendiente', async () => {
    await AsyncStorage.clear();
    await useSessionStore.getState().enterAsGuest();
    const guestUserId = useSessionStore.getState().session?.userId;
    expect(guestUserId).toBeTruthy();

    await usePracticeStore.getState().saveCulturalQuiz('leyes', 2, 3);
    expect(
      await AsyncStorage.getItem('@cultural_quiz_progress'),
    ).toContain('leyes');

    const nowIso = new Date().toISOString();
    await usePracticeStore.getState().recordSession(
      {
        id: 'evt-guest-quiz-migrate',
        tipo_actividad: 'ADIVINA_SENA',
        categoria_id: '10000000-0000-4000-8000-000000000001',
        ocurrio_en: nowIso,
        duracion_segundos: 20,
        con_temporizador: false,
        dispositivo_modelo: null,
        intentos: [],
      },
      false,
    );
    const queuedBefore = await getOfflineSyncQueue();
    expect(queuedBefore[0]?.owner_id).toBe(`guest:${guestUserId}`);

    jest.spyOn(authRepository, 'signInWithEmail').mockResolvedValue({
      mode: 'auth',
      userId: 'auth-user-quiz',
      alias: 'Cuenta Quiz',
      email: 'quiz@ejemplo.com',
    });
    jest.spyOn(syncRepository, 'drainPracticeQueue').mockResolvedValue({
      syncedCount: 0,
      quarantinedCount: 0,
      remainingCount: 1,
      stoppedByNetworkOrAuth: true,
    });
    jest
      .spyOn(dictionaryRepository, 'syncFavoritesFromCloud')
      .mockResolvedValue([]);
    jest.spyOn(profileRepository, 'syncPreferencesFromCloud').mockResolvedValue({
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
    jest.spyOn(practiceRepository, 'fetchProfileSummary').mockResolvedValue({
      senas_practicadas: 0,
      senas_dominadas: 0,
      racha_actual: 1,
      tiempo_total_segundos: 20,
    });

    await useSessionStore
      .getState()
      .signInWithEmail('quiz@ejemplo.com', 'clave123');

    expect(await AsyncStorage.getItem('@cultural_quiz_progress')).toBeNull();
    const scopedRaw = await AsyncStorage.getItem(
      '@cultural_quiz_progress:auth-user-quiz',
    );
    expect(scopedRaw).toContain('leyes');
    expect(usePracticeStore.getState().culturalQuizProgress.leyes?.score).toBe(2);
    const queuedAfter = await getOfflineSyncQueue();
    expect(queuedAfter[0]?.owner_id).toBe('auth:auth-user-quiz');
  });

  test('conservar cola local intacta si falla la red durante migración tras Google OAuth', async () => {
    const nowIso = new Date().toISOString();
    await enqueuePracticeEvent({
      id: 'evt-google-pending',
      tipo_actividad: 'VERDADERO_FALSO',
      categoria_id: '10000000-0000-4000-8000-000000000002',
      ocurrio_en: nowIso,
      duracion_segundos: 30,
      con_temporizador: true,
      dispositivo_modelo: null,
      intentos: [],
    });

    jest.spyOn(authRepository, 'signInWithGoogleOAuth').mockResolvedValue({
      mode: 'auth',
      userId: 'google-user-1',
      alias: 'Elena R.',
      email: 'elena@gmail.com',
    });
    jest
      .spyOn(syncRepository, 'drainPracticeQueue')
      .mockRejectedValue(new Error('Network request failed'));

    const actions = createAuthUseCases({
      isOnline: () => true,
      completeOnboarding: () => useSessionStore.getState().completeOnboarding(),
      enterAsGuest: () => useSessionStore.getState().enterAsGuest(),
      signInWithEmail: (e, p) => useSessionStore.getState().signInWithEmail(e, p),
      signUpWithEmail: (a, e, p) => useSessionStore.getState().signUpWithEmail(a, e, p),
      signInWithGoogle: () => useSessionStore.getState().signInWithGoogle(),
      sendPasswordReset: (e) => useSessionStore.getState().sendPasswordReset(e),
      migrateGuestProgress: () => useSessionStore.getState().migrateGuestProgress(),
      clearError: () => useSessionStore.getState().clearError(),
    });

    const result = await actions.continueWithGoogle();
    expect(result.status).toBe('authenticated');
    // Cola local intacta para reintento al reconectar
    const remaining = await getOfflineSyncQueue();
    expect(remaining.map((evt) => evt.id)).toContain('evt-google-pending');
    expect(toManaguaDateKey(remaining[0].ocurrio_en)).toBeTruthy();
  });

  test('signUpWithEmail migra progreso local al crear cuenta con sesión activa', async () => {
    jest.spyOn(authRepository, 'signUpWithEmail').mockResolvedValue({
      mode: 'auth',
      userId: 'new-user-1',
      alias: 'Mateo V.',
      email: 'mateo@ejemplo.com',
    });
    const drainSpy = jest.spyOn(syncRepository, 'drainPracticeQueue').mockResolvedValue({
      syncedCount: 0,
      quarantinedCount: 0,
      remainingCount: 0,
      stoppedByNetworkOrAuth: false,
    });
    jest.spyOn(dictionaryRepository, 'syncFavoritesFromCloud').mockResolvedValue([]);
    jest.spyOn(profileRepository, 'syncPreferencesFromCloud').mockResolvedValue({
      tema: 'SISTEMA',
      camera_mirror_mode: true,
      camera_ghost_overlay: true,
      camera_show_landmarks: true,
      camera_hold_time_ms: 1500,
      text_scale: 'NORMAL',
      high_contrast: false,
      haptics_enabled: true,
      sound_effects_enabled: true,
      recordatorio_racha: true,
    });

    await useSessionStore
      .getState()
      .signUpWithEmail('Mateo V.', 'mateo@ejemplo.com', 'secreta123');

    expect(useSessionStore.getState().session?.alias).toBe('Mateo V.');
    expect(drainSpy).toHaveBeenCalledTimes(1);
  });
});
