import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import { triggerSelectionHaptic } from '@/utils/haptics';
import { usePressScale } from './usePressScale';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  variant?: 'default' | 'inverted';
}

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  loading = false,
  icon,
  style,
  accessibilityLabel,
  variant = 'default',
}: PrimaryButtonProps) {
  const { colors, isDark, scaleFont } = useAppTheme();
  const isDisabled = disabled || loading;
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(isDisabled);

  const backgroundColor =
    variant === 'inverted'
      ? isDark
        ? colors.primary
        : '#FFFFFF'
      : colors.primary;
  const textColor =
    variant === 'inverted'
      ? isDark
        ? colors.onPrimary
        : '#0B6E68'
      : colors.onPrimary;

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      onPressIn={() => {
        onPressIn();
        if (!isDisabled) triggerSelectionHaptic();
      }}
      onPressOut={onPressOut}
      style={[
        styles.button,
        {
          backgroundColor,
          opacity: disabled ? 0.42 : 1,
        },
        animatedStyle,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <>
          {icon}
          <Text
            style={[
              styles.label,
              {
                color: textColor,
                fontSize: scaleFont(BASE_FONT_SIZES.buttonPrimary, 'button'),
              },
            ]}
          >
            {label}
          </Text>
        </>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TOUCH_TARGET.primaryButtonHeight,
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
