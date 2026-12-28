import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { type Href, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, ArrowRight, Info } from 'phosphor-react-native';
import { usePracticeStore } from '@/store/usePracticeStore';
import { useSessionStore } from '@/store/useSessionStore';
import { CurvedHeader } from '@/ui/components/CurvedHeader';
import { IconButton } from '@/ui/components/IconButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
  LINE_HEIGHTS,
} from '@/ui/tokens/typography';
import { CulturalQuizStickyFooter } from '../components/CulturalQuizStickyFooter';
import { CultureArticleMarkdown } from '../components/CultureArticleMarkdown';
import { CultureKeyPointAccordion } from '../components/CultureKeyPointAccordion';
import { CultureVisualModules } from '../components/visuals/CultureVisualModules';
import { useResolvedCultureSection } from '../hooks/useCultureContent';
import { CULTURAL_QUIZ_ROUND_SIZE } from '../utils/culturalQuiz';

export interface CulturalSectionScreenProps {
  slug: string;
}

/**
 * Pantalla 4.1 — Lector Editorial de Cultura + Quiz cultural por apartado:
 * - Cabecera curva compacta (20 dp).
 * - Pestañas nivel 1 subrayadas fijas (`Explorar` | `Artículo completo`) fuera
 *   del scroll para evitar cortes bajo la curva y diferenciarlas de controles
 *   internos de herramientas.
 * - Cabecera editorial compacta sin texto repetido.
 * - Herramientas integradas directamente sobre el lienzo (cero cajas anidadas).
 */
export function CulturalSectionScreen({ slug }: CulturalSectionScreenProps) {
  const { colors, borderWidth, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const maxContentWidth =
    windowWidth >= 600 || windowWidth > windowHeight ? 680 : 460;
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [viewMode, setViewMode] = useState<'explore' | 'full'>('explore');

  useEffect(() => {
    setViewMode('explore');
  }, [slug]);

  const switchViewMode = useCallback(
    (nextMode: 'explore' | 'full') => {
      if (nextMode === viewMode) return;
      triggerSelectionHaptic();
      setViewMode(nextMode);
      scrollRef.current?.scrollTo({ y: 0, animated: !reducedMotion });
    },
    [reducedMotion, triggerSelectionHaptic, viewMode],
  );

  const session = useSessionStore((state) => state.session);
  const practiceHydrated = usePracticeStore((state) => state.hydrated);
  const hydratePractice = usePracticeStore((state) => state.hydratePractice);
  const culturalQuizProgress = usePracticeStore(
    (state) => state.culturalQuizProgress,
  );

  useEffect(() => {
    if (!practiceHydrated) {
      void hydratePractice(session?.mode === 'auth', session?.userId).catch(
        () => {},
      );
    }
  }, [hydratePractice, practiceHydrated, session?.mode, session?.userId]);

  const { section, resolved, loading } = useResolvedCultureSection(slug);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/community' as Href);
    }
  }, []);

  const quizSectionSlug = resolved?.section.slug ?? section?.slug ?? '';
  const handleStartQuiz = useCallback(() => {
    if (!quizSectionSlug) return;
    router.push(`/community/quiz/${encodeURIComponent(quizSectionSlug)}` as Href);
  }, [quizSectionSlug]);

  if (!section || !resolved) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: colors.background }]}
        edges={['bottom', 'left', 'right']}
      >
        <StatusBar style="light" />
        <CurvedHeader radius="detail">
          <View style={styles.headerRow}>
            <IconButton
              accessibilityLabel="Volver a Cultura"
              onPress={handleBack}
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
                Cultura
              </Text>
            </View>
          </View>
        </CurvedHeader>

        <View style={[styles.notFoundBody, { maxWidth: maxContentWidth }]}>
          <View
            style={[
              styles.infoCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth,
                justifyContent: loading ? 'center' : 'flex-start',
              },
            ]}
          >
            {loading ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Info size={20} color={colors.secondary} weight="fill" />
            )}
            <Text
              style={[
                styles.infoText,
                {
                  color: loading ? colors.textSecondary : colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                },
              ]}
            >
              {loading
                ? 'Cargando artículo…'
                : 'No encontramos este apartado. Puedes volver y elegir otro tema de Cultura.'}
            </Text>
          </View>
          {!loading ? (
            <SecondaryButton
              label="Volver a Cultura"
              onPress={handleBack}
              style={styles.notFoundButton}
            />
          ) : null}
        </View>
      </SafeAreaView>
    );
  }

  const article = resolved.article;
  const showArticleTitle =
    resolved.hasFullArticle &&
    resolved.displayTitle.length > 0 &&
    resolved.displayTitle !== section.title;
  const conciseSubtitle =
    resolved.hasFullArticle && resolved.displaySubtitle.length > 0
      ? resolved.displaySubtitle
      : section.intro;

  const bodyFontSize = scaleFont(BASE_FONT_SIZES.body, 'body');
  const bodyLineHeight = getLineHeightForFontSize(bodyFontSize, 1.52);
  const labelFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
  const labelLineHeight = getLineHeightForFontSize(labelFontSize, 1.35);
  const smallLabelFontSize = scaleFont(BASE_FONT_SIZES.label, 'label');
  const smallLabelLineHeight = getLineHeightForFontSize(
    smallLabelFontSize,
    1.35,
  );
  const articleTitleFontSize = scaleFont(BASE_FONT_SIZES.h1Hero, 'h1');
  const articleTitleLineHeight = getLineHeightForFontSize(
    articleTitleFontSize,
    1.35,
  );
  const headingFontSize = scaleFont(BASE_FONT_SIZES.topbar, 'topbar');
  const headingLineHeight = getLineHeightForFontSize(headingFontSize, 1.35);

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['left', 'right']}
    >
      <StatusBar style="light" />
      <CurvedHeader radius="detail">
        <View style={styles.headerRow}>
          <IconButton
            accessibilityLabel="Volver a Cultura"
            onPress={handleBack}
            style={styles.backButton}
          >
            <ArrowLeft size={22} color={colors.onHeader} weight="bold" />
          </IconButton>
          <View style={styles.headerTextCol}>
            <Text
              accessibilityRole="header"
              numberOfLines={2}
              style={[
                styles.headerTitle,
                {
                  color: colors.onHeader,
                  fontSize: scaleFont(BASE_FONT_SIZES.h1Onboarding, 'h1'),
                },
              ]}
            >
              {section.title}
            </Text>
          </View>
        </View>
      </CurvedHeader>

      {resolved.hasFullArticle ? (
        <View
          accessibilityRole="tablist"
          style={[
            styles.underlineTabBar,
            {
              backgroundColor: colors.surface,
              borderBottomColor: colors.border,
              borderBottomWidth: borderWidth,
            },
          ]}
        >
          <View style={[styles.underlineTabInner, { maxWidth: maxContentWidth }]}>
            <Pressable
              accessibilityRole="tab"
              accessibilityLabel="Explorar"
              accessibilityState={{ selected: viewMode === 'explore' }}
              onPress={() => switchViewMode('explore')}
              style={styles.underlineTab}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.underlineTabText,
                  {
                    color:
                      viewMode === 'explore'
                        ? colors.primary
                        : colors.textSecondary,
                    fontFamily:
                      viewMode === 'explore'
                        ? FONT_FAMILY.bold
                        : FONT_FAMILY.semiBold,
                    fontSize: labelFontSize,
                    lineHeight: labelLineHeight,
                  },
                ]}
              >
                Explorar
              </Text>
              <View
                style={[
                  styles.underlineIndicator,
                  {
                    backgroundColor:
                      viewMode === 'explore' ? colors.primary : 'transparent',
                  },
                ]}
              />
            </Pressable>

            <Pressable
              accessibilityRole="tab"
              accessibilityLabel="Artículo completo"
              accessibilityState={{ selected: viewMode === 'full' }}
              onPress={() => switchViewMode('full')}
              style={styles.underlineTab}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.underlineTabText,
                  {
                    color:
                      viewMode === 'full'
                        ? colors.primary
                        : colors.textSecondary,
                    fontFamily:
                      viewMode === 'full'
                        ? FONT_FAMILY.bold
                        : FONT_FAMILY.semiBold,
                    fontSize: labelFontSize,
                    lineHeight: labelLineHeight,
                  },
                ]}
              >
                Artículo completo
              </Text>
              <View
                style={[
                  styles.underlineIndicator,
                  {
                    backgroundColor:
                      viewMode === 'full' ? colors.primary : 'transparent',
                  },
                ]}
              />
            </Pressable>
          </View>
        </View>
      ) : null}

      <View style={styles.flexOne}>
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: SPACING.xxl + Math.max(insets.bottom, 0) },
          ]}
        >
          <View style={[styles.body, { maxWidth: maxContentWidth }]}>
            {viewMode === 'full' && resolved.hasFullArticle && article ? (
              <View style={styles.articleFlow}>
                <View style={styles.editorialHeader}>
                  {showArticleTitle ? (
                    <Text
                      style={[
                        styles.articleTitle,
                        {
                          color: colors.textPrimary,
                          fontSize: articleTitleFontSize,
                          lineHeight: articleTitleLineHeight,
                        },
                      ]}
                    >
                      {resolved.displayTitle}
                    </Text>
                  ) : null}
                  {conciseSubtitle ? (
                    <Text
                      numberOfLines={2}
                      style={[
                        styles.articleSubtitle,
                        {
                          color: colors.textSecondary,
                          fontSize: bodyFontSize,
                          lineHeight: bodyLineHeight,
                        },
                      ]}
                    >
                      {conciseSubtitle}
                    </Text>
                  ) : null}
                  <Text
                    style={[
                      styles.readingTime,
                      {
                        color: colors.textSecondary,
                        fontSize: smallLabelFontSize,
                        lineHeight: smallLabelLineHeight,
                      },
                    ]}
                  >
                    {`Lectura de ${resolved.readingMinutes} min`}
                  </Text>
                </View>

                <View
                  style={[styles.divider, { backgroundColor: colors.border }]}
                />

                <CultureArticleMarkdown blocks={resolved.blocks} />

                {resolved.sourceReference ? (
                  <Text
                    style={[
                      styles.sourceText,
                      {
                        color: colors.textSecondary,
                        fontSize: smallLabelFontSize,
                        lineHeight: smallLabelLineHeight,
                      },
                    ]}
                  >
                    {`Fuente: ${resolved.sourceReference}`}
                  </Text>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Volver a vista interactiva"
                  onPress={() => switchViewMode('explore')}
                  style={({ pressed }) => [
                    styles.textTransitionLink,
                    {
                      borderTopColor: colors.border,
                      opacity: pressed ? 0.68 : 1,
                    },
                  ]}
                >
                  <ArrowLeft size={16} color={colors.primary} weight="bold" />
                  <Text
                    style={[
                      styles.textTransitionLabel,
                      {
                        color: colors.primary,
                        fontSize: labelFontSize,
                        lineHeight: labelLineHeight,
                      },
                    ]}
                  >
                    Volver a vista interactiva
                  </Text>
                </Pressable>
              </View>
            ) : (
              <>
                <View style={styles.editorialHeader}>
                  {resolved.hasFullArticle && resolved.coverUrl ? (
                    <Image
                      source={{ uri: resolved.coverUrl }}
                      accessibilityLabel={`Portada de ${resolved.displayTitle}`}
                      resizeMode="cover"
                      style={[
                        styles.coverImage,
                        { borderColor: colors.border, borderWidth },
                      ]}
                    />
                  ) : null}

                  {showArticleTitle ? (
                    <Text
                      style={[
                        styles.articleTitle,
                        {
                          color: colors.textPrimary,
                          fontSize: articleTitleFontSize,
                          lineHeight: articleTitleLineHeight,
                        },
                      ]}
                    >
                      {resolved.displayTitle}
                    </Text>
                  ) : null}

                  <Text
                    numberOfLines={2}
                    ellipsizeMode="tail"
                    style={[
                      styles.articleSubtitle,
                      {
                        color: colors.textSecondary,
                        fontSize: bodyFontSize,
                        lineHeight: bodyLineHeight,
                      },
                    ]}
                  >
                    {conciseSubtitle}
                  </Text>

                  {resolved.hasFullArticle ? (
                    <Text
                      style={[
                        styles.readingTime,
                        {
                          color: colors.textSecondary,
                          fontSize: smallLabelFontSize,
                          lineHeight: smallLabelLineHeight,
                        },
                      ]}
                    >
                      {`Lectura de ${resolved.readingMinutes} min`}
                    </Text>
                  ) : null}
                </View>

                <CultureVisualModules section={resolved.section} />

                {resolved.keyPoints.length > 0 ? (
                  <View style={styles.sectionBlock}>
                    <Text
                      accessibilityRole="header"
                      style={[
                        styles.blockTitle,
                        {
                          color: colors.textPrimary,
                          fontSize: headingFontSize,
                          lineHeight: headingLineHeight,
                        },
                      ]}
                    >
                      Puntos clave
                    </Text>
                    <View
                      style={[
                        styles.keyPointsCard,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                          borderWidth,
                        },
                      ]}
                    >
                      {resolved.keyPoints.map((point, index) => (
                        <React.Fragment key={point.id}>
                          {index > 0 ? (
                            <View
                              style={[
                                styles.keyPointDivider,
                                { backgroundColor: colors.border },
                              ]}
                            />
                          ) : null}
                          <CultureKeyPointAccordion point={point} index={index} />
                        </React.Fragment>
                      ))}
                    </View>
                  </View>
                ) : null}

                {resolved.hasFullArticle ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Ver artículo completo"
                    onPress={() => switchViewMode('full')}
                    style={({ pressed }) => [
                      styles.textTransitionLink,
                      {
                        borderTopColor: colors.border,
                        opacity: pressed ? 0.68 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.textTransitionLabel,
                        {
                          color: colors.primary,
                          fontSize: labelFontSize,
                          lineHeight: labelLineHeight,
                        },
                      ]}
                    >
                      Ver artículo completo
                    </Text>
                    <ArrowRight size={16} color={colors.primary} weight="bold" />
                  </Pressable>
                ) : null}
              </>
            )}
          </View>
        </ScrollView>

        {resolved.quizBank.length > 0 ? (
          <View
            style={[
              styles.quizFooter,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.border,
                borderTopWidth: borderWidth,
                paddingBottom: Math.max(insets.bottom, SPACING.sm),
              },
            ]}
          >
            <View style={[styles.quizFooterInner, { maxWidth: maxContentWidth }]}>
              <CulturalQuizStickyFooter
                storedProgress={culturalQuizProgress[resolved.section.slug] ?? null}
                questionCount={Math.min(
                  CULTURAL_QUIZ_ROUND_SIZE,
                  resolved.quizBank.length,
                )}
                onStartQuiz={handleStartQuiz}
              />
            </View>
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
    minHeight: 0,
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
  },
  headerTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  underlineTabBar: {
    width: '100%',
  },
  underlineTabInner: {
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    paddingHorizontal: SPACING.lg,
  },
  underlineTab: {
    flex: 1,
    minHeight: TOUCH_TARGET.minSize,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: SPACING.xs,
  },
  underlineTabText: {
    paddingBottom: SPACING.sm + 2,
  },
  underlineIndicator: {
    width: '100%',
    height: 2,
    borderTopLeftRadius: RADII.pill,
    borderTopRightRadius: RADII.pill,
  },
  scrollContent: {
    flexGrow: 1,
  },
  body: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    gap: SPACING.xl,
  },
  articleFlow: {
    gap: SPACING.md,
  },
  editorialHeader: {
    gap: SPACING.xs + 2,
  },
  coverImage: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: RADII.card,
    marginBottom: SPACING.xs,
  },
  readingTime: {
    fontFamily: FONT_FAMILY.medium,
  },
  articleTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  articleSubtitle: {
    fontFamily: FONT_FAMILY.regular,
  },
  divider: {
    height: 1,
  },
  sourceText: {
    fontFamily: FONT_FAMILY.medium,
    marginTop: SPACING.xs,
  },
  sectionBlock: {
    gap: SPACING.sm,
  },
  blockTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  keyPointsCard: {
    borderRadius: RADII.cardLarge,
    overflow: 'hidden',
  },
  keyPointDivider: {
    height: 1,
    marginHorizontal: SPACING.md,
  },
  textTransitionLink: {
    minHeight: TOUCH_TARGET.minSize,
    borderTopWidth: 1,
    paddingTop: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs + 2,
  },
  textTransitionLabel: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  quizFooter: {
    paddingTop: SPACING.sm,
    paddingHorizontal: SPACING.lg,
  },
  quizFooterInner: {
    width: '100%',
    alignSelf: 'center',
  },
  notFoundBody: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xl,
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
});
