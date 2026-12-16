import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Claves oficiales de AsyncStorage (Plan_Desarrollo_Paso_a_Paso_MVP.md Fase 3 y Diagramas BD §5).
 */
export const STORAGE_KEYS = {
  USER_SESSION: '@ensenas_user_session',
  APP_PREFERENCES: '@app_preferences',
  DICTIONARY_CACHE: '@dictionary_cache',
  FAVORITES_CACHE: '@favorites_cache',
  FAILED_SIGNS_QUEUE: '@failed_signs_queue',
  CULTURAL_QUIZ_PROGRESS: '@cultural_quiz_progress',
  OFFLINE_SYNC_QUEUE: '@offline_sync_queue',
  OFFLINE_QUARANTINE_QUEUE: '@offline_quarantine_queue',
  FORUM_RECENT_CACHE: '@forum_recent_cache',
  DIRECTORY_CACHE: '@directory_cache',
  FAQ_LOCAL: '@faq_local',
  RECURSOS_CACHE: '@recursos_cache',
  PRACTICE_STATS: '@practice_stats',
  ONBOARDING_SEEN: '@onboarding_seen',
  ULTIMA_SYNC: '@ultima_sync',
  LRU_MEDIA_INDEX: '@lru_media_index',
  ACTIVE_MODEL_META: '@active_model_meta',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

/**
 * Lee y parsea JSON de AsyncStorage de forma resiliente: ante datos corruptos
 * devuelve el valor de respaldo sin provocar caídas.
 */
export async function readJsonStorage<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function writeJsonStorage<T>(key: string, value: T): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

export async function removeStorageItem(key: string): Promise<void> {
  await AsyncStorage.removeItem(key);
}
