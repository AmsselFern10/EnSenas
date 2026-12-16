import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSessionStore } from '@/store/useSessionStore';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';

/**
 * Ruta receptora del enlace profundo OAuth (`ensenas://(auth)/callback`)
 * para evitar parpadeos de ruta no encontrada al volver de Google.
 */
export function OAuthCallbackScreen() {
  const { colors, scaleFont } = useAppTheme();
  const hydrated = useSessionStore((s) => s.hydrated);
  const loading = useSessionStore((s) => s.loading);
  const migrating = useSessionStore((s) => s.migrating);
  const session = useSessionStore((s) => s.session);

  useEffect(() => {
    if (!hydrated || loading || migrating) return;
    if (session?.mode === 'auth') {
      router.replace('/(tabs)');
    } else {
      router.replace('/(auth)/access');
    }
  }, [hydrated, loading, migrating, session]);

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <ActivityIndicator size="large" color={colors.primary} />
      <Text
        style={[
          styles.label,
          {
            color: colors.textSecondary,
            fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
          },
        ]}
      >
        Completando inicio de sesión...
      </Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
  },
  label: {
    fontFamily: FONT_FAMILY.medium,
    textAlign: 'center',
  },
});
