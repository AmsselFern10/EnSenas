import React, { useRef } from 'react';
import { Text, useWindowDimensions } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookOpen, Camera, House, User, UsersThree } from 'phosphor-react-native';
import { NAVIGATION_TIMINGS } from '@/core/constants';
import { useTabsBackNavigation } from '@/features/home/hooks/useTabsBackNavigation';
import { TabIconPill } from '@/ui/components/TabIconPill';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';

export default function TabsLayout() {
  const { colors, borderWidth, triggerSelectionHaptic } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const lastTabPressRef = useRef<number>(0);

  useTabsBackNavigation();

  const labelFontSize =
    width <= 375 ? BASE_FONT_SIZES.tabBarCompact : BASE_FONT_SIZES.tabBarRegular;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: 'none',
        tabBarStyle: {
          backgroundColor: colors.tabBarBg,
          borderTopColor: colors.border,
          borderTopWidth: borderWidth,
          height: TOUCH_TARGET.bottomTabHeight + insets.bottom,
          paddingBottom: Math.max(insets.bottom, 6),
          paddingTop: 6,
          elevation: 0,
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarItemStyle: {
          minHeight: TOUCH_TARGET.minSize,
          minWidth: TOUCH_TARGET.minSize,
        },
        tabBarLabel: ({ focused, color, children }) => (
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.08}
            style={{
              color,
              fontSize: labelFontSize,
              fontFamily: focused ? FONT_FAMILY.bold : FONT_FAMILY.medium,
              letterSpacing: -0.15,
              marginTop: 2,
            }}
          >
            {children}
          </Text>
        ),
      }}
      screenListeners={{
        tabPress: (e) => {
          const now = Date.now();
          if (now - lastTabPressRef.current < NAVIGATION_TIMINGS.tabPressDebounceMs) {
            e.preventDefault();
            return;
          }
          lastTabPressRef.current = now;
          triggerSelectionHaptic();
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Inicio',
          tabBarIcon: ({ focused, color }) => (
            <TabIconPill focused={focused} activeBg={colors.primarySoft}>
              <House size={22} color={String(color)} weight={focused ? 'fill' : 'regular'} />
            </TabIconPill>
          ),
        }}
      />
      <Tabs.Screen
        name="dictionary"
        options={{
          title: 'Diccionario',
          tabBarIcon: ({ focused, color }) => (
            <TabIconPill focused={focused} activeBg={colors.primarySoft}>
              <BookOpen size={22} color={String(color)} weight={focused ? 'fill' : 'regular'} />
            </TabIconPill>
          ),
        }}
      />
      <Tabs.Screen
        name="practice"
        options={{
          title: 'Practicar',
          tabBarIcon: ({ focused, color }) => (
            <TabIconPill focused={focused} activeBg={colors.primarySoft}>
              <Camera size={22} color={String(color)} weight={focused ? 'fill' : 'regular'} />
            </TabIconPill>
          ),
        }}
      />
      <Tabs.Screen
        name="community"
        options={{
          title: 'Comunidad',
          tabBarIcon: ({ focused, color }) => (
            <TabIconPill focused={focused} activeBg={colors.primarySoft}>
              <UsersThree size={22} color={String(color)} weight={focused ? 'fill' : 'regular'} />
            </TabIconPill>
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Perfil',
          tabBarIcon: ({ focused, color }) => (
            <TabIconPill focused={focused} activeBg={colors.primarySoft}>
              <User size={22} color={String(color)} weight={focused ? 'fill' : 'regular'} />
            </TabIconPill>
          ),
        }}
      />
    </Tabs>
  );
}
