import React, { memo, useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ListRenderItemInfo,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { type Href, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ChatCircleDots,
  Plus,
  SlidersHorizontal,
  WifiSlash,
} from 'phosphor-react-native';
import { buildAuthAccessHref } from '@/features/auth';
import type { ForumThreadView } from '@/data/repositories/communityRepository';
import type { EtiquetaForo, MotivoReporte, TipoVoto } from '@/data/supabase/types';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { SearchBar } from '@/ui/components/SearchBar';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  type ForumActionResult,
  useForumFeed,
} from '../hooks/useForumFeed';
import {
  canEditForumContent,
  FORUM_FILTER_CHIPS,
  type ForumTagFilter,
} from '../utils/forumRules';
import { ForumConfirmModal } from './ForumConfirmModal';
import { ForumFilterSheet } from './ForumFilterSheet';
import { ForumGuestReadOnlyModal } from './ForumGuestReadOnlyModal';
import { ForumReportModal } from './ForumReportModal';
import { ForumThreadCard } from './ForumThreadCard';
import { ForumThreadFormSheet } from './ForumThreadFormSheet';

const FORUM_LIST_BOTTOM_PADDING = SPACING.xxl;

interface ForumSectionViewProps {
  onExploreCulture: () => void;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  contentPaddingTop?: number;
}

function ForumListSeparator() {
  return <View style={styles.listSeparator} />;
}

export const ForumSectionView = memo(function ForumSectionView({
  onExploreCulture,
  onScroll,
  contentPaddingTop = 0,
}: ForumSectionViewProps) {
      const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
        useAppTheme();
      const insets = useSafeAreaInsets();
      const { width: windowWidth } = useWindowDimensions();
      const isCompactWidth = windowWidth <= 380;
      const feed = useForumFeed(true);
      const {
        threads,
        loading,
        refreshing,
        isFetchingMore,
        hasMore,
        fromCache,
        isAuthenticated,
        currentUserId,
        tagFilter,
        sortOrder,
        dateFilter,
        onlyPositiveVotes,
        searchQuery,
        debouncedSearchQuery,
        userVotes,
        reportedThreads,
        bannerNotice,
        setTagFilter,
        setSortOrder,
        setDateFilter,
        setOnlyPositiveVotes,
        setSearchQuery,
        clearFilters,
        clearBannerNotice,
        refresh,
        loadMore,
        resolveFullThreadForEdit,
        toggleVote,
        reportThread,
        createThread,
        editThread,
        deleteThread,
      } = feed;

      const [guestModalAction, setGuestModalAction] = useState<string | null>(null);
      const [formVisible, setFormVisible] = useState(false);
      const [filterSheetVisible, setFilterSheetVisible] = useState(false);
      const [inlineNotice, setInlineNotice] = useState<string | null>(null);
      const [editingThread, setEditingThread] = useState<ForumThreadView | null>(null);
      const [deletingThread, setDeletingThread] = useState<ForumThreadView | null>(null);
      const [reportingThread, setReportingThread] = useState<ForumThreadView | null>(null);

      const requireAuthOrPrompt = useCallback(
        (actionLabel: string): boolean => {
          if (isAuthenticated && currentUserId) {
            return true;
          }
          setGuestModalAction(actionLabel);
          return false;
        },
        [currentUserId, isAuthenticated],
      );

      const handleOpenNewThread = useCallback(() => {
        if (!requireAuthOrPrompt('crear una publicación')) return;
        setEditingThread(null);
        setFormVisible(true);
      }, [requireAuthOrPrompt]);

      const handleOpenThread = useCallback((threadId: string) => {
        router.push(`/community/thread/${encodeURIComponent(threadId)}` as Href);
      }, []);

      const handleVote = useCallback(
        (threadId: string, tipoVoto: TipoVoto) => {
          if (!requireAuthOrPrompt('votar en las publicaciones')) return;
          void toggleVote(threadId, tipoVoto);
        },
        [requireAuthOrPrompt, toggleVote],
      );

      const handleRequestEdit = useCallback(
        (thread: ForumThreadView) => {
          if (!requireAuthOrPrompt('editar tu publicación')) return;
          const check = canEditForumContent({
            authorId: thread.usuario_id,
            currentUserId,
            isAuthenticated,
            estado: thread.estado,
            createdAt: thread.created_at,
          });
          if (!check.allowed) {
            setInlineNotice(check.message);
            return;
          }
          setInlineNotice(null);
          // F-10: si el hilo vino recortado por extracto desde la lista, hidratar el cuerpo completo antes de editar.
          void resolveFullThreadForEdit(thread.id).then((resolved) => {
            setEditingThread(resolved ?? thread);
            setFormVisible(true);
          });
        },
        [currentUserId, isAuthenticated, requireAuthOrPrompt, resolveFullThreadForEdit],
      );

      const handleRequestDelete = useCallback(
        (thread: ForumThreadView) => {
          if (!requireAuthOrPrompt('eliminar tu publicación')) return;
          setInlineNotice(null);
          setDeletingThread(thread);
        },
        [requireAuthOrPrompt],
      );

      const handleRequestReport = useCallback(
        (thread: ForumThreadView) => {
          if (!requireAuthOrPrompt('reportar una publicación')) return;
          if (reportedThreads[thread.id]) {
            setInlineNotice(
              'Ya enviaste un reporte para esta publicación. Gracias por ayudar a cuidar el espacio.',
            );
            return;
          }
          setInlineNotice(null);
          setReportingThread(thread);
        },
        [reportedThreads, requireAuthOrPrompt],
      );

      const handleSubmitForm = useCallback(
        async (input: {
          titulo: string;
          cuerpo: string;
          etiqueta: EtiquetaForo;
        }): Promise<ForumActionResult> => {
          if (editingThread) {
            return editThread(editingThread.id, input);
          }
          const created = await createThread(input);
          return { ok: created.ok, error: created.error };
        },
        [createThread, editThread, editingThread],
      );

      const handleConfirmDelete = useCallback(async (): Promise<ForumActionResult> => {
        if (!deletingThread) {
          return { ok: false, error: 'No encontramos la publicación.' };
        }
        return deleteThread(deletingThread.id);
      }, [deleteThread, deletingThread]);

      const handleSubmitReport = useCallback(
        async (
          motivo: MotivoReporte,
          detalle?: string | null,
        ): Promise<ForumActionResult> => {
          if (!reportingThread) {
            return { ok: false, error: 'No encontramos la publicación.' };
          }
          return reportThread(reportingThread.id, motivo, detalle);
        },
        [reportThread, reportingThread],
      );

      const handleGoToAccess = useCallback(() => {
        setGuestModalAction(null);
        router.push(
          buildAuthAccessHref('/(tabs)/community?section=foro') as Href,
        );
      }, []);

      const handleRefreshPress = useCallback(() => {
        void refresh(true);
      }, [refresh]);

      const handleSearchChange = useCallback(
        (text: string) => {
          clearBannerNotice();
          setSearchQuery(text);
        },
        [clearBannerNotice, setSearchQuery],
      );

      const handleSelectFilter = useCallback(
        (value: ForumTagFilter) => {
          triggerSelectionHaptic();
          clearBannerNotice();
          setTagFilter(value);
        },
        [clearBannerNotice, setTagFilter, triggerSelectionHaptic],
      );

      const handleEndReached = useCallback(() => {
        if (loading || refreshing || isFetchingMore || !hasMore) return;
        void loadMore();
      }, [hasMore, isFetchingMore, loadMore, loading, refreshing]);

      const keyExtractor = useCallback((item: ForumThreadView) => item.id, []);

      const renderItem = useCallback(
        ({ item, index }: ListRenderItemInfo<ForumThreadView>) => (
          <ForumThreadCard
            thread={item}
            index={index}
            currentUserId={currentUserId}
            isAuthenticated={isAuthenticated}
            activeVote={userVotes[item.id] ?? null}
            alreadyReported={Boolean(reportedThreads[item.id])}
            onOpenThread={handleOpenThread}
            onVote={handleVote}
            onRequestEdit={handleRequestEdit}
            onRequestDelete={handleRequestDelete}
            onRequestReport={handleRequestReport}
          />
        ),
        [
          currentUserId,
          handleOpenThread,
          handleRequestDelete,
          handleRequestEdit,
          handleRequestReport,
          handleVote,
          isAuthenticated,
          reportedThreads,
          userVotes,
        ],
      );

      const editMeta = editingThread
        ? canEditForumContent({
            authorId: editingThread.usuario_id,
            currentUserId,
            isAuthenticated,
            estado: editingThread.estado,
            createdAt: editingThread.created_at,
          })
        : null;

      const isGuest = !isAuthenticated;
      const isLikedFilter = tagFilter === 'LIKED';
      const isMyPostsFilter = tagFilter === 'MY_POSTS';
      const isPersonalFilter = isLikedFilter || isMyPostsFilter;
      const extraFilterCount =
        (sortOrder !== 'RECIENTES' ? 1 : 0) +
        (dateFilter !== 'ALL' ? 1 : 0) +
        (onlyPositiveVotes ? 1 : 0);
      const hasExtraFilters = extraFilterCount > 0;
      const hasSearchText =
        searchQuery.trim().length > 0 || debouncedSearchQuery.trim().length > 0;
      const hasActiveFilter = tagFilter !== 'ALL' || hasSearchText || hasExtraFilters;
      const showInitialLoading = loading && threads.length === 0;

      let emptyTitle = 'Sé la primera persona en compartir';
      let emptyDescription =
        'Comparte una duda sobre señas, un consejo de estudio o tu experiencia con el LSN.';
      let emptyActionLabel = 'Crear publicación';
      let emptyActionPress: (() => void) | null = handleOpenNewThread;

      if (isGuest && isPersonalFilter) {
        emptyTitle = isLikedFilter
          ? 'Inicia sesión para ver las publicaciones que te gustan'
          : 'Inicia sesión para ver tus publicaciones';
        emptyDescription = isLikedFilter
          ? 'Con una cuenta puedes guardar tus publicaciones favoritas y encontrarlas aquí.'
          : 'Con una cuenta puedes crear publicaciones y dar seguimiento a tus conversaciones.';
        emptyActionLabel = 'Iniciar sesión';
        emptyActionPress = () => {
          setGuestModalAction(
            isLikedFilter
              ? 'ver tus publicaciones que te gustan'
              : 'ver tus publicaciones',
          );
        };
      } else if (hasSearchText && tagFilter !== 'ALL') {
        emptyTitle = 'Sin resultados para tu búsqueda';
        emptyDescription =
          'Prueba con otras palabras o vuelve a ver todas las temáticas del foro.';
        emptyActionLabel = 'Mostrar todas';
        emptyActionPress = clearFilters;
      } else if (isLikedFilter) {
        emptyTitle = 'Aún no has dado Me gusta a ninguna publicación.';
        emptyDescription =
          'Toca Me gusta en una publicación para encontrarla aquí.';
        emptyActionLabel = 'Ver todas';
        emptyActionPress = clearFilters;
      } else if (isMyPostsFilter) {
        emptyTitle =
          'Todavía no has publicado nada. Toca + Nuevo para compartir tu primera duda o consejo.';
        emptyDescription = '';
        emptyActionLabel = 'Crear publicación';
        emptyActionPress = handleOpenNewThread;
      } else if (hasActiveFilter) {
        emptyTitle = 'Sin resultados para tu búsqueda';
        emptyDescription =
          'Prueba con otras palabras o vuelve a ver todas las temáticas del foro.';
        emptyActionLabel = 'Mostrar todas';
        emptyActionPress = clearFilters;
      } else if (fromCache) {
        emptyTitle = 'Aún no hay publicaciones guardadas';
        emptyDescription =
          'Conéctate a internet y toca actualizar para descargar las conversaciones recientes, o explora Cultura sin conexión.';
        emptyActionLabel = 'Explorar Cultura';
        emptyActionPress = onExploreCulture;
      }

      const emptyContent = showInitialLoading ? (
        <View
          style={[
            styles.emptyCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth,
            },
          ]}
        >
          <ActivityIndicator size="small" color={colors.primary} />
          <Text
            style={[
              styles.emptyText,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
              },
            ]}
          >
            Cargando conversaciones del foro...
          </Text>
        </View>
      ) : (
        <View
          accessibilityLiveRegion="polite"
          style={[
            styles.emptyCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth,
            },
          ]}
        >
          <View
            style={[
              styles.emptyIconCircle,
              { backgroundColor: colors.secondarySoft },
            ]}
          >
            <ChatCircleDots size={26} color={colors.secondary} weight="duotone" />
          </View>
          <Text
            style={[
              styles.emptyTitle,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.rowTitle + 1, 'rowTitle'),
              },
            ]}
          >
            {emptyTitle}
          </Text>
          {emptyDescription ? (
            <Text
              style={[
                styles.emptyText,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                },
              ]}
            >
              {emptyDescription}
            </Text>
          ) : null}
          {emptyActionPress ? (
            <SecondaryButton
              label={emptyActionLabel}
              onPress={emptyActionPress}
            />
          ) : null}
        </View>
      );

      const footerContent =
        threads.length > 0 && isFetchingMore ? (
          <View style={styles.footerRow}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text
              style={[
                styles.footerText,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              Cargando más publicaciones...
            </Text>
          </View>
        ) : threads.length > 0 && hasMore ? (
          <View style={styles.footerRow}>
            <SecondaryButton
              label="Cargar más"
              accessibilityLabel="Cargar más publicaciones"
              onPress={handleEndReached}
            />
          </View>
        ) : null;

      return (
        <View
          style={[
            styles.container,
            contentPaddingTop > 0 ? { paddingTop: contentPaddingTop } : null,
          ]}
        >
          {fromCache ? (
            <View
              accessibilityLiveRegion="polite"
              style={[
                styles.offlineStrip,
                {
                  backgroundColor: colors.secondarySoft,
                  borderColor: colors.secondaryBorder,
                  borderWidth,
                },
              ]}
            >
              <WifiSlash size={18} color={colors.secondary} weight="bold" />
              <Text
                style={[
                  styles.offlineStripText,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                Sin conexión. Mostrando las publicaciones recientes guardadas en tu teléfono.
              </Text>
            </View>
          ) : null}

          {bannerNotice ? (
            <MultichannelFeedback
              tone={bannerNotice.tone}
              message={bannerNotice.message}
            />
          ) : inlineNotice ? (
            <MultichannelFeedback tone="warning" message={inlineNotice} />
          ) : null}

          <View style={styles.searchFilterRow}>
            <View style={styles.searchBarWrap}>
              <SearchBar
                value={searchQuery}
                onChangeText={handleSearchChange}
                placeholder={
                  isCompactWidth
                    ? 'Buscar...'
                    : 'Buscar por tema, título o autor...'
                }
              />
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Nueva publicación"
              accessibilityHint="Abre el formulario para publicar en el foro"
              onPress={() => {
                triggerSelectionHaptic();
                handleOpenNewThread();
              }}
              style={({ pressed }) => [
                isCompactWidth ? styles.newButtonCompact : styles.newButton,
                {
                  backgroundColor: colors.primary,
                  borderColor: colors.primary,
                  borderWidth,
                  opacity: pressed ? 0.82 : 1,
                },
              ]}
            >
              <Plus size={18} color={colors.onPrimary} weight="bold" />
              {!isCompactWidth ? (
                <Text
                  numberOfLines={1}
                  style={[
                    styles.newButtonText,
                    {
                      color: colors.onPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                    },
                  ]}
                >
                  Nuevo
                </Text>
              ) : null}
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                extraFilterCount > 0
                  ? `Abrir filtros, ${extraFilterCount} ${extraFilterCount === 1 ? 'filtro activo' : 'filtros activos'}`
                  : 'Abrir filtros'
              }
              accessibilityState={{ expanded: filterSheetVisible }}
              onPress={() => {
                triggerSelectionHaptic();
                setFilterSheetVisible(true);
              }}
              style={({ pressed }) => [
                styles.filterButton,
                {
                  backgroundColor: hasExtraFilters
                    ? colors.primarySoft
                    : colors.surface,
                  borderColor: hasExtraFilters ? colors.primary : colors.border,
                  borderWidth,
                  opacity: pressed ? 0.82 : 1,
                },
              ]}
            >
              <SlidersHorizontal
                size={19}
                color={colors.primary}
                weight={hasExtraFilters ? 'fill' : 'bold'}
              />
              {extraFilterCount > 0 ? (
                <View
                  style={[
                    styles.filterBadge,
                    { backgroundColor: colors.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterBadgeText,
                      { color: colors.onPrimary },
                    ]}
                  >
                    {String(extraFilterCount)}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filterScroll}
            contentContainerStyle={styles.filterChipsRow}
          >
            {FORUM_FILTER_CHIPS.map((chip) => {
              const selected = tagFilter === chip.value;
              return (
                <Pressable
                  key={chip.value}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Filtrar por ${chip.label}`}
                  onPress={() => handleSelectFilter(chip.value)}
                  style={({ pressed }) => [
                    styles.filterChip,
                    {
                      backgroundColor: selected
                        ? colors.primary
                        : colors.chipNeutral,
                      borderColor: selected ? colors.primary : colors.border,
                      borderWidth,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      {
                        color: selected
                          ? colors.onPrimary
                          : colors.chipNeutralText,
                        fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                      },
                    ]}
                  >
                    {chip.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <FlatList
            style={styles.list}
            data={threads}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            ItemSeparatorComponent={ForumListSeparator}
            ListEmptyComponent={emptyContent}
            ListFooterComponent={footerContent ?? undefined}
            initialNumToRender={8}
            maxToRenderPerBatch={8}
            windowSize={7}
            removeClippedSubviews={Platform.OS === 'android'}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefreshPress}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            }
            onScroll={onScroll}
            scrollEventThrottle={onScroll ? 16 : undefined}
            onEndReached={handleEndReached}
            onEndReachedThreshold={0.4}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.listContent,
              {
                paddingBottom:
                  FORUM_LIST_BOTTOM_PADDING + Math.max(insets.bottom, 0),
              },
            ]}
          />


          <ForumFilterSheet
            visible={filterSheetVisible}
            sortOrder={sortOrder}
            dateFilter={dateFilter}
            onlyPositiveVotes={onlyPositiveVotes}
            onChangeSort={setSortOrder}
            onChangeDate={setDateFilter}
            onTogglePositiveOnly={setOnlyPositiveVotes}
            onReset={() => {
              setSortOrder('RECIENTES');
              setDateFilter('ALL');
              setOnlyPositiveVotes(false);
            }}
            onClose={() => setFilterSheetVisible(false)}
          />


          <ForumThreadFormSheet
            visible={formVisible}
            mode={editingThread ? 'edit' : 'create'}
            initialTitle={editingThread?.titulo ?? ''}
            initialBody={editingThread?.cuerpo ?? ''}
            initialTag={editingThread?.etiqueta ?? 'COMUNIDAD'}
            remainingEditMinutes={
              editMeta && editMeta.allowed ? editMeta.remainingMinutes : null
            }
            onClose={() => {
              setFormVisible(false);
              setEditingThread(null);
            }}
            onSubmit={handleSubmitForm}
          />

          <ForumConfirmModal
            visible={deletingThread !== null}
            title="Eliminar publicación"
            message="¿Deseas eliminar esta publicación del foro? Dejará de ser visible y esta acción no se puede deshacer."
            onClose={() => setDeletingThread(null)}
            onConfirm={handleConfirmDelete}
          />

          <ForumReportModal
            visible={reportingThread !== null}
            targetTypeLabel="publicación"
            onClose={() => setReportingThread(null)}
            onSubmitReport={handleSubmitReport}
          />

          <ForumGuestReadOnlyModal
            visible={guestModalAction !== null}
            actionLabel={guestModalAction ?? undefined}
            onClose={() => setGuestModalAction(null)}
            onGoToAccess={handleGoToAccess}
          />
        </View>
      );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    gap: SPACING.md,
  },
  searchFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  searchBarWrap: {
    flex: 1,
    minWidth: 0,
  },
  newButton: {
    minHeight: 44,
    borderRadius: RADII.button,
    paddingHorizontal: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    flexShrink: 0,
  },
  newButtonCompact: {
    width: 44,
    height: 44,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  newButtonText: {
    fontFamily: FONT_FAMILY.bold,
  },
  filterButton: {
    width: 44,
    height: 44,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  filterBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadgeText: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 10,
    lineHeight: 12,
    fontVariant: ['tabular-nums'],
  },
  offlineStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  offlineStripText: {
    flex: 1,
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.body,
  },
  filterScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  filterChipsRow: {
    gap: SPACING.sm,
    paddingVertical: 2,
    alignItems: 'center',
  },
  filterChip: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  filterChipText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  list: {
    flex: 1,
  },
  listContent: {
    flexGrow: 1,
  },
  listSeparator: {
    height: SPACING.md,
  },
  emptyCard: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.md,
  },
  emptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    textAlign: 'center',
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.body,
  },
  emptyText: {
    textAlign: 'center',
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  footerRow: {
    paddingTop: SPACING.md,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  footerText: {
    fontFamily: FONT_FAMILY.medium,
  },
});

