import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { type Href, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  buildCameraHref,
  CameraCategorySheet,
  hasTrainedCameraModel,
  StreakDetailModal,
} from '@/features/practice';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING } from '@/ui/tokens/spacing';
import { DailySignShowcase } from '../components/DailySignShowcase';
import { HomeHeroHeader } from '../components/HomeHeroHeader';
import { HomeShortcutsCard } from '../components/HomeShortcutsCard';
import { SignQuickDemoSheet } from '../components/SignQuickDemoSheet';
import {
  type HomeShortcutItem,
  resolveHomeShortcutAction,
} from '../shortcuts';
import { useHomeDashboard } from '../useHomeDashboard';

type ActiveDemoMode = 'daily' | 'starter' | null;

/**
 * Pantalla 1.0 Inicio Contextual (Módulo 1).
 * Integra las 3 zonas oficiales sin tarjetas anidadas ni métricas en cero:
 * 1) Cabecera curva con saludo, estado sin conexión, racha y bloque focal único.
 * 2) Vitrina «Seña del día» + hoja inferior interactiva de acceso rápido.
 * 3) Lista única agrupada de 6 accesos rápidos hacia Práctica y Comunidad.
 */
export function HomeScreen() {
  const { colors } = useAppTheme();
  const {
    hydrated,
    greetingTitle,
    isGuest,
    needsReauth,
    offlineStatusLabel,
    streakDays,
    streakActual,
    streakMaxima,
    streakUltimaFechaLocal,
    streakPracticeDates,
    heroState,
    starterSign,
    dailySign,
    cameraCategories,
    shortcuts,
  } = useHomeDashboard();

  const [demoMode, setDemoMode] = useState<ActiveDemoMode>(null);
  const [cameraSheetVisible, setCameraSheetVisible] = useState(false);
  const [streakModalVisible, setStreakModalVisible] = useState(false);

  const handlePrimaryHeroPress = useCallback(() => {
    if (heroState.kind === 'first_time') {
      if (starterSign) {
        setDemoMode('starter');
      } else {
        router.navigate('/(tabs)/dictionary');
      }
      return;
    }

    router.navigate('/(tabs)/practice');
  }, [heroState.kind, starterSign]);

  const handleStreakPress = useCallback(() => {
    setStreakModalVisible(true);
  }, []);

  const handleCloseStreakModal = useCallback(() => {
    setStreakModalVisible(false);
  }, []);

  const handleGoToPracticeFromStreak = useCallback(() => {
    setStreakModalVisible(false);
    router.navigate('/(tabs)/practice?mode=games' as Href);
  }, []);

  const handleOpenDailyDemo = useCallback(() => {
    setDemoMode('daily');
  }, []);

  const handleCloseSheet = useCallback(() => {
    setDemoMode(null);
  }, []);

  const handleSelectShortcut = useCallback((item: HomeShortcutItem) => {
    const action = resolveHomeShortcutAction(item);
    if (action.kind === 'open_camera_categories') {
      setCameraSheetVisible(true);
      return;
    }
    router.navigate(action.route as Href);
  }, []);

  const handleCloseCameraSheet = useCallback(() => {
    setCameraSheetVisible(false);
  }, []);

  const handleSelectCameraCategory = useCallback((categoryId: string) => {
    setCameraSheetVisible(false);
    router.push(buildCameraHref({ mode: 'category', categoryId }) as Href);
  }, []);

  const activeSheetItem =
    demoMode === 'starter'
      ? starterSign
      : demoMode === 'daily'
        ? dailySign
        : null;

  const sheetTitle =
    demoMode === 'starter' ? 'Tu primera seña' : 'Seña del día';

  const canPracticeActiveWithCamera = Boolean(
    activeSheetItem?.soportaCamara &&
      activeSheetItem.sena.id &&
      activeSheetItem.categoryId &&
      hasTrainedCameraModel(activeSheetItem.categoryName) &&
      cameraCategories.some(
        (entry) => entry.category.id === activeSheetItem.categoryId,
      ),
  );

  const handlePracticeNow = useCallback(() => {
    const item = activeSheetItem;
    setDemoMode(null);
    if (canPracticeActiveWithCamera && item?.sena.id) {
      router.push(
        buildCameraHref({
          mode: 'sign',
          senaId: item.sena.id,
          categoryId: item.categoryId,
          glosa: item.glosa,
        }) as Href,
      );
      return;
    }
    router.navigate('/(tabs)/practice?mode=games' as Href);
  }, [activeSheetItem, canPracticeActiveWithCamera]);

  const handleOpenDictionary = useCallback(() => {
    const targetSignId = activeSheetItem?.sena?.id;
    setDemoMode(null);
    if (targetSignId) {
      router.push(`/dictionary/sign/${encodeURIComponent(targetSignId)}` as Href);
      return;
    }
    router.navigate('/(tabs)/dictionary');
  }, [activeSheetItem?.sena?.id]);

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['left', 'right']}
    >
      <StatusBar style="light" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <HomeHeroHeader
          greetingTitle={greetingTitle}
          offlineStatusLabel={offlineStatusLabel}
          isGuest={isGuest}
          streakDays={streakDays}
          heroState={heroState}
          onPrimaryAction={handlePrimaryHeroPress}
          onStreakPress={handleStreakPress}
        />

        <View style={styles.body}>
          {needsReauth ? (
            <MultichannelFeedback
              tone="info"
              message="Tu sesión en la nube requiere volver a entrar cuando tengas internet. Tu catálogo y progreso local siguen activos."
            />
          ) : null}

          {dailySign ? (
            <DailySignShowcase
              dailySign={dailySign}
              onOpenDemo={handleOpenDailyDemo}
            />
          ) : hydrated ? (
            <MultichannelFeedback
              tone="info"
              message="Preparando tu diccionario de señas. Mientras tanto, explora los accesos rápidos."
            />
          ) : null}

          <HomeShortcutsCard
            shortcuts={shortcuts}
            onSelectShortcut={handleSelectShortcut}
          />
        </View>
      </ScrollView>

      <SignQuickDemoSheet
        visible={demoMode !== null && activeSheetItem !== null}
        signItem={activeSheetItem}
        eyebrowLabel={sheetTitle}
        canPracticeWithCamera={canPracticeActiveWithCamera}
        onClose={handleCloseSheet}
        onPracticeNow={handlePracticeNow}
        onOpenDictionary={handleOpenDictionary}
      />

      <CameraCategorySheet
        visible={cameraSheetVisible}
        categories={cameraCategories}
        onClose={handleCloseCameraSheet}
        onSelectCategory={handleSelectCameraCategory}
      />

      <StreakDetailModal
        visible={streakModalVisible}
        rachaActual={streakActual}
        rachaMaxima={streakMaxima}
        ultimaFechaLocal={streakUltimaFechaLocal}
        practiceDates={streakPracticeDates}
        onClose={handleCloseStreakModal}
        onGoToPractice={handleGoToPracticeFromStreak}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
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
});
