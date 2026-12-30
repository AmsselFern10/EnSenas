import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/data/local/asyncStorageKeys';
import {
  createLruVideoCache,
  type LruFileSystemAdapter,
} from '@/data/local/lruVideoCache';
import {
  DEFAULT_APP_PREFERENCES,
  profileRepository,
  sanitizePreferences,
} from '@/data/repositories/profileRepository';
import {
  type LocalPracticeStats,
  practiceRepository,
  sanitizeLocalPracticeStats,
} from '@/data/repositories/practiceRepository';
import { PRIVATE_USER_STORAGE_KEYS } from '@/data/local/privateUserData';
import * as Notifications from 'expo-notifications';
import type { MultimediaSena } from '@/data/supabase/types';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { usePracticeStore } from '@/store/usePracticeStore';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';
import { PROFILE_COPY, SETTINGS_COPY } from '@/features/profile/constants/profileCopy';
import {
  buildStorageUsageSummary,
  computeLocalProfileMetrics,
  formatDedicatedTime,
  getAvatarInitials,
  validateProfileAlias,
} from '@/features/profile/utils/profileMetrics';
import {
  configureReminderNotificationHandler,
  getReminderActualStatus,
  REMINDER_DENIED_MESSAGE,
  scheduleDailyStreakReminder,
} from '@/features/profile/utils/reminderNotifications';
import {
  downloadAllVideos,
  evaluateVideoDownloadEligibility,
  NO_VIDEOS_AVAILABLE_MESSAGE,
  OFFLINE_DOWNLOAD_MESSAGE,
  selectDownloadableVideos,
  WIFI_REQUIRED_MESSAGE,
} from '@/features/profile/utils/videoDownloads';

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

function makeVideo(id: string, overrides: Partial<MultimediaSena> = {}): MultimediaSena {
  return {
    id,
    sena_id: `sena-${id}`,
    tipo_recurso: 'VIDEO',
    etiqueta: `Video ${id}`,
    storage_path: `videos/${id}.mp4`,
    duracion_ms: 3000,
    tamano_bytes: 5 * 1024 * 1024,
    es_referencial: false,
    es_principal: true,
    orden: 1,
    activo: true,
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
    ...overrides,
  };
}

beforeEach(async () => {
  await AsyncStorage.clear();
  usePreferencesStore.setState({
    preferences: { ...DEFAULT_APP_PREFERENCES },
    hydrated: false,
  });
});

describe('Métricas locales de Perfil y validación de alias', () => {
  test('calcula señas practicadas (cámara), días seguidos en hora de Nicaragua y tiempo dedicado', () => {
    const stats: Partial<LocalPracticeStats> = {
      signStats: {
        s1: { aciertos: 3, aciertosCamara: 1, fallos: 1 },
        s2: { aciertos: 2, aciertosCamara: 0, fallos: 0 },
        s3: { aciertos: 5, aciertosCamara: 2, fallos: 2 },
        s4: { aciertos: 0, aciertosCamara: 0, fallos: 4 },
      },
      practiceDates: ['2026-12-13', '2026-12-14', '2026-12-15'],
      totalSeconds: 3725,
    };

    const metrics = computeLocalProfileMetrics(
      stats,
      '2026-12-16T05:30:00Z', // 2026-12-15 23:30 en Managua
    );
    expect(metrics).toEqual({
      masteredSigns: 2,
      streakDays: 3,
      totalSeconds: 3725,
    });
    expect(formatDedicatedTime(3725)).toBe('1 h 2 min');
    expect(formatDedicatedTime(125)).toBe('2 min');
    expect(formatDedicatedTime(45)).toBe('45 s');
    expect(formatDedicatedTime(0)).toBe('0 s');
    expect(formatDedicatedTime(Number.NaN)).toBe('0 s');

    // Al día siguiente local sigue vigente (termina ayer u hoy); dos días después baja a 0
    const nextDay = computeLocalProfileMetrics(stats, '2026-12-16T18:00:00Z');
    expect(nextDay.streakDays).toBe(3);
    const afterGap = computeLocalProfileMetrics(stats, '2026-12-17T18:00:00Z');
    expect(afterGap.streakDays).toBe(0);

    expect(computeLocalProfileMetrics(null)).toEqual({
      masteredSigns: 0,
      streakDays: 0,
      totalSeconds: 0,
    });
  });

  test('valida el alias con bordes mínimo/máximo y normaliza espacios', () => {
    expect(validateProfileAlias('  Ana   María  ')).toEqual({
      normalized: 'Ana María',
      error: null,
      isValid: true,
    });
    expect(validateProfileAlias('AB').isValid).toBe(true);
    expect(validateProfileAlias('A'.repeat(40)).isValid).toBe(true);
    expect(validateProfileAlias('A'.repeat(41)).isValid).toBe(false);
    expect(validateProfileAlias('  A  ').isValid).toBe(false);
    expect(validateProfileAlias('     ').isValid).toBe(false);
    expect(validateProfileAlias('  A  ').normalized).toBe('A');
  });

  test('obtiene iniciales para el avatar y formatea el uso de videos frente a 80 MB', () => {
    expect(getAvatarInitials('Ana María')).toBe('AM');
    expect(getAvatarInitials('Aprendiz invitado')).toBe('AI');
    expect(getAvatarInitials('Ana')).toBe('AN');
    expect(getAvatarInitials('   ')).toBe('A');

    const max = 80 * 1024 * 1024;
    const full = buildStorageUsageSummary(max, max);
    expect(full.usedLabel).toBe('80 MB');
    expect(full.maxLabel).toBe('80 MB');
    expect(full.ratio).toBe(1);
    expect(full.percent).toBe(100);

    const empty = buildStorageUsageSummary(0, max);
    expect(empty.usedLabel).toBe('0 MB');
    expect(empty.percent).toBe(0);

    const over = buildStorageUsageSummary(max * 2, max);
    expect(over.usedBytes).toBe(max);
    expect(over.percent).toBe(100);
  });
});

describe('Preferencias locales sin internet y dueño pendiente', () => {
  afterEach(() => {
    useSessionStore.setState({ session: null, hydrated: false });
  });

  test('marca dueño guest/cuenta y no deja pendientes de una cuenta tras signOut', async () => {
    await profileRepository.savePreferences(
      { ...DEFAULT_APP_PREFERENCES, tema: 'OSCURO' },
      null,
      false,
    );
    expect(await AsyncStorage.getItem(STORAGE_KEYS.APP_PREFERENCES_DIRTY_USER)).toBe(
      '"guest"',
    );

    await profileRepository.savePreferences(
      { ...DEFAULT_APP_PREFERENCES, tema: 'CLARO' },
      'user-a',
      true,
    );
    expect(await AsyncStorage.getItem(STORAGE_KEYS.APP_PREFERENCES_DIRTY_USER)).toBe(
      '"user-a"',
    );

    useSessionStore.setState({
      session: {
        mode: 'auth',
        userId: 'user-a',
        alias: 'A',
        email: 'a@ejemplo.com',
      },
      hydrated: true,
    });
    await useSessionStore.getState().signOut();
    expect(
      await AsyncStorage.getItem(STORAGE_KEYS.APP_PREFERENCES_DIRTY),
    ).toBeNull();
    expect(
      await AsyncStorage.getItem(STORAGE_KEYS.APP_PREFERENCES_DIRTY_USER),
    ).toBeNull();
    expect(
      JSON.parse(
        (await AsyncStorage.getItem(STORAGE_KEYS.APP_PREFERENCES)) ?? '{}',
      ).tema,
    ).toBe('CLARO');
  });

  test('sanea @practice_stats corrupto y guarda copia de resguardo sin romper métricas', async () => {
    await AsyncStorage.setItem(STORAGE_KEYS.PRACTICE_STATS, '{json roto');
    const stats = await practiceRepository.getLocalStats();
    expect(stats.totalSeconds).toBe(0);
    expect(stats.signStats).toEqual({});
    const backup = await AsyncStorage.getItem(
      STORAGE_KEYS.PRACTICE_STATS_BACKUP,
    );
    expect(backup).toContain('{json roto');

    const sanitized = sanitizeLocalPracticeStats({
      practiceDates: ['2026-12-17', 7, '2026-12-17'],
      totalSeconds: '99',
      signStats: {
        ok: { aciertos: 4, fallos: 1 },
        nullEntry: null,
        badNumbers: { aciertos: 'x', fallos: Number.NaN },
      },
      rachaActual: 2,
      rachaMaxima: 3,
      ultimaFechaLocal: '2026-12-17',
    });
    expect(sanitized.signStats).toEqual({
      ok: { aciertos: 4, aciertosCamara: 0, fallos: 1 },
    });
    expect(sanitized.practiceDates).toEqual(['2026-12-17']);
    expect(sanitized.totalSeconds).toBe(0);
    const summary = practiceRepository.computeLocalSummary(sanitized);
    expect(summary.senas_dominadas).toBe(1);
  });

  test('guarda tema, escala, alto contraste, solo Wi-Fi y práctica con cámara en @app_preferences', async () => {
    await usePreferencesStore.getState().hydratePreferences();

    await usePreferencesStore.getState().updatePreference(
      {
        tema: 'OSCURO',
        text_scale: 'EXTRA_GRANDE',
        high_contrast: true,
        wifi_only_downloads: false,
        camera_mirror_mode: false,
        camera_ghost_overlay: false,
        camera_show_landmarks: false,
        camera_hold_time_ms: 2000,
        recordatorio_racha: false,
      },
      null,
      false,
    );

    const statePrefs = usePreferencesStore.getState().preferences;
    expect(statePrefs.tema).toBe('OSCURO');
    expect(statePrefs.text_scale).toBe('EXTRA_GRANDE');
    expect(statePrefs.high_contrast).toBe(true);
    expect(statePrefs.wifi_only_downloads).toBe(false);
    expect(statePrefs.camera_mirror_mode).toBe(false);
    expect(statePrefs.camera_ghost_overlay).toBe(false);
    expect(statePrefs.camera_show_landmarks).toBe(false);
    expect(statePrefs.camera_hold_time_ms).toBe(2000);
    expect(statePrefs.recordatorio_racha).toBe(false);

    const raw = await AsyncStorage.getItem(STORAGE_KEYS.APP_PREFERENCES);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw ?? '{}') as Record<string, unknown>;
    expect(parsed.tema).toBe('OSCURO');
    expect(parsed.text_scale).toBe('EXTRA_GRANDE');
    expect(parsed.high_contrast).toBe(true);
    expect(parsed.wifi_only_downloads).toBe(false);
    expect(parsed.camera_mirror_mode).toBe(false);
    expect(parsed.camera_hold_time_ms).toBe(2000);

    const reloaded = await profileRepository.loadLocalPreferences();
    expect(reloaded.tema).toBe('OSCURO');
    expect(reloaded.wifi_only_downloads).toBe(false);
    expect(reloaded.camera_show_landmarks).toBe(false);
  });

  test('tolera preferencias corruptas o ausentes y conserva los valores por defecto', async () => {
    await AsyncStorage.setItem(STORAGE_KEYS.APP_PREFERENCES, '{corrupto');
    const fallback = await profileRepository.loadLocalPreferences();
    expect(fallback).toEqual(DEFAULT_APP_PREFERENCES);
    expect(fallback.recordatorio_racha).toBe(false);

    const saved = await profileRepository.savePreferences(
      { ...fallback, tema: 'CLARO', wifi_only_downloads: false },
      null,
      false,
    );
    expect(saved.tema).toBe('CLARO');
    expect(saved.wifi_only_downloads).toBe(false);
  });

  test('sanitiza JSON válido con campos de tipo inválido sin romper la UI', async () => {
    const sanitized = sanitizePreferences({
      tema: 'NEON',
      text_scale: 'GIGANTE',
      high_contrast: 'sí',
      haptics_enabled: 1,
      camera_mirror_mode: null,
      camera_hold_time_ms: '1500',
      recordatorio_racha: 'true',
      wifi_only_downloads: 'no',
    });
    expect(sanitized).toEqual(DEFAULT_APP_PREFERENCES);

    await AsyncStorage.setItem(
      STORAGE_KEYS.APP_PREFERENCES,
      JSON.stringify({
        tema: 'OSCURO',
        text_scale: 42,
        high_contrast: true,
        haptics_enabled: false,
        camera_hold_time_ms: 2000,
        recordatorio_racha: false,
      }),
    );
    const loaded = await profileRepository.loadLocalPreferences();
    expect(loaded.tema).toBe('OSCURO');
    expect(loaded.text_scale).toBe('NORMAL');
    expect(loaded.high_contrast).toBe(true);
    expect(loaded.haptics_enabled).toBe(false);
    expect(loaded.camera_hold_time_ms).toBe(2000);
    expect(loaded.recordatorio_racha).toBe(false);
  });

  test('rechaza alias con caracteres de control o zero-width y normaliza los visibles', async () => {
    expect(validateProfileAlias('\u200B\u200B\uFEFF').isValid).toBe(false);
    expect(validateProfileAlias('  \u200BAna\u0000  María\u200D  ')).toEqual({
      normalized: 'Ana María',
      error: null,
      isValid: true,
    });
    const normalized = await profileRepository.updateAlias(
      'user-1',
      '\u200B  Ana\u0000 María  ',
    );
    expect(normalized).toBe('Ana María');
    await expect(
      profileRepository.updateAlias('user-1', '\u200B\uFEFF'),
    ).rejects.toThrow('al menos 2');
  });
});

describe('Aislamiento de sesión — cierre seguro sin fuga Cuenta A → B', () => {
  test('signOut purga claves privadas, reinicia stores y conserva preferencias públicas', async () => {
    const privatePayloads: Record<string, string> = {
      [STORAGE_KEYS.PRACTICE_STATS]: JSON.stringify({ totalSeconds: 999 }),
      [STORAGE_KEYS.FAVORITES_CACHE]: JSON.stringify(['sena-secreta']),
      [STORAGE_KEYS.FAILED_SIGNS_QUEUE]: JSON.stringify(['sena-fallada']),
      [STORAGE_KEYS.CULTURAL_QUIZ_PROGRESS]: JSON.stringify({ leyes: {} }),
      [STORAGE_KEYS.OFFLINE_SYNC_QUEUE]: JSON.stringify([{ id: 'evt-1' }]),
      [STORAGE_KEYS.OFFLINE_QUARANTINE_QUEUE]: JSON.stringify([{ id: 'q-1' }]),
      [STORAGE_KEYS.FORUM_INTERACTIONS_CACHE]: JSON.stringify({ votesByUser: {} }),
    };
    for (const [key, value] of Object.entries(privatePayloads)) {
      await AsyncStorage.setItem(key, value);
    }
    const preferencesSnapshot = JSON.stringify({
      ...DEFAULT_APP_PREFERENCES,
      tema: 'OSCURO',
    });
    await AsyncStorage.setItem(
      STORAGE_KEYS.APP_PREFERENCES,
      preferencesSnapshot,
    );
    await AsyncStorage.setItem(STORAGE_KEYS.ONBOARDING_SEEN, 'true');
    await AsyncStorage.setItem(
      STORAGE_KEYS.DICTIONARY_CACHE,
      JSON.stringify({ version: '1', categorias: ['x'] }),
    );

    useSessionStore.setState({
      session: {
        mode: 'auth',
        userId: 'cuenta-a',
        alias: 'Cuenta A',
        email: 'a@ejemplo.com',
      },
      hydrated: true,
      loading: false,
      migrating: false,
      error: null,
    });
    usePracticeStore.setState({
      stats: {
        practiceDates: ['2026-12-17'],
        totalSeconds: 999,
        signStats: { s1: { aciertos: 4, fallos: 0 } },
        lastActiveCategoryId: null,
        rachaActual: 5,
        rachaMaxima: 5,
        ultimaFechaLocal: '2026-12-17',
      },
      failedSignIds: ['sena-fallada'],
      culturalQuizProgress: { leyes: { score: 3, total: 4, completedAt: 'x' } },
      hydrated: true,
    });
    useDictionaryStore.setState({ favorites: ['sena-secreta'] });
    useSyncStore.setState({ pendingQueueCount: 3, lastSyncAt: 'ayer' });

    await useSessionStore.getState().signOut();

    for (const key of PRIVATE_USER_STORAGE_KEYS) {
      expect(await AsyncStorage.getItem(key)).toBeNull();
    }
    expect(await AsyncStorage.getItem(STORAGE_KEYS.APP_PREFERENCES)).toBe(
      preferencesSnapshot,
    );
    expect(await AsyncStorage.getItem(STORAGE_KEYS.ONBOARDING_SEEN)).toBe('true');
    expect(await AsyncStorage.getItem(STORAGE_KEYS.DICTIONARY_CACHE)).not.toBeNull();

    expect(usePracticeStore.getState().stats.totalSeconds).toBe(0);
    expect(usePracticeStore.getState().stats.practiceDates).toEqual([]);
    expect(usePracticeStore.getState().failedSignIds).toEqual([]);
    expect(usePracticeStore.getState().culturalQuizProgress).toEqual({});
    expect(useDictionaryStore.getState().favorites).toEqual([]);
    expect(useSyncStore.getState().pendingQueueCount).toBe(0);
    expect(useSyncStore.getState().lastSyncAt).toBeNull();

    const closedSession = useSessionStore.getState().session;
    expect(closedSession).toBeNull();
    expect(await AsyncStorage.getItem(STORAGE_KEYS.USER_SESSION)).toBeNull();
  });
});

describe('Videos guardados — borrado sin afectar progreso ni favoritos', () => {
  test('libera 80 MB hasta 0 MB manteniendo intactos progreso, favoritos y cola de sincronización', async () => {
    const files = new Map<string, number>();
    const adapter: LruFileSystemAdapter = {
      async ensureCacheDir() {},
      async fileExists(uri: string) {
        return files.has(uri);
      },
      async getFileSize(uri: string) {
        return files.get(uri) ?? 0;
      },
      async deleteFile(uri: string) {
        files.delete(uri);
      },
      async downloadToCache(_remoteUrl: string, storagePath: string) {
        const uri = `file:///videos/${storagePath}`;
        const sizeBytes = 40 * 1024 * 1024;
        files.set(uri, sizeBytes);
        return { uri, sizeBytes };
      },
    };

    let clock = 100;
    const cache = createLruVideoCache(adapter, 80 * 1024 * 1024, () => {
      clock += 10;
      return clock;
    });

    const practiceSnapshot = JSON.stringify({
      practiceDates: ['2026-12-15'],
      totalSeconds: 120,
      signStats: { s1: { aciertos: 3, fallos: 0 } },
      rachaActual: 1,
      rachaMaxima: 1,
      ultimaFechaLocal: '2026-12-15',
    });
    const favoritesSnapshot = JSON.stringify(['sena-1', 'sena-2']);
    const queueSnapshot = JSON.stringify([{ id: 'evt-1' }]);

    await AsyncStorage.setItem(STORAGE_KEYS.PRACTICE_STATS, practiceSnapshot);
    await AsyncStorage.setItem(STORAGE_KEYS.FAVORITES_CACHE, favoritesSnapshot);
    await AsyncStorage.setItem(STORAGE_KEYS.OFFLINE_SYNC_QUEUE, queueSnapshot);

    await cache.cacheRemoteMedia({
      storagePath: 'v1.mp4',
      remoteUrl: 'https://cdn.local/v1.mp4',
      expectedSizeBytes: 40 * 1024 * 1024,
    });
    await cache.cacheRemoteMedia({
      storagePath: 'v2.mp4',
      remoteUrl: 'https://cdn.local/v2.mp4',
      expectedSizeBytes: 40 * 1024 * 1024,
    });

    const beforeStats = await cache.getCacheStats();
    expect(beforeStats.usedBytes).toBe(80 * 1024 * 1024);
    expect(buildStorageUsageSummary(beforeStats.usedBytes, beforeStats.maxBytes).usedLabel).toBe(
      '80 MB',
    );

    await cache.clearMediaCache();

    const afterStats = await cache.getCacheStats();
    expect(afterStats.usedBytes).toBe(0);
    expect(afterStats.fileCount).toBe(0);
    expect(files.size).toBe(0);
    expect(buildStorageUsageSummary(afterStats.usedBytes, afterStats.maxBytes).usedLabel).toBe(
      '0 MB',
    );
    expect(await AsyncStorage.getItem(STORAGE_KEYS.PRACTICE_STATS)).toBe(
      practiceSnapshot,
    );
    expect(await AsyncStorage.getItem(STORAGE_KEYS.FAVORITES_CACHE)).toBe(
      favoritesSnapshot,
    );
    expect(await AsyncStorage.getItem(STORAGE_KEYS.OFFLINE_SYNC_QUEUE)).toBe(
      queueSnapshot,
    );
  });

  test('respeta conectividad, regla Wi-Fi y no simula descargas cuando no hay archivos', async () => {
    expect(
      evaluateVideoDownloadEligibility({
        isOnline: false,
        isWifi: true,
        wifiOnly: true,
      }),
    ).toEqual({ allowed: false, message: OFFLINE_DOWNLOAD_MESSAGE });

    expect(
      evaluateVideoDownloadEligibility({
        isOnline: true,
        isWifi: false,
        wifiOnly: true,
      }),
    ).toEqual({ allowed: false, message: WIFI_REQUIRED_MESSAGE });

    expect(
      evaluateVideoDownloadEligibility({
        isOnline: true,
        isWifi: false,
        wifiOnly: false,
      }).allowed,
    ).toBe(true);

    const catalog: MultimediaSena[] = [
      makeVideo('v1'),
      makeVideo('v2', { activo: false }),
      makeVideo('v3', { tipo_recurso: 'IMAGEN' }),
      makeVideo('v4', { tamano_bytes: 0 }),
      makeVideo('v5', { tamano_bytes: 90 * 1024 * 1024 }),
    ];
    expect(selectDownloadableVideos(catalog).map((item) => item.id)).toEqual([
      'v1',
    ]);

    const noFiles = await downloadAllVideos({
      multimedia: [],
      isOnline: true,
      isWifi: true,
      wifiOnly: true,
      resolveMediaUri: jest.fn(async () => 'file:///unused'),
    });
    expect(noFiles).toMatchObject({
      attempted: 0,
      downloaded: 0,
      failed: 0,
      message: NO_VIDEOS_AVAILABLE_MESSAGE,
    });

    const resolveMock = jest.fn(async (media: MultimediaSena) =>
      media.id === 'v1' ? 'file:///videos/v1.mp4' : null,
    );
    const result = await downloadAllVideos({
      multimedia: [makeVideo('v1'), makeVideo('v6')],
      isOnline: true,
      isWifi: true,
      wifiOnly: true,
      resolveMediaUri: resolveMock,
    });
    expect(result.attempted).toBe(2);
    expect(result.downloaded).toBe(1);
    expect(result.failed).toBe(1);
    expect(result.message).toContain('Se guardaron 1 de 2 videos');
    expect(resolveMock).toHaveBeenCalledTimes(2);
  });
});

describe('Recordatorio diario (6:30 p. m.)', () => {
  test('permiso denegado: no programa aviso, devuelve mensaje claro y apaga la preferencia', async () => {
    const requestMock = Notifications.requestPermissionsAsync as unknown as jest.Mock;
    const scheduleMock = Notifications.scheduleNotificationAsync as unknown as jest.Mock;
    requestMock.mockClear();
    scheduleMock.mockClear();

    const result = await scheduleDailyStreakReminder();
    expect(result.scheduled).toBe(false);
    expect(result.granted).toBe(false);
    expect(result.message).toBe(REMINDER_DENIED_MESSAGE);
    expect(requestMock).toHaveBeenCalledTimes(1);
    expect(scheduleMock).not.toHaveBeenCalled();

    await usePreferencesStore.getState().updatePreference(
      { recordatorio_racha: false },
      null,
      false,
    );
    expect(usePreferencesStore.getState().preferences.recordatorio_racha).toBe(false);
  });

  test('permiso concedido: programa el aviso diario a las 18:30', async () => {
    const getPermMock = Notifications.getPermissionsAsync as unknown as jest.Mock;
    const scheduleMock = Notifications.scheduleNotificationAsync as unknown as jest.Mock;
    getPermMock.mockResolvedValueOnce({ granted: true, canAskAgain: true });
    scheduleMock.mockClear();

    const result = await scheduleDailyStreakReminder();
    expect(result).toMatchObject({ scheduled: true, granted: true });
    expect(scheduleMock).toHaveBeenCalledTimes(1);
    const requestArg = scheduleMock.mock.calls[0]?.[0] as {
      trigger: { type: string; hour: number; minute: number };
    };
    expect(requestArg.trigger.hour).toBe(18);
    expect(requestArg.trigger.minute).toBe(30);
    expect(requestArg.trigger.type).toBe('daily');
  });

  test('registra el manejador de notificaciones y refleja permiso/agenda reales', async () => {
    const setHandlerMock = Notifications.setNotificationHandler as unknown as jest.Mock;
    setHandlerMock.mockClear();
    configureReminderNotificationHandler();
    expect(setHandlerMock).toHaveBeenCalledTimes(1);
    const handlerArg = setHandlerMock.mock.calls[0]?.[0] as
      | { handleNotification: () => Promise<Record<string, unknown>> }
      | undefined;
    expect(handlerArg).toBeDefined();
    await expect(handlerArg!.handleNotification()).resolves.toMatchObject({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    });

    expect(DEFAULT_APP_PREFERENCES.haptics_enabled).toBe(false);
    expect(DEFAULT_APP_PREFERENCES.sound_effects_enabled).toBe(false);

    const getPermMock = Notifications.getPermissionsAsync as unknown as jest.Mock;
    const getAllMock =
      Notifications.getAllScheduledNotificationsAsync as unknown as jest.Mock;
    getPermMock.mockResolvedValueOnce({ granted: true, canAskAgain: true });
    getAllMock.mockResolvedValueOnce([
      {
        identifier: 'recordatorio-1',
        content: { data: { kind: 'daily-streak-reminder' } },
      },
    ]);
    await expect(getReminderActualStatus()).resolves.toEqual({
      granted: true,
      canAskAgain: true,
      scheduled: true,
    });

    // Ignora notificaciones ajenas con otro `kind`
    getPermMock.mockResolvedValueOnce({ granted: true, canAskAgain: true });
    getAllMock.mockResolvedValueOnce([
      {
        identifier: 'other-1',
        content: { data: { kind: 'other-notification' } },
      },
    ]);
    await expect(getReminderActualStatus()).resolves.toEqual({
      granted: true,
      canAskAgain: true,
      scheduled: false,
    });
  });

  test('no sobrescribe preferencias explícitas guardadas por usuarios existentes', async () => {
    await AsyncStorage.setItem(
      STORAGE_KEYS.APP_PREFERENCES,
      JSON.stringify({
        ...DEFAULT_APP_PREFERENCES,
        haptics_enabled: true,
        sound_effects_enabled: true,
      }),
    );
    const loaded = await profileRepository.loadLocalPreferences();
    expect(loaded.haptics_enabled).toBe(true);
    expect(loaded.sound_effects_enabled).toBe(true);
  });
});

describe('Lenguaje claro en textos visibles de Perfil y Ajustes', () => {
  const FORBIDDEN: readonly RegExp[] = [
    /malla/i,
    /21 puntos/i,
    /silueta/i,
    /anillo/i,
    /háptica/i,
    /caché/i,
    /UTC-6/i,
    /Cámara didáctica/i,
    /Almacenamiento sin conexión/i,
    /Racha activa/i,
    /\bIA\b/,
  ];

  function collectStrings(value: unknown, out: string[] = []): string[] {
    if (typeof value === 'string') {
      out.push(value);
      return out;
    }
    if (Array.isArray(value)) {
      for (const item of value) collectStrings(item, out);
      return out;
    }
    if (value && typeof value === 'object') {
      for (const nested of Object.values(value as Record<string, unknown>)) {
        collectStrings(nested, out);
      }
    }
    return out;
  }

  test('los textos de Perfil y Ajustes usan lenguaje cercano y sin tecnicismos', () => {
    const visible = collectStrings({ PROFILE_COPY, SETTINGS_COPY });
    expect(visible.length).toBeGreaterThan(20);
    for (const text of visible) {
      for (const pattern of FORBIDDEN) {
        expect(text).not.toMatch(pattern);
      }
    }
    const allCopy = visible.join(' | ');
    expect(allCopy).toContain('Señas practicadas');
    expect(allCopy).toContain('Días seguidos');
    expect(allCopy).toContain('Tiempo dedicado');
    expect(allCopy).toContain('Respalda tu avance en la nube');
    expect(allCopy).toContain('Efecto espejo');
    expect(allCopy).toContain('Guía para colocar la mano');
    expect(allCopy).toContain('Puntos sobre tu mano');
    expect(allCopy).toContain('Tiempo para confirmar la seña');
    expect(allCopy).toContain('Tamaño de letra');
    expect(allCopy).toContain('Vibración');
    expect(allCopy).toContain('Recordatorio diario (6:30 p. m.)');
    expect(allCopy).toContain('Videos guardados');
    expect(allCopy).toContain('Descargar solo con Wi-Fi');
    expect(allCopy).toContain('Borrar videos guardados');
    expect(allCopy).toContain('comunidad Sorda');
    expect(allCopy).toContain('Ley N.° 675 (2009)');
  });
});
