import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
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

  const bottomRadius =
    radius === 'root'
      ? RADII.headerRoot
      : radius === 'inner'
        ? RADII.headerInner
        : RADII.headerDetail;

  return (
    <View
      style={[
        styles.wrapper,
        {
          borderBottomLeftRadius: bottomRadius,
          borderBottomRightRadius: bottomRadius,
          paddingTop: insets.top + SPACING.md,
        },
        style,
      ]}
    >
      <Svg
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        width="100%"
        height="100%"
      >
        <Defs>
          <LinearGradient id="ensenasHeaderGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={colors.headerGradient[0]} />
            <Stop offset="55%" stopColor={colors.headerGradient[1]} />
            <Stop offset="100%" stopColor={colors.headerGradient[2]} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#ensenasHeaderGrad)" />
      </Svg>
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    overflow: 'hidden',
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xl,
  },
  content: {
    gap: SPACING.md,
  },
});
