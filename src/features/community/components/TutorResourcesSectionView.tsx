import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { SegmentedControl } from '@/ui/components/SegmentedControl';
import { SPACING } from '@/ui/tokens/spacing';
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

export interface TutorResourcesSectionViewProps {
  initialSubtab?: TutorResourcesTab;
  isOnline?: boolean;
  isAuthenticated?: boolean;
}

/**
 * Sección 4.0 «Tutor y Recursos»: tres subvistas limpias con una sola barra de
 * subnavegación: Tutor (en línea, stateless en BD con historial efímero en RAM),
 * Preguntas y Recursos (100 % offline).
 */
export const TutorResourcesSectionView = memo(
  function TutorResourcesSectionView({
    initialSubtab = 'TUTOR',
    isOnline = false,
    isAuthenticated = false,
  }: TutorResourcesSectionViewProps) {
    const { width: windowWidth } = useWindowDimensions();
    const [activeTab, setActiveTab] = useState<TutorResourcesTab>(initialSubtab);
    const [highlightResourceId, setHighlightResourceId] = useState<string | null>(
      null,
    );
    const chat = useTutorChat({ isOnline, isAuthenticated });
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

    const handleSelectTab = useCallback((value: TutorResourcesTab) => {
      setActiveTab(value);
      if (value !== 'RECURSOS') {
        setHighlightResourceId(null);
      }
    }, []);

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
        <View
          style={[
            styles.subNavWrap,
            { paddingHorizontal: subNavHorizontalPadding },
          ]}
        >
          <SegmentedControl
            options={TUTOR_RESOURCES_TABS}
            selected={activeTab}
            onSelect={handleSelectTab}
          />
        </View>

        <View style={styles.subViewContainer}>
          {activeTab === 'TUTOR' ? (
            <TutorChatView
              chat={chat}
              isOnline={isOnline}
              isAuthenticated={isAuthenticated}
              onOpenResourceTab={handleOpenResourceTab}
            />
          ) : activeTab === 'PREGUNTAS' ? (
            <TutorFaqView
              items={faq}
              articleSlugById={articleSlugById}
              onOpenResourceTab={handleOpenResourceTab}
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
  subNavWrap: {
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xs,
  },
  subViewContainer: {
    flex: 1,
  },
});
