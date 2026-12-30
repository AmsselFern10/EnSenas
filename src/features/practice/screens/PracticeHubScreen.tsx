import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { type Href, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING } from '@/ui/tokens/spacing';
import { CameraAccessGrid } from '../components/CameraAccessGrid';
import { CameraCategorySheet } from '../components/CameraCategorySheet';
import { LessonPreviewPath } from '../components/LessonPreviewPath';
import { MinigamesListCard } from '../components/MinigamesListCard';
import { PracticeHeader } from '../components/PracticeHeader';
import { PreGameSheet } from '../components/PreGameSheet';
import { StreakDetailModal } from '../components/StreakDetailModal';
import { usePracticeHub } from '../hooks/usePracticeHub';
import {
  buildCameraHref,
  buildGameHref,
  type GameRouteConfig,
} from '../utils/preGameConfig';

export interface PracticeHubScreenProps {
  initialMode?: string;
}

/**
 * Pantalla 2.0 Hub de Práctica Dual (Actividades | Lecciones · Pronto).
 * Conecta Cámara IA (Por categoría 2.0C y Deletrear palabras, sin Modo Libre),
 * los 6 minijuegos sin cámara (hoja Pre-Partida 2.1) y el anticipo de Lecciones (2.0B).
 */
export function PracticeHubScreen({ initialMode }: PracticeHubScreenProps) {
  const { colors } = useAppTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const maxContentWidth = windowWidth >= 600 || windowWidth > windowHeight ? 720 : 460;
  const {
    activeSegment,
    setActiveSegment,
    categorias,
    senas,
    multimedia,
    favorites,
    cameraCategories,
    streakDays,
    streakActual,
    streakMaxima,
    streakUltimaFechaLocal,
    streakPracticeDates,
    isOnline,
    cameraSheetVisible,
    openCameraCategories,
    closeCameraCategories,
    selectedGameMode,
    openPreGame,
    closePreGame,
  } = usePracticeHub(initialMode);

  const handlePressSpelling = useCallback(() => {
    router.push(buildCameraHref({ mode: 'spelling' }) as Href);
  }, []);

  const handleSelectCameraCategory = useCallback(
    (categoryId: string) => {
      closeCameraCategories();
      router.push(buildCameraHref({ mode: 'category', categoryId }) as Href);
    },
    [closeCameraCategories],
  );

  const handleStartGame = useCallback(
    (config: GameRouteConfig) => {
      closePreGame();
      router.push(buildGameHref(config) as Href);
    },
    [closePreGame],
  );

  const handleGoToActivities = useCallback(() => {
    setActiveSegment('ACTIVITIES');
  }, [setActiveSegment]);

  const [streakModalVisible, setStreakModalVisible] = useState(false);

  const handleOpenStreakModal = useCallback(() => {
    setStreakModalVisible(true);
  }, []);

  const handleCloseStreakModal = useCallback(() => {
    setStreakModalVisible(false);
  }, []);

  const handleGoToPracticeFromStreak = useCallback(() => {
    setStreakModalVisible(false);
    setActiveSegment('ACTIVITIES');
  }, [setActiveSegment]);

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['left', 'right']}
    >
      <StatusBar style="light" />

      <PracticeHeader
        selectedSegment={activeSegment}
        onSelectSegment={setActiveSegment}
        streakDays={streakDays}
        isOnline={isOnline}
        onStreakPress={handleOpenStreakModal}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={[styles.body, { maxWidth: maxContentWidth }]}>
          {activeSegment === 'ACTIVITIES' ? (
            <>
              <CameraAccessGrid
                eligibleCategoryCount={cameraCategories.length}
                onPressByCategory={openCameraCategories}
                onPressSpelling={handlePressSpelling}
              />

              <MinigamesListCard onSelectMode={openPreGame} />
            </>
          ) : (
            <LessonPreviewPath onGoToActivities={handleGoToActivities} />
          )}
        </View>
      </ScrollView>

      <CameraCategorySheet
        visible={cameraSheetVisible}
        categories={cameraCategories}
        onClose={closeCameraCategories}
        onSelectCategory={handleSelectCameraCategory}
      />

      <PreGameSheet
        visible={selectedGameMode !== null}
        mode={selectedGameMode}
        categorias={categorias}
        senas={senas}
        multimedia={multimedia}
        favorites={favorites}
        onClose={closePreGame}
        onStartGame={handleStartGame}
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
    gap: SPACING.xl,
  },
});
