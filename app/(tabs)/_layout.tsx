import React, { useEffect, useRef } from 'react';
import {
  BackHandler,
  Platform,
  StyleSheet,
  Text,
  ToastAndroid,
  useWindowDimensions,
  View,
} from 'react-native';
import { Tabs, usePathname, useRouter, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookOpen, Camera, House, User, UsersThree } from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import { triggerSelectionHaptic } from '@/utils/haptics';

const SECONDARY_TAB_PATHS = new Set([
  '/dictionary',
  '/practice',
  '/community',
  '/profile',
]);

export default function TabsLayout() {
  const { colors, borderWidth } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const segments = useSegments();
  const router = useRouter();
  const lastBackPressRef = useRef<number>(0);
  const lastTabPressRef = useRef<number>(0);

  const labelFontSize =
    width <= 375 ? BASE_FONT_SIZES.tabBarCompact : BASE_FONT_SIZES.tabBarRegular;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // Solo interceptar si el usuario está en una raíz de (tabs), sin bloquear stacks hijos
      if (segments[0] !== '(tabs)') {
        return false;
      }
      if (SECONDARY_TAB_PATHS.has(pathname)) {
        router.navigate('/(tabs)');
        return true;
      }
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        return false;
      }
      lastBackPressRef.current = now;
      if (Platform.OS === 'android') {
        ToastAndroid.show('Presiona atrás otra vez para salir', ToastAndroid.SHORT);
      }
      return true;
    });
    return () => sub.remove();
  }, [pathname, router, segments]);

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
        tabBarLabel: ({ focused, color, children }) => (
          <Text
            numberOfLines={1}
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
          if (now - lastTabPressRef.current < 250) {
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

function TabIconPill({
  focused,
  activeBg,
  children,
}: {
  focused: boolean;
  activeBg: string;
  children: React.ReactNode;
}) {
  return <View style={[styles.pill, focused && { backgroundColor: activeBg }]}>{children}</View>;
}

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
