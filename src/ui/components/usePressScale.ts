import {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useAppTheme } from '@/ui/theme/ThemeProvider';

/**
 * Hook compartido para respuesta táctil física (scale 0.97 en 120 ms ease-out),
 * respetando prefers-reduced-motion / useReducedMotion().
 */
export function usePressScale(disabled = false) {
  const { reducedMotion } = useAppTheme();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const onPressIn = () => {
    if (disabled || reducedMotion) return;
    scale.value = withTiming(0.97, {
      duration: 120,
      easing: Easing.out(Easing.cubic),
    });
  };

  const onPressOut = () => {
    if (reducedMotion) return;
    scale.value = withTiming(1, {
      duration: 120,
      easing: Easing.out(Easing.cubic),
    });
  };

  return { animatedStyle, onPressIn, onPressOut };
}
