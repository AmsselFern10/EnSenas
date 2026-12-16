import { create } from 'zustand';
import {
  authRepository,
  type LocalUserSession,
} from '@/data/repositories/authRepository';
import { dictionaryRepository } from '@/data/repositories/dictionaryRepository';
import { profileRepository } from '@/data/repositories/profileRepository';
import { syncRepository } from '@/data/repositories/syncRepository';
import { usePreferencesStore } from './usePreferencesStore';
import { useDictionaryStore } from './useDictionaryStore';
import { usePracticeStore } from './usePracticeStore';
import { useSyncStore } from './useSyncStore';

interface SessionState {
  session: LocalUserSession | null;
  onboardingSeen: boolean;
  hydrated: boolean;
  loading: boolean;
  error: string | null;
  hydrateSession: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
  enterAsGuest: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (alias: string, email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

async function migrateGuestProgressToAccount(userId: string): Promise<void> {
  try {
    await syncRepository.drainPracticeQueue();
    await useSyncStore.getState().refreshPendingCount();

    const [syncedFavs, syncedPrefs] = await Promise.all([
      dictionaryRepository.syncFavoritesFromCloud(userId),
      profileRepository.syncPreferencesFromCloud(userId),
    ]);

    useDictionaryStore.setState({ favorites: syncedFavs });
    usePreferencesStore.getState().setAllPreferences(syncedPrefs);
    await usePracticeStore.getState().refreshSummary(true);
  } catch {
    // Si falla la red durante la migración, @offline_sync_queue conserva todo intacto para reintento
  }
}

export const useSessionStore = create<SessionState>((set) => ({
  session: null,
  onboardingSeen: false,
  hydrated: false,
  loading: false,
  error: null,

  clearError: () => set({ error: null }),

  hydrateSession: async () => {
    const [seen, current] = await Promise.all([
      authRepository.getOnboardingSeen(),
      authRepository.refreshAuthStatusOfflineSafe(),
    ]);
    set({
      onboardingSeen: seen,
      session: current,
      hydrated: true,
    });
  },

  completeOnboarding: async () => {
    await authRepository.setOnboardingSeen(true);
    set({ onboardingSeen: true });
  },

  enterAsGuest: async () => {
    set({ loading: true, error: null });
    try {
      const guest = await authRepository.startGuestSession();
      set({ session: guest, loading: false });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Error al iniciar como invitado.',
      });
    }
  },

  signInWithEmail: async (email, password) => {
    set({ loading: true, error: null });
    try {
      const session = await authRepository.signInWithEmail(email, password);
      await migrateGuestProgressToAccount(session.userId);
      set({ session, loading: false });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'No fue posible iniciar sesión.',
      });
      throw err;
    }
  },

  signUpWithEmail: async (alias, email, password) => {
    set({ loading: true, error: null });
    try {
      const session = await authRepository.signUpWithEmail(alias, email, password);
      await migrateGuestProgressToAccount(session.userId);
      set({ session, loading: false });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'No fue posible crear la cuenta.',
      });
      throw err;
    }
  },

  signInWithGoogle: async () => {
    set({ loading: true, error: null });
    try {
      const session = await authRepository.signInWithGoogleOAuth();
      await migrateGuestProgressToAccount(session.userId);
      set({ session, loading: false });
    } catch (err) {
      set({
        loading: false,
        error:
          err instanceof Error ? err.message : 'No fue posible continuar con Google.',
      });
      throw err;
    }
  },

  sendPasswordReset: async (email) => {
    set({ loading: true, error: null });
    try {
      await authRepository.sendPasswordReset(email);
      set({ loading: false });
    } catch (err) {
      set({
        loading: false,
        error:
          err instanceof Error
            ? err.message
            : 'No fue posible enviar el correo de recuperación.',
      });
      throw err;
    }
  },

  signOut: async () => {
    set({ loading: true, error: null });
    await authRepository.signOut();
    const guest = await authRepository.getLocalSession();
    set({ session: guest, loading: false });
  },
}));
