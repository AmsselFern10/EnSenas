import {
  readJsonStorage,
  removeStorageItem,
  STORAGE_KEYS,
  writeJsonStorage,
} from '@/data/local/asyncStorageKeys';
import { supabase } from '@/data/supabase/client';
import { withQueryTimeout } from '@/data/supabase/queryTimeout';
import type {
  CameraHoldTimeMs,
  TemaApp,
  TextScale,
} from '@/data/supabase/types';
import { normalizeAliasText } from '@/utils/aliasText';
import { getSessionEpoch } from '@/data/local/sessionContext';

export interface AppPreferences {
  tema: TemaApp;
  camera_mirror_mode: boolean;
  camera_ghost_overlay: boolean;
  camera_show_landmarks: boolean;
  camera_hold_time_ms: CameraHoldTimeMs;
  text_scale: TextScale;
  high_contrast: boolean;
  haptics_enabled: boolean;
  sound_effects_enabled: boolean;
  recordatorio_racha: boolean;
  /**
   * Preferencia local (no existe columna en preferencias_usuario):
   * se conserva en @app_preferences y nunca se envía a la nube.
   */
  wifi_only_downloads?: boolean;
}

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  tema: 'SISTEMA',
  camera_mirror_mode: true,
  camera_ghost_overlay: true,
  camera_show_landmarks: true,
  camera_hold_time_ms: 1500,
  text_scale: 'NORMAL',
  high_contrast: false,
  haptics_enabled: false,
  sound_effects_enabled: false,
  recordatorio_racha: false,
  wifi_only_downloads: true,
};

export type ProfileRepositoryErrorCode =
  | 'ALIAS_INVALID'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'VALIDATION'
  | 'RATE_LIMIT'
  | 'SERVER'
  | 'NETWORK'
  | 'UNKNOWN';

export class ProfileRepositoryError extends Error {
  readonly code: ProfileRepositoryErrorCode;

  constructor(code: ProfileRepositoryErrorCode, message: string) {
    super(message);
    this.name = 'ProfileRepositoryError';
    this.code = code;
  }
}

function isTemaApp(value: unknown): value is TemaApp {
  return value === 'SISTEMA' || value === 'CLARO' || value === 'OSCURO';
}

function isTextScale(value: unknown): value is TextScale {
  return (
    value === 'NORMAL' || value === 'GRANDE' || value === 'EXTRA_GRANDE'
  );
}

function isCameraHoldTime(value: unknown): value is CameraHoldTimeMs {
  return value === 350 || value === 1000 || value === 1500 || value === 2000;
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/**
 * Valida tipos en runtime para tolerar JSON malformado pero parseable sin
 * romper `scaleFont` ni los switches de Ajustes.
 */
export function sanitizePreferences(raw: unknown): AppPreferences {
  const source =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  return {
    tema: isTemaApp(source.tema) ? source.tema : DEFAULT_APP_PREFERENCES.tema,
    camera_mirror_mode: readBoolean(
      source.camera_mirror_mode,
      DEFAULT_APP_PREFERENCES.camera_mirror_mode,
    ),
    camera_ghost_overlay: readBoolean(
      source.camera_ghost_overlay,
      DEFAULT_APP_PREFERENCES.camera_ghost_overlay,
    ),
    camera_show_landmarks: readBoolean(
      source.camera_show_landmarks,
      DEFAULT_APP_PREFERENCES.camera_show_landmarks,
    ),
    camera_hold_time_ms: isCameraHoldTime(source.camera_hold_time_ms)
      ? source.camera_hold_time_ms
      : DEFAULT_APP_PREFERENCES.camera_hold_time_ms,
    text_scale: isTextScale(source.text_scale)
      ? source.text_scale
      : DEFAULT_APP_PREFERENCES.text_scale,
    high_contrast: readBoolean(
      source.high_contrast,
      DEFAULT_APP_PREFERENCES.high_contrast,
    ),
    haptics_enabled: readBoolean(
      source.haptics_enabled,
      DEFAULT_APP_PREFERENCES.haptics_enabled,
    ),
    sound_effects_enabled: readBoolean(
      source.sound_effects_enabled,
      DEFAULT_APP_PREFERENCES.sound_effects_enabled,
    ),
    recordatorio_racha: readBoolean(
      source.recordatorio_racha,
      DEFAULT_APP_PREFERENCES.recordatorio_racha,
    ),
    wifi_only_downloads: readBoolean(
      source.wifi_only_downloads,
      DEFAULT_APP_PREFERENCES.wifi_only_downloads ?? true,
    ),
  };
}

const PREFERENCES_SELECT =
  'tema, camera_mirror_mode, camera_ghost_overlay, camera_show_landmarks, camera_hold_time_ms, text_scale, high_contrast, haptics_enabled, sound_effects_enabled, recordatorio_racha, updated_at';
const PROFILE_QUERY_TIMEOUT_MS = 8_000;

const GUEST_PREFERENCES_OWNER = 'guest';

async function isLocalPreferencesDirty(): Promise<boolean> {
  const raw = await readJsonStorage<unknown>(
    STORAGE_KEYS.APP_PREFERENCES_DIRTY,
    false,
  );
  return raw === true;
}

async function getLocalPreferencesDirtyOwner(): Promise<string | null> {
  const raw = await readJsonStorage<unknown>(
    STORAGE_KEYS.APP_PREFERENCES_DIRTY_USER,
    null,
  );
  if (typeof raw !== 'string') return null;
  const clean = raw.trim();
  return clean.length > 0 ? clean : null;
}

async function clearLocalPreferencesDirty(
  expectedOwner?: string | null,
): Promise<void> {
  if (expectedOwner !== undefined) {
    const currentOwner = await getLocalPreferencesDirtyOwner();
    if (currentOwner !== null && currentOwner !== expectedOwner) {
      return;
    }
  }
  await writeJsonStorage(STORAGE_KEYS.APP_PREFERENCES_DIRTY, false);
  await removeStorageItem(STORAGE_KEYS.APP_PREFERENCES_DIRTY_USER).catch(
    () => {},
  );
}

async function upsertCloudPreferences(
  userId: string,
  prefs: AppPreferences,
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const result = await withQueryTimeout(
      supabase.from('preferencias_usuario').upsert(
        {
          usuario_id: userId,
          tema: prefs.tema,
          camera_mirror_mode: prefs.camera_mirror_mode,
          camera_ghost_overlay: prefs.camera_ghost_overlay,
          camera_show_landmarks: prefs.camera_show_landmarks,
          camera_hold_time_ms: prefs.camera_hold_time_ms,
          text_scale: prefs.text_scale,
          high_contrast: prefs.high_contrast,
          haptics_enabled: prefs.haptics_enabled,
          sound_effects_enabled: prefs.sound_effects_enabled,
          recordatorio_racha: prefs.recordatorio_racha,
        },
        { onConflict: 'usuario_id' },
      ),
      PROFILE_QUERY_TIMEOUT_MS,
    );
    return !result.error;
  } catch {
    return false;
  }
}

function mapAliasUpdateError(error: {
  code?: string | null;
  message?: string | null;
  status?: number | null;
}): ProfileRepositoryError {
  const code = typeof error.code === 'string' ? error.code : '';
  const message = typeof error.message === 'string' ? error.message : '';
  const status =
    typeof error.status === 'number' && Number.isFinite(error.status)
      ? error.status
      : null;
  const normalized = message.toLowerCase();

  if (
    status === 401 ||
    code === 'PGRST301' ||
    normalized.includes('jwt expired') ||
    normalized.includes('invalid jwt') ||
    normalized.includes('401') ||
    normalized.includes('unauthorized')
  ) {
    return new ProfileRepositoryError(
      'UNAUTHORIZED',
      'Tu sesión expiró. Vuelve a iniciar sesión para cambiar tu nombre visible.',
    );
  }
  if (
    status === 403 ||
    code === '42501' ||
    normalized.includes('row-level security') ||
    normalized.includes('permission denied') ||
    normalized.includes('403') ||
    normalized.includes('forbidden')
  ) {
    return new ProfileRepositoryError(
      'FORBIDDEN',
      'No tienes permiso para cambiar este nombre visible.',
    );
  }
  if (
    status === 429 ||
    normalized.includes('429') ||
    normalized.includes('rate limit') ||
    normalized.includes('too many requests')
  ) {
    return new ProfileRepositoryError(
      'RATE_LIMIT',
      'Hiciste varios intentos seguidos. Espera un momento antes de volver a intentar.',
    );
  }
  if (
    (status !== null && status >= 500) ||
    normalized.includes('500') ||
    normalized.includes('502') ||
    normalized.includes('503') ||
    normalized.includes('service unavailable') ||
    normalized.includes('internal server error')
  ) {
    return new ProfileRepositoryError(
      'SERVER',
      'El servicio no está disponible en este momento. Inténtalo de nuevo más tarde.',
    );
  }
  if (
    code === '23514' ||
    normalized.includes('check constraint') ||
    normalized.includes('alias')
  ) {
    return new ProfileRepositoryError(
      'VALIDATION',
      'Tu nombre visible no cumple las reglas. Revísalo: debe tener entre 2 y 40 caracteres.',
    );
  }
  return new ProfileRepositoryError(
    'UNKNOWN',
    'No pudimos actualizar tu nombre visible. Intenta de nuevo en unos momentos.',
  );
}

export const profileRepository = {
  async loadLocalPreferences(): Promise<AppPreferences> {
    const raw = await readJsonStorage<unknown>(
      STORAGE_KEYS.APP_PREFERENCES,
      DEFAULT_APP_PREFERENCES,
    );
    return sanitizePreferences(raw);
  },

  async savePreferences(
    next: AppPreferences,
    userId: string | null,
    isAuth: boolean,
  ): Promise<AppPreferences> {
    const clean = sanitizePreferences(next);
    const cleanUserId =
      isAuth && typeof userId === 'string' ? userId.trim() : '';
    const owner = cleanUserId || GUEST_PREFERENCES_OWNER;
    await writeJsonStorage(STORAGE_KEYS.APP_PREFERENCES, clean);
    await writeJsonStorage(STORAGE_KEYS.APP_PREFERENCES_DIRTY, true);
    await writeJsonStorage(STORAGE_KEYS.APP_PREFERENCES_DIRTY_USER, owner);
    await writeJsonStorage(
      STORAGE_KEYS.APP_PREFERENCES_UPDATED_AT,
      new Date().toISOString(),
    );
    if (cleanUserId && supabase) {
      const uploaded = await upsertCloudPreferences(cleanUserId, clean);
      if (uploaded) {
        await clearLocalPreferencesDirty(owner);
      }
    }
    return clean;
  },

  async syncPreferencesFromCloud(userId: string): Promise<AppPreferences> {
    const epoch = getSessionEpoch();
    const cleanUserId = typeof userId === 'string' ? userId.trim() : '';
    if (!cleanUserId) return this.loadLocalPreferences();
    const local = await this.loadLocalPreferences();
    if (!supabase) return local;

    try {
      const dirty = await isLocalPreferencesDirty();
      const dirtyOwner = dirty ? await getLocalPreferencesDirtyOwner() : null;
      let hadForeignDirty = false;
      let hadGuestDirty = false;

      if (dirty) {
        if (dirtyOwner === cleanUserId) {
          // Cambios pendientes de esta misma cuenta: no se pisan; syncNow los sube.
          return local;
        }
        if (dirtyOwner === GUEST_PREFERENCES_OWNER) {
          hadGuestDirty = true;
        } else {
          // Pendientes sin dueño o de otra cuenta: no deben viajar a esta cuenta
          // ni bloquear su lectura de la nube.
          await clearLocalPreferencesDirty(dirtyOwner);
          hadForeignDirty = true;
        }
      }

      const { data, error } = await withQueryTimeout(
        supabase
          .from('preferencias_usuario')
          .select(PREFERENCES_SELECT)
          .eq('usuario_id', cleanUserId)
          .maybeSingle(),
        PROFILE_QUERY_TIMEOUT_MS,
      );

      if (error) {
        return local;
      }

      if (!data) {
        // Sin fila en nube: solo la rama de invitado (Escenario A) sube sus preferencias.
        if (hadGuestDirty) {
          const uploaded = await upsertCloudPreferences(cleanUserId, local);
          if (uploaded) {
            await clearLocalPreferencesDirty(dirtyOwner);
          }
        }
        return local;
      }

      const remoteUpdatedAtMs =
        typeof (data as { updated_at?: unknown }).updated_at === 'string'
          ? Date.parse((data as { updated_at: string }).updated_at)
          : NaN;
      const localUpdatedAtRaw = await readJsonStorage<unknown>(
        STORAGE_KEYS.APP_PREFERENCES_UPDATED_AT,
        null,
      );
      const localUpdatedAtMs =
        typeof localUpdatedAtRaw === 'string'
          ? Date.parse(localUpdatedAtRaw)
          : NaN;

      if (hadGuestDirty) {
        const guestIsNewer =
          !Number.isFinite(remoteUpdatedAtMs) ||
          (Number.isFinite(localUpdatedAtMs) &&
            localUpdatedAtMs > remoteUpdatedAtMs);
        if (guestIsNewer) {
          const uploaded = await upsertCloudPreferences(cleanUserId, local);
          if (uploaded) {
            await clearLocalPreferencesDirty(dirtyOwner);
          }
          return local;
        }
        // La nube es más reciente: aplicar preferencias remotas y limpiar marca dirty.
        await clearLocalPreferencesDirty(dirtyOwner);
      } else if (
        !hadForeignDirty &&
        Number.isFinite(localUpdatedAtMs) &&
        Number.isFinite(remoteUpdatedAtMs) &&
        localUpdatedAtMs > remoteUpdatedAtMs
      ) {
        // Las preferencias locales son más recientes que las de la nube:
        // evitar sobrescribirlas con datos antiguos y sincronizar hacia arriba.
        const uploaded = await upsertCloudPreferences(cleanUserId, local);
        if (uploaded) {
          await clearLocalPreferencesDirty(cleanUserId);
        }
        return local;
      }

      const merged = sanitizePreferences({
        ...data,
        wifi_only_downloads:
          local.wifi_only_downloads ?? DEFAULT_APP_PREFERENCES.wifi_only_downloads,
      });
      if (epoch !== getSessionEpoch()) {
        return this.loadLocalPreferences();
      }
      await writeJsonStorage(STORAGE_KEYS.APP_PREFERENCES, merged);
      return merged;
    } catch {
      return local;
    }
  },

  async syncPendingPreferences(): Promise<boolean> {
    if (!supabase) return false;
    try {
      const activeSession = await readJsonStorage<{
        mode?: string;
        userId?: string | null;
      } | null>(STORAGE_KEYS.USER_SESSION, null);
      const activeUserId =
        activeSession?.mode === 'auth' &&
        typeof activeSession.userId === 'string'
          ? activeSession.userId.trim()
          : '';
      // Si hay una sesión de invitado activa, nunca se suben preferencias.
      if (activeSession && !activeUserId) return false;
      const dirty = await isLocalPreferencesDirty();
      if (!dirty) return false;
      const owner = await getLocalPreferencesDirtyOwner();
      if (!owner) return false;

      let targetUserId: string;
      if (activeUserId) {
        // Solo preferencias de la cuenta activa o de invitado migrables.
        if (owner !== activeUserId && owner !== GUEST_PREFERENCES_OWNER) {
          return false;
        }
        targetUserId = activeUserId;
      } else {
        if (owner === GUEST_PREFERENCES_OWNER) return false;
        // Compatibilidad con llamadas sin sesión local explícita (p. ej. pruebas
        // de sincronización): el dueño registrado define el destino.
        targetUserId = owner;
      }

      const local = await this.loadLocalPreferences();
      const uploaded = await upsertCloudPreferences(targetUserId, local);
      if (uploaded) {
        await clearLocalPreferencesDirty(owner);
      }
      return uploaded;
    } catch {
      return false;
    }
  },

  async isLocalPreferencesDirty(): Promise<boolean> {
    return isLocalPreferencesDirty();
  },

  async updateAlias(userId: string, alias: string): Promise<string> {
    const clean = normalizeAliasText(alias);
    if (clean.length < 2) {
      throw new ProfileRepositoryError(
        'ALIAS_INVALID',
        'Tu nombre visible debe tener al menos 2 caracteres.',
      );
    }
    if (clean.length > 40) {
      throw new ProfileRepositoryError(
        'ALIAS_INVALID',
        'Tu nombre visible no puede superar los 40 caracteres.',
      );
    }
    if (!supabase) return clean;

    try {
      const result = await withQueryTimeout(
        supabase
          .from('perfiles')
          .update({ alias: clean })
          .eq('id', userId),
        PROFILE_QUERY_TIMEOUT_MS,
      );
      if (result.error) {
        throw mapAliasUpdateError(result.error);
      }
      return clean;
    } catch (err) {
      if (err instanceof ProfileRepositoryError) {
        throw err;
      }
      if (
        err instanceof Error &&
        (err.name === 'QueryTimeoutError' ||
          /network|fetch|timeout|conexi/i.test(err.message))
      ) {
        throw new ProfileRepositoryError(
          'NETWORK',
          'Sin conexión o tiempo agotado al guardar tu nombre visible.',
        );
      }
      throw new ProfileRepositoryError(
        'UNKNOWN',
        'No pudimos actualizar tu nombre visible. Intenta de nuevo en unos momentos.',
      );
    }
  },
};
