import { useEffect, useRef } from 'react';
import { BackHandler, Platform, ToastAndroid } from 'react-native';
import { usePathname, useRouter, useSegments } from 'expo-router';
import { NAVIGATION_TIMINGS } from '@/core/constants';

const SECONDARY_TAB_PATHS = new Set([
  '/dictionary',
  '/practice',
  '/community',
  '/profile',
]);

/**
 * Maneja el botón físico Atrás dentro del shell de pestañas:
 * - Si el usuario está en una pestaña secundaria, regresa a Inicio (/(tabs)).
 * - En Inicio, requiere doble toque dentro de NAVIGATION_TIMINGS.doubleBackExitMs para salir.
 */
export function useTabsBackNavigation() {
  const pathname = usePathname();
  const segments = useSegments();
  const router = useRouter();
  const lastBackPressRef = useRef<number>(0);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (segments[0] !== '(tabs)') {
        return false;
      }
      if (SECONDARY_TAB_PATHS.has(pathname)) {
        router.navigate('/(tabs)');
        return true;
      }
      const now = Date.now();
      if (now - lastBackPressRef.current < NAVIGATION_TIMINGS.doubleBackExitMs) {
        return false;
      }
      lastBackPressRef.current = now;
      if (Platform.OS === 'android') {
        ToastAndroid.show('Presiona atrás otra vez para salir', ToastAndroid.SHORT);
      }
      return true;
    });

    return () => sub.remove();
  }, [pathname, router, segments]);
}
