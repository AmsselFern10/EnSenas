import {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { MOTION_DURATION, MOTION_EASING, MOTION_SCALE } from '@/ui/tokens/motion';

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
    scale.value = withTiming(MOTION_SCALE.pressed, {
      duration: MOTION_DURATION.press,
      easing: MOTION_EASING.pressOut,
    });
  };

  const onPressOut = () => {
    if (reducedMotion) return;
    scale.value = withTiming(1, {
      duration: MOTION_DURATION.press,
      easing: MOTION_EASING.pressOut,
    });
  };

  return { animatedStyle, onPressIn, onPressOut };
}
