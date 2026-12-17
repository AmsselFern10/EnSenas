import React, { useCallback } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { type Href, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Categoria, Sena } from '@/data/supabase/types';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING } from '@/ui/tokens/spacing';
import { CategoryFilterBar } from '../components/CategoryFilterBar';
import { CategoryGridCard } from '../components/CategoryGridCard';
import { DictionaryHeader } from '../components/DictionaryHeader';
import { EmptySearchState } from '../components/EmptySearchState';
import { SignCatalogCard } from '../components/SignCatalogCard';
import { useDictionaryCatalog } from '../hooks/useDictionaryCatalog';
import { countSignsByCategory } from '../utils/searchSigns';

export interface DictionaryScreenProps {
  initialGroup?: string;
  initialQuery?: string;
}

/**
 * Pantalla 1.1 Índice de Categorías, Búsqueda y Favoritas (Módulo 2).
 * - Sin consulta de texto: cuadrícula simétrica de 2 columnas con las 11 categorías oficiales (7 base + 4 complementarias).
 * - Con búsqueda, Favoritas o Con cámara: listado directo de señas coincidentes insensible a tildes (< 100 ms).
 */
export function DictionaryScreen({
  initialGroup,
  initialQuery,
}: DictionaryScreenProps) {
  const { colors } = useAppTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isWideLayout = windowWidth >= 600 || windowWidth > windowHeight;
  const maxContentWidth = isWideLayout ? 720 : 460;
  const gridColumns = isWideLayout && windowWidth >= 600 ? 3 : 2;
  const {
    senas,
    favoritesSet,
    favoritesCount,
    categoryMap,
    cameraCategoryIds,
    filteredCategories,
    filteredSigns,
    selectedGroup,
    setSelectedGroup,
    searchQuery,
    setSearchQuery,
    isSearching,
    clearFilters,
    toggleFavorite,
  } = useDictionaryCatalog({ initialGroup, initialQuery });

  const handleOpenCategory = useCallback((categoryId: string) => {
    router.push(`/dictionary/${encodeURIComponent(categoryId)}` as Href);
  }, []);

  const handleOpenSign = useCallback((signId: string) => {
    router.push(`/dictionary/sign/${encodeURIComponent(signId)}` as Href);
  }, []);

  const handlePressCamera = useCallback((sena: Sena) => {
    if (!sena.soporta_camara) return;
    const target = `/practice/camera?mode=sign&senaId=${encodeURIComponent(sena.id)}&categoryId=${encodeURIComponent(sena.categoria_id)}&glosa=${encodeURIComponent(sena.glosa.trim().toUpperCase())}`;
    router.push(target as Href);
  }, []);

  const showSignList =
    isSearching ||
    selectedGroup === 'FAVORITAS' ||
    selectedGroup === 'CON_CAMARA';

  const headerSubtitle = isSearching
    ? `${filteredSigns.length} ${filteredSigns.length === 1 ? 'seña encontrada' : 'señas encontradas'}`
    : selectedGroup === 'FAVORITAS'
      ? `${filteredSigns.length} ${filteredSigns.length === 1 ? 'seña favorita' : 'señas favoritas'}`
      : selectedGroup === 'CON_CAMARA'
        ? `${filteredSigns.length} ${filteredSigns.length === 1 ? 'seña con cámara' : 'señas con cámara'}`
        : `${filteredCategories.length} ${filteredCategories.length === 1 ? 'categoría' : 'categorías'} · ${filteredSigns.length} ${filteredSigns.length === 1 ? 'seña' : 'señas'}`;

  const renderCategoryItem = useCallback(
    ({ item }: { item: Categoria }) => {
      const signCount = countSignsByCategory(
        item.id,
        senas,
        selectedGroup === 'FAVORITAS' ? favoritesSet : undefined,
      );
      return (
        <CategoryGridCard
          category={item}
          signCount={signCount}
          supportsCamera={cameraCategoryIds.has(item.id)}
          onPress={handleOpenCategory}
        />
      );
    },
    [cameraCategoryIds, favoritesSet, handleOpenCategory, selectedGroup, senas],
  );

  const renderSignItem = useCallback(
    ({ item }: { item: Sena }) => (
      <SignCatalogCard
        sena={item}
        categoryName={categoryMap.get(item.categoria_id)?.nombre}
        showCategoryBadge
        isFavorite={favoritesSet.has(item.id)}
        onPress={handleOpenSign}
        onToggleFavorite={(id) => void toggleFavorite(id)}
        onPressCamera={handlePressCamera}
      />
    ),
    [categoryMap, favoritesSet, handleOpenSign, handlePressCamera, toggleFavorite],
  );

  const emptyMode =
    !isSearching && selectedGroup === 'FAVORITAS' ? 'favorites' : 'search';

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['left', 'right']}
    >
      <StatusBar style="light" />

      <DictionaryHeader
        title="Diccionario LSN"
        subtitle={headerSubtitle}
        searchQuery={searchQuery}
        onChangeSearch={setSearchQuery}
      />

      <View style={styles.filterWrap}>
        <CategoryFilterBar
          selected={selectedGroup}
          favoritesCount={favoritesCount}
          onSelect={setSelectedGroup}
        />
      </View>

      {showSignList ? (
        <FlatList
          key="sign-results-list"
          data={filteredSigns}
          keyExtractor={(item) => item.id}
          renderItem={renderSignItem}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.listContent, { maxWidth: maxContentWidth }]}
          ItemSeparatorComponent={() => <View style={styles.listGap} />}
          ListEmptyComponent={
            <EmptySearchState
              mode={emptyMode}
              query={searchQuery}
              onClearFilters={clearFilters}
            />
          }
        />
      ) : (
        <FlatList
          key={`category-grid-${gridColumns}`}
          data={filteredCategories}
          numColumns={gridColumns}
          keyExtractor={(item) => item.id}
          renderItem={renderCategoryItem}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={[styles.listContent, { maxWidth: maxContentWidth }]}
          ItemSeparatorComponent={() => <View style={styles.gridGap} />}
          ListEmptyComponent={
            <EmptySearchState
              mode={emptyMode}
              onClearFilters={clearFilters}
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  filterWrap: {
    flexShrink: 0,
  },
  listContent: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.xxl,
    flexGrow: 1,
  },
  gridRow: {
    gap: SPACING.md,
  },
  gridGap: {
    height: SPACING.md,
  },
  listGap: {
    height: SPACING.sm + 2,
  },
});
