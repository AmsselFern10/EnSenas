import React, { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { CaretDown, CaretUp } from 'phosphor-react-native';
import { usePressScale } from '@/ui/components/usePressScale';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { MOTION_DURATION, MOTION_EASING } from '@/ui/tokens/motion';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';
import type { CultureKeyPoint } from '../types';

export interface CultureKeyPointAccordionProps {
  point: CultureKeyPoint;
  index: number;
}

/**
 * Fila de acordeón para explorar puntos clave dentro de una lista agrupada
 * con divisores. Respeta movimiento reducido y foco visible.
 */
export const CultureKeyPointAccordion = memo(function CultureKeyPointAccordion({
  point,
  index,
}: CultureKeyPointAccordionProps) {
  const { colors, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [expanded, setExpanded] = useState(false);
  const [focused, setFocused] = useState(false);
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(false);
  const contentOpacity = useSharedValue<number>(0);

  useEffect(() => {
    if (!expanded) {
      contentOpacity.value = 0;
      return;
    }
    contentOpacity.value = 0;
    contentOpacity.value = withTiming(1, {
      duration: reducedMotion
        ? Math.min(MOTION_DURATION.reducedFade, 180)
        : MOTION_DURATION.cardEnter,
      easing: MOTION_EASING.easeOut,
    });
  }, [contentOpacity, expanded, reducedMotion]);

  const contentAnimatedStyle = useAnimatedStyle(() => ({
    opacity: contentOpacity.value,
  }));

  const titleFontSize = scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle');
  const titleLineHeight = getLineHeightForFontSize(titleFontSize, 1.4);
  const bodyFontSize = scaleFont(BASE_FONT_SIZES.body, 'body');
  const bodyLineHeight = getLineHeightForFontSize(bodyFontSize, 1.52);
  const indexFontSize = scaleFont(BASE_FONT_SIZES.label, 'label');

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${point.title}. ${
          expanded ? 'Ocultar detalle' : 'Mostrar detalle'
        }`}
        accessibilityHint="Toca para leer la explicación de este punto clave"
        accessibilityState={{ expanded }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={() => {
          triggerSelectionHaptic();
          setExpanded((prev) => !prev);
        }}
        style={[
          styles.headerButton,
          {
            backgroundColor: focused ? colors.primarySoft : 'transparent',
          },
        ]}
      >
        <View
          style={[
            styles.indexBadge,
            { backgroundColor: colors.secondarySoft },
          ]}
        >
          <Text
            style={[
              styles.indexText,
              {
                color: colors.secondary,
                fontSize: indexFontSize,
                lineHeight: getLineHeightForFontSize(indexFontSize, 1.35),
              },
            ]}
          >
            {String(index + 1)}
          </Text>
        </View>

        <Text
          style={[
            styles.title,
            {
              color: colors.textPrimary,
              fontSize: titleFontSize,
              lineHeight: titleLineHeight,
            },
          ]}
        >
          {point.title}
        </Text>

        {expanded ? (
          <CaretUp size={18} color={colors.secondary} weight="bold" />
        ) : (
          <CaretDown size={18} color={colors.textSecondary} weight="bold" />
        )}
      </Pressable>

      {expanded ? (
        <Animated.View
          accessibilityLiveRegion="polite"
          style={[
            styles.body,
            { borderTopColor: colors.border },
            contentAnimatedStyle,
          ]}
        >
          <Text
            style={[
              styles.bodyText,
              {
                color: colors.textPrimary,
                fontSize: bodyFontSize,
                lineHeight: bodyLineHeight,
              },
            ]}
          >
            {point.body}
          </Text>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  headerButton: {
    minHeight: TOUCH_TARGET.topBarHeight,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  indexBadge: {
    width: 28,
    height: 28,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indexText: {
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
  },
  title: {
    flex: 1,
    fontFamily: FONT_FAMILY.semiBold,
  },
  body: {
    borderTopWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  bodyText: {
    fontFamily: FONT_FAMILY.regular,
  },
});
