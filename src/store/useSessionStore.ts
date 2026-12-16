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
  migrating: boolean;
  error: string | null;
  hydrateSession: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
  enterAsGuest: () => Promise<LocalUserSession | null>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (alias: string, email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  migrateGuestProgress: () => Promise<boolean>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

let migrationInFlight: Promise<boolean> | null = null;

async function migrateGuestProgressToAccount(userId: string): Promise<boolean> {
  if (!userId) return false;
  if (migrationInFlight) {
    return migrationInFlight;
  }

  migrationInFlight = (async () => {
    try {
      const drainResult = await syncRepository.drainPracticeQueue();
      await useSyncStore.getState().refreshPendingCount();

      const [syncedFavs, syncedPrefs] = await Promise.all([
        dictionaryRepository.syncFavoritesFromCloud(userId),
        profileRepository.syncPreferencesFromCloud(userId),
      ]);

      useDictionaryStore.setState({ favorites: syncedFavs });
      usePreferencesStore.getState().setAllPreferences(syncedPrefs);
      await usePracticeStore.getState().refreshSummary(true);
      return drainResult.remainingCount === 0;
    } catch {
      // Si falla la red durante la migración, @offline_sync_queue conserva todo intacto para reintento
      return false;
    } finally {
      migrationInFlight = null;
    }
  })();

  return migrationInFlight;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  session: null,
  onboardingSeen: false,
  hydrated: false,
  loading: false,
  migrating: false,
  error: null,

  clearError: () => set({ error: null }),

  hydrateSession: async () => {
    try {
      const [seen, current] = await Promise.all([
        authRepository.getOnboardingSeen(),
        authRepository.refreshAuthStatusOfflineSafe(),
      ]);
      set({
        onboardingSeen: seen,
        session: current,
        hydrated: true,
      });
    } catch {
      set({
        onboardingSeen: false,
        session: null,
        hydrated: true,
      });
    }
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
      return guest;
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Error al iniciar como invitado.',
      });
      return null;
    }
  },

  signInWithEmail: async (email, password) => {
    set({ loading: true, migrating: true, error: null });
    try {
      const session = await authRepository.signInWithEmail(email, password);
      await migrateGuestProgressToAccount(session.userId);
      set({ session, loading: false, migrating: false });
    } catch (err) {
      set({
        loading: false,
        migrating: false,
        error: err instanceof Error ? err.message : 'No fue posible iniciar sesión.',
      });
      throw err;
    }
  },

  signUpWithEmail: async (alias, email, password) => {
    set({ loading: true, migrating: true, error: null });
    try {
      const session = await authRepository.signUpWithEmail(alias, email, password);
      await migrateGuestProgressToAccount(session.userId);
      set({ session, loading: false, migrating: false });
    } catch (err) {
      set({
        loading: false,
        migrating: false,
        error: err instanceof Error ? err.message : 'No fue posible crear la cuenta.',
      });
      throw err;
    }
  },

  signInWithGoogle: async () => {
    set({ loading: true, migrating: true, error: null });
    try {
      const session = await authRepository.signInWithGoogleOAuth();
      await migrateGuestProgressToAccount(session.userId);
      set({ session, loading: false, migrating: false });
    } catch (err) {
      set({
        loading: false,
        migrating: false,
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

  migrateGuestProgress: async () => {
    const current = get().session;
    if (!current || current.mode !== 'auth' || current.needsReauth) {
      return false;
    }
    set({ migrating: true });
    try {
      return await migrateGuestProgressToAccount(current.userId);
    } finally {
      set({ migrating: false });
    }
  },

  signOut: async () => {
    set({ loading: true, error: null });
    await authRepository.signOut();
    const guest = await authRepository.getLocalSession();
    set({ session: guest, loading: false, migrating: false });
  },
}));
