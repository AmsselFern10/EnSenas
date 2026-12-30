import { readJsonStorage, STORAGE_KEYS } from './asyncStorageKeys';

export interface SessionIdentityLike {
  mode?: string | null;
  userId?: string | null;
}

/**
 * Identificador estable de propiedad de datos locales (invitado o cuenta).
 * Los eventos de práctica y metadatos pendientes nunca se comparten entre dueños.
 */
export function buildSessionOwnerId(
  mode?: string | null,
  userId?: string | null,
): string {
  const cleanUserId = typeof userId === 'string' ? userId.trim() : '';
  if (mode === 'auth' && cleanUserId.length > 0) {
    return `auth:${cleanUserId}`;
  }
  if (mode === 'guest' && cleanUserId.length > 0) {
    return `guest:${cleanUserId}`;
  }
  return 'guest:anonymous';
}

export function buildOwnerIdFromSession(
  session: SessionIdentityLike | null | undefined,
): string {
  return buildSessionOwnerId(session?.mode, session?.userId);
}

export async function getActiveSessionOwnerId(): Promise<string> {
  const session = await readJsonStorage<SessionIdentityLike | null>(
    STORAGE_KEYS.USER_SESSION,
    null,
  );
  return buildOwnerIdFromSession(session);
}

let currentSessionEpoch = 0;

/**
 * Época lógica de sesión para descartar respuestas async de una cuenta anterior
 * después de cerrar sesión o cambiar de usuario.
 */
export function getSessionEpoch(): number {
  return currentSessionEpoch;
}

export function bumpSessionEpoch(): number {
  currentSessionEpoch += 1;
  return currentSessionEpoch;
}

type SessionNeedsReauthListener = () => void;
const needsReauthListeners = new Set<SessionNeedsReauthListener>();

export function onSessionNeedsReauth(
  listener: SessionNeedsReauthListener,
): () => void {
  needsReauthListeners.add(listener);
  return () => {
    needsReauthListeners.delete(listener);
  };
}

export function notifySessionNeedsReauth(): void {
  for (const listener of needsReauthListeners) {
    try {
      listener();
    } catch {
      // Un listener de sesión no debe romper el drenado offline.
    }
  }
}
