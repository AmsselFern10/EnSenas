import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';
import {
  TUTOR_RESOURCES_TABS,
  type TutorResourcesTab,
} from '../constants/tutorResources';
import { useCultureArticles } from '../hooks/useCultureContent';
import {
  useTutorChat,
  useTutorResourcesContent,
} from '../hooks/useTutorResources';
import { TutorChatView } from './TutorChatView';
import { TutorFaqView } from './TutorFaqView';
import { TutorResourcesLibraryView } from './TutorResourcesLibraryView';

interface HelpSubTabBarProps {
  selected: TutorResourcesTab;
  onSelect: (tab: TutorResourcesTab) => void;
  horizontalPadding: number;
}

const HelpSubTabBar = memo(function HelpSubTabBar({
  selected,
  onSelect,
  horizontalPadding,
}: HelpSubTabBarProps) {
  const { colors, borderWidth, scaleFont, textScale, triggerSelectionHaptic } =
    useAppTheme();
  const { width: windowWidth } = useWindowDimensions();
  const useScrollFallback =
    textScale === 'EXTRA_GRANDE' && windowWidth < 360;
  const labelFontSize = scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle');
  const labelLineHeight = getLineHeightForFontSize(labelFontSize, 1.25);
  const indicatorHeight = Math.max(borderWidth, 2);

  const tabs = TUTOR_RESOURCES_TABS.map((option) => {
    const isSelected = option.value === selected;
    return (
      <Pressable
        key={option.value}
        accessibilityRole="tab"
        accessibilityState={{ selected: isSelected }}
        accessibilityLabel={option.label}
        onPress={() => {
          if (!isSelected) triggerSelectionHaptic();
          onSelect(option.value);
        }}
        style={({ pressed }) => [
          useScrollFallback ? styles.subTabButtonScroll : styles.subTabButton,
          { opacity: pressed ? 0.72 : 1 },
        ]}
      >
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          style={[
            styles.subTabLabel,
            {
              color: isSelected ? colors.primary : colors.textSecondary,
              fontFamily: isSelected
                ? FONT_FAMILY.bold
                : FONT_FAMILY.medium,
              fontSize: labelFontSize,
              lineHeight: labelLineHeight,
            },
          ]}
        >
          {option.label}
        </Text>
        {isSelected ? (
          <View
            style={[
              styles.subTabIndicator,
              {
                height: indicatorHeight,
                backgroundColor: colors.primary,
              },
            ]}
          />
        ) : null}
      </Pressable>
    );
  });

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.subTabBar,
        {
          backgroundColor: colors.background,
          borderBottomColor: colors.border,
          borderBottomWidth: Math.max(borderWidth, 1),
          paddingHorizontal: useScrollFallback ? 0 : horizontalPadding,
        },
      ]}
    >
      {useScrollFallback ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: horizontalPadding,
            flexGrow: 1,
          }}
        >
          {tabs}
        </ScrollView>
      ) : (
        tabs
      )}
    </View>
  );
});

export interface TutorResourcesSectionViewProps {
  initialSubtab?: TutorResourcesTab;
  initialResourceId?: string;
  isOnline?: boolean;
  isAuthenticated?: boolean;
  sessionUserId?: string | null;
  enabled?: boolean;
}

/**
 * Sección 4.0 «Ayuda»: tres subvistas limpias con barra superior de subrayado:
 * Tutor (en línea, stateless en BD con historial efímero en RAM), Preguntas y
 * Recursos (100 % offline). Monta únicamente la subvista activa.
 */
export const TutorResourcesSectionView = memo(
  function TutorResourcesSectionView({
    initialSubtab = 'TUTOR',
    initialResourceId,
    isOnline = false,
    isAuthenticated = false,
    sessionUserId = null,
    enabled = true,
  }: TutorResourcesSectionViewProps) {
    const { width: windowWidth } = useWindowDimensions();
    const [activeTab, setActiveTab] = useState<TutorResourcesTab>(initialSubtab);
    const [highlightResourceId, setHighlightResourceId] = useState<string | null>(
      () =>
        typeof initialResourceId === 'string' && initialResourceId.trim().length > 0
          ? initialResourceId.trim()
          : null,
    );
    const sessionKey = `${isAuthenticated ? 'auth' : 'guest'}:${sessionUserId ?? ''}`;
    const chat = useTutorChat({ isOnline, isAuthenticated, sessionKey });
    const { cancelInFlight, resetConversation } = chat;
    const prevIdentityRef = React.useRef<string>(`${isAuthenticated}:${sessionUserId ?? ''}`);
    useEffect(() => {
      const nextIdentity = `${isAuthenticated}:${sessionUserId ?? ''}`;
      if (prevIdentityRef.current !== nextIdentity) {
        prevIdentityRef.current = nextIdentity;
        resetConversation();
      }
    }, [isAuthenticated, resetConversation, sessionUserId]);
    const { faq, recursos, refreshing, refresh } = useTutorResourcesContent();
    const { articles } = useCultureArticles();
    const articleSlugById = useMemo(() => {
      const map: Record<string, string> = {};
      for (const article of articles) {
        if (
          article &&
          typeof article.id === 'string' &&
          typeof article.slug === 'string' &&
          article.slug.trim().length > 0
        ) {
          map[article.id] = article.slug.trim();
        }
      }
      return map;
    }, [articles]);

    useEffect(() => {
      if (initialSubtab) {
        setActiveTab(initialSubtab);
      }
    }, [initialSubtab]);

    useEffect(() => {
      if (typeof initialResourceId === 'string' && initialResourceId.trim().length > 0) {
        setActiveTab('RECURSOS');
        setHighlightResourceId(initialResourceId.trim());
      }
    }, [initialResourceId]);

    const handleSelectTab = useCallback((value: TutorResourcesTab) => {
      setActiveTab(value);
      if (value !== 'RECURSOS') {
        setHighlightResourceId(null);
      }
    }, []);

    const handleOpenFaqTab = useCallback(() => {
      handleSelectTab('PREGUNTAS');
    }, [handleSelectTab]);

    useEffect(() => {
      if (!enabled || activeTab !== 'TUTOR') {
        cancelInFlight();
      }
    }, [activeTab, cancelInFlight, enabled]);

    const handleOpenTutorTab = useCallback(() => {
      handleSelectTab('TUTOR');
    }, [handleSelectTab]);

    const handleOpenResourceTab = useCallback((resourceId?: string) => {
      setActiveTab('RECURSOS');
      setHighlightResourceId(
        typeof resourceId === 'string' && resourceId.trim().length > 0
          ? resourceId.trim()
          : null,
      );
    }, []);

    const subNavHorizontalPadding = windowWidth <= 360 ? SPACING.sm : SPACING.lg;

    return (
      <View style={styles.container}>
        <HelpSubTabBar
          selected={activeTab}
          onSelect={handleSelectTab}
          horizontalPadding={subNavHorizontalPadding}
        />

        <View style={styles.subViewContainer}>
          {activeTab === 'TUTOR' ? (
            <TutorChatView
              chat={chat}
              isOnline={isOnline}
              isAuthenticated={isAuthenticated}
              onOpenResourceTab={handleOpenResourceTab}
              onOpenFaqTab={handleOpenFaqTab}
            />
          ) : activeTab === 'PREGUNTAS' ? (
            <TutorFaqView
              items={faq}
              articleSlugById={articleSlugById}
              onOpenResourceTab={handleOpenResourceTab}
              onOpenTutorTab={handleOpenTutorTab}
            />
          ) : (
            <TutorResourcesLibraryView
              resources={recursos}
              refreshing={refreshing}
              onRefresh={refresh}
              highlightResourceId={highlightResourceId}
            />
          )}
        </View>
      </View>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  subTabBar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingTop: SPACING.xs,
  },
  subTabButton: {
    flex: 1,
    minWidth: 0,
    minHeight: TOUCH_TARGET.minSize,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs,
  },
  subTabButtonScroll: {
    flexShrink: 0,
    minWidth: 100,
    minHeight: TOUCH_TARGET.minSize,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  subTabLabel: {
    textAlign: 'center',
  },
  subTabIndicator: {
    position: 'absolute',
    bottom: 0,
    left: SPACING.sm,
    right: SPACING.sm,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  subViewContainer: {
    flex: 1,
  },
});
