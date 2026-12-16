import {
  readJsonStorage,
  STORAGE_KEYS,
  writeJsonStorage,
} from '@/data/local/asyncStorageKeys';
import { supabase } from '@/data/supabase/client';
import type {
  CameraHoldTimeMs,
  TemaApp,
  TextScale,
} from '@/data/supabase/types';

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
}

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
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
};

export const profileRepository = {
  async loadLocalPreferences(): Promise<AppPreferences> {
    const raw = await readJsonStorage<Partial<AppPreferences>>(
      STORAGE_KEYS.APP_PREFERENCES,
      DEFAULT_APP_PREFERENCES,
    );
    return {
      ...DEFAULT_APP_PREFERENCES,
      ...raw,
    };
  },

  async savePreferences(
    next: AppPreferences,
    userId: string | null,
    isAuth: boolean,
  ): Promise<AppPreferences> {
    await writeJsonStorage(STORAGE_KEYS.APP_PREFERENCES, next);
    if (isAuth && userId && supabase) {
      try {
        await supabase
          .from('preferencias_usuario')
          .upsert({ usuario_id: userId, ...next }, { onConflict: 'usuario_id' });
      } catch {
        // Mantiene preferencia local si falla la red
      }
    }
    return next;
  },

  async syncPreferencesFromCloud(userId: string): Promise<AppPreferences> {
    const local = await this.loadLocalPreferences();
    if (!supabase) return local;

    const { data, error } = await supabase
      .from('preferencias_usuario')
      .select('*')
      .eq('usuario_id', userId)
      .single();

    if (error || !data) {
      await this.savePreferences(local, userId, true);
      return local;
    }

    const merged: AppPreferences = {
      tema: data.tema,
      camera_mirror_mode: data.camera_mirror_mode,
      camera_ghost_overlay: data.camera_ghost_overlay,
      camera_show_landmarks: data.camera_show_landmarks,
      camera_hold_time_ms: data.camera_hold_time_ms,
      text_scale: data.text_scale,
      high_contrast: data.high_contrast,
      haptics_enabled: data.haptics_enabled,
      sound_effects_enabled: data.sound_effects_enabled,
      recordatorio_racha: data.recordatorio_racha,
    };
    await writeJsonStorage(STORAGE_KEYS.APP_PREFERENCES, merged);
    return merged;
  },

  async updateAlias(userId: string, alias: string): Promise<string> {
    const clean = alias.trim().slice(0, 40);
    if (!supabase) return clean;
    const { error } = await supabase
      .from('perfiles')
      .update({ alias: clean })
      .eq('id', userId);
    if (error) throw new Error(error.message);
    return clean;
  },
};
