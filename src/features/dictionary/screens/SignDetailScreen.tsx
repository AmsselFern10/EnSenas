import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { type Href, router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { VideoPlayer } from 'expo-video';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Camera,
  CaretLeft,
  CaretRight,
  Star,
} from 'phosphor-react-native';
import {
  isActiveCameraModelCategoryName,
  isCameraEnabledCategoryName,
} from '@/ai/contract';
import type { Sena } from '@/data/supabase/types';
import { buildCameraHref } from '@/features/practice';
import { CurvedHeader } from '@/ui/components/CurvedHeader';
import { HandSignIcon } from '@/ui/components/HandSignIcon';
import { IconButton } from '@/ui/components/IconButton';
import { MetaChip } from '@/ui/components/MetaChip';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { shouldShowRedundantSubtitle } from '../utils/searchSigns';
import { ActiveVideoPlayerHost } from '../components/ActiveVideoPlayerHost';
import { SignContextTipsCard } from '../components/SignContextTipsCard';
import { SignDemoPlayer } from '../components/SignDemoPlayer';
import { SignFullscreenModal } from '../components/SignFullscreenModal';
import { SignMediaSelectorPills } from '../components/SignMediaSelectorPills';
import { StokoeParametersGrid } from '../components/StokoeParametersGrid';
import { useSignDetail } from '../hooks/useSignDetail';
import { buildCategoryMinigameHref } from '../utils/dictionaryLinks';

export interface SignDetailScreenProps {
  signId: string;
  /** Contexto opcional del listado filtrado desde el que se abrió la ficha. */
  contextGroup?: string;
  contextQuery?: string;
  contextCategoryId?: string;
}

/**
 * Pantalla 1.3 Ficha Técnica de Seña + 1.3B Visor Pantalla Completa (Módulo 2).
 * Muestra cabecera curva compacta, selector multimedia en píldoras, visor
 * 1.0× / 0.75× / 0.5× en bucle con respaldo offline, parámetros de Stokoe y CTA fijo.
 */
export function SignDetailScreen({
  signId,
  contextGroup,
  contextQuery,
  contextCategoryId,
}: SignDetailScreenProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const maxContentWidth = windowWidth >= 600 || windowWidth > windowHeight ? 720 : 460;
  const [activeSignId, setActiveSignId] = useState(signId);
  const [isScreenFocused, setIsScreenFocused] = useState(true);

  useFocusEffect(
    useCallback(() => {
      setIsScreenFocused(true);
      return () => {
        setIsScreenFocused(false);
      };
    }, []),
  );

  useEffect(() => {
    setActiveSignId(signId);
  }, [signId]);

  const {
    hydrated,
    sena,
    category,
    positionLabel,
    siblings,
    isFavorite,
    toggleFavorite,
    mediaTabs,
    activeTab,
    selectMediaTab,
    resolvedUri,
    posterUri,
    mediaStatus,
    mediaError,
    retryMedia,
    allowCellularDownload,
    playbackSpeed,
    setPlaybackSpeed,
    isPlaying,
    togglePlayPause,
    isFullscreen,
    openFullscreen,
    closeFullscreen,
    stokoeParameters,
  } = useSignDetail(activeSignId, {
    group: contextGroup,
    query: contextQuery,
    categoryId: contextCategoryId,
  });

  const isCameraTargetCategory = Boolean(
    sena &&
      sena.soporta_camara === true &&
      category &&
      category.activo === true &&
      isCameraEnabledCategoryName(category.nombre),
  );
  const hasActiveCameraModel = Boolean(
    category && isActiveCameraModelCategoryName(category.nombre),
  );
  const canUseCamera = isCameraTargetCategory && hasActiveCameraModel;
  const cameraComingSoon = isCameraTargetCategory && !hasActiveCameraModel;

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/dictionary');
    }
  }, []);

  const handlePracticePress = useCallback(
    (targetSena: Sena) => {
      if (
        targetSena.soporta_camara !== true ||
        !category ||
        category.id !== targetSena.categoria_id ||
        category.activo !== true ||
        !isCameraEnabledCategoryName(category.nombre) ||
        !isActiveCameraModelCategoryName(category.nombre)
      ) {
        return;
      }
      router.push(
        buildCameraHref({
          mode: 'sign',
          senaId: targetSena.id,
          categoryId: targetSena.categoria_id,
          glosa: targetSena.glosa.trim().toUpperCase(),
        }) as Href,
      );
    },
    [category],
  );

  if (!sena) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: colors.background }]}
        edges={['bottom', 'left', 'right']}
      >
        <StatusBar style="light" />
        <CurvedHeader radius="detail">
          <View style={styles.headerTopRow}>
            <IconButton
              accessibilityLabel="Volver al diccionario"
              onPress={handleBack}
              style={styles.headerLeftBtn}
            >
              <ArrowLeft size={24} color={colors.onHeader} weight="bold" />
            </IconButton>
            <Text
              numberOfLines={1}
              style={[
                styles.headerPosition,
                {
                  color: colors.onHeader,
                  fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                },
              ]}
            >
              Ficha de seña
            </Text>
          </View>
        </CurvedHeader>

        <View style={styles.missingWrap}>
          <View
            style={[
              styles.missingCard,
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
                styles.missingTitle,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.h1Hero, 'h1'),
                },
              ]}
            >
              {hydrated ? 'Seña no encontrada' : 'Cargando seña...'}
            </Text>
            <Text
              style={[
                styles.missingBody,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                },
              ]}
            >
              {hydrated
                ? 'Esta seña ya no está disponible o cambió en el diccionario. Vuelve al inicio para explorar las señas activas.'
                : 'Buscando seña sin conexión...'}
            </Text>
            <SecondaryButton
              label="Volver al Diccionario"
              onPress={handleBack}
              style={styles.missingButton}
            />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const glosaText = sena.glosa.trim().toUpperCase();
  const commonName = sena.nombre_comun.trim();
  const isVideoReady = Boolean(
    (activeTab?.kind === 'video' || activeTab?.kind === 'avatar') &&
      resolvedUri &&
      mediaStatus === 'ready',
  );

  const renderPlayerAndFullscreen = (player: VideoPlayer | null) => (
    <>
      <SignDemoPlayer
        sena={sena}
        activeTab={activeTab}
        resolvedUri={resolvedUri}
        posterUri={posterUri}
        mediaStatus={mediaStatus}
        mediaError={mediaError}
        player={player}
        isFullscreen={isFullscreen}
        isScreenFocused={isScreenFocused}
        playbackSpeed={playbackSpeed}
        isPlaying={isPlaying}
        onTogglePlayPause={togglePlayPause}
        onChangeSpeed={setPlaybackSpeed}
        onOpenFullscreen={openFullscreen}
        onRetryMedia={retryMedia}
        onAllowCellular={allowCellularDownload}
        onTryNextMedia={
          mediaTabs.length > 1
            ? () => {
                const currentIndex = mediaTabs.findIndex(
                  (tab) => tab.id === activeTab?.id,
                );
                const nextTab =
                  mediaTabs[(currentIndex + 1 + mediaTabs.length) % mediaTabs.length];
                if (nextTab && nextTab.id !== activeTab?.id) {
                  selectMediaTab(nextTab.id);
                }
              }
            : undefined
        }
      />

      <SignFullscreenModal
        visible={isFullscreen}
        sena={sena}
        activeTab={activeTab}
        resolvedUri={resolvedUri}
        mediaStatus={mediaStatus}
        player={player}
        playbackSpeed={playbackSpeed}
        isPlaying={isPlaying}
        onTogglePlayPause={togglePlayPause}
        onChangeSpeed={setPlaybackSpeed}
        onClose={closeFullscreen}
      />
    </>
  );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['bottom', 'left', 'right']}
    >
      <StatusBar style="light" />

      <CurvedHeader radius="detail" style={styles.curvedHeader}>
        <View style={styles.headerTopRow}>
          <IconButton
            accessibilityLabel="Volver"
            onPress={handleBack}
            style={styles.headerLeftBtn}
          >
            <ArrowLeft size={24} color={colors.onHeader} weight="bold" />
          </IconButton>

          <Text
            numberOfLines={1}
            style={[
              styles.headerPosition,
              {
                color: colors.headerSubtleText,
                fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              },
            ]}
          >
            {positionLabel}
          </Text>

          <IconButton
            accessibilityLabel={
              isFavorite
                ? `Quitar ${glosaText} de favoritas`
                : `Guardar ${glosaText} en favoritas`
            }
            accessibilityState={{ selected: isFavorite }}
            onPress={() => {
              triggerSelectionHaptic();
              void toggleFavorite();
            }}
            style={[
              styles.favoriteButton,
              {
                backgroundColor: colors.headerGlassBg,
                borderColor: colors.headerGlassBorder,
                borderWidth,
              },
            ]}
          >
            <Star
              size={22}
              color={isFavorite ? colors.headerStreakIcon : colors.onHeader}
              weight={isFavorite ? 'fill' : 'regular'}
            />
          </IconButton>
        </View>

        <View style={styles.headerTitleRow}>
          {siblings.totalCount > 1 ? (
            <IconButton
              accessibilityLabel="Seña anterior"
              disabled={!siblings.prevSignId}
              onPress={() => {
                if (siblings.prevSignId) {
                  triggerSelectionHaptic();
                  setActiveSignId(siblings.prevSignId);
                }
              }}
              style={[
                styles.headerArrowBtn,
                {
                  backgroundColor: colors.headerGlassBg,
                  borderColor: colors.headerGlassBorder,
                  borderWidth,
                  opacity: siblings.prevSignId ? 1 : 0.34,
                },
              ]}
            >
              <CaretLeft size={20} color={colors.onHeader} weight="bold" />
            </IconButton>
          ) : null}

          <View
            style={[
              styles.headerTitleBlock,
              siblings.totalCount > 1 && styles.headerTitleCentered,
            ]}
          >
            <Text
              accessibilityRole="header"
              numberOfLines={2}
              style={[
                styles.headerGlosa,
                siblings.totalCount > 1 && styles.headerTextCentered,
                {
                  color: colors.onHeader,
                  fontSize: scaleFont(BASE_FONT_SIZES.h1Onboarding, 'h1'),
                },
              ]}
            >
              {glosaText}
            </Text>
            {shouldShowRedundantSubtitle(glosaText, commonName) ? (
              <Text
                numberOfLines={1}
                style={[
                  styles.headerCommonName,
                  siblings.totalCount > 1 && styles.headerTextCentered,
                  {
                    color: colors.headerSubtleText,
                    fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                  },
                ]}
              >
                {commonName}
              </Text>
            ) : null}
          </View>

          {siblings.totalCount > 1 ? (
            <IconButton
              accessibilityLabel="Seña siguiente"
              disabled={!siblings.nextSignId}
              onPress={() => {
                if (siblings.nextSignId) {
                  triggerSelectionHaptic();
                  setActiveSignId(siblings.nextSignId);
                }
              }}
              style={[
                styles.headerArrowBtn,
                {
                  backgroundColor: colors.headerGlassBg,
                  borderColor: colors.headerGlassBorder,
                  borderWidth,
                  opacity: siblings.nextSignId ? 1 : 0.34,
                },
              ]}
            >
              <CaretRight size={20} color={colors.onHeader} weight="bold" />
            </IconButton>
          ) : null}
        </View>
      </CurvedHeader>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={[styles.body, { maxWidth: maxContentWidth }]}>
          <SignMediaSelectorPills
            tabs={mediaTabs}
            selectedId={activeTab?.id ?? ''}
            onSelect={selectMediaTab}
          />

          {isVideoReady && resolvedUri ? (
            <ActiveVideoPlayerHost
              key={`${activeSignId}:${resolvedUri}`}
              videoUri={resolvedUri}
            >
              {(player) => renderPlayerAndFullscreen(player)}
            </ActiveVideoPlayerHost>
          ) : (
            renderPlayerAndFullscreen(null)
          )}

          <StokoeParametersGrid parameters={stokoeParameters} />

          <SignContextTipsCard
            sena={sena}
            isReferential={Boolean(activeTab?.media.es_referencial)}
          />
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            borderTopWidth: borderWidth,
          },
        ]}
      >
        <View style={[styles.footerInner, { maxWidth: maxContentWidth }]}>
          {canUseCamera ? (
            <PrimaryButton
              label="Practicar esta seña con cámara"
              onPress={() => handlePracticePress(sena)}
              icon={<Camera size={20} color={colors.onPrimary} weight="bold" />}
            />
          ) : cameraComingSoon ? (
            <View style={styles.comingSoonRow}>
              <MetaChip label="Próximamente" />
              <Text
                style={[
                  styles.comingSoonText,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                  },
                ]}
              >
                La práctica con cámara para esta categoría aún no tiene modelo IA activo.
              </Text>
            </View>
          ) : (
            <MultichannelFeedback
              tone="info"
              message="Seña disponible en Diccionario y minijuegos. Aún no habilitada para cámara."
            />
          )}
          <SecondaryButton
            label="Practicar en Minijuegos"
            onPress={() => {
              triggerSelectionHaptic();
              router.push(buildCategoryMinigameHref(sena.categoria_id) as Href);
            }}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  curvedHeader: {
    paddingBottom: SPACING.lg,
  },
  headerTopRow: {
    minHeight: TOUCH_TARGET.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  headerLeftBtn: {
    marginLeft: -SPACING.sm,
  },
  headerPosition: {
    flex: 1,
    fontFamily: FONT_FAMILY.semiBold,
    fontVariant: ['tabular-nums'],
  },
  favoriteButton: {
    borderRadius: RADII.pill,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  headerArrowBtn: {
    borderRadius: RADII.pill,
  },
  headerTitleBlock: {
    flex: 1,
    gap: 2,
  },
  headerTitleCentered: {
    alignItems: 'center',
  },
  headerTextCentered: {
    textAlign: 'center',
  },
  headerGlosa: {
    fontFamily: FONT_FAMILY.bold,
    letterSpacing: 0.5,
    lineHeight: LINE_HEIGHTS.title,
  },
  headerCommonName: {
    fontFamily: FONT_FAMILY.medium,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: SPACING.xxl,
  },
  body: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    gap: SPACING.lg,
  },
  footer: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
  },
  footerInner: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    gap: SPACING.xs + 2,
  },
  comingSoonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  comingSoonText: {
    flex: 1,
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.compact,
  },
  missingWrap: {
    flex: 1,
    paddingHorizontal: SPACING.xl,
    justifyContent: 'center',
    alignItems: 'center',
  },
  missingCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: RADII.cardLarge,
    padding: SPACING.xxl,
    alignItems: 'center',
    gap: SPACING.md,
  },
  missingTitle: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.title,
  },
  missingBody: {
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.body,
  },
  missingButton: {
    width: '100%',
    marginTop: SPACING.xs,
  },
});
