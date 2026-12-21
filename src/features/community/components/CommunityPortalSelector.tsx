import React, { memo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import {
  TAB_BANNER_ACTIVE_RADIUS,
  TAB_BANNER_CONTROL_RADIUS,
  TAB_BANNER_CONTROL_MIN_HEIGHT,
} from '@/ui/components/CurvedTabBanner';
import { usePressScale } from '@/ui/components/usePressScale';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  COMMUNITY_PORTAL_SECTIONS,
  type CommunityPortalSectionDefinition,
  type CommunityPortalSectionKey,
} from '../constants/communityPortal';

interface PortalTabButtonProps {
  section: CommunityPortalSectionDefinition;
  selected: boolean;
  scrollFallback: boolean;
  onSelect: (key: CommunityPortalSectionKey) => void;
}

const PortalTabButton = memo(function PortalTabButton({
  section,
  selected,
  scrollFallback,
  onSelect,
}: PortalTabButtonProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [focused, setFocused] = useState(false);
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(false);
  const focusRingWidth = Math.max(borderWidth, 2);

  return (
    <Animated.View style={[scrollFallback ? styles.tabScrollItem : styles.tabFlexItem, animatedStyle]}>
      <Pressable
        accessibilityRole="tab"
        accessibilityLabel={`${section.label}${selected ? ', sección activa' : ''}`}
        accessibilityState={{ selected }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={() => {
          if (!selected) triggerSelectionHaptic();
          onSelect(section.key);
        }}
        style={({ pressed }) => [
          styles.tabButton,
          scrollFallback ? styles.tabButtonScroll : null,
          {
            backgroundColor: selected ? colors.onHeader : 'transparent',
            borderColor: focused
              ? selected
                ? colors.invertedButtonText
                : colors.onHeader
              : 'transparent',
            borderWidth: focusRingWidth,
            opacity: pressed ? 0.82 : 1,
          },
        ]}
      >
        <Text
          numberOfLines={1}
          style={[
            styles.tabLabel,
            {
              color: selected ? colors.invertedButtonText : colors.onHeader,
              fontFamily: selected ? FONT_FAMILY.bold : FONT_FAMILY.semiBold,
              fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              lineHeight: LINE_HEIGHTS.compact,
            },
          ]}
        >
          {section.label}
        </Text>
      </Pressable>
    </Animated.View>
  );
});

interface CommunityPortalSelectorProps {
  selected: CommunityPortalSectionKey;
  onSelect: (key: CommunityPortalSectionKey) => void;
}

/**
 * Selector unificado `Cultura | Foro | Mapa | Asistente` con contenedor de 14 dp,
 * opción activa de 10 dp y altura de 48 dp. El ScrollView horizontal solo se usa
 * como respaldo cuando el texto está en escala EXTRA_GRANDE.
 */
export const CommunityPortalSelector = memo(function CommunityPortalSelector({
  selected,
  onSelect,
}: CommunityPortalSelectorProps) {
  const { colors, borderWidth, textScale } = useAppTheme();
  const useScrollFallback = textScale === 'EXTRA_GRANDE';

  const buttons = COMMUNITY_PORTAL_SECTIONS.map((section) => (
    <PortalTabButton
      key={section.key}
      section={section}
      selected={selected === section.key}
      scrollFallback={useScrollFallback}
      onSelect={onSelect}
    />
  ));

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.container,
        {
          backgroundColor: colors.headerGlassBg,
          borderColor: colors.headerGlassBorder,
          borderWidth,
        },
      ]}
    >
      {useScrollFallback ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          bounces={false}
          overScrollMode="never"
          style={styles.selectorScroll}
          contentContainerStyle={styles.scrollContent}
        >
          {buttons}
        </ScrollView>
      ) : (
        <View style={styles.rowContent}>{buttons}</View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    width: '100%',
    minHeight: TAB_BANNER_CONTROL_MIN_HEIGHT,
    borderRadius: TAB_BANNER_CONTROL_RADIUS,
    padding: 2,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  selectorScroll: {
    width: '100%',
  },
  rowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  scrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  tabFlexItem: {
    flex: 1,
    minWidth: 0,
  },
  tabScrollItem: {
    flexShrink: 0,
  },
  tabButton: {
    minHeight: TOUCH_TARGET.segmentedHeight,
    borderRadius: TAB_BANNER_ACTIVE_RADIUS,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  tabButtonScroll: {
    minWidth: 66,
    paddingHorizontal: SPACING.sm,
  },
  tabLabel: {
    textAlign: 'center',
  },
});
