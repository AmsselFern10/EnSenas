import { useMemo } from 'react';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';
import { createAuthUseCases } from './authUseCases';

export function useAuthActions() {
  const session = useSessionStore((s) => s.session);
  const loading = useSessionStore((s) => s.loading);
  const migrating = useSessionStore((s) => s.migrating);
  const isOnline = useSyncStore((s) => s.isOnline);
  const pendingQueueCount = useSyncStore((s) => s.pendingQueueCount);

  const actions = useMemo(
    () =>
      createAuthUseCases({
        isOnline: () => useSyncStore.getState().isOnline,
        completeOnboarding: () => useSessionStore.getState().completeOnboarding(),
        enterAsGuest: () => useSessionStore.getState().enterAsGuest(),
        signInWithEmail: (email, password) =>
          useSessionStore.getState().signInWithEmail(email, password),
        signUpWithEmail: (alias, email, password) =>
          useSessionStore.getState().signUpWithEmail(alias, email, password),
        signInWithGoogle: () => useSessionStore.getState().signInWithGoogle(),
        sendPasswordReset: (email) =>
          useSessionStore.getState().sendPasswordReset(email),
        resendSignupConfirmation: (email) =>
          useSessionStore.getState().resendSignupConfirmation(email),
        migrateGuestProgress: () => useSessionStore.getState().migrateGuestProgress(),
        clearError: () => useSessionStore.getState().clearError(),
      }),
    [],
  );

  return {
    session,
    loading,
    migrating,
    isOnline,
    pendingQueueCount,
    ...actions,
  };
}
