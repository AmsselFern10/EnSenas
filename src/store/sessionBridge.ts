import type { LocalUserSession } from '@/data/repositories/authRepository';

export interface PracticeLifecycleHandlers {
  resetForSignOut: () => void;
  isHydrated: () => boolean;
  hydratePractice: (isAuth: boolean, userId?: string | null) => Promise<void>;
  refreshSummary?: (isAuth: boolean) => Promise<void>;
}

let sessionSnapshotProvider: (() => LocalUserSession | null) | null = null;
let practiceLifecycleHandlers: PracticeLifecycleHandlers | null = null;

/**
 * Puente ligero sin imports de stores para romper la dependencia circular
 * `useSessionStore ↔ usePracticeStore`.
 */
export function registerSessionSnapshotProvider(
  provider: () => LocalUserSession | null,
): void {
  sessionSnapshotProvider = provider;
}

export function getSessionSnapshot(): LocalUserSession | null {
  return sessionSnapshotProvider ? sessionSnapshotProvider() : null;
}

export function registerPracticeLifecycleHandlers(
  handlers: PracticeLifecycleHandlers,
): void {
  practiceLifecycleHandlers = handlers;
}

export function resetPracticeFromSession(): void {
  practiceLifecycleHandlers?.resetForSignOut();
}

export function isPracticeHydratedFromSession(): boolean {
  return practiceLifecycleHandlers ? practiceLifecycleHandlers.isHydrated() : false;
}

export async function hydratePracticeFromSession(
  isAuth: boolean,
  userId?: string | null,
): Promise<void> {
  if (!practiceLifecycleHandlers) return;
  await practiceLifecycleHandlers.hydratePractice(isAuth, userId);
}

export async function refreshPracticeSummaryFromSync(
  isAuth: boolean,
): Promise<void> {
  if (!practiceLifecycleHandlers?.refreshSummary) return;
  await practiceLifecycleHandlers.refreshSummary(isAuth);
}
