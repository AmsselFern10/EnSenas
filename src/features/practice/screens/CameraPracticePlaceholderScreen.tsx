import React, { useCallback, useEffect, useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Camera, ShieldCheck } from 'phosphor-react-native';
import type { CameraPracticeMode } from '@/ai/contract';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { IconButton } from '@/ui/components/IconButton';
import { MetaChip } from '@/ui/components/MetaChip';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { resolveCameraAccess } from '../utils/preGameConfig';

export type { CameraPracticeMode };

export interface CameraPracticePlaceholderScreenProps {
  mode?: string;
  categoryId?: string;
  senaId?: string;
  glosa?: string;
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

function getBlockedMessage(reason: string, mode: CameraPracticeMode): string {
  switch (reason) {
    case 'category_not_enabled':
      return mode === 'spelling'
        ? 'El deletreo con cámara requiere la categoría Alfabeto habilitada en el catálogo local.'
        : 'La práctica con cámara solo está habilitada para las 5 categorías oficiales: Alfabeto, Números, Familia y personas, Estados de ánimo y Saludos y normas de cortesía.';
    case 'category_no_camera_signs':
      return 'Esta categoría todavía no tiene señas activas habilitadas para cámara. Puedes practicar con los minijuegos sin cámara.';
    case 'category_not_found':
      return 'No encontramos la categoría solicitada en el catálogo local. Vuelve al Diccionario o a Práctica para elegir una opción disponible.';
    case 'sign_not_enabled':
    case 'sign_not_found':
      return 'Esta seña no está habilitada para práctica con cámara. Puedes consultarla en el Diccionario o practicarla en los minijuegos.';
    default:
      return 'No fue posible abrir esta práctica con cámara. Vuelve al Diccionario o a Práctica para continuar.';
  }
}

/**
 * Contrato temporal de ruta `app/practice/camera.tsx` (Placeholder Fase 9).
 * Valida la lista oficial de 5 categorías y `soporta_camara === true` antes de
 * mostrar el estado honesto de integración pendiente del modelo Edge AI.
 * Las preferencias de cámara se leen y se muestran como configuración guardada.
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
  const preferences = usePreferencesStore((s) => s.preferences);

  useEffect(() => {
    if (!hydrated) {
      void hydrateCatalog().catch(() => {});
    }
  }, [hydrateCatalog, hydrated]);

  const access = useMemo(
    () =>
      resolveCameraAccess({
        mode,
        categoryId,
        senaId,
        glosa,
        categorias,
        senas,
        hydrated,
      }),
    [categorias, categoryId, glosa, hydrated, mode, senaId, senas],
  );

  const resolvedMode = access.mode;
  const isAllowed = access.allowed;
  const matchedCategory = isAllowed ? access.category : null;
  const displayGlosa = isAllowed
    ? access.displayGlosa
    : resolvedMode === 'spelling'
      ? 'DELETREO LSN'
      : 'PRÁCTICA CON CÁMARA';

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(
        resolvedMode === 'sign' ? '/(tabs)/dictionary' : '/(tabs)/practice',
      );
    }
  }, [resolvedMode]);

  const isChecking = !access.allowed && access.reason === 'loading';
  const heading = isChecking
    ? 'Verificando práctica con cámara...'
    : isAllowed
      ? 'La práctica con cámara estará disponible pronto'
      : 'Práctica con cámara no disponible';
  const description = isChecking
    ? 'Estamos cargando el catálogo local para confirmar las categorías y señas habilitadas.'
    : isAllowed
      ? 'Esta versión aún no integra el motor de cámara en el dispositivo. Estamos preparando el reconocimiento de señas sin conexión y sin grabar video. Tus preferencias de cámara ya quedan guardadas para cuando esté disponible.'
      : getBlockedMessage(access.reason, resolvedMode);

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

      <ScrollView
        style={styles.centerScroll}
        contentContainerStyle={styles.centerContent}
        showsVerticalScrollIndicator={false}
      >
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

        <MetaChip label={isAllowed ? 'Modo cámara LSN' : 'Cámara no habilitada'} />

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
          {heading}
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
          {description}
        </Text>

        {isAllowed ? (
          <View
            style={[
              styles.preferencesCard,
              {
                backgroundColor: colors.headerGlassBg,
                borderColor: colors.headerGlassBorder,
                borderWidth,
              },
            ]}
          >
            <Text
              style={[
                styles.preferencesTitle,
                {
                  color: colors.onHeader,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              Tus preferencias de cámara guardadas
            </Text>
            <Text
              style={[
                styles.preferencesText,
                {
                  color: colors.headerSubtleText,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {`Espejo: ${preferences.camera_mirror_mode ? 'activado' : 'desactivado'} · Guía visual: ${
                preferences.camera_ghost_overlay ? 'activada' : 'desactivada'
              } · Puntos de referencia: ${
                preferences.camera_show_landmarks ? 'activados' : 'desactivados'
              } · Tiempo de sostén: ${Math.round(preferences.camera_hold_time_ms / 100) / 10} s`}
            </Text>
          </View>
        ) : null}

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
            Todo ocurrirá en memoria en tu teléfono. Nunca se graba ni envía video.
          </Text>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <PrimaryButton label="Volver" onPress={handleBack} />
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
  centerScroll: {
    flex: 1,
    width: '100%',
  },
  centerContent: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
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
  preferencesCard: {
    width: '100%',
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: SPACING.xs,
  },
  preferencesTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  preferencesText: {
    fontFamily: FONT_FAMILY.medium,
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
