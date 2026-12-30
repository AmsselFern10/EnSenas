import React, { useState } from 'react';
import {
  type LayoutChangeEvent,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';

interface CurvedHeaderProps {
  children: React.ReactNode;
  radius?: 'root' | 'inner' | 'detail';
  style?: StyleProp<ViewStyle>;
}

export function CurvedHeader({
  children,
  radius = 'root',
  style,
}: CurvedHeaderProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [size, setSize] = useState({ width: 0, height: 0 });

  const bottomRadius =
    radius === 'root'
      ? RADII.headerRoot
      : radius === 'inner'
        ? RADII.headerInner
        : RADII.headerDetail;

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width !== size.width || height !== size.height) {
      setSize({ width, height });
    }
  };

  return (
    <Animated.View
      onLayout={handleLayout}
      style={[
        styles.wrapper,
        {
          backgroundColor: colors.headerGradient[1],
          borderBottomLeftRadius: bottomRadius,
          borderBottomRightRadius: bottomRadius,
          paddingTop: insets.top + SPACING.md,
        },
        style,
      ]}
    >
      {size.width > 0 && size.height > 0 ? (
        <Svg
          pointerEvents="none"
          style={styles.svgBackdrop}
          width={size.width}
          height={size.height}
        >
          <Defs>
            <LinearGradient id="ensenasHeaderGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={colors.headerGradient[0]} />
              <Stop offset="55%" stopColor={colors.headerGradient[1]} />
              <Stop offset="100%" stopColor={colors.headerGradient[2]} />
            </LinearGradient>
          </Defs>
          <Rect width={size.width} height={size.height} fill="url(#ensenasHeaderGrad)" />
        </Svg>
      ) : null}
      <View style={styles.content}>{children}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    overflow: 'hidden',
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xl,
  },
  svgBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  content: {
    gap: SPACING.md,
  },
});
