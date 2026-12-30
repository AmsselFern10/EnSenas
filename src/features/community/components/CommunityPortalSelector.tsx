import React, { memo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated from 'react-native-reanimated';
import {
  TAB_BANNER_ACTIVE_RADIUS,
  TAB_BANNER_CONTROL_RADIUS,
  TAB_BANNER_CONTROL_MIN_HEIGHT,
} from '@/ui/components/CurvedTabBanner';
import { usePressScale } from '@/ui/components/usePressScale';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';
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
  const labelFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
  const labelLineHeight = getLineHeightForFontSize(labelFontSize, 1.25);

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
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          style={[
            styles.tabLabel,
            {
              color: selected ? colors.invertedButtonText : colors.onHeader,
              fontFamily: selected ? FONT_FAMILY.bold : FONT_FAMILY.semiBold,
              fontSize: labelFontSize,
              lineHeight: labelLineHeight,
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
 * Selector unificado `Cultura | Foro | Mapa | Ayuda` con contenedor de 14 dp,
 * opción activa de 10 dp y altura de 48 dp. Distribuye las 4 pestañas al 100 %
 * del ancho (máx. 720 dp en tablet) y activa scroll horizontal solo en
 * pantallas muy estrechas (< 340 dp) o con texto EXTRA_GRANDE.
 */
export const CommunityPortalSelector = memo(function CommunityPortalSelector({
  selected,
  onSelect,
}: CommunityPortalSelectorProps) {
  const { colors, borderWidth, textScale } = useAppTheme();
  const { width: windowWidth } = useWindowDimensions();
  const useScrollFallback = textScale === 'EXTRA_GRANDE' || windowWidth < 340;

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
    maxWidth: 720,
    alignSelf: 'center',
    minHeight: TAB_BANNER_CONTROL_MIN_HEIGHT,
    borderRadius: TAB_BANNER_CONTROL_RADIUS,
    padding: SPACING.xs,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  selectorScroll: {
    width: '100%',
  },
  rowContent: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  scrollContent: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  tabFlexItem: {
    flex: 1,
    minWidth: 0,
  },
  tabScrollItem: {
    flexGrow: 1,
    flexShrink: 0,
  },
  tabButton: {
    width: '100%',
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: TAB_BANNER_ACTIVE_RADIUS,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs + 2,
  },
  tabButtonScroll: {
    minWidth: 76,
    paddingHorizontal: SPACING.sm + 2,
  },
  tabLabel: {
    textAlign: 'center',
  },
});
