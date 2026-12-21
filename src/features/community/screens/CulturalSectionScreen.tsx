import React, { useCallback, useEffect } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { type Href, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Info } from 'phosphor-react-native';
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
import { CultureKeyPointAccordion } from '../components/CultureKeyPointAccordion';
import { CultureTimeline } from '../components/CultureTimeline';
import { useResolvedCultureSection } from '../hooks/useCultureContent';

export interface CulturalSectionScreenProps {
  slug: string;
}

/**
 * Pantalla 4.1 — Lector Editorial de Cultura + Quiz corto por apartado.
 * Cabecera curva compacta de 20 dp, resumen único, puntos clave agrupados y
 * barra inferior fija con el acceso siempre visible al quiz.
 */
export function CulturalSectionScreen({ slug }: CulturalSectionScreenProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const maxContentWidth =
    windowWidth >= 600 || windowWidth > windowHeight ? 680 : 460;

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

  const { section, resolved } = useResolvedCultureSection(slug);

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
                },
              ]}
            >
              No encontramos este apartado. Puedes volver y elegir otro tema de
              Cultura.
            </Text>
          </View>
          <SecondaryButton
            label="Volver a Cultura"
            onPress={handleBack}
            style={styles.notFoundButton}
          />
        </View>
      </SafeAreaView>
    );
  }

  const article = resolved.article;
  const showArticleTitle =
    resolved.hasFullArticle &&
    resolved.displayTitle.length > 0 &&
    resolved.displayTitle !== section.title;
  const showArticleSubtitle =
    resolved.hasFullArticle &&
    resolved.displaySubtitle.length > 0 &&
    resolved.displaySubtitle !== section.subtitle;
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

      <View style={styles.flexOne}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: SPACING.xxxl + Math.max(insets.bottom, 0) },
          ]}
        >
          <View style={[styles.body, { maxWidth: maxContentWidth }]}>
            <View
              style={[
                styles.summaryCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderWidth,
                },
              ]}
            >
              {!resolved.hasFullArticle ? (
                <Text
                  style={[
                    styles.intro,
                    {
                      color: colors.textPrimary,
                      fontSize: bodyFontSize,
                      lineHeight: bodyLineHeight,
                    },
                  ]}
                >
                  {section.intro}
                </Text>
              ) : null}

              {resolved.hasFullArticle && article ? (
                <>
                  {resolved.coverUrl ? (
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
                  {showArticleSubtitle ? (
                    <Text
                      style={[
                        styles.articleSubtitle,
                        {
                          color: colors.textSecondary,
                          fontSize: labelFontSize,
                          lineHeight: labelLineHeight,
                        },
                      ]}
                    >
                      {resolved.displaySubtitle}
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

                  {resolved.blocks.map((block) => {
                    if (block.kind === 'heading') {
                      return (
                        <Text
                          key={block.id}
                          accessibilityRole="header"
                          style={[
                            styles.articleHeading,
                            {
                              color: colors.textPrimary,
                              fontSize: headingFontSize,
                              lineHeight: headingLineHeight,
                            },
                          ]}
                        >
                          {block.text}
                        </Text>
                      );
                    }
                    if (block.kind === 'bullets' && block.items) {
                      return (
                        <View key={block.id} style={styles.bulletList}>
                          {block.items.map((item, itemIndex) => (
                            <View
                              key={`${block.id}-${itemIndex}`}
                              style={styles.bulletRow}
                            >
                              <View
                                style={[
                                  styles.bulletDot,
                                  { backgroundColor: colors.primary },
                                ]}
                              />
                              <Text
                                style={[
                                  styles.articleParagraph,
                                  styles.bulletText,
                                  {
                                    color: colors.textPrimary,
                                    fontSize: bodyFontSize,
                                    lineHeight: bodyLineHeight,
                                  },
                                ]}
                              >
                                {item}
                              </Text>
                            </View>
                          ))}
                        </View>
                      );
                    }
                    return (
                      <Text
                        key={block.id}
                        style={[
                          styles.articleParagraph,
                          {
                            color: colors.textPrimary,
                            fontSize: bodyFontSize,
                            lineHeight: bodyLineHeight,
                          },
                        ]}
                      >
                        {block.text}
                      </Text>
                    );
                  })}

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
                </>
              ) : null}

              {section.tipo === 'HISTORIA' ? <CultureTimeline /> : null}
            </View>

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
          </View>
        </ScrollView>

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
              onStartQuiz={handleStartQuiz}
            />
          </View>
        </View>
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
  scrollContent: {
    flexGrow: 1,
  },
  body: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    gap: SPACING.lg,
  },
  summaryCard: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  intro: {
    fontFamily: FONT_FAMILY.regular,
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
    fontFamily: FONT_FAMILY.medium,
  },
  articleHeading: {
    fontFamily: FONT_FAMILY.bold,
    marginTop: SPACING.xs,
  },
  articleParagraph: {
    fontFamily: FONT_FAMILY.regular,
  },
  bulletList: {
    gap: SPACING.xs,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: RADII.pill,
    marginTop: 7,
  },
  bulletText: {
    flex: 1,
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
