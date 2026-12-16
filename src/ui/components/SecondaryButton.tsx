import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface SecondaryButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function SecondaryButton({
  label,
  onPress,
  disabled = false,
  icon,
  style,
  accessibilityLabel,
}: SecondaryButtonProps) {
  const { colors, borderWidth, reducedMotion, scaleFont } = useAppTheme();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => {
        if (!disabled && !reducedMotion) {
          scale.value = withTiming(0.97, {
            duration: 120,
            easing: Easing.out(Easing.cubic),
          });
        }
      }}
      onPressOut={() => {
        if (!reducedMotion) {
          scale.value = withTiming(1, {
            duration: 120,
            easing: Easing.out(Easing.cubic),
          });
        }
      }}
      style={[
        styles.button,
        {
          borderColor: colors.border,
          borderWidth: Math.max(borderWidth, 1.5),
          backgroundColor: colors.surface,
          opacity: disabled ? 0.42 : 1,
        },
        animatedStyle,
        style,
      ]}
    >
      {icon}
      <Text
        style={[
          styles.label,
          {
            color: colors.textPrimary,
            fontSize: scaleFont(BASE_FONT_SIZES.buttonPrimary, 'button'),
          },
        ]}
      >
        {label}
      </Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TOUCH_TARGET.secondaryButtonHeight,
    borderRadius: RADII.button,
    paddingHorizontal: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  label: {
    fontFamily: FONT_FAMILY.semiBold,
    lineHeight: 20,
  },
});
