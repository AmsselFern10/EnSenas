import { create } from 'zustand';
import {
  type AppPreferences,
  DEFAULT_APP_PREFERENCES,
  profileRepository,
} from '@/data/repositories/profileRepository';

interface PreferencesState {
  preferences: AppPreferences;
  hydrated: boolean;
  hydratePreferences: () => Promise<void>;
  updatePreference: (
    patch: Partial<AppPreferences>,
    userId: string | null,
    isAuth: boolean,
  ) => Promise<void>;
  setAllPreferences: (next: AppPreferences) => void;
}

export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  preferences: DEFAULT_APP_PREFERENCES,
  hydrated: false,

  hydratePreferences: async () => {
    const loaded = await profileRepository.loadLocalPreferences();
    set({ preferences: loaded, hydrated: true });
  },

  updatePreference: async (patch, userId, isAuth) => {
    const previous = get().preferences;
    const next: AppPreferences = {
      ...previous,
      ...patch,
    };
    set({ preferences: next });
    try {
      await profileRepository.savePreferences(next, userId, isAuth);
    } catch (err) {
      set({ preferences: previous });
      throw err;
    }
  },

  setAllPreferences: (next) => {
    set({ preferences: next, hydrated: true });
  },
}));
