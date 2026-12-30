import { useEffect, useState } from 'react';
import type { LocalUserSession } from '@/data/repositories/authRepository';
import { useSessionStore } from '@/store/useSessionStore';

export type StartupRouteTarget = '/(auth)/onboarding' | '/(auth)/access' | '/(tabs)';

export interface StartupRouteInput {
  hydrated: boolean;
  onboardingSeen: boolean;
  session: Pick<LocalUserSession, 'mode' | 'userId' | 'needsReauth'> | null;
}

/**
 * Resuelve de forma pura la ruta inicial según @onboarding_seen y @ensenas_user_session.
 * Nunca expulsa a usuarios con sesión local (incluso si needsReauth === true sin red).
 */
export function resolveInitialRoute(
  input: Pick<StartupRouteInput, 'onboardingSeen' | 'session'>,
): StartupRouteTarget {
  if (!input.onboardingSeen) {
    return '/(auth)/onboarding';
  }
  if (!input.session) {
    return '/(auth)/access';
  }
  return '/(tabs)';
}

export function resolveStartupRouteState(
  input: StartupRouteInput,
): StartupRouteTarget | null {
  if (!input.hydrated) {
    return null;
  }
  return resolveInitialRoute(input);
}

export function useStartupRoute() {
  const hydrated = useSessionStore((s) => s.hydrated);
  const onboardingSeen = useSessionStore((s) => s.onboardingSeen);
  const session = useSessionStore((s) => s.session);
  const [resolvedRoute, setResolvedRoute] = useState<StartupRouteTarget | null>(null);

  useEffect(() => {
    setResolvedRoute(resolveStartupRouteState({ hydrated, onboardingSeen, session }));
  }, [hydrated, onboardingSeen, session]);

  return {
    hydrated,
    route: resolvedRoute,
  };
}
