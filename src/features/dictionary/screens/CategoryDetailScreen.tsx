import React, { memo, useCallback } from 'react';
import {
  FlatList,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { type Href, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Sena } from '@/data/supabase/types';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING } from '@/ui/tokens/spacing';
import { buildCameraHref } from '@/features/practice';
import { DictionaryHeader } from '../components/DictionaryHeader';
import { EmptySearchState } from '../components/EmptySearchState';
import { SignCatalogCard } from '../components/SignCatalogCard';
import { useDictionaryCatalog } from '../hooks/useDictionaryCatalog';
import {
  buildCategoryMinigameHref,
  buildSignDetailHref,
} from '../utils/dictionaryLinks';

export interface CategoryDetailScreenProps {
  categoryId: string;
}

const SignListSeparator = memo(function SignListSeparator() {
  return <View style={styles.listGap} />;
});

/**
 * Pantalla 1.2 Interior de Categoría (Módulo 2).
 * Muestra buscador interno y lista vertical de señas pertenecientes a la categoría,
 * con acceso a Favorito en Ámbar y Cámara únicamente cuando soporta_camara = true.
 */
export function CategoryDetailScreen({ categoryId }: CategoryDetailScreenProps) {
  const { colors, borderWidth } = useAppTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const maxContentWidth = windowWidth >= 600 || windowWidth > windowHeight ? 720 : 460;
  const {
    hydrated,
    activeCategory,
    filteredSigns,
    favoritesSet,
    cameraModelCategoryIds,
    searchQuery,
    setSearchQuery,
    isSearching,
    effectiveQuery,
    clearFilters,
    toggleFavorite,
  } = useDictionaryCatalog({ categoryId });

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/dictionary');
    }
  }, []);

  const handleOpenSign = useCallback(
    (signId: string) => {
      router.push(
        buildSignDetailHref(signId, {
          categoryId,
          query: effectiveQuery,
        }) as Href,
      );
    },
    [categoryId, effectiveQuery],
  );

  const handlePressCamera = useCallback(
    (sena: Sena) => {
      if (
        sena.soporta_camara !== true ||
        !cameraModelCategoryIds.has(sena.categoria_id)
      ) {
        return;
      }
      router.push(
        buildCameraHref({
          mode: 'sign',
          senaId: sena.id,
          categoryId: sena.categoria_id,
          glosa: sena.glosa.trim().toUpperCase(),
        }) as Href,
      );
    },
    [cameraModelCategoryIds],
  );

  const handlePracticeCategory = useCallback(() => {
    if (!activeCategory) return;
    router.push(buildCategoryMinigameHref(activeCategory.id) as Href);
  }, [activeCategory]);

  const countLabel = `${filteredSigns.length} ${
    filteredSigns.length === 1 ? 'seña disponible' : 'señas disponibles'
  }`;

  const renderSignItem = useCallback(
    ({ item }: { item: Sena }) => (
      <SignCatalogCard
        sena={item}
        isFavorite={favoritesSet.has(item.id)}
        supportsCamera={
          item.soporta_camara === true &&
          cameraModelCategoryIds.has(item.categoria_id)
        }
        onPress={handleOpenSign}
        onToggleFavorite={(id) => void toggleFavorite(id)}
        onPressCamera={handlePressCamera}
      />
    ),
    [
      cameraModelCategoryIds,
      favoritesSet,
      handleOpenSign,
      handlePressCamera,
      toggleFavorite,
    ],
  );

  const emptyMode = !activeCategory && hydrated
    ? 'not-found'
    : isSearching
      ? 'search'
      : 'empty-category';

  const handleEmptyAction = useCallback(() => {
    if (emptyMode === 'search') {
      clearFilters();
      return;
    }
    handleBack();
  }, [clearFilters, emptyMode, handleBack]);

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['bottom', 'left', 'right']}
    >
      <StatusBar style="light" />

      <DictionaryHeader
        radius="inner"
        title={activeCategory?.nombre ?? 'Categoría LSN'}
        subtitle={countLabel}
        searchQuery={searchQuery}
        onChangeSearch={setSearchQuery}
        searchPlaceholder="Buscar en esta categoría..."
        onBack={handleBack}
      />

      <FlatList
        data={filteredSigns}
        keyExtractor={(item) => item.id}
        renderItem={renderSignItem}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews={false}
        contentContainerStyle={[styles.listContent, { maxWidth: maxContentWidth }]}
        ItemSeparatorComponent={SignListSeparator}
        ListEmptyComponent={
          <EmptySearchState
            mode={emptyMode}
            query={searchQuery}
            onClearFilters={handleEmptyAction}
          />
        }
      />

      {activeCategory ? (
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
            <PrimaryButton
              label="Practicar esta categoría en Minijuegos"
              onPress={handlePracticeCategory}
            />
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xxl,
    flexGrow: 1,
  },
  listGap: {
    height: SPACING.sm + 2,
  },
  footer: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  footerInner: {
    width: '100%',
    alignSelf: 'center',
  },
});
