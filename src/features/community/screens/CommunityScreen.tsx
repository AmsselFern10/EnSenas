import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { type Href, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  BookOpen,
  CaretRight,
  CheckCircle,
  Info,
  Lightbulb,
  UsersThree,
} from 'phosphor-react-native';
import { usePracticeStore } from '@/store/usePracticeStore';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';
import {
  CurvedTabBanner,
  TAB_BANNER_COMPACT_PADDING,
  TAB_BANNER_MIN_HEIGHT,
  TAB_BANNER_COMPACT_HEIGHT,
  TAB_BANNER_ROW_HEIGHT,
} from '@/ui/components/CurvedTabBanner';
import { usePressScale } from '@/ui/components/usePressScale';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { MOTION_DURATION, MOTION_EASING } from '@/ui/tokens/motion';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  COMMUNITY_PORTAL_SECTIONS,
  type CommunityPortalSectionKey,
} from '../constants/communityPortal';
import { useCultureArticles } from '../hooks/useCultureContent';
import {
  resolveAllCultureSections,
  resolveDynamicCultureArticle,
} from '../utils/cultureContent';
import { CommunityPortalSelector } from '../components/CommunityPortalSelector';
import { DirectoryMapSectionView } from '../components/DirectoryMapSectionView';
import { ForumSectionView } from '../components/ForumSectionView';
import { TutorResourcesSectionView } from '../components/TutorResourcesSectionView';
import type { TutorResourcesTab } from '../constants/tutorResources';
import type {
  CultureSectionDefinition,
  CultureSectionIconKey,
} from '../types';

function renderCultureSectionIcon(
  iconKey: CultureSectionIconKey,
  color: string,
) {
  switch (iconKey) {
    case 'history':
      return <BookOpen size={20} color={color} weight="regular" />;
    case 'laws':
      return <CheckCircle size={20} color={color} weight="regular" />;
    case 'community':
      return <UsersThree size={20} color={color} weight="regular" />;
    case 'myths':
      return <Lightbulb size={20} color={color} weight="regular" />;
  }
}

interface CultureSectionRowProps {
  section: CultureSectionDefinition;
  progressScore: number | null;
  progressTotal: number | null;
  onPress: (slug: string) => void;
}

const CultureSectionRow = memo(function CultureSectionRow({
  section,
  progressScore,
  progressTotal,
  onPress,
}: CultureSectionRowProps) {
  const { colors, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [focused, setFocused] = useState(false);
  const { animatedStyle: pressStyle, onPressIn, onPressOut } = usePressScale(false);

  const hasProgress =
    progressScore !== null &&
    progressTotal !== null &&
    progressTotal > 0;

  return (
    <Animated.View style={pressStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${section.title}. ${section.subtitle}${
          hasProgress
            ? `. Último resultado del quiz: ${progressScore} de ${progressTotal}`
            : ''
        }`}
        accessibilityHint="Abre el apartado para leer y practicar con un quiz corto"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={() => {
          triggerSelectionHaptic();
          onPress(section.slug);
        }}
        style={({ pressed }) => [
          styles.cardButton,
          {
            backgroundColor: focused ? colors.primarySoft : colors.surface,
            opacity: pressed && reducedMotion ? 0.78 : 1,
          },
        ]}
      >
        <View style={[styles.iconSquare, { backgroundColor: colors.primarySoft }]}>
          {renderCultureSectionIcon(section.iconKey, colors.primary)}
        </View>

        <View style={styles.cardTextCol}>
          <Text
            style={[
              styles.cardTitle,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
              },
            ]}
          >
            {section.title}
          </Text>
          <Text
            style={[
              styles.cardSubtitle,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              },
            ]}
          >
            {section.subtitle}
          </Text>
          {hasProgress ? (
            <View style={styles.progressRow}>
              <CheckCircle size={14} color={colors.success} weight="fill" />
              <Text
                style={[
                  styles.progressText,
                  {
                    color: colors.success,
                    fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                  },
                ]}
              >
                {`Quiz: ${progressScore} de ${progressTotal}`}
              </Text>
            </View>
          ) : null}
        </View>

        <CaretRight size={18} color={colors.textSecondary} weight="bold" />
      </Pressable>
    </Animated.View>
  );
});

const QUICK_RETURN_HIDE_DELTA = 10;
const QUICK_RETURN_SHOW_DELTA = -8;
const QUICK_RETURN_MIN_SCROLL_Y = 40;
const QUICK_RETURN_TOP_THRESHOLD = 12;
const HEADER_COLLAPSE_TRANSLATE_Y =
  SPACING.lg +
  TAB_BANNER_ROW_HEIGHT +
  SPACING.md -
  TAB_BANNER_COMPACT_PADDING;

export interface CommunityScreenProps {
  initialSection?: CommunityPortalSectionKey;
  initialTutorSubtab?: TutorResourcesTab;
  initialInstitutionId?: string;
}

/**
 * Portal de Comunidad 4.0 con banner unificado y selector de 4 bloques:
 * Cultura, Foro, Mapa y Asistente. En Cultura y Foro el banner es colapsable;
 * en Mapa y Asistente se muestra directamente en modo compacto.
 */
export function CommunityScreen({
  initialSection = 'CULTURA',
  initialTutorSubtab = 'TUTOR',
  initialInstitutionId,
}: CommunityScreenProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const maxContentWidth =
    windowWidth >= 600 || windowWidth > windowHeight ? 720 : 460;
  const expandedHeaderHeight = insets.top + TAB_BANNER_MIN_HEIGHT;
  const compactHeaderHeight = insets.top + TAB_BANNER_COMPACT_HEIGHT;
  const headerTranslateY = useSharedValue<number>(0);
  const headerOpacity = useSharedValue<number>(1);
  const lastScrollYRef = useRef(0);
  const headerCollapsedRef = useRef(false);
  const [headerCollapsed, setHeaderCollapsed] = useState(false);
  const collapsibleContentPaddingTop =
    (headerCollapsed ? compactHeaderHeight : expandedHeaderHeight) + SPACING.lg;

  const session = useSessionStore((state) => state.session);
  const isOnline = useSyncStore((state) => state.isOnline);
  const isAuthenticated = session?.mode === 'auth' && Boolean(session.userId);
  const practiceHydrated = usePracticeStore((state) => state.hydrated);
  const hydratePractice = usePracticeStore((state) => state.hydratePractice);
  const culturalQuizProgress = usePracticeStore(
    (state) => state.culturalQuizProgress,
  );
  const { articles: cultureArticles } = useCultureArticles();

  const [selectedSection, setSelectedSection] =
    useState<CommunityPortalSectionKey>(initialSection);
  const [cultureTypeFilter, setCultureTypeFilter] = useState<
    'ALL' | CultureSectionDefinition['tipo']
  >('ALL');

  const cultureEntries = useMemo<CultureSectionDefinition[]>(() => {
    const resolvedBase = resolveAllCultureSections(cultureArticles);
    const matchedArticleSlugs = new Set<string>();
    const baseEntries: CultureSectionDefinition[] = [];

    for (const item of resolvedBase) {
      baseEntries.push(item.section);
      if (item.article?.slug) {
        matchedArticleSlugs.add(item.article.slug.trim().toLowerCase());
      }
      for (const slug of item.section.catalogSlugs) {
        matchedArticleSlugs.add(slug.trim().toLowerCase());
      }
    }

    const dynamicArticles = cultureArticles
      .filter(
        (article) =>
          article &&
          article.activo !== false &&
          typeof article.slug === 'string' &&
          article.slug.trim().length > 0 &&
          !matchedArticleSlugs.has(article.slug.trim().toLowerCase()),
      )
      .slice()
      .sort((a, b) => {
        if (a.orden !== b.orden) return a.orden - b.orden;
        return a.id.localeCompare(b.id);
      });

    const dynamicEntries: CultureSectionDefinition[] = [];
    for (const article of dynamicArticles) {
      const resolved = resolveDynamicCultureArticle(
        article.slug,
        cultureArticles,
      );
      if (resolved) {
        dynamicEntries.push(resolved.section);
      }
    }
    return [...baseEntries, ...dynamicEntries];
  }, [cultureArticles]);

  const filteredCultureEntries = useMemo(
    () =>
      cultureTypeFilter === 'ALL'
        ? cultureEntries
        : cultureEntries.filter((entry) => entry.tipo === cultureTypeFilter),
    [cultureEntries, cultureTypeFilter],
  );

  const cultureFilterOptions: readonly {
    value: 'ALL' | CultureSectionDefinition['tipo'];
    label: string;
  }[] = [
    { value: 'ALL', label: 'Todos' },
    { value: 'HISTORIA', label: 'Historia' },
    { value: 'MARCO_LEGAL', label: 'Marco legal' },
    { value: 'CONVIVENCIA', label: 'Convivencia' },
    { value: 'MITOS_REALIDADES', label: 'Mitos y realidades' },
  ];

  useEffect(() => {
    setSelectedSection(initialSection);
  }, [initialSection]);

  const prevSectionRef = useRef(selectedSection);
  useEffect(() => {
    if (prevSectionRef.current === selectedSection) return;
    prevSectionRef.current = selectedSection;
    headerTranslateY.value = 0;
    headerOpacity.value = 1;
    lastScrollYRef.current = 0;
    headerCollapsedRef.current = false;
    setHeaderCollapsed(false);
  }, [headerOpacity, headerTranslateY, selectedSection]);

  useEffect(() => {
    if (!practiceHydrated) {
      void hydratePractice(session?.mode === 'auth', session?.userId).catch(
        () => {},
      );
    }
  }, [hydratePractice, practiceHydrated, session?.mode, session?.userId]);

  const handleSelectSection = useCallback(
    (key: CommunityPortalSectionKey) => {
      setSelectedSection(key);
    },
    [],
  );

  const handleExploreCulture = useCallback(() => {
    setSelectedSection('CULTURA');
  }, []);

  const handleOpenSection = useCallback((slug: string) => {
    router.push(`/community/article/${encodeURIComponent(slug)}` as Href);
  }, []);

  const handleBodyScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const yActual = Math.max(0, event.nativeEvent.contentOffset.y);
      const deltaY = yActual - lastScrollYRef.current;
      lastScrollYRef.current = yActual;

      let nextCollapsed = headerCollapsedRef.current;
      if (yActual <= QUICK_RETURN_TOP_THRESHOLD) {
        nextCollapsed = false;
      } else if (deltaY < QUICK_RETURN_SHOW_DELTA) {
        nextCollapsed = false;
      } else if (
        deltaY > QUICK_RETURN_HIDE_DELTA &&
        yActual > QUICK_RETURN_MIN_SCROLL_Y
      ) {
        nextCollapsed = true;
      }

      if (nextCollapsed === headerCollapsedRef.current) return;
      headerCollapsedRef.current = nextCollapsed;
      setHeaderCollapsed(nextCollapsed);

      if (reducedMotion) {
        headerTranslateY.value = 0;
        headerOpacity.value = withTiming(nextCollapsed ? 0 : 1, {
          duration: Math.min(MOTION_DURATION.reducedFade, 180),
          easing: MOTION_EASING.easeOut,
        });
      } else {
        headerOpacity.value = 1;
        headerTranslateY.value = withTiming(
          nextCollapsed ? -HEADER_COLLAPSE_TRANSLATE_Y : 0,
          {
            duration: MOTION_DURATION.togglePill,
            easing: MOTION_EASING.easeOut,
          },
        );
      }
    },
    [headerOpacity, headerTranslateY, reducedMotion],
  );

  const expandedHeaderAnimatedStyle = useAnimatedStyle(
    () => {
      if (reducedMotion) {
        return { opacity: headerOpacity.value };
      }
      return { transform: [{ translateY: headerTranslateY.value }] };
    },
    [reducedMotion],
  );

  const activePortalSection =
    COMMUNITY_PORTAL_SECTIONS.find(
      (section) => section.key === selectedSection,
    ) ?? COMMUNITY_PORTAL_SECTIONS[0];
  const isCollapsibleHeader =
    selectedSection === 'CULTURA' || selectedSection === 'FORO';
  const titleRow = (
    <Text
      accessibilityRole="header"
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.82}
      style={[
        styles.headerTitle,
        {
          color: colors.onHeader,
          fontSize: scaleFont(BASE_FONT_SIZES.h1Onboarding, 'h1'),
        },
      ]}
    >
      Comunidad
    </Text>
  );
  const selectorRow = (
    <CommunityPortalSelector
      selected={selectedSection}
      onSelect={handleSelectSection}
    />
  );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['left', 'right']}
    >
      <StatusBar style="light" />

      {isCollapsibleHeader ? (
        <View
          pointerEvents="box-none"
          style={[styles.overlayHeader, { height: expandedHeaderHeight }]}
        >
          {reducedMotion ? (
            <View
              pointerEvents={headerCollapsed ? 'box-none' : 'none'}
              accessibilityElementsHidden={!headerCollapsed}
              importantForAccessibility={
                headerCollapsed ? 'auto' : 'no-hide-descendants'
              }
              style={styles.compactHeaderLayer}
            >
              <CurvedTabBanner compact row1={null} row2={selectorRow} />
            </View>
          ) : null}
          <Animated.View
            pointerEvents={
              reducedMotion && headerCollapsed ? 'none' : 'box-none'
            }
            accessibilityElementsHidden={reducedMotion && headerCollapsed}
            importantForAccessibility={
              reducedMotion && headerCollapsed ? 'no-hide-descendants' : 'auto'
            }
            style={[styles.expandedHeaderLayer, expandedHeaderAnimatedStyle]}
          >
            <CurvedTabBanner row1={titleRow} row2={selectorRow} />
          </Animated.View>
        </View>
      ) : (
        <CurvedTabBanner compact row1={null} row2={selectorRow} />
      )}

      {selectedSection === 'FORO' ? (
        <View
          style={[
            styles.forumBody,
            isCollapsibleHeader ? styles.collapsibleBodyTop : null,
            { maxWidth: maxContentWidth },
          ]}
        >
          <ForumSectionView
            onExploreCulture={handleExploreCulture}
            onScroll={handleBodyScroll}
            contentPaddingTop={
              isCollapsibleHeader ? collapsibleContentPaddingTop : 0
            }
          />
        </View>
      ) : selectedSection === 'TUTOR_RECURSOS' ? (
        <View
          style={[styles.tutorBody, { maxWidth: maxContentWidth }]}
        >
          <TutorResourcesSectionView
            initialSubtab={initialTutorSubtab}
            isOnline={isOnline}
            isAuthenticated={isAuthenticated}
          />
        </View>
      ) : selectedSection === 'MAPA' ? (
        <View
          style={[styles.mapBody, { maxWidth: maxContentWidth }]}
        >
          <DirectoryMapSectionView initialInstitutionId={initialInstitutionId} />
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={handleBodyScroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingTop: collapsibleContentPaddingTop },
          ]}
        >
          <View
            style={[styles.body, { maxWidth: maxContentWidth }]}
          >
            {selectedSection === 'CULTURA' ? (
              <>
                <View style={styles.introBlock}>
                  <Text
                    style={[
                      styles.sectionTitle,
                      {
                        color: colors.textPrimary,
                        fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                      },
                    ]}
                  >
                    {activePortalSection.title}
                  </Text>
                  <Text
                    style={[
                      styles.introText,
                      {
                        color: colors.textSecondary,
                        fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                      },
                    ]}
                  >
                    {activePortalSection.message}
                  </Text>
                </View>

                {cultureEntries.length > 6 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.cultureFiltersRow}
                  >
                    {cultureFilterOptions.map((option) => {
                      const selected = cultureTypeFilter === option.value;
                      return (
                        <Pressable
                          key={option.value}
                          accessibilityRole="tab"
                          accessibilityState={{ selected }}
                          accessibilityLabel={`Filtrar cultura por ${option.label}`}
                          onPress={() => setCultureTypeFilter(option.value)}
                          style={({ pressed }) => [
                            styles.cultureFilterChip,
                            {
                              backgroundColor: selected
                                ? colors.primary
                                : colors.chipNeutral,
                              borderColor: selected
                                ? colors.primary
                                : colors.border,
                              borderWidth,
                              opacity: pressed ? 0.8 : 1,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.cultureFilterText,
                              {
                                color: selected
                                  ? colors.onPrimary
                                  : colors.chipNeutralText,
                                fontSize: scaleFont(
                                  BASE_FONT_SIZES.label + 1,
                                  'label',
                                ),
                              },
                            ]}
                          >
                            {option.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : null}

                <View
                  style={[
                    styles.cultureCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      borderWidth,
                    },
                  ]}
                >
                  {filteredCultureEntries.map((section, index) => {
                    const rawProgress = culturalQuizProgress[section.slug] ?? null;
                    const score =
                      rawProgress && Number.isFinite(rawProgress.score)
                        ? rawProgress.score
                        : null;
                    const total =
                      rawProgress && Number.isFinite(rawProgress.total)
                        ? rawProgress.total
                        : null;
                    return (
                      <React.Fragment key={section.slug}>
                        {index > 0 ? (
                          <View
                            style={[
                              styles.cultureDivider,
                              { backgroundColor: colors.border },
                            ]}
                          />
                        ) : null}
                        <CultureSectionRow
                          section={section}
                          progressScore={score}
                          progressTotal={total}
                          onPress={handleOpenSection}
                        />
                      </React.Fragment>
                    );
                  })}
                </View>

                <View style={styles.footNote}>
                  <Info
                    size={16}
                    color={colors.textSecondary}
                    weight="regular"
                  />
                  <Text
                    style={[
                      styles.footNoteText,
                      {
                        color: colors.textSecondary,
                        fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                      },
                    ]}
                  >
                    Los quizzes de Cultura son un repaso formativo: no otorgan
                    puntos ni afectan tu racha de práctica.
                  </Text>
                </View>
              </>
            ) : null}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  overlayHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
  },
  compactHeaderLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  expandedHeaderLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  headerTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: SPACING.xxl,
  },
  body: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    gap: SPACING.lg,
  },
  forumBody: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    minHeight: 0,
  },
  collapsibleBodyTop: {
    paddingTop: 0,
  },
  tutorBody: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
    minHeight: 0,
  },
  mapBody: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    minHeight: 0,
  },
  introBlock: {
    gap: SPACING.xs,
  },
  sectionTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  introText: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  cultureCard: {
    borderRadius: RADII.cardLarge,
    overflow: 'hidden',
  },
  cultureDivider: {
    height: 1,
    marginHorizontal: SPACING.md,
  },
  cultureFiltersRow: {
    gap: SPACING.sm,
    paddingVertical: 2,
    alignItems: 'center',
  },
  cultureFilterChip: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cultureFilterText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  cardButton: {
    minHeight: TOUCH_TARGET.topBarHeight + SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  iconSquare: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  cardTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.body,
  },
  cardSubtitle: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.compact,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginTop: 2,
  },
  progressText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  footNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xs,
  },
  footNoteText: {
    flex: 1,
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
});
