import { STORAGE_KEYS } from './asyncStorageKeys';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Claves locales privadas de la sesión activa. Se purgan al cerrar sesión para
 * evitar que una cuenta siguiente herede o migre datos de la cuenta anterior.
 * Se preservan preferencias de accesibilidad, onboarding y catálogos públicos.
 */
export const PRIVATE_USER_STORAGE_KEYS: readonly string[] = [
  STORAGE_KEYS.PRACTICE_STATS,
  STORAGE_KEYS.PRACTICE_STATS_BACKUP,
  STORAGE_KEYS.FAVORITES_CACHE,
  STORAGE_KEYS.FAVORITES_PENDING_OPS,
  STORAGE_KEYS.FAILED_SIGNS_QUEUE,
  STORAGE_KEYS.CULTURAL_QUIZ_PROGRESS,
  STORAGE_KEYS.LESSON_PROGRESS,
  STORAGE_KEYS.OFFLINE_SYNC_QUEUE,
  STORAGE_KEYS.OFFLINE_SYNC_QUEUE_BACKUP,
  STORAGE_KEYS.OFFLINE_QUARANTINE_QUEUE,
  STORAGE_KEYS.OFFLINE_QUARANTINE_QUEUE_BACKUP,
  STORAGE_KEYS.FORUM_INTERACTIONS_CACHE,
  STORAGE_KEYS.AUTH_PENDING_RETURN_TO,
  STORAGE_KEYS.AUTH_PENDING_RECOVERY_URL,
  STORAGE_KEYS.APP_PREFERENCES_DIRTY,
  STORAGE_KEYS.APP_PREFERENCES_DIRTY_USER,
  STORAGE_KEYS.APP_PREFERENCES_UPDATED_AT,
];

export async function clearPrivateUserLocalData(): Promise<void> {
  const keys: string[] = [...PRIVATE_USER_STORAGE_KEYS];
  if (typeof AsyncStorage.getAllKeys === 'function') {
    try {
      const allKeys = await AsyncStorage.getAllKeys();
      const scopedQuizPrefix = `${STORAGE_KEYS.CULTURAL_QUIZ_PROGRESS}:`;
      const scopedLessonPrefix = `${STORAGE_KEYS.LESSON_PROGRESS}:`;
      for (const key of allKeys) {
        if (
          typeof key === 'string' &&
          (key.startsWith(scopedQuizPrefix) ||
            key.startsWith(scopedLessonPrefix))
        ) {
          keys.push(key);
        }
      }
    } catch {
      // Sin listado de claves disponible: se purgan al menos las conocidas.
    }
  }
  await Promise.allSettled(
    Array.from(new Set(keys)).map((key) =>
      AsyncStorage.removeItem(key).catch(() => {}),
    ),
  );
}
