import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HandSignIcon } from '@/ui/components/HandSignIcon';
import { MetaChip } from '@/ui/components/MetaChip';
import { TopBar } from '@/ui/components/TopBar';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { useDictionaryCatalog } from '../hooks/useDictionaryCatalog';

export interface SignDetailPlaceholderScreenProps {
  signId: string;
}

/**
 * Destino transicional de ruta `/dictionary/sign/[signId]` para mantener
 * navegación tipada limpia en Paso 5.1 antes de completar la ficha 1.3 en Paso 5.2.
 */
export function SignDetailPlaceholderScreen({
  signId,
}: SignDetailPlaceholderScreenProps) {
  const { colors, isDark, borderWidth, scaleFont } = useAppTheme();
  const { senas, categoryMap } = useDictionaryCatalog();

  const sena = useMemo(
    () => senas.find((item) => item.id === signId) ?? null,
    [senas, signId],
  );
  const categoryName = sena
    ? categoryMap.get(sena.categoria_id)?.nombre ?? 'Diccionario LSN'
    : 'Diccionario LSN';

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/dictionary');
    }
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['bottom', 'left', 'right']}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <TopBar title="Ficha de seña" onBack={handleBack} />

      <View style={styles.body}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth,
            },
          ]}
        >
          <HandSignIcon size={72} tone="secondary" />
          <Text
            accessibilityRole="header"
            style={[
              styles.glosa,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.h1Onboarding, 'h1'),
              },
            ]}
          >
            {sena ? sena.glosa.trim().toUpperCase() : 'Seña LSN'}
          </Text>
          <MetaChip label={categoryName} />
          <Text
            style={[
              styles.note,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
              },
            ]}
          >
            La ficha técnica de parámetros y el reproductor 1.0× / 0.5× se habilitarán en el Paso 5.2.
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  body: {
    flex: 1,
    paddingHorizontal: SPACING.xl,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 420,
    borderRadius: RADII.cardLarge,
    padding: SPACING.xxl,
    alignItems: 'center',
    gap: SPACING.md,
  },
  glosa: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.title,
  },
  note: {
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.body,
  },
});
