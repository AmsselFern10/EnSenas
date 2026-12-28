import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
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
import Animated from 'react-native-reanimated';
import {
  BookBookmark,
  BookOpen,
  CaretRight,
  CheckCircle,
  HandPalm,
  Info,
  Lightbulb,
  UsersThree,
} from 'phosphor-react-native';
import { usePracticeStore } from '@/store/usePracticeStore';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';
import { CurvedTabBanner } from '@/ui/components/CurvedTabBanner';
import { usePressScale } from '@/ui/components/usePressScale';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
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
import { CultureChip } from '../components/visuals/CultureChip';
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
    case 'concepts':
      return <BookBookmark size={20} color={color} weight="regular" />;
    case 'linguistics':
      return <HandPalm size={20} color={color} weight="regular" />;
    case 'community':
      return <UsersThree size={20} color={color} weight="regular" />;
    case 'myths':
      return <Lightbulb size={20} color={color} weight="regular" />;
  }
}

interface CultureSectionRowProps {
  section: CultureSectionDefinition;
  onPress: (slug: string) => void;
}

const CultureSectionRow = memo(function CultureSectionRow({
  section,
  onPress,
}: CultureSectionRowProps) {
  const { colors, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [focused, setFocused] = useState(false);
  const { animatedStyle: pressStyle, onPressIn, onPressOut } = usePressScale(false);

  return (
    <Animated.View style={pressStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${section.title}. ${section.subtitle}`}
        accessibilityHint="Abre el apartado para explorar y reforzar lo aprendido"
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
            numberOfLines={2}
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
            numberOfLines={2}
            ellipsizeMode="tail"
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
        </View>

        <CaretRight size={18} color={colors.textSecondary} weight="bold" />
      </Pressable>
    </Animated.View>
  );
});

export interface CommunityScreenProps {
  initialSection?: CommunityPortalSectionKey;
  initialTutorSubtab?: TutorResourcesTab;
  initialInstitutionId?: string;
  initialResourceId?: string;
}

/**
 * Portal de Comunidad unificado con banner compacto homologado en las 4
 * pestañas: Cultura, Foro, Mapa y Ayuda.
 */
export function CommunityScreen({
  initialSection = 'CULTURA',
  initialTutorSubtab = 'TUTOR',
  initialInstitutionId,
  initialResourceId,
}: CommunityScreenProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const maxContentWidth =
    windowWidth >= 600 || windowWidth > windowHeight ? 720 : 460;

  const session = useSessionStore((state) => state.session);
  const isOnline = useSyncStore((state) => state.isOnline);
  const isAuthenticated = session?.mode === 'auth' && Boolean(session.userId);
  const practiceHydrated = usePracticeStore((state) => state.hydrated);
  const hydratePractice = usePracticeStore((state) => state.hydratePractice);
  const { articles: cultureArticles } = useCultureArticles();

  const [selectedSection, setSelectedSection] =
    useState<CommunityPortalSectionKey>(initialSection);
  const [visitedSections, setVisitedSections] = useState<
    Record<CommunityPortalSectionKey, boolean>
  >(() => ({
    CULTURA: initialSection === 'CULTURA',
    FORO: initialSection === 'FORO',
    MAPA: initialSection === 'MAPA',
    TUTOR_RECURSOS: initialSection === 'TUTOR_RECURSOS',
  }));
  const [cultureTypeFilter, setCultureTypeFilter] = useState<
    'ALL' | CultureSectionDefinition['tipo']
  >('ALL');

  const cultureEntries = useMemo<CultureSectionDefinition[]>(() => {
    const resolvedBase = resolveAllCultureSections(cultureArticles);
    const matchedArticleSlugs = new Set<string>();
    const baseEntries: CultureSectionDefinition[] = [];

    for (const item of resolvedBase) {
      baseEntries.push({
        ...item.section,
        title: item.displayTitle,
        subtitle: item.displaySubtitle,
      });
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
          article.visible_en_app !== false &&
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
    { value: 'CONCEPTOS', label: 'Conceptos' },
    { value: 'CONVIVENCIA', label: 'Convivencia' },
    { value: 'MITOS_REALIDADES', label: 'Mitos y realidades' },
  ];

  useEffect(() => {
    setSelectedSection(initialSection);
    setVisitedSections((prev) =>
      prev[initialSection] ? prev : { ...prev, [initialSection]: true },
    );
  }, [initialSection]);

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
      setVisitedSections((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
    },
    [],
  );

  const handleExploreCulture = useCallback(() => {
    setSelectedSection('CULTURA');
    setVisitedSections((prev) => (prev.CULTURA ? prev : { ...prev, CULTURA: true }));
  }, []);

  const handleOpenSection = useCallback((slug: string) => {
    router.push(`/community/article/${encodeURIComponent(slug)}` as Href);
  }, []);

  const activePortalSection =
    COMMUNITY_PORTAL_SECTIONS.find(
      (section) => section.key === selectedSection,
    ) ?? COMMUNITY_PORTAL_SECTIONS[0];

  const selectorRow = (
    <CommunityPortalSelector
      selected={selectedSection}
      onSelect={handleSelectSection}
    />
  );

  const cultureBottomPadding =
    TOUCH_TARGET.bottomTabHeight + insets.bottom + SPACING.xxl;

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['left', 'right']}
    >
      <StatusBar style="light" />

      <CurvedTabBanner compact row1={null} row2={selectorRow} />

      {visitedSections.FORO ? (
        <View
          accessibilityElementsHidden={selectedSection !== 'FORO'}
          importantForAccessibility={
            selectedSection === 'FORO' ? 'auto' : 'no-hide-descendants'
          }
          style={[
            styles.forumBody,
            {
              maxWidth: maxContentWidth,
              display: selectedSection === 'FORO' ? 'flex' : 'none',
            },
          ]}
        >
          <ForumSectionView
            enabled={selectedSection === 'FORO'}
            onExploreCulture={handleExploreCulture}
            contentPaddingTop={0}
          />
        </View>
      ) : null}

      {visitedSections.TUTOR_RECURSOS ? (
        <View
          accessibilityElementsHidden={selectedSection !== 'TUTOR_RECURSOS'}
          importantForAccessibility={
            selectedSection === 'TUTOR_RECURSOS' ? 'auto' : 'no-hide-descendants'
          }
          style={[
            styles.tutorBody,
            {
              maxWidth: maxContentWidth,
              display: selectedSection === 'TUTOR_RECURSOS' ? 'flex' : 'none',
            },
          ]}
        >
          <TutorResourcesSectionView
            enabled={selectedSection === 'TUTOR_RECURSOS'}
            initialSubtab={initialTutorSubtab}
            initialResourceId={initialResourceId}
            isOnline={isOnline}
            isAuthenticated={isAuthenticated}
            sessionUserId={isAuthenticated ? session?.userId ?? null : null}
          />
        </View>
      ) : null}

      {visitedSections.MAPA ? (
        <View
          accessibilityElementsHidden={selectedSection !== 'MAPA'}
          importantForAccessibility={
            selectedSection === 'MAPA' ? 'auto' : 'no-hide-descendants'
          }
          style={[
            styles.mapBody,
            {
              maxWidth: maxContentWidth,
              display: selectedSection === 'MAPA' ? 'flex' : 'none',
            },
          ]}
        >
          <DirectoryMapSectionView
            enabled={selectedSection === 'MAPA'}
            initialInstitutionId={initialInstitutionId}
          />
        </View>
      ) : null}

      {selectedSection === 'CULTURA' ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: cultureBottomPadding },
          ]}
        >
          <View style={[styles.body, { maxWidth: maxContentWidth }]}>
            <View style={styles.introBlock}>
              <Text
                accessibilityRole="header"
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
                {cultureFilterOptions.map((option) => (
                  <CultureChip
                    key={option.value}
                    label={option.label}
                    selected={cultureTypeFilter === option.value}
                    accessibilityRole="tab"
                    accessibilityLabel={`Filtrar cultura por ${option.label}`}
                    onPress={() => setCultureTypeFilter(option.value)}
                  />
                ))}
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
              {filteredCultureEntries.map((section, index) => (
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
                    onPress={handleOpenSection}
                  />
                </React.Fragment>
              ))}
            </View>

            <View style={styles.footNote}>
              <Info size={16} color={colors.textSecondary} weight="regular" />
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
          </View>
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingTop: SPACING.lg,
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
    paddingRight: SPACING.lg,
    alignItems: 'center',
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
