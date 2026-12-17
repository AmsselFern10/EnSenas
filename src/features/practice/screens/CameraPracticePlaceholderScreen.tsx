import React, { useCallback, useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Camera, ShieldCheck } from 'phosphor-react-native';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { IconButton } from '@/ui/components/IconButton';
import { MetaChip } from '@/ui/components/MetaChip';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';

export type CameraPracticeMode = 'category' | 'sign' | 'spelling';

export interface CameraPracticePlaceholderScreenProps {
  mode?: string;
  categoryId?: string;
  senaId?: string;
  glosa?: string;
}

function normalizeMode(raw?: string): CameraPracticeMode {
  if (raw === 'category' || raw === 'spelling' || raw === 'sign') {
    return raw;
  }
  return 'sign';
}

function getModeSubtitle(mode: CameraPracticeMode): string {
  switch (mode) {
    case 'category':
      return 'Práctica guiada por categoría';
    case 'spelling':
      return 'Deletreo dactilológico con cámara';
    case 'sign':
      return 'Verificación individual de seña';
  }
}

/**
 * Contrato temporal de ruta `app/practice/camera.tsx` (Placeholder Fase 9).
 * Superficie oscura inmersiva (`colors.cameraBackground`) con
 * retorno accesible y aviso claro de integración final del modelo Edge AI.
 */
export function CameraPracticePlaceholderScreen({
  mode,
  categoryId,
  senaId,
  glosa,
}: CameraPracticePlaceholderScreenProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const senas = useDictionaryStore((s) => s.senas);
  const categorias = useDictionaryStore((s) => s.categorias);
  const hydrated = useDictionaryStore((s) => s.hydrated);
  const hydrateCatalog = useDictionaryStore((s) => s.hydrateCatalog);

  useEffect(() => {
    if (!hydrated) {
      void hydrateCatalog().catch(() => {});
    }
  }, [hydrateCatalog, hydrated]);

  const resolvedMode = normalizeMode(mode);

  const matchedSign = useMemo(
    () => (senaId ? senas.find((s) => s.id === senaId && s.activo) ?? null : null),
    [senaId, senas],
  );

  const matchedCategory = useMemo(() => {
    const targetCategoryId = categoryId || matchedSign?.categoria_id;
    if (!targetCategoryId) return null;
    return categorias.find((c) => c.id === targetCategoryId && c.activo) ?? null;
  }, [categorias, categoryId, matchedSign?.categoria_id]);

  const displayGlosa =
    glosa?.trim().toUpperCase() ||
    matchedSign?.glosa.trim().toUpperCase() ||
    (resolvedMode === 'spelling'
      ? 'DELETREO LSN'
      : matchedCategory?.nombre ?? 'PRÁCTICA CON CÁMARA');

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(
        resolvedMode === 'sign' ? '/(tabs)/dictionary' : '/(tabs)/practice',
      );
    }
  }, [resolvedMode]);

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: colors.cameraBackground }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <StatusBar style="light" />

      <View style={styles.topBar}>
        <IconButton
          accessibilityLabel="Volver"
          onPress={handleBack}
          style={[
            styles.backBtn,
            {
              backgroundColor: colors.headerGlassBg,
              borderColor: colors.headerGlassBorder,
              borderWidth,
            },
          ]}
        >
          <ArrowLeft size={22} color={colors.onHeader} weight="bold" />
        </IconButton>

        <View style={styles.headerTitles}>
          <Text
            numberOfLines={1}
            style={[
              styles.headerTitle,
              {
                color: colors.onHeader,
                fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
              },
            ]}
          >
            {displayGlosa}
          </Text>
          <Text
            numberOfLines={1}
            style={[
              styles.headerSubtitle,
              {
                color: colors.headerSubtleText,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            {matchedCategory ? `${matchedCategory.nombre} · ` : ''}
            {getModeSubtitle(resolvedMode)}
          </Text>
        </View>
      </View>

      <View style={styles.centerContent}>
        <View
          style={[
            styles.cameraIconCircle,
            {
              backgroundColor: colors.headerGlassBg,
              borderColor: colors.headerGlassBorder,
              borderWidth,
            },
          ]}
        >
          <Camera size={44} color={colors.onHeader} weight="duotone" />
        </View>

        <MetaChip label="Modo cámara LSN" />

        <Text
          accessibilityRole="header"
          style={[
            styles.mainHeading,
            {
              color: colors.onHeader,
              fontSize: scaleFont(BASE_FONT_SIZES.h1Hero, 'h1'),
            },
          ]}
        >
          Verificación con cámara en integración final
        </Text>

        <Text
          style={[
            styles.description,
            {
              color: colors.headerSubtleText,
              fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
            },
          ]}
        >
          Esta pantalla está lista para practicar frente a la cámara desde tu teléfono, sin conexión a internet y sin grabar video.
        </Text>

        <View
          style={[
            styles.privacyBanner,
            {
              backgroundColor: colors.headerGlassBg,
              borderColor: colors.headerGlassBorder,
              borderWidth,
            },
          ]}
        >
          <ShieldCheck size={20} color={colors.headerStatusDot} weight="fill" />
          <Text
            style={[
              styles.privacyText,
              {
                color: colors.onHeader,
                fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              },
            ]}
          >
            Todo ocurre en memoria en tu teléfono. Nunca se graba ni envía video.
          </Text>
        </View>
      </View>

      <View style={styles.footer}>
        <PrimaryButton
          label="Volver"
          onPress={handleBack}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    minHeight: TOUCH_TARGET.topBarHeight,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  backBtn: {
    borderRadius: RADII.pill,
  },
  headerTitles: {
    flex: 1,
    gap: 2,
  },
  headerTitle: {
    fontFamily: FONT_FAMILY.bold,
    letterSpacing: 0.4,
  },
  headerSubtitle: {
    fontFamily: FONT_FAMILY.medium,
  },
  centerContent: {
    flex: 1,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    paddingHorizontal: SPACING.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  cameraIconCircle: {
    width: 88,
    height: 88,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
  },
  mainHeading: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.hero,
  },
  description: {
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.body,
  },
  privacyBanner: {
    width: '100%',
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 2,
    marginTop: SPACING.xs,
  },
  privacyText: {
    flex: 1,
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.body,
  },
  footer: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.lg,
  },
});
