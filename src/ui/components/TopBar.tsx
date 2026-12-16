import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import { IconButton } from './IconButton';

interface TopBarProps {
  title: string;
  onBack?: () => void;
  rightAction?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function TopBar({ title, onBack, rightAction, style }: TopBarProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: insets.top,
          minHeight: TOUCH_TARGET.topBarHeight + insets.top,
          backgroundColor: colors.surface,
          borderBottomColor: colors.border,
          borderBottomWidth: borderWidth,
        },
        style,
      ]}
    >
      <View style={styles.row}>
        <View style={styles.leftSlot}>
          {onBack ? (
            <IconButton accessibilityLabel="Volver" onPress={onBack}>
              <ArrowLeft size={24} color={colors.textPrimary} weight="regular" />
            </IconButton>
          ) : null}
        </View>
        <Text
          numberOfLines={1}
          style={[
            styles.title,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
            },
          ]}
        >
          {title}
        </Text>
        <View style={styles.rightSlot}>{rightAction}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  row: {
    height: TOUCH_TARGET.topBarHeight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.xs,
    gap: SPACING.xs,
  },
  leftSlot: {
    minWidth: TOUCH_TARGET.minSize,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'left',
  },
  rightSlot: {
    minWidth: TOUCH_TARGET.minSize,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
});
