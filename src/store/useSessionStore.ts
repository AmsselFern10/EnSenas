import { create } from 'zustand';
import {
  authRepository,
  type LocalUserSession,
} from '@/data/repositories/authRepository';
import { communityRepository } from '@/data/repositories/communityRepository';
import { dictionaryRepository } from '@/data/repositories/dictionaryRepository';
import { practiceRepository } from '@/data/repositories/practiceRepository';
import { profileRepository } from '@/data/repositories/profileRepository';
import { syncRepository } from '@/data/repositories/syncRepository';
import { lessonProgressRepository } from '@/features/practice/lessons/lessonProgressRepository';
import { clearPrivateUserLocalData } from '@/data/local/privateUserData';
import {
  readJsonStorage,
  STORAGE_KEYS,
  writeJsonStorage,
} from '@/data/local/asyncStorageKeys';
import {
  buildSessionOwnerId,
  bumpSessionEpoch,
  getSessionEpoch,
  onSessionNeedsReauth,
} from '@/data/local/sessionContext';
import {
  hydratePracticeFromSession,
  isPracticeHydratedFromSession,
  registerSessionSnapshotProvider,
  resetPracticeFromSession,
} from './sessionBridge';
import { usePreferencesStore } from './usePreferencesStore';
import { useDictionaryStore } from './useDictionaryStore';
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
  completeOAuthCallback: (callbackUrl: string) => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendSignupConfirmation: (email: string) => Promise<void>;
  migrateGuestProgress: () => Promise<boolean>;
  updateAlias: (alias: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

let migrationInFlight: { key: string; promise: Promise<boolean> } | null = null;

async function purgePreviousAccountLocalData(
  previousSession: LocalUserSession | null,
  nextUserId: string,
): Promise<void> {
  if (
    previousSession &&
    previousSession.mode === 'auth' &&
    previousSession.userId === nextUserId
  ) {
    return;
  }
  if (previousSession && previousSession.mode === 'guest') {
    // Invitado -> cuenta: se conserva su progreso para migrarlo.
    return;
  }
  if (!previousSession) {
    // Sesión previa ausente/corrupta: solo purgar si hay restos privados de
    // otra cuenta autenticada. Los datos legados de invitado se conservan
    // para la migración invitado -> cuenta.
    const nextOwner = buildSessionOwnerId('auth', nextUserId);
    const [queueRaw, favOpsRaw] = await Promise.all([
      readJsonStorage<unknown>(STORAGE_KEYS.OFFLINE_SYNC_QUEUE, []),
      readJsonStorage<unknown>(STORAGE_KEYS.FAVORITES_PENDING_OPS, []),
    ]);
    const queue = Array.isArray(queueRaw) ? queueRaw : [];
    const favOps = Array.isArray(favOpsRaw) ? favOpsRaw : [];
    const hasForeignAuthQueue = queue.some((raw) => {
      if (!raw || typeof raw !== 'object') return false;
      const owner = (raw as { owner_id?: unknown }).owner_id;
      return (
        typeof owner === 'string' &&
        owner.startsWith('auth:') &&
        owner !== nextOwner
      );
    });
    const hasForeignAuthFavorites = favOps.some((raw) => {
      if (!raw || typeof raw !== 'object') return false;
      const owner = (raw as { ownerId?: unknown }).ownerId;
      return (
        typeof owner === 'string' &&
        owner.startsWith('auth:') &&
        owner !== nextOwner
      );
    });
    if (!hasForeignAuthQueue && !hasForeignAuthFavorites) {
      return;
    }
  }
  // Cuenta A → Cuenta B sin signOut previo: nunca migrar ni reutilizar datos de A.
  useSyncStore.getState().cancelAndReset();
  syncRepository.cancelPendingWork();
  await clearPrivateUserLocalData().catch(() => {});
  await communityRepository.clearPrivateForumCache().catch(() => {});
  resetPracticeFromSession();
  useDictionaryStore.getState().resetPrivateState();
}

async function migrateGuestProgressToAccount(
  userId: string,
  previousGuestUserId?: string | null,
  expectedEpoch?: number,
): Promise<boolean> {
  if (!userId) return false;
  const startEpoch = expectedEpoch ?? getSessionEpoch();
  const migrationKey = `${startEpoch}:${userId}`;
  if (migrationInFlight && migrationInFlight.key === migrationKey) {
    return migrationInFlight.promise;
  }
  const isCurrent = () => startEpoch === getSessionEpoch();

  let promise!: Promise<boolean>;
  promise = (async () => {
    const targetOwner = buildSessionOwnerId('auth', userId);
    let migrationComplete = false;
    try {
      if (previousGuestUserId) {
        const guestOwner = buildSessionOwnerId('guest', previousGuestUserId);
        await syncRepository
          .adoptPracticeQueueOwner(guestOwner, targetOwner)
          .catch(() => 0);
      }
      if (!isCurrent()) return false;

      let drainRemaining = 1;
      try {
        const drainResult = await syncRepository.drainPracticeQueue(targetOwner);
        drainRemaining = drainResult.remainingCount;
      } catch {
        drainRemaining = 1;
      }
      if (!isCurrent()) return false;

      try {
        await practiceRepository.migrateGuestCulturalQuizProgress(userId);
      } catch {
        // El quiz de invitado se conserva para reintento, sin bloquear el login.
      }
      try {
        await lessonProgressRepository.migrateGuestLessonProgress(userId);
      } catch {
        // El progreso de lecciones de invitado se conserva para reintento.
      }
      if (!isCurrent()) return false;

      const [favResult, prefResult] = await Promise.allSettled([
        dictionaryRepository.syncFavoritesFromCloud(userId),
        profileRepository.syncPreferencesFromCloud(userId),
      ]);
      if (!isCurrent()) return false;
      if (favResult.status === 'fulfilled') {
        useDictionaryStore.setState({ favorites: favResult.value });
      }
      if (prefResult.status === 'fulfilled') {
        usePreferencesStore.getState().setAllPreferences(prefResult.value);
      }

      // Rehidrata stats, cola de repaso y quiz cultural bajo la cuenta nueva.
      await hydratePracticeFromSession(true, userId).catch(() => {});
      if (!isCurrent()) return false;
      await useSyncStore
        .getState()
        .refreshPendingCount()
        .catch(() => {});
      migrationComplete = drainRemaining === 0 && isCurrent();
      return migrationComplete;
    } catch {
      // Si falla la red o una parte, la cola local se conserva para reintento.
      if (isCurrent()) {
        try {
          await hydratePracticeFromSession(true, userId).catch(() => {});
        } catch {
          // Sin cambios adicionales
        }
      }
      return false;
    } finally {
      // La referencia se compara en tiempo de ejecución tras asignarse abajo.
      if (migrationInFlight && migrationInFlight.promise === promise) {
        migrationInFlight = null;
      }
    }
  })();

  migrationInFlight = { key: migrationKey, promise };
  return promise;
}

onSessionNeedsReauth(() => {
  const current = useSessionStore.getState().session;
  if (!current || current.mode !== 'auth' || current.needsReauth) return;
  const degraded: LocalUserSession = { ...current, needsReauth: true };
  useSessionStore.setState({ session: degraded });
  void writeJsonStorage(STORAGE_KEYS.USER_SESSION, degraded).catch(() => {});
});

export const useSessionStore = create<SessionState>((set, get) => ({
  session: null,
  onboardingSeen: false,
  hydrated: false,
  loading: false,
  migrating: false,
  error: null,

  clearError: () => set({ error: null }),

  hydrateSession: async () => {
    bumpSessionEpoch();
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
    bumpSessionEpoch();
    set({ loading: true, error: null });
    try {
      const guest = await authRepository.startGuestSession();
      set({ session: guest, loading: false });
      if (!isPracticeHydratedFromSession()) {
        await hydratePracticeFromSession(false, guest.userId).catch(() => {});
      }
      await useSyncStore
        .getState()
        .refreshPendingCount()
        .catch(() => {});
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
    const epoch = bumpSessionEpoch();
    const previousSession = get().session;
    set({ loading: true, migrating: true, error: null });
    try {
      const session = await authRepository.signInWithEmail(email, password);
      if (epoch !== getSessionEpoch()) return;
      await purgePreviousAccountLocalData(previousSession, session.userId);
      await migrateGuestProgressToAccount(
        session.userId,
        previousSession?.mode === 'guest' ? previousSession.userId : null,
        epoch,
      );
      if (epoch !== getSessionEpoch()) return;
      set({ session, loading: false, migrating: false });
    } catch (err) {
      if (epoch !== getSessionEpoch()) return;
      set({
        loading: false,
        migrating: false,
        error: err instanceof Error ? err.message : 'No fue posible iniciar sesión.',
      });
      throw err;
    }
  },

  signUpWithEmail: async (alias, email, password) => {
    const epoch = bumpSessionEpoch();
    const previousSession = get().session;
    set({ loading: true, migrating: true, error: null });
    try {
      const session = await authRepository.signUpWithEmail(alias, email, password);
      if (epoch !== getSessionEpoch()) return;
      await purgePreviousAccountLocalData(previousSession, session.userId);
      await migrateGuestProgressToAccount(
        session.userId,
        previousSession?.mode === 'guest' ? previousSession.userId : null,
        epoch,
      );
      if (epoch !== getSessionEpoch()) return;
      set({ session, loading: false, migrating: false });
    } catch (err) {
      if (epoch !== getSessionEpoch()) return;
      set({
        loading: false,
        migrating: false,
        error: err instanceof Error ? err.message : 'No fue posible crear la cuenta.',
      });
      throw err;
    }
  },

  signInWithGoogle: async () => {
    const epoch = bumpSessionEpoch();
    const previousSession = get().session;
    set({ loading: true, migrating: true, error: null });
    try {
      const session = await authRepository.signInWithGoogleOAuth();
      if (epoch !== getSessionEpoch()) return;
      await purgePreviousAccountLocalData(previousSession, session.userId);
      await migrateGuestProgressToAccount(
        session.userId,
        previousSession?.mode === 'guest' ? previousSession.userId : null,
        epoch,
      );
      if (epoch !== getSessionEpoch()) return;
      set({ session, loading: false, migrating: false });
    } catch (err) {
      if (epoch !== getSessionEpoch()) return;
      set({
        loading: false,
        migrating: false,
        error:
          err instanceof Error ? err.message : 'No fue posible continuar con Google.',
      });
      throw err;
    }
  },

  completeOAuthCallback: async (callbackUrl) => {
    const epoch = bumpSessionEpoch();
    const previousSession = get().session;
    set({ loading: true, migrating: true, error: null });
    try {
      const session = await authRepository.completeOAuthCallbackUrl(callbackUrl);
      if (!session) {
        if (epoch === getSessionEpoch()) {
          set({ loading: false, migrating: false });
        }
        return false;
      }
      if (epoch !== getSessionEpoch()) return false;
      await purgePreviousAccountLocalData(previousSession, session.userId);
      await migrateGuestProgressToAccount(
        session.userId,
        previousSession?.mode === 'guest' ? previousSession.userId : null,
        epoch,
      );
      if (epoch !== getSessionEpoch()) return false;
      set({ session, loading: false, migrating: false });
      return true;
    } catch (err) {
      if (epoch === getSessionEpoch()) {
        set({
          loading: false,
          migrating: false,
          error:
            err instanceof Error
              ? err.message
              : 'No fue posible completar el acceso con Google.',
        });
      }
      return false;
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

  resendSignupConfirmation: async (email) => {
    set({ loading: true, error: null });
    try {
      await authRepository.resendSignupConfirmation(email);
      set({ loading: false });
    } catch (err) {
      set({
        loading: false,
        error:
          err instanceof Error
            ? err.message
            : 'No fue posible reenviar el correo de confirmación.',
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
      return await migrateGuestProgressToAccount(
        current.userId,
        null,
        getSessionEpoch(),
      );
    } finally {
      set({ migrating: false });
    }
  },

  updateAlias: async (alias) => {
    const current = get().session;
    if (!current || current.mode !== 'auth') return;
    const cleanAlias = await profileRepository.updateAlias(current.userId, alias);
    if (get().session?.userId !== current.userId) return;
    const updated = await authRepository.updateLocalAlias(
      cleanAlias,
      current.userId,
    );
    if (get().session?.userId !== current.userId) return;
    set({
      session: updated ?? { ...current, alias: cleanAlias },
    });
  },

  signOut: async () => {
    bumpSessionEpoch();
    set({ loading: true, error: null });
    useSyncStore.getState().cancelAndReset();
    syncRepository.cancelPendingWork();
    await authRepository.signOut();
    resetPracticeFromSession();
    useDictionaryStore.getState().resetPrivateState();
    useSyncStore.getState().cancelAndReset();
    set({ session: null, loading: false, migrating: false, error: null });
  },
}));

registerSessionSnapshotProvider(() => useSessionStore.getState().session);
