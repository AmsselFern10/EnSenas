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
    const next: AppPreferences = {
      ...get().preferences,
      ...patch,
    };
    set({ preferences: next });
    await profileRepository.savePreferences(next, userId, isAuth);
  },

  setAllPreferences: (next) => {
    set({ preferences: next, hydrated: true });
  },
}));
