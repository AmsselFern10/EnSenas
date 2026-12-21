import React, { memo, useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowClockwise,
  ArrowSquareOut,
  CheckCircle,
  DownloadSimple,
  FileText,
  Image as ImageIcon,
  LinkSimple,
  MagnifyingGlass,
  Trash,
  VideoCamera,
  X,
} from 'phosphor-react-native';
import {
  canDownloadResource,
  formatResourceSizeLabel,
} from '@/data/local/resourceDownloads';
import type { Recurso } from '@/data/supabase/types';
import { IconButton } from '@/ui/components/IconButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  LINE_HEIGHTS,
} from '@/ui/tokens/typography';
import {
  getTutorResourceSubtitle,
  TUTOR_RESOURCE_UNAVAILABLE_MESSAGE,
} from '../constants/tutorResources';
import {
  type ResourcePreviewItem,
  useCommunityResources,
} from '../hooks/useCommunityResources';

interface TutorResourcesLibraryViewProps {
  resources: readonly Recurso[];
  refreshing?: boolean;
  onRefresh?: () => Promise<void> | void;
  highlightResourceId?: string | null;
}

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function renderResourceIcon(tipo: string, color: string) {
  switch (tipo) {
    case 'IMAGEN':
      return <ImageIcon size={20} color={color} weight="duotone" />;
    case 'VIDEO':
      return <VideoCamera size={20} color={color} weight="duotone" />;
    case 'ENLACE':
      return <LinkSimple size={20} color={color} weight="duotone" />;
    case 'DOCUMENTO':
    default:
      return <FileText size={20} color={color} weight="duotone" />;
  }
}

function LocalVideoPreview({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = false;
    instance.muted = false;
    instance.play();
  });

  return (
    <VideoView
      player={player}
      style={styles.previewMedia}
      contentFit="contain"
      nativeControls
      surfaceType="textureView"
    />
  );
}

const ResourceRowSeparator = memo(function ResourceRowSeparator() {
  return <View style={styles.separator} />;
});

interface ResourcePreviewModalProps {
  item: ResourcePreviewItem | null;
  onClose: () => void;
}

function ResourcePreviewModal({ item, onClose }: ResourcePreviewModalProps) {
  const { colors, borderWidth, reducedMotion, scaleFont } = useAppTheme();
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <Modal
      visible={Boolean(item)}
      transparent={false}
      animationType={reducedMotion ? 'fade' : 'slide'}
      onRequestClose={onClose}
    >
      <SafeAreaView
        style={[styles.previewScreen, { backgroundColor: colors.cameraBackground }]}
        edges={['top', 'bottom', 'left', 'right']}
      >
        <View style={styles.previewHeader}>
          <Text
            numberOfLines={2}
            style={[
              styles.previewTitle,
              {
                color: colors.onHeader,
                fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
              },
            ]}
          >
            {item?.resource.titulo ?? ''}
          </Text>
          <IconButton
            accessibilityLabel="Cerrar vista previa"
            onPress={onClose}
            style={[
              styles.previewCloseBtn,
              {
                backgroundColor: colors.headerGlassBg,
                borderColor: colors.headerGlassBorder,
                borderWidth,
              },
            ]}
          >
            <X size={22} color={colors.onHeader} weight="bold" />
          </IconButton>
        </View>

        <View style={styles.previewStage}>
          {item?.resource.tipo_recurso === 'VIDEO' ? (
            <LocalVideoPreview uri={item.localUri} />
          ) : item && !imageFailed ? (
            <Image
              source={{ uri: item.localUri }}
              style={styles.previewMedia}
              resizeMode="contain"
              onError={() => setImageFailed(true)}
              accessibilityLabel={item.resource.titulo}
            />
          ) : (
            <Text
              style={[
                styles.previewFallbackText,
                {
                  color: colors.onHeader,
                  fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                },
              ]}
            >
              No se pudo mostrar la imagen guardada.
            </Text>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

export const TutorResourcesLibraryView = memo(
  function TutorResourcesLibraryView({
    resources,
    refreshing = false,
    onRefresh,
    highlightResourceId,
  }: TutorResourcesLibraryViewProps) {
    const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
      useAppTheme();
    const { width: windowWidth } = useWindowDimensions();
    const [searchText, setSearchText] = useState('');

    const {
      getItemState,
      downloadResource,
      cancelDownload,
      deleteDownload,
      openResource,
      previewItem,
      closePreview,
      refreshDownloads,
    } = useCommunityResources(resources);

    const showSearchBar = resources.length > 3;

    const filteredResources = useMemo(() => {
      const q = normalizeSearch(searchText);
      if (!q) return resources;
      return resources.filter((item) => {
        const haystack = normalizeSearch(
          `${item.titulo} ${item.descripcion ?? ''} ${item.slug}`,
        );
        return haystack.includes(q);
      });
    }, [resources, searchText]);

    const handleRefresh = useCallback(() => {
      void refreshDownloads();
      void onRefresh?.();
    }, [onRefresh, refreshDownloads]);

    const renderItem = useCallback(
      ({ item: resource }: { item: Recurso }) => {
        const state = getItemState(resource.id);
        const downloadable = canDownloadResource(resource);
        const isDownloaded = Boolean(state.entry);
        const isDownloading = state.status === 'downloading';
        const isLink = resource.tipo_recurso === 'ENLACE';
        const sizeLabel = formatResourceSizeLabel(
          state.entry?.sizeBytes ?? resource.tamano_bytes,
        );
        const subtitle = sizeLabel
          ? `${getTutorResourceSubtitle(resource)} · ${sizeLabel}`
          : getTutorResourceSubtitle(resource);

        const noticeText = state.error;
        const highlighted =
          typeof highlightResourceId === 'string' &&
          highlightResourceId.trim().length > 0 &&
          resource.id === highlightResourceId.trim();

        return (
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: highlighted ? colors.primary : colors.border,
                borderWidth: highlighted ? Math.max(borderWidth, 2) : borderWidth,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: highlighted }}
              accessibilityLabel={resource.titulo}
              accessibilityHint={
                isDownloaded
                  ? 'Abrir recurso guardado'
                  : isLink
                    ? 'Abrir enlace externo'
                    : downloadable
                      ? 'Descargar o abrir recurso'
                      : 'Consultar disponibilidad del recurso'
              }
              onPress={() => {
                triggerSelectionHaptic();
                void openResource(resource);
              }}
              style={({ pressed }) => [
                styles.cardButton,
                { opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <View
                style={[
                  styles.documentIconBox,
                  {
                    backgroundColor: isDownloaded
                      ? colors.secondarySoft
                      : colors.primarySoft,
                  },
                ]}
              >
                {renderResourceIcon(
                  resource.tipo_recurso,
                  isDownloaded ? colors.secondary : colors.primary,
                )}
              </View>

              <View style={styles.textCol}>
                <Text
                  style={[
                    styles.title,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(
                        BASE_FONT_SIZES.rowTitle + 1,
                        'rowTitle',
                      ),
                    },
                  ]}
                >
                  {resource.titulo}
                </Text>
                <Text
                  numberOfLines={2}
                  style={[
                    styles.subtitle,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                    },
                  ]}
                >
                  {subtitle}
                </Text>

                {isDownloaded ? (
                  <View style={styles.statusRow}>
                    <CheckCircle
                      size={14}
                      color={colors.secondary}
                      weight="fill"
                    />
                    <Text
                      style={[
                        styles.statusLabel,
                        {
                          color: colors.secondary,
                          fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                        },
                      ]}
                    >
                      Guardado en tu teléfono
                    </Text>
                  </View>
                ) : null}
              </View>

              <View
                style={[
                  styles.actionBox,
                  { backgroundColor: colors.chipNeutral },
                ]}
              >
                {isDownloading ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : downloadable && !isDownloaded ? (
                  <DownloadSimple
                    size={20}
                    color={colors.primary}
                    weight="bold"
                  />
                ) : (
                  <ArrowSquareOut
                    size={20}
                    color={colors.textSecondary}
                    weight="bold"
                  />
                )}
              </View>
            </Pressable>

            {isDownloading ? (
              <View
                style={[
                  styles.footerActions,
                  { borderTopColor: colors.border, borderTopWidth: borderWidth },
                ]}
              >
                <Text
                  accessibilityLiveRegion="polite"
                  style={[
                    styles.footerStatusText,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  Descargando archivo...
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Cancelar descarga de ${resource.titulo}`}
                  onPress={() => {
                    triggerSelectionHaptic();
                    cancelDownload(resource.id);
                  }}
                  style={[
                    styles.inlineChipBtn,
                    {
                      backgroundColor: colors.chipNeutral,
                      borderColor: colors.border,
                      borderWidth,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.inlineChipText,
                      {
                        color: colors.textPrimary,
                        fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                      },
                    ]}
                  >
                    Cancelar
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {isDownloaded ? (
              <View
                style={[
                  styles.footerActions,
                  { borderTopColor: colors.border, borderTopWidth: borderWidth },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Abrir ${resource.titulo}`}
                  onPress={() => {
                    triggerSelectionHaptic();
                    void openResource(resource);
                  }}
                  style={[
                    styles.inlineChipBtn,
                    {
                      backgroundColor: colors.primarySoft,
                      borderColor: colors.primary,
                      borderWidth,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.inlineChipText,
                      {
                        color: colors.primary,
                        fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                      },
                    ]}
                  >
                    Abrir
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Eliminar copia guardada de ${resource.titulo}`}
                  onPress={() => {
                    triggerSelectionHaptic();
                    void deleteDownload(resource.id);
                  }}
                  style={[
                    styles.inlineChipBtn,
                    {
                      backgroundColor: colors.chipNeutral,
                      borderColor: colors.border,
                      borderWidth,
                    },
                  ]}
                >
                  <Trash size={14} color={colors.textSecondary} weight="bold" />
                  <Text
                    style={[
                      styles.inlineChipText,
                      {
                        color: colors.textSecondary,
                        fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                      },
                    ]}
                  >
                    Eliminar copia
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {noticeText ? (
              <View
                style={[
                  styles.noticeBox,
                  { borderTopColor: colors.border, borderTopWidth: borderWidth },
                ]}
              >
                <Text
                  accessibilityLiveRegion="polite"
                  style={[
                    styles.noticeText,
                    {
                      color:
                        state.status === 'error'
                          ? colors.error
                          : colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                    },
                  ]}
                >
                  {noticeText}
                </Text>

                {state.needsCellularConfirm ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Descargar ${resource.titulo} con datos móviles`}
                    onPress={() => {
                      triggerSelectionHaptic();
                      void downloadResource(resource, { allowCellular: true });
                    }}
                    style={[
                      styles.inlineChipBtn,
                      {
                        backgroundColor: colors.primarySoft,
                        borderColor: colors.primary,
                        borderWidth,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.inlineChipText,
                        {
                          color: colors.primary,
                          fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                        },
                      ]}
                    >
                      Descargar ahora
                    </Text>
                  </Pressable>
                ) : state.status === 'error' &&
                  downloadable &&
                  noticeText !== TUTOR_RESOURCE_UNAVAILABLE_MESSAGE ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Reintentar descarga de ${resource.titulo}`}
                    onPress={() => {
                      triggerSelectionHaptic();
                      void downloadResource(resource);
                    }}
                    style={[
                      styles.inlineChipBtn,
                      {
                        backgroundColor: colors.chipNeutral,
                        borderColor: colors.border,
                        borderWidth,
                      },
                    ]}
                  >
                    <ArrowClockwise
                      size={14}
                      color={colors.textPrimary}
                      weight="bold"
                    />
                    <Text
                      style={[
                        styles.inlineChipText,
                        {
                          color: colors.textPrimary,
                          fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                        },
                      ]}
                    >
                      Reintentar
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        );
      },
      [
        borderWidth,
        cancelDownload,
        colors,
        deleteDownload,
        downloadResource,
        getItemState,
        highlightResourceId,
        openResource,
        scaleFont,
        triggerSelectionHaptic,
      ],
    );

    const contentMaxWidth = windowWidth >= 600 ? 720 : undefined;

    return (
      <View style={styles.container}>
        {showSearchBar ? (
          <View
            style={[
              styles.searchWrap,
              contentMaxWidth ? { maxWidth: contentMaxWidth, alignSelf: 'center', width: '100%' } : null,
            ]}
          >
            <View
              style={[
                styles.searchBar,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderWidth,
                },
              ]}
            >
              <MagnifyingGlass size={18} color={colors.textSecondary} />
              <TextInput
                value={searchText}
                onChangeText={setSearchText}
                placeholder="Buscar recurso..."
                placeholderTextColor={colors.textSecondary}
                accessibilityLabel="Buscar en recursos"
                style={[
                  styles.searchInput,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                  },
                ]}
              />
              {searchText.length > 0 ? (
                <IconButton
                  accessibilityLabel="Limpiar búsqueda de recursos"
                  onPress={() => setSearchText('')}
                >
                  <X size={16} color={colors.textSecondary} weight="bold" />
                </IconButton>
              ) : null}
            </View>
          </View>
        ) : null}

        <FlatList
          data={filteredResources}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          ItemSeparatorComponent={ResourceRowSeparator}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshing={refreshing}
          onRefresh={onRefresh ? handleRefresh : undefined}
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          contentContainerStyle={[
            styles.content,
            contentMaxWidth
              ? { maxWidth: contentMaxWidth, alignSelf: 'center', width: '100%' }
              : null,
          ]}
          ListEmptyComponent={
            <View
              style={[
                styles.emptyBox,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderWidth,
                },
              ]}
            >
              <FileText size={32} color={colors.textSecondary} weight="duotone" />
              <Text
                style={[
                  styles.emptyTitle,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.rowTitle + 1, 'rowTitle'),
                  },
                ]}
              >
                {searchText.trim().length > 0
                  ? 'Sin resultados para tu búsqueda'
                  : 'Aún no hay recursos disponibles'}
              </Text>
              <Text
                style={[
                  styles.emptySubtitle,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {searchText.trim().length > 0
                  ? 'Prueba con otra palabra o limpia el filtro.'
                  : 'Vuelve más tarde para consultar nuevas guías y materiales de apoyo.'}
              </Text>
            </View>
          }
        />

        <ResourcePreviewModal item={previewItem} onClose={closePreview} />
      </View>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  searchWrap: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  searchBar: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    fontFamily: FONT_FAMILY.regular,
    paddingVertical: SPACING.xs,
  },
  content: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xxl,
  },
  separator: {
    height: SPACING.sm,
  },
  card: {
    borderRadius: RADII.card,
    overflow: 'hidden',
  },
  cardButton: {
    minHeight: Math.max(64, TOUCH_TARGET.minSize),
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  documentIconBox: {
    width: 40,
    height: 40,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontFamily: FONT_FAMILY.semiBold,
    lineHeight: LINE_HEIGHTS.body,
  },
  subtitle: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.compact,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginTop: 2,
  },
  statusLabel: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  actionBox: {
    width: TOUCH_TARGET.minSize,
    height: TOUCH_TARGET.minSize,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerActions: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  footerStatusText: {
    fontFamily: FONT_FAMILY.medium,
  },
  inlineChipBtn: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  inlineChipText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  noticeBox: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: SPACING.xs + 2,
    alignItems: 'flex-start',
  },
  noticeText: {
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.body,
  },
  emptyBox: {
    borderRadius: RADII.card,
    padding: SPACING.xxl,
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  emptyTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.body,
  },
  previewScreen: {
    flex: 1,
  },
  previewHeader: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  previewTitle: {
    flex: 1,
    fontFamily: FONT_FAMILY.bold,
  },
  previewCloseBtn: {
    borderRadius: RADII.pill,
  },
  previewStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.md,
  },
  previewMedia: {
    width: '100%',
    height: '100%',
  },
  previewFallbackText: {
    fontFamily: FONT_FAMILY.medium,
    textAlign: 'center',
  },
});
