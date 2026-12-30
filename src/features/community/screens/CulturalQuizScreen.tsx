import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { type Href, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Info } from 'phosphor-react-native';
import { usePracticeStore } from '@/store/usePracticeStore';
import { useSessionStore } from '@/store/useSessionStore';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { CurvedHeader } from '@/ui/components/CurvedHeader';
import { IconButton } from '@/ui/components/IconButton';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
  LINE_HEIGHTS,
} from '@/ui/tokens/typography';
import { CulturalQuizRunner } from '../components/CulturalQuizRunner';
import { useResolvedCultureSection } from '../hooks/useCultureContent';

export interface CulturalQuizScreenProps {
  slug: string;
}

/**
 * Pantalla dedicada del Quiz corto (sin BottomTabBar):
 * - Cabecera compacta de 20 dp con botón Atrás de 48 × 48 dp.
 * - Confirmación suave si el usuario intenta salir con una ronda en curso.
 * - Guarda el resultado únicamente en `@cultural_quiz_progress`.
 */
export function CulturalQuizScreen({ slug }: CulturalQuizScreenProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const maxContentWidth =
    windowWidth >= 600 || windowWidth > windowHeight ? 680 : 460;

  const session = useSessionStore((state) => state.session);
  const practiceHydrated = usePracticeStore((state) => state.hydrated);
  const hydratePractice = usePracticeStore((state) => state.hydratePractice);
  const saveCulturalQuiz = usePracticeStore((state) => state.saveCulturalQuiz);

  useEffect(() => {
    if (!practiceHydrated) {
      void hydratePractice(session?.mode === 'auth', session?.userId).catch(
        () => {},
      );
    }
  }, [hydratePractice, practiceHydrated, session?.mode, session?.userId]);

  const { section, resolved, loading } = useResolvedCultureSection(slug);
  const [hasQuizProgress, setHasQuizProgress] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);

  const handleProgressChange = useCallback((inProgress: boolean) => {
    setHasQuizProgress(inProgress);
  }, []);

  const targetArticleSlug =
    resolved?.section.slug ??
    (typeof slug === 'string' ? slug.trim() : '');

  const navigateBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else if (targetArticleSlug.length > 0) {
      router.replace(
        `/community/article/${encodeURIComponent(targetArticleSlug)}` as Href,
      );
    } else {
      router.replace('/(tabs)/community' as Href);
    }
  }, [targetArticleSlug]);

  const handleSaveResult = useCallback(
    async (targetSlug: string, score: number, total: number) => {
      await saveCulturalQuiz(targetSlug, score, total);
    },
    [saveCulturalQuiz],
  );

  const handleReadRelated = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    if (!targetArticleSlug) {
      router.replace('/(tabs)/community' as Href);
      return;
    }
    router.replace(
      `/community/article/${encodeURIComponent(targetArticleSlug)}` as Href,
    );
  }, [targetArticleSlug]);

  const handleRequestBack = useCallback(() => {
    if (confirmVisible) {
      setConfirmVisible(false);
      return;
    }
    if (hasQuizProgress) {
      setConfirmVisible(true);
      return;
    }
    navigateBack();
  }, [confirmVisible, hasQuizProgress, navigateBack]);

  const handleExitRequest = useCallback(() => {
    setConfirmVisible(false);
    navigateBack();
  }, [navigateBack]);

  const handleCloseConfirm = useCallback(() => {
    setConfirmVisible(false);
  }, []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        handleRequestBack();
        return true;
      },
    );
    return () => subscription.remove();
  }, [handleRequestBack]);

  const headerSubtitle = resolved?.section.title ?? 'Refuerza lo aprendido';

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['bottom', 'left', 'right']}
    >
      <StatusBar style="light" />
      <CurvedHeader radius="detail">
        <View style={styles.headerRow}>
          <IconButton
            accessibilityLabel="Volver al apartado"
            onPress={handleRequestBack}
            style={styles.backButton}
          >
            <ArrowLeft size={22} color={colors.onHeader} weight="bold" />
          </IconButton>
          <View style={styles.headerTextCol}>
            <Text
              accessibilityRole="header"
              style={[
                styles.headerTitle,
                {
                  color: colors.onHeader,
                  fontSize: scaleFont(BASE_FONT_SIZES.h1Onboarding, 'h1'),
                },
              ]}
            >
              Quiz cultural
            </Text>
            <Text
              style={[
                styles.headerSubtitle,
                {
                  color: colors.headerSubtleText,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {headerSubtitle}
            </Text>
          </View>
        </View>
      </CurvedHeader>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={[styles.body, { maxWidth: maxContentWidth }]}>
          {section && resolved ? (
            <CulturalQuizRunner
              sectionSlug={resolved.section.slug}
              quizBank={resolved.quizBank}
              loading={loading}
              onProgressChange={handleProgressChange}
              onExitRequest={handleExitRequest}
              onSaveResult={handleSaveResult}
              onReadRelated={handleReadRelated}
            />
          ) : loading ? (
            <View style={styles.notFoundBlock}>
              <View
                style={[
                  styles.infoCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderWidth,
                    justifyContent: 'center',
                  },
                ]}
              >
                <ActivityIndicator size="small" color={colors.primary} />
                <Text
                  style={[
                    styles.infoText,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                    },
                  ]}
                >
                  Preparando el quiz…
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.notFoundBlock}>
              <View
                style={[
                  styles.infoCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderWidth,
                  },
                ]}
              >
                <Info size={20} color={colors.secondary} weight="fill" />
                <Text
                  style={[
                    styles.infoText,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                      lineHeight: getLineHeightForFontSize(
                        scaleFont(BASE_FONT_SIZES.body, 'body'),
                        1.52,
                      ),
                    },
                  ]}
                >
                  No encontramos este quiz. Puedes volver y elegir otro tema de
                  Cultura.
                </Text>
              </View>
              <SecondaryButton
                label="Volver a Cultura"
                onPress={handleExitRequest}
                style={styles.notFoundButton}
              />
            </View>
          )}
        </View>
      </ScrollView>

      <BottomSheetModal
        visible={confirmVisible}
        onClose={handleCloseConfirm}
        title="¿Quieres salir del quiz?"
      >
        <View style={styles.confirmContent}>
          <Text
            style={[
              styles.confirmText,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                lineHeight: getLineHeightForFontSize(
                  scaleFont(BASE_FONT_SIZES.body, 'body'),
                  1.52,
                ),
              },
            ]}
          >
            Tu avance de esta ronda no se guardará. Puedes volver a intentarlo
            cuando quieras.
          </Text>
          <PrimaryButton
            label="Seguir respondiendo"
            onPress={handleCloseConfirm}
            style={styles.confirmButton}
          />
          <SecondaryButton
            label="Salir del quiz"
            onPress={handleExitRequest}
            style={styles.confirmButton}
          />
        </View>
      </BottomSheetModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    minHeight: TOUCH_TARGET.minSize,
  },
  backButton: {
    marginLeft: -SPACING.sm,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  headerTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  headerSubtitle: {
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.compact,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: SPACING.xxl,
  },
  body: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    gap: SPACING.md,
  },
  notFoundBlock: {
    gap: SPACING.md,
  },
  infoCard: {
    borderRadius: RADII.card,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  infoText: {
    flex: 1,
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  notFoundButton: {
    minHeight: TOUCH_TARGET.primaryButtonHeight,
  },
  confirmContent: {
    gap: SPACING.md,
  },
  confirmText: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  confirmButton: {
    minHeight: TOUCH_TARGET.primaryButtonHeight,
  },
});
