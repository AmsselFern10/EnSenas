import React, { useCallback } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { type Href, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Sena } from '@/data/supabase/types';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING } from '@/ui/tokens/spacing';
import { DictionaryHeader } from '../components/DictionaryHeader';
import { EmptySearchState } from '../components/EmptySearchState';
import { SignCatalogCard } from '../components/SignCatalogCard';
import { useDictionaryCatalog } from '../hooks/useDictionaryCatalog';

export interface CategoryDetailScreenProps {
  categoryId: string;
}

/**
 * Pantalla 1.2 Interior de Categoría (Módulo 2).
 * Muestra buscador interno y lista vertical de señas pertenecientes a la categoría,
 * con acceso a Favorito en Ámbar y Cámara únicamente cuando soporta_camara = true.
 */
export function CategoryDetailScreen({ categoryId }: CategoryDetailScreenProps) {
  const { colors } = useAppTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const maxContentWidth = windowWidth >= 600 || windowWidth > windowHeight ? 720 : 460;
  const {
    activeCategory,
    filteredSigns,
    favoritesSet,
    searchQuery,
    setSearchQuery,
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

  const handleOpenSign = useCallback((signId: string) => {
    router.push(`/dictionary/sign/${encodeURIComponent(signId)}` as Href);
  }, []);

  const handlePressCamera = useCallback((sena: Sena) => {
    if (!sena.soporta_camara) return;
    const target = `/practice/camera?mode=sign&senaId=${encodeURIComponent(sena.id)}&categoryId=${encodeURIComponent(sena.categoria_id)}&glosa=${encodeURIComponent(sena.glosa.trim().toUpperCase())}`;
    router.push(target as Href);
  }, []);

  const countLabel = `${filteredSigns.length} ${
    filteredSigns.length === 1 ? 'seña disponible' : 'señas disponibles'
  }`;

  const renderSignItem = useCallback(
    ({ item }: { item: Sena }) => (
      <SignCatalogCard
        sena={item}
        isFavorite={favoritesSet.has(item.id)}
        onPress={handleOpenSign}
        onToggleFavorite={(id) => void toggleFavorite(id)}
        onPressCamera={handlePressCamera}
      />
    ),
    [favoritesSet, handleOpenSign, handlePressCamera, toggleFavorite],
  );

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
        contentContainerStyle={[styles.listContent, { maxWidth: maxContentWidth }]}
        ItemSeparatorComponent={() => <View style={styles.listGap} />}
        ListEmptyComponent={
          <EmptySearchState
            mode="search"
            query={searchQuery}
            onClearFilters={clearFilters}
          />
        }
      />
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
});
