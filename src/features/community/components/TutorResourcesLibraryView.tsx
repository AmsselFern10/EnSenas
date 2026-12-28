import React, {
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { VideoView, useVideoPlayer } from 'expo-video';
import {
  SafeAreaInsetsContext,
  SafeAreaView,
} from 'react-native-safe-area-context';
import {
  ArrowClockwise,
  ArrowSquareOut,
  CheckCircle,
  DownloadSimple,
  Export,
  Eye,
  FileText,
  Globe,
  Image as ImageIcon,
  LinkSimple,
  Trash,
  VideoCamera,
  X,
} from 'phosphor-react-native';
import {
  canDownloadResource,
  formatResourceSizeLabel,
} from '@/utils/resources';
import { normalizeSearchText } from '@/utils/text';
import type { Recurso } from '@/data/supabase/types';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { IconButton } from '@/ui/components/IconButton';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SearchBar } from '@/ui/components/SearchBar';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { usePressScale } from '@/ui/components/usePressScale';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
  LINE_HEIGHTS,
} from '@/ui/tokens/typography';
import {
  getTutorResourceSubtitle,
  TUTOR_RESOURCE_UNAVAILABLE_MESSAGE,
} from '../constants/tutorResources';
import {
  type ResourceItemRuntimeState,
  type ResourcePreviewItem,
  useCommunityResources,
} from '../hooks/useCommunityResources';
import { CultureChip } from './visuals/CultureChip';

type ResourceFilterKey =
  | 'ALL'
  | 'DOCUMENTO'
  | 'IMAGEN'
  | 'VIDEO'
  | 'ENLACE'
  | 'GUARDADOS';

interface ResourceFilterOption {
  value: ResourceFilterKey;
  label: string;
}

interface TutorResourcesLibraryViewProps {
  resources: readonly Recurso[];
  refreshing?: boolean;
  onRefresh?: () => Promise<void> | void;
  highlightResourceId?: string | null;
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

  useEffect(() => {
    setImageFailed(false);
  }, [item?.resource.id]);

  const previewMeta = useMemo(() => {
    if (!item) return null;
    const sizeLabel = formatResourceSizeLabel(
      item.resource.tamano_bytes ?? null,
    );
    const base = getTutorResourceSubtitle(item.resource);
    return sizeLabel ? `${base} · ${sizeLabel}` : base;
  }, [item]);

  return (
    <Modal
      visible={Boolean(item)}
      transparent={false}
      animationType={reducedMotion ? 'fade' : 'slide'}
      onRequestClose={onClose}
    >
      <SafeAreaView
        style={[
          styles.previewScreen,
          { backgroundColor: colors.cameraBackground },
        ]}
        edges={['top', 'bottom', 'left', 'right']}
      >
        <View style={styles.previewHeader}>
          <View style={styles.previewTitleCol}>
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
            {previewMeta ? (
              <Text
                numberOfLines={1}
                style={[
                  styles.previewMeta,
                  {
                    color: colors.headerSubtleText,
                    fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                  },
                ]}
              >
                {previewMeta}
              </Text>
            ) : null}
          </View>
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

interface ResourceCardProps {
  resource: Recurso;
  state: ResourceItemRuntimeState;
  highlighted: boolean;
  onOpen: (resource: Recurso) => void;
  onDownload: (resource: Recurso, options?: { allowCellular?: boolean }) => void;
  onCancelDownload: (resourceId: string) => void;
  onDismissNotice: (resourceId: string) => void;
  onExport: (resource: Recurso) => void;
  onRequestDelete: (resource: Recurso) => void;
}

const ResourceCard = memo(function ResourceCard({
  resource,
  state,
  highlighted,
  onOpen,
  onDownload,
  onCancelDownload,
  onDismissNotice,
  onExport,
  onRequestDelete,
}: ResourceCardProps) {
  const { colors, borderWidth, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const { animatedStyle: pressStyle, onPressIn, onPressOut } =
    usePressScale(false);

  const downloadable = canDownloadResource(resource);
  const isDownloaded = Boolean(state.entry);
  const isDownloading = state.status === 'downloading';
  const isLink = resource.tipo_recurso === 'ENLACE';
  const sizeLabel = formatResourceSizeLabel(
    state.entry?.sizeBytes ?? resource.tamano_bytes,
  );
  const baseSubtitle = getTutorResourceSubtitle(resource);
  const subtitle = sizeLabel ? `${baseSubtitle} · ${sizeLabel}` : baseSubtitle;
  const noticeText = state.error ?? state.infoMessage ?? null;
  const isSuccessNotice = !state.error && Boolean(state.infoMessage);

  const titleFontSize = scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle');
  const titleLineHeight = getLineHeightForFontSize(titleFontSize, 1.35);
  const subtitleFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
  const subtitleLineHeight = getLineHeightForFontSize(subtitleFontSize, 1.35);
  const metaFontSize = scaleFont(BASE_FONT_SIZES.label, 'label');
  const metaLineHeight = getLineHeightForFontSize(metaFontSize, 1.3);

  return (
    <Animated.View style={pressStyle}>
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
        <View style={styles.cardMainRow}>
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
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            onPress={() => {
              triggerSelectionHaptic();
              onOpen(resource);
            }}
            style={({ pressed }) => [
              styles.cardTouchable,
              { opacity: pressed && reducedMotion ? 0.78 : 1 },
            ]}
          >
            <View
              style={[
                styles.documentIconBox,
                {
                  backgroundColor: isDownloaded
                    ? colors.successSoft
                    : colors.primarySoft,
                },
              ]}
            >
              {renderResourceIcon(
                resource.tipo_recurso,
                isDownloaded ? colors.success : colors.primary,
              )}
            </View>

            <View style={styles.textCol}>
              <Text
                numberOfLines={2}
                style={[
                  styles.title,
                  {
                    color: colors.textPrimary,
                    fontSize: titleFontSize,
                    lineHeight: titleLineHeight,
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
                    fontSize: subtitleFontSize,
                    lineHeight: subtitleLineHeight,
                  },
                ]}
              >
                {subtitle}
              </Text>

              {isDownloaded ? (
                <View style={styles.statusRow}>
                  <CheckCircle size={14} color={colors.success} weight="fill" />
                  <Text
                    style={[
                      styles.statusLabel,
                      {
                        color: colors.success,
                        fontSize: metaFontSize,
                        lineHeight: metaLineHeight,
                      },
                    ]}
                  >
                    Disponible sin conexión
                  </Text>
                </View>
              ) : null}
            </View>

            {!isDownloaded ? (
              <View
                style={[
                  styles.actionIconBox,
                  {
                    backgroundColor:
                      downloadable && !isDownloading
                        ? colors.primarySoft
                        : 'transparent',
                  },
                ]}
              >
                {isDownloading ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : downloadable ? (
                  <DownloadSimple
                    size={20}
                    color={colors.primary}
                    weight="bold"
                  />
                ) : isLink ? (
                  <ArrowSquareOut
                    size={20}
                    color={colors.textSecondary}
                    weight="regular"
                  />
                ) : (
                  <DownloadSimple
                    size={20}
                    color={colors.textSecondary}
                    weight="regular"
                  />
                )}
              </View>
            ) : null}
          </Pressable>

          {isDownloaded ? (
            <View style={styles.downloadedActionsRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Guardar copia de ${resource.titulo} en el dispositivo`}
                hitSlop={4}
                onPress={() => {
                  triggerSelectionHaptic();
                  onExport(resource);
                }}
                style={({ pressed }) => [
                  styles.ghostActionBtn,
                  { opacity: pressed ? 0.65 : 1 },
                ]}
              >
                <Export size={19} color={colors.primary} weight="regular" />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Eliminar copia guardada de ${resource.titulo}`}
                hitSlop={4}
                onPress={() => {
                  triggerSelectionHaptic();
                  onRequestDelete(resource);
                }}
                style={({ pressed }) => [
                  styles.ghostActionBtn,
                  { opacity: pressed ? 0.65 : 1 },
                ]}
              >
                <Trash size={19} color={colors.textSecondary} weight="regular" />
              </Pressable>
            </View>
          ) : null}
        </View>

        {isDownloading ? (
          <View
            style={[
              styles.inlineFooter,
              {
                borderTopColor: colors.border,
                borderTopWidth: Math.max(borderWidth, 1),
              },
            ]}
          >
            <Text
              accessibilityLiveRegion="polite"
              style={[
                styles.footerStatusText,
                {
                  color: colors.textSecondary,
                  fontSize: metaFontSize,
                  lineHeight: metaLineHeight,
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
                onCancelDownload(resource.id);
              }}
              style={({ pressed }) => [
                styles.inlineActionBtn,
                { opacity: pressed ? 0.68 : 1 },
              ]}
            >
              <Text
                style={[
                  styles.inlineActionText,
                  {
                    color: colors.primary,
                    fontSize: subtitleFontSize,
                    lineHeight: subtitleLineHeight,
                  },
                ]}
              >
                Cancelar
              </Text>
            </Pressable>
          </View>
        ) : null}

        {noticeText ? (
          <View
            style={[
              styles.noticeBox,
              {
                backgroundColor:
                  state.status === 'error'
                    ? colors.errorSoft
                    : isSuccessNotice
                      ? colors.primarySoft
                      : colors.background,
                borderTopColor: colors.border,
                borderTopWidth: Math.max(borderWidth, 1),
              },
            ]}
          >
            <View style={styles.noticeTextRow}>
              {isSuccessNotice ? (
                <CheckCircle size={16} color={colors.success} weight="fill" />
              ) : null}
              <Text
                accessibilityLiveRegion="polite"
                style={[
                  styles.noticeText,
                  {
                    color:
                      state.status === 'error'
                        ? colors.error
                        : isSuccessNotice
                          ? colors.textPrimary
                          : colors.textSecondary,
                    fontSize: subtitleFontSize,
                    lineHeight: subtitleLineHeight,
                  },
                ]}
              >
                {noticeText}
              </Text>
              <IconButton
                accessibilityLabel={`Cerrar aviso de ${resource.titulo}`}
                onPress={() => onDismissNotice(resource.id)}
                style={styles.noticeDismissBtn}
              >
                <X size={16} color={colors.textSecondary} weight="bold" />
              </IconButton>
            </View>

            {state.needsCellularConfirm ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Descargar ${resource.titulo} con datos móviles`}
                onPress={() => {
                  triggerSelectionHaptic();
                  onDownload(resource, { allowCellular: true });
                }}
                style={({ pressed }) => [
                  styles.inlineChipBtn,
                  {
                    backgroundColor: colors.primary,
                    opacity: pressed ? 0.82 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.inlineChipText,
                    {
                      color: colors.onPrimary,
                      fontSize: metaFontSize,
                      lineHeight: metaLineHeight,
                    },
                  ]}
                >
                  Descargar con datos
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
                  onDownload(resource);
                }}
                style={({ pressed }) => [
                  styles.inlineChipBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderWidth,
                    opacity: pressed ? 0.78 : 1,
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
                      fontSize: metaFontSize,
                      lineHeight: metaLineHeight,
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
    </Animated.View>
  );
});

export const TutorResourcesLibraryView = memo(
  function TutorResourcesLibraryView({
    resources,
    refreshing = false,
    onRefresh,
    highlightResourceId,
  }: TutorResourcesLibraryViewProps) {
    const { colors, borderWidth, reducedMotion, scaleFont } = useAppTheme();
    const insets = useContext(SafeAreaInsetsContext);
    const safeBottom = insets?.bottom ?? 0;
    const { width: windowWidth } = useWindowDimensions();

    const [searchText, setSearchText] = useState('');
    const [activeFilter, setActiveFilter] = useState<ResourceFilterKey>('ALL');
    const [sheetResource, setSheetResource] = useState<Recurso | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<Recurso | null>(null);
    const flatListRef = useRef<FlatList<Recurso> | null>(null);

    const {
      getItemState,
      downloadResource,
      cancelDownload,
      dismissNotice,
      deleteDownload,
      exportDownload,
      openResource,
      openInApp,
      openInBrowser,
      isOnline,
      previewItem,
      closePreview,
      refreshDownloads,
    } = useCommunityResources(resources);

    const downloadedCount = useMemo(
      () =>
        resources.reduce(
          (count, item) => count + (getItemState(item.id).entry ? 1 : 0),
          0,
        ),
      [getItemState, resources],
    );

    const filterOptions = useMemo<ResourceFilterOption[]>(() => {
      const presentTypes = new Set(resources.map((item) => item.tipo_recurso));
      const options: ResourceFilterOption[] = [{ value: 'ALL', label: 'Todos' }];
      if (presentTypes.has('DOCUMENTO')) {
        options.push({ value: 'DOCUMENTO', label: 'Documentos' });
      }
      if (presentTypes.has('IMAGEN')) {
        options.push({ value: 'IMAGEN', label: 'Imágenes' });
      }
      if (presentTypes.has('VIDEO')) {
        options.push({ value: 'VIDEO', label: 'Videos' });
      }
      if (presentTypes.has('ENLACE')) {
        options.push({ value: 'ENLACE', label: 'Enlaces' });
      }
      if (downloadedCount > 0) {
        options.push({
          value: 'GUARDADOS',
          label: `Guardados (${downloadedCount})`,
        });
      }
      return options;
    }, [downloadedCount, resources]);

    const showFilterChips =
      filterOptions.length >= 3 ||
      (downloadedCount > 0 && resources.length > downloadedCount);
    const showSearchBar = resources.length > 3;

    useEffect(() => {
      if (
        activeFilter !== 'ALL' &&
        !filterOptions.some((option) => option.value === activeFilter)
      ) {
        setActiveFilter('ALL');
      }
    }, [activeFilter, filterOptions]);

    const filteredResources = useMemo(() => {
      const byFilter =
        activeFilter === 'ALL'
          ? resources
          : activeFilter === 'GUARDADOS'
            ? resources.filter((item) => Boolean(getItemState(item.id).entry))
            : resources.filter((item) => item.tipo_recurso === activeFilter);

      const q = normalizeSearchText(searchText);
      if (!q) return byFilter;
      return byFilter.filter((item) => {
        const haystack = normalizeSearchText(
          `${item.titulo} ${item.descripcion ?? ''} ${item.slug}`,
        );
        return haystack.includes(q);
      });
    }, [activeFilter, getItemState, resources, searchText]);

    const hasActiveFilter =
      activeFilter !== 'ALL' || searchText.trim().length > 0;

    const handleClearFilters = useCallback(() => {
      setSearchText('');
      setActiveFilter('ALL');
    }, []);

    const handleRefresh = useCallback(() => {
      void refreshDownloads();
      void onRefresh?.();
    }, [onRefresh, refreshDownloads]);

    const handleOpen = useCallback(
      (resource: Recurso) => {
        if (resource.tipo_recurso !== 'ENLACE' && canDownloadResource(resource)) {
          setSheetResource(resource);
          return;
        }
        void openResource(resource);
      },
      [openResource],
    );

    const handleDownload = useCallback(
      (resource: Recurso, options?: { allowCellular?: boolean }) => {
        void downloadResource(resource, options);
      },
      [downloadResource],
    );

    const handleConfirmDelete = useCallback(() => {
      const target = deleteTarget;
      setDeleteTarget(null);
      if (target) {
        void deleteDownload(target.id);
      }
    }, [deleteDownload, deleteTarget]);

    useEffect(() => {
      const targetId =
        typeof highlightResourceId === 'string'
          ? highlightResourceId.trim()
          : '';
      if (!targetId) return;
      const index = filteredResources.findIndex((item) => item.id === targetId);
      if (index < 0) return;
      const timer = setTimeout(() => {
        try {
          flatListRef.current?.scrollToIndex({
            index,
            animated: !reducedMotion,
            viewPosition: 0.2,
          });
        } catch {
          // Si la lista aún no mide ítems, onScrollToIndexFailed cubre el caso.
        }
      }, 120);
      return () => clearTimeout(timer);
    }, [filteredResources, highlightResourceId, reducedMotion]);

    const renderItem = useCallback(
      ({ item: resource }: { item: Recurso }) => {
        const highlighted =
          typeof highlightResourceId === 'string' &&
          highlightResourceId.trim().length > 0 &&
          resource.id === highlightResourceId.trim();

        return (
          <ResourceCard
            resource={resource}
            state={getItemState(resource.id)}
            highlighted={highlighted}
            onOpen={handleOpen}
            onDownload={handleDownload}
            onCancelDownload={cancelDownload}
            onDismissNotice={dismissNotice}
            onExport={exportDownload}
            onRequestDelete={setDeleteTarget}
          />
        );
      },
      [
        cancelDownload,
        dismissNotice,
        exportDownload,
        getItemState,
        handleDownload,
        handleOpen,
        highlightResourceId,
      ],
    );

    const contentMaxWidth = windowWidth >= 600 ? 720 : undefined;
    const bottomPadding =
      TOUCH_TARGET.bottomTabHeight + safeBottom + SPACING.xxl;
    const subtitleFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
    const subtitleLineHeight = getLineHeightForFontSize(subtitleFontSize, 1.35);

    const listHeader = useMemo(() => {
      if (resources.length === 0) return undefined;
      return (
        <View style={styles.headerBlock}>
          <View style={styles.headerIntroRow}>
            <Text
              style={[
                styles.headerSubtitle,
                {
                  color: colors.textSecondary,
                  fontSize: subtitleFontSize,
                  lineHeight: subtitleLineHeight,
                },
              ]}
            >
              Guías, láminas y materiales de apoyo en LSN
            </Text>
            {downloadedCount > 0 ? (
              <View style={styles.savedCountBadge}>
                <CheckCircle size={14} color={colors.success} weight="fill" />
                <Text
                  style={[
                    styles.savedCountText,
                    {
                      color: colors.success,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  {`${downloadedCount} ${downloadedCount === 1 ? 'guardado' : 'guardados'}`}
                </Text>
              </View>
            ) : null}
          </View>

          {showFilterChips ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterChipsRow}
            >
              {filterOptions.map((option) => (
                <CultureChip
                  key={option.value}
                  label={option.label}
                  selected={activeFilter === option.value}
                  accessibilityRole="tab"
                  accessibilityLabel={`Filtrar recursos por ${option.label}`}
                  onPress={() => setActiveFilter(option.value)}
                />
              ))}
            </ScrollView>
          ) : null}

          {hasActiveFilter ? (
            <View style={styles.resultsBar}>
              <Text
                accessibilityLiveRegion="polite"
                style={[
                  styles.resultsText,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                  },
                ]}
              >
                {`${filteredResources.length} de ${resources.length} ${resources.length === 1 ? 'recurso' : 'recursos'}`}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Limpiar filtros de recursos"
                onPress={handleClearFilters}
                style={({ pressed }) => [
                  styles.clearLinkBtn,
                  { opacity: pressed ? 0.65 : 1 },
                ]}
              >
                <Text
                  style={[
                    styles.clearLinkText,
                    {
                      color: colors.primary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  Limpiar
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      );
    }, [
      activeFilter,
      colors.primary,
      colors.success,
      colors.textSecondary,
      downloadedCount,
      filterOptions,
      filteredResources.length,
      handleClearFilters,
      hasActiveFilter,
      resources.length,
      scaleFont,
      showFilterChips,
      subtitleFontSize,
      subtitleLineHeight,
    ]);

    return (
      <View style={styles.container}>
        {showSearchBar ? (
          <View
            style={[
              styles.searchWrap,
              contentMaxWidth
                ? {
                    maxWidth: contentMaxWidth,
                    alignSelf: 'center',
                    width: '100%',
                  }
                : null,
            ]}
          >
            <SearchBar
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Buscar guías o materiales..."
            />
          </View>
        ) : null}

        <FlatList
          ref={flatListRef}
          data={filteredResources}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          ListHeaderComponent={listHeader}
          ItemSeparatorComponent={ResourceRowSeparator}
          onScrollToIndexFailed={({ index, averageItemLength }) => {
            flatListRef.current?.scrollToOffset({
              offset: Math.max(0, averageItemLength * index),
              animated: true,
            });
          }}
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
            { paddingBottom: bottomPadding },
            contentMaxWidth
              ? {
                  maxWidth: contentMaxWidth,
                  alignSelf: 'center',
                  width: '100%',
                }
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
              <FileText
                size={32}
                color={colors.textSecondary}
                weight="duotone"
              />
              <Text
                style={[
                  styles.emptyTitle,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.rowTitle + 1, 'rowTitle'),
                  },
                ]}
              >
                {hasActiveFilter
                  ? 'Sin resultados para tu filtro'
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
                {hasActiveFilter
                  ? 'Prueba con otra palabra o limpia los filtros activos.'
                  : 'Vuelve más tarde para consultar nuevas guías y materiales de apoyo.'}
              </Text>
              {hasActiveFilter ? (
                <SecondaryButton
                  label="Limpiar filtros"
                  onPress={handleClearFilters}
                  style={styles.emptyActionBtn}
                />
              ) : null}
            </View>
          }
        />

        <ResourcePreviewModal item={previewItem} onClose={closePreview} />

        {sheetResource ? (() => {
          const sheetState = getItemState(sheetResource.id);
          const sheetDownloaded = Boolean(sheetState.entry);
          const sheetDownloading = sheetState.status === 'downloading';
          const sheetSizeLabel = formatResourceSizeLabel(
            sheetState.entry?.sizeBytes ?? sheetResource.tamano_bytes,
          );
          const sheetMeta = sheetSizeLabel
            ? `${getTutorResourceSubtitle(sheetResource)} · ${sheetSizeLabel}`
            : getTutorResourceSubtitle(sheetResource);
          const sheetBodySize = scaleFont(BASE_FONT_SIZES.body, 'body');
          const sheetLabelSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
          const isPdfOrDoc = sheetResource.tipo_recurso === 'DOCUMENTO';
          const primaryLabel = sheetDownloaded
            ? isPdfOrDoc
              ? 'Abrir PDF'
              : 'Ver recurso'
            : isOnline
              ? 'Ver ahora en la app'
              : 'Sin conexión';

          return (
            <BottomSheetModal
              visible
              onClose={() => setSheetResource(null)}
              title="Detalle del recurso"
            >
              <View style={styles.confirmContent}>
                <View style={styles.sheetHeaderMeta}>
                  <View
                    style={[
                      styles.sheetTypeBadge,
                      {
                        backgroundColor: sheetDownloaded
                          ? colors.successSoft
                          : colors.primarySoft,
                        borderColor: sheetDownloaded
                          ? colors.success
                          : colors.primary,
                        borderWidth,
                      },
                    ]}
                  >
                    {renderResourceIcon(
                      sheetResource.tipo_recurso,
                      sheetDownloaded ? colors.success : colors.primary,
                    )}
                    <Text
                      style={[
                        styles.sheetTypeText,
                        {
                          color: sheetDownloaded ? colors.success : colors.primary,
                          fontSize: sheetLabelSize,
                        },
                      ]}
                    >
                      {sheetDownloaded ? 'Guardado sin conexión' : sheetMeta}
                    </Text>
                  </View>
                </View>

                <Text
                  style={[
                    styles.sheetTitle,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                      lineHeight: getLineHeightForFontSize(
                        scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                        1.3,
                      ),
                    },
                  ]}
                >
                  {sheetResource.titulo}
                </Text>

                {sheetResource.descripcion ? (
                  <Text
                    style={[
                      styles.confirmText,
                      {
                        color: colors.textSecondary,
                        fontSize: sheetBodySize,
                        lineHeight: getLineHeightForFontSize(sheetBodySize, 1.48),
                      },
                    ]}
                  >
                    {sheetResource.descripcion}
                  </Text>
                ) : null}

                {sheetDownloaded ? (
                  <Text
                    style={[
                      styles.sheetHint,
                      {
                        color: colors.textSecondary,
                        fontSize: sheetLabelSize,
                      },
                    ]}
                  >
                    {sheetMeta}
                  </Text>
                ) : null}

                <PrimaryButton
                  label={primaryLabel}
                  disabled={!sheetDownloaded && !isOnline}
                  onPress={() => {
                    const target = sheetResource;
                    setSheetResource(null);
                    void openInApp(target);
                  }}
                  style={styles.confirmBtn}
                  icon={
                    <Eye size={18} color={colors.onPrimary} weight="bold" />
                  }
                />

                {!sheetDownloaded ? (
                  <SecondaryButton
                    label={
                      sheetDownloading
                        ? 'Descargando...'
                        : 'Descargar sin conexión'
                    }
                    disabled={sheetDownloading || !isOnline}
                    onPress={() => {
                      const target = sheetResource;
                      setSheetResource(null);
                      void downloadResource(target);
                    }}
                    style={styles.confirmBtn}
                    icon={
                      <DownloadSimple
                        size={18}
                        color={colors.primary}
                        weight="bold"
                      />
                    }
                  />
                ) : (
                  <SecondaryButton
                    label="Guardar en Archivos / Descargas"
                    onPress={() => {
                      const target = sheetResource;
                      setSheetResource(null);
                      void exportDownload(target);
                    }}
                    style={styles.confirmBtn}
                    icon={
                      <Export size={18} color={colors.primary} weight="bold" />
                    }
                  />
                )}

                {isOnline ? (
                  <SecondaryButton
                    label="Abrir en el navegador"
                    onPress={() => {
                      const target = sheetResource;
                      setSheetResource(null);
                      void openInBrowser(target);
                    }}
                    style={styles.confirmBtn}
                    icon={
                      <Globe size={18} color={colors.primary} weight="bold" />
                    }
                  />
                ) : null}

                {sheetDownloaded ? (
                  <SecondaryButton
                    label="Eliminar copia guardada"
                    onPress={() => {
                      const target = sheetResource;
                      setSheetResource(null);
                      setDeleteTarget(target);
                    }}
                    style={styles.confirmBtn}
                    icon={
                      <Trash size={18} color={colors.textSecondary} weight="bold" />
                    }
                  />
                ) : null}
              </View>
            </BottomSheetModal>
          );
        })() : null}

        {deleteTarget ? (
          <BottomSheetModal
            visible
            onClose={() => setDeleteTarget(null)}
            title="¿Eliminar copia guardada?"
          >
            <View style={styles.confirmContent}>
              <Text
                style={[
                  styles.confirmText,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                    lineHeight: getLineHeightForFontSize(
                      scaleFont(BASE_FONT_SIZES.body, 'body'),
                      1.5,
                    ),
                  },
                ]}
              >
                {`Se borrará «${deleteTarget.titulo}» del almacenamiento de este teléfono. Podrás descargarla de nuevo cuando tengas internet.`}
              </Text>
              <PrimaryButton
                label="Mantener copia"
                onPress={() => setDeleteTarget(null)}
                style={styles.confirmBtn}
              />
              <SecondaryButton
                label="Eliminar copia"
                onPress={handleConfirmDelete}
                style={styles.confirmBtn}
              />
            </View>
          </BottomSheetModal>
        ) : null}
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
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xs,
  },
  content: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
  },
  headerBlock: {
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  headerIntroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  headerSubtitle: {
    flex: 1,
    minWidth: 180,
    fontFamily: FONT_FAMILY.regular,
  },
  savedCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  savedCountText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontVariant: ['tabular-nums'],
  },
  filterChipsRow: {
    gap: SPACING.sm,
    paddingVertical: 2,
    paddingRight: SPACING.md,
    alignItems: 'center',
  },
  resultsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  resultsText: {
    fontFamily: FONT_FAMILY.medium,
    fontVariant: ['tabular-nums'],
  },
  clearLinkBtn: {
    minHeight: TOUCH_TARGET.minSize,
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs,
  },
  clearLinkText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  separator: {
    height: SPACING.sm,
  },
  card: {
    borderRadius: RADII.card,
    overflow: 'hidden',
  },
  cardMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardTouchable: {
    flex: 1,
    minWidth: 0,
    minHeight: Math.max(64, TOUCH_TARGET.minSize),
    paddingLeft: SPACING.md,
    paddingRight: SPACING.sm,
    paddingVertical: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  documentIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  textCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  title: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  subtitle: {
    fontFamily: FONT_FAMILY.regular,
    fontVariant: ['tabular-nums'],
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  statusLabel: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  actionIconBox: {
    width: TOUCH_TARGET.minSize,
    height: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  downloadedActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: SPACING.xs,
    flexShrink: 0,
  },
  ghostActionBtn: {
    width: TOUCH_TARGET.minSize,
    height: TOUCH_TARGET.minSize,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADII.pill,
  },
  inlineFooter: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  footerStatusText: {
    fontFamily: FONT_FAMILY.medium,
  },
  inlineActionBtn: {
    minHeight: TOUCH_TARGET.minSize,
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs,
  },
  inlineActionText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  noticeBox: {
    paddingLeft: SPACING.md,
    paddingRight: SPACING.xs,
    paddingVertical: SPACING.sm,
    gap: SPACING.xs + 2,
    alignItems: 'flex-start',
  },
  noticeTextRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  noticeText: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONT_FAMILY.medium,
  },
  noticeDismissBtn: {
    flexShrink: 0,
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
  emptyActionBtn: {
    marginTop: SPACING.xs,
    minWidth: 160,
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
  previewTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  previewTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  previewMeta: {
    fontFamily: FONT_FAMILY.medium,
    fontVariant: ['tabular-nums'],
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
  confirmContent: {
    gap: SPACING.md,
  },
  confirmText: {
    fontFamily: FONT_FAMILY.regular,
  },
  confirmBtn: {
    minHeight: TOUCH_TARGET.primaryButtonHeight,
  },
  sheetHeaderMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  sheetTypeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  sheetTypeText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontVariant: ['tabular-nums'],
  },
  sheetTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  sheetHint: {
    fontFamily: FONT_FAMILY.medium,
    fontVariant: ['tabular-nums'],
  },
});
