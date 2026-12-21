import { useCallback, useRef } from 'react';
import { NAVIGATION_TIMINGS } from '@/core/constants';

export interface UseTabPressDebounceOptions {
  debounceMs?: number;
  onAccepted?: () => void;
}

/**
 * Evita dobles pulsaciones rápidas sobre los iconos de la barra inferior
 * y ejecuta un callback opcional (p. ej. háptica) cuando la pulsación es válida.
 */
export function useTabPressDebounce({
  debounceMs = NAVIGATION_TIMINGS.tabPressDebounceMs,
  onAccepted,
}: UseTabPressDebounceOptions = {}) {
  const lastTabPressRef = useRef<number>(0);

  return useCallback(
    (event: { preventDefault: () => void }) => {
      const now = Date.now();
      if (now - lastTabPressRef.current < debounceMs) {
        event.preventDefault();
        return;
      }
      lastTabPressRef.current = now;
      onAccepted?.();
    },
    [debounceMs, onAccepted],
  );
}
