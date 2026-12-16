import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { MOTION_DURATION, MOTION_EASING } from '@/ui/tokens/motion';
import { RADII, SPACING } from '@/ui/tokens/spacing';

interface ElasticDotProps {
  index: number;
  total: number;
  active: boolean;
  onPress: (index: number) => void;
}

function ElasticDot({ index, total, active, onPress }: ElasticDotProps) {
  const { colors, reducedMotion } = useAppTheme();
  const dotWidth = useSharedValue(active ? 24 : 8);

  useEffect(() => {
    dotWidth.set(
      withTiming(active ? 24 : 8, {
        duration: reducedMotion ? 0 : MOTION_DURATION.dot,
        easing: MOTION_EASING.easeOut,
      }),
    );
  }, [active, dotWidth, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    width: dotWidth.get(),
  }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Ir a la lámina ${index + 1} de ${total}`}
      accessibilityState={{ selected: active }}
      hitSlop={10}
      onPress={() => onPress(index)}
      style={styles.dotHitArea}
    >
      <Animated.View
        style={[
          styles.dot,
          {
            backgroundColor: active ? colors.primary : colors.border,
          },
          animatedStyle,
        ]}
      />
    </Pressable>
  );
}

interface OnboardingDotsProps {
  count: number;
  activeIndex: number;
  onSelect: (index: number) => void;
}

export function OnboardingDots({
  count,
  activeIndex,
  onSelect,
}: OnboardingDotsProps) {
  return (
    <View style={styles.dotsRow}>
      {Array.from({ length: count }, (_, index) => (
        <ElasticDot
          key={`dot-${index}`}
          index={index}
          total={count}
          active={index === activeIndex}
          onPress={onSelect}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    minHeight: 32,
  },
  dotHitArea: {
    minWidth: 28,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    height: 8,
    borderRadius: RADII.pill,
  },
});
