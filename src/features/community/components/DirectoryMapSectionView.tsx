import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CaretDown,
  List as ListIcon,
  MapPin,
  MapTrifold,
  NavigationArrow,
  X,
} from 'phosphor-react-native';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { SearchBar } from '@/ui/components/SearchBar';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';
import { useDirectoryMap } from '../hooks/useDirectoryMap';
import {
  DIRECTORY_TYPE_FILTER_CHIPS,
  type DirectoryInstitutionWithDistance,
  type DirectoryTypeFilter,
} from '../utils/directoryMap';
import { DirectoryDepartmentSheet } from './DirectoryDepartmentSheet';
import { DirectoryInstitutionCard } from './DirectoryInstitutionCard';
import { DirectoryListRow, DirectorySeparator } from './DirectoryListRow';
import { DirectoryVectorMap } from './DirectoryVectorMap';
import { MapErrorBoundary } from './MapErrorBoundary';

const LOCATION_PRIVACY_NOTE_DURATION_MS = 6000;
const MOBILE_SHEET_FOCUS_INSET_PX = 240;

export interface DirectoryMapSectionViewProps {
  initialInstitutionId?: string;
  enabled?: boolean;
}

export const DirectoryMapSectionView = memo(function DirectoryMapSectionView({
  initialInstitutionId,
  enabled = true,
}: DirectoryMapSectionViewProps = {}) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const insets = useSafeAreaInsets();
  const safeBottom = insets.bottom ?? 0;
  const { width: windowWidth } = useWindowDimensions();
  const isWideLayout = windowWidth >= 600;
  const isCompactWidth = windowWidth < 360;

  const dir = useDirectoryMap(enabled);
  const [deptSheetVisible, setDeptSheetVisible] = useState(false);
  const [showPrivacyNote, setShowPrivacyNote] = useState(false);
  const [viewMode, setViewMode] = useState<'MAP' | 'LIST'>('MAP');
  const [mapFailed, setMapFailed] = useState(false);
  const [focusedControl, setFocusedControl] = useState<string | null>(null);
  const privacyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const appliedInitialIdRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (privacyTimerRef.current !== null) {
        clearTimeout(privacyTimerRef.current);
        privacyTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (dir.userLocation && showPrivacyNote) {
      setShowPrivacyNote(false);
    }
  }, [dir.userLocation, showPrivacyNote]);

  useEffect(() => {
    const targetId =
      typeof initialInstitutionId === 'string'
        ? initialInstitutionId.trim()
        : '';
    if (!targetId) {
      appliedInitialIdRef.current = null;
      return;
    }
    if (appliedInitialIdRef.current === targetId) return;
    if (dir.items.some((entry) => entry.institution.id === targetId)) {
      appliedInitialIdRef.current = targetId;
      dir.selectInstitution(targetId);
    }
  }, [dir.items, dir.selectInstitution, initialInstitutionId]);

  const handleNearbyPress = useCallback(() => {
    triggerSelectionHaptic();
    if (dir.userLocation) {
      setShowPrivacyNote(false);
      dir.clearUserLocation();
      return;
    }
    setShowPrivacyNote(true);
    if (privacyTimerRef.current !== null) {
      clearTimeout(privacyTimerRef.current);
    }
    privacyTimerRef.current = setTimeout(() => {
      privacyTimerRef.current = null;
      setShowPrivacyNote(false);
    }, LOCATION_PRIVACY_NOTE_DURATION_MS);
    void dir.requestNearestLocation();
  }, [dir, triggerSelectionHaptic]);

  const handleMapError = useCallback(() => {
    setMapFailed(true);
    if (!isWideLayout) {
      setViewMode('LIST');
    }
  }, [isWideLayout]);

  const selectedId = dir.selectedId;
  const selectedDeptLabel =
    dir.departmentFilter === 'ALL'
      ? 'Todos los departamentos'
      : dir.departmentFilter;
  const deptChipText =
    dir.departmentFilter === 'ALL'
      ? 'Depto: Todos'
      : `Depto: ${dir.departmentFilter}`;

  const hasActiveFilters =
    dir.typeFilter !== 'ALL' ||
    dir.departmentFilter !== 'ALL' ||
    dir.searchQuery.trim().length > 0;

  const contextSummary = useMemo(() => {
    const count = dir.items.length;
    const noun = count === 1 ? 'institución' : 'instituciones';
    if (dir.userLocation) {
      return `${count} ${noun} · Ordenadas por cercanía`;
    }
    if (dir.departmentFilter !== 'ALL') {
      return `${count} ${noun} en ${dir.departmentFilter}`;
    }
    return `${count} ${noun} · Sin conexión`;
  }, [dir.departmentFilter, dir.items.length, dir.userLocation]);

  const handleSelectType = useCallback(
    (value: DirectoryTypeFilter) => {
      triggerSelectionHaptic();
      dir.setTypeFilter(value);
    },
    [dir.setTypeFilter, triggerSelectionHaptic],
  );

  const handleOpenDepartment = useCallback(() => {
    triggerSelectionHaptic();
    setDeptSheetVisible(true);
  }, [triggerSelectionHaptic]);

  const handleSelectDepartment = useCallback(
    (dept: string) => {
      triggerSelectionHaptic();
      dir.setDepartmentFilter(dept);
      setDeptSheetVisible(false);
    },
    [dir.setDepartmentFilter, triggerSelectionHaptic],
  );

  const handleSelectInstitution = useCallback(
    (id: string) => {
      dir.selectInstitution(id);
    },
    [dir.selectInstitution],
  );

  const handleOpenMaps = useCallback(() => {
    const selected = dir.selectedItem;
    if (selected) {
      void dir.openInstitutionMaps(selected.institution);
    }
  }, [dir.openInstitutionMaps, dir.selectedItem]);

  const handleCallPhone = useCallback(() => {
    const selected = dir.selectedItem;
    if (selected) {
      void dir.openInstitutionPhone(selected.institution);
    }
  }, [dir.openInstitutionPhone, dir.selectedItem]);

  const handleCopyAddress = useCallback(() => {
    const selected = dir.selectedItem;
    if (selected) {
      triggerSelectionHaptic();
      void dir.copyInstitutionAddress(selected.institution);
    }
  }, [dir.copyInstitutionAddress, dir.selectedItem, triggerSelectionHaptic]);

  const keyExtractor = useCallback(
    (item: DirectoryInstitutionWithDistance) => item.institution.id,
    [],
  );

  const renderListItem = useCallback(
    ({ item }: ListRenderItemInfo<DirectoryInstitutionWithDistance>) => (
      <DirectoryListRow
        entry={item}
        selected={item.institution.id === selectedId}
        onSelect={handleSelectInstitution}
      />
    ),
    [handleSelectInstitution, selectedId],
  );

  const listBottomPadding =
    TOUCH_TARGET.bottomTabHeight + safeBottom + SPACING.xxl;
  const mapBottomMargin = Math.max(SPACING.md, safeBottom > 0 ? SPACING.sm : SPACING.md);

  const chipFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
  const chipLineHeight = getLineHeightForFontSize(chipFontSize, 1.25);
  const contextFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
  const contextLineHeight = getLineHeightForFontSize(contextFontSize, 1.3);

  const mapElement = (
    <MapErrorBoundary
      onError={handleMapError}
      fallback={
        <View
          style={[
            styles.mapFallback,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth,
            },
          ]}
        >
          <MapPin size={24} color={colors.secondary} weight="duotone" />
          <Text
            style={[
              styles.emptyText,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
              },
            ]}
          >
            No pudimos mostrar el mapa. Usa la lista del directorio.
          </Text>
        </View>
      }
    >
      <DirectoryVectorMap
        items={dir.items}
        selectedId={selectedId}
        onSelectInstitution={handleSelectInstitution}
        onClearSelection={dir.clearSelection}
        bottomControlsOffset={0}
        focusBottomInset={
          dir.selectedItem && !isWideLayout ? MOBILE_SHEET_FOCUS_INSET_PX : 0
        }
      />
    </MapErrorBoundary>
  );

  const emptyContent =
    dir.items.length === 0 ? (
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
        <MapPin size={26} color={colors.secondary} weight="duotone" />
        <Text
          style={[
            styles.emptyTitle,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.rowTitle + 1, 'rowTitle'),
            },
          ]}
        >
          {dir.hasAnyEntries
            ? 'No encontramos instituciones con esos filtros'
            : 'Todavía no hay instituciones en el directorio'}
        </Text>
        <Text
          style={[
            styles.emptyText,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
            },
          ]}
        >
          {dir.hasAnyEntries
            ? 'Prueba otra búsqueda o vuelve a mostrar todas las instituciones disponibles.'
            : 'Cuando se agreguen asociaciones, escuelas o centros de apoyo, aparecerán aquí.'}
        </Text>
        {dir.hasAnyEntries ? (
          <SecondaryButton label="Limpiar filtros" onPress={dir.clearFilters} />
        ) : null}
      </View>
    ) : null;

  return (
    <View style={styles.container}>
      {/* Fila 1: Buscador + Alternancia compacta Mapa / Lista */}
      <View style={styles.topRow}>
        <View style={styles.searchFlex}>
          <SearchBar
            value={dir.searchQuery}
            onChangeText={dir.setSearchQuery}
            placeholder={
              isCompactWidth
                ? 'Buscar institución...'
                : 'Buscar institución o ciudad...'
            }
          />
        </View>

        {!isWideLayout ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={viewMode === 'MAP' ? 'Ver lista' : 'Ver mapa'}
            accessibilityHint={
              viewMode === 'MAP'
                ? 'Cambia a la vista de lista'
                : 'Cambia a la vista de mapa'
            }
            onFocus={() => setFocusedControl('view-switch')}
            onBlur={() => setFocusedControl(null)}
            onPress={() => {
              triggerSelectionHaptic();
              if (viewMode === 'LIST' && mapFailed) {
                setMapFailed(false);
              }
              setViewMode((prev) => (prev === 'MAP' ? 'LIST' : 'MAP'));
            }}
            style={({ pressed }) => [
              styles.modeSwitchBtn,
              {
                backgroundColor: colors.surface,
                borderColor:
                  focusedControl === 'view-switch'
                    ? colors.primary
                    : colors.border,
                borderWidth:
                  focusedControl === 'view-switch'
                    ? Math.max(borderWidth, 2)
                    : borderWidth,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            {viewMode === 'MAP' ? (
              <ListIcon size={18} color={colors.primary} weight="bold" />
            ) : (
              <MapTrifold size={18} color={colors.primary} weight="duotone" />
            )}
            <Text
              numberOfLines={1}
              style={[
                styles.modeSwitchText,
                {
                  color: colors.textPrimary,
                  fontSize: chipFontSize,
                  lineHeight: chipLineHeight,
                },
              ]}
            >
              {viewMode === 'MAP' ? 'Lista' : 'Mapa'}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {/* Fila 2: Depto + Categorías + Cerca de mí (1 sola línea deslizable) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScrollWrap}
        contentContainerStyle={styles.chipsScroll}
        keyboardShouldPersistTaps="handled"
      >
        {dir.departmentOptions.length > 1 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Filtrar por departamento: ${selectedDeptLabel}`}
            accessibilityState={{ expanded: deptSheetVisible }}
            onFocus={() => setFocusedControl('department')}
            onBlur={() => setFocusedControl(null)}
            onPress={handleOpenDepartment}
            style={({ pressed }) => [
              styles.filterChip,
              styles.iconChip,
              {
                backgroundColor:
                  dir.departmentFilter !== 'ALL'
                    ? colors.primarySoft
                    : colors.surface,
                borderColor:
                  focusedControl === 'department' ||
                  dir.departmentFilter !== 'ALL'
                    ? colors.primary
                    : colors.border,
                borderWidth:
                  focusedControl === 'department'
                    ? Math.max(borderWidth, 2)
                    : borderWidth,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.filterChipText,
                {
                  color:
                    dir.departmentFilter !== 'ALL'
                      ? colors.primary
                      : colors.textPrimary,
                  fontSize: chipFontSize,
                  lineHeight: chipLineHeight,
                },
              ]}
            >
              {deptChipText}
            </Text>
            <CaretDown
              size={14}
              color={
                dir.departmentFilter !== 'ALL'
                  ? colors.primary
                  : colors.textSecondary
              }
              weight="bold"
            />
          </Pressable>
        ) : null}

        {DIRECTORY_TYPE_FILTER_CHIPS.map((chip) => {
          const selected = dir.typeFilter === chip.value;
          const focused = focusedControl === `type-${chip.value}`;
          return (
            <Pressable
              key={chip.value}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={`Filtrar por ${chip.label}`}
              onFocus={() => setFocusedControl(`type-${chip.value}`)}
              onBlur={() => setFocusedControl(null)}
              onPress={() => handleSelectType(chip.value)}
              style={({ pressed }) => [
                styles.filterChip,
                {
                  backgroundColor: selected ? colors.primary : colors.surface,
                  borderColor: focused || selected ? colors.primary : colors.border,
                  borderWidth: focused ? Math.max(borderWidth, 2) : borderWidth,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.filterChipText,
                  {
                    color: selected ? colors.onPrimary : colors.textPrimary,
                    fontSize: chipFontSize,
                    lineHeight: chipLineHeight,
                  },
                ]}
              >
                {chip.label}
              </Text>
            </Pressable>
          );
        })}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            dir.userLocation ? 'Quitar ubicación' : 'Cerca de mí'
          }
          accessibilityHint="Usa tu ubicación temporal para ordenar las instituciones por cercanía"
          accessibilityState={{
            busy: dir.locationLoading,
            disabled: dir.locationLoading,
            selected: Boolean(dir.userLocation),
          }}
          disabled={dir.locationLoading}
          onFocus={() => setFocusedControl('nearby')}
          onBlur={() => setFocusedControl(null)}
          onPress={handleNearbyPress}
          style={({ pressed }) => [
            styles.filterChip,
            styles.iconChip,
            {
              backgroundColor: dir.userLocation
                ? colors.successSoft
                : colors.surface,
              borderColor:
                focusedControl === 'nearby'
                  ? colors.primary
                  : dir.userLocation
                    ? colors.success
                    : colors.border,
              borderWidth:
                focusedControl === 'nearby'
                  ? Math.max(borderWidth, 2)
                  : borderWidth,
              opacity: dir.locationLoading ? 0.6 : pressed ? 0.8 : 1,
            },
          ]}
        >
          {dir.locationLoading ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : dir.userLocation ? (
            <X size={14} color={colors.success} weight="bold" />
          ) : (
            <NavigationArrow size={14} color={colors.primary} weight="bold" />
          )}
          <Text
            numberOfLines={1}
            style={[
              styles.filterChipText,
              {
                color: dir.userLocation ? colors.success : colors.primary,
                fontSize: chipFontSize,
                lineHeight: chipLineHeight,
              },
            ]}
          >
            {dir.userLocation ? 'Ubicación activa' : 'Cerca de mí'}
          </Text>
        </Pressable>
      </ScrollView>

      {/* Línea discreta de contexto y conteo */}
      <View style={styles.contextRow}>
        <Text
          accessibilityLiveRegion="polite"
          numberOfLines={1}
          style={[
            styles.contextText,
            {
              color: colors.textSecondary,
              fontSize: contextFontSize,
              lineHeight: contextLineHeight,
            },
          ]}
        >
          {contextSummary}
        </Text>

        {hasActiveFilters ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Limpiar filtros"
            onPress={() => {
              triggerSelectionHaptic();
              dir.clearFilters();
            }}
            style={({ pressed }) => [
              styles.clearLinkBtn,
              { opacity: pressed ? 0.72 : 1 },
            ]}
          >
            <Text
              style={[
                styles.clearLinkText,
                {
                  color: colors.primary,
                  fontSize: contextFontSize,
                  lineHeight: contextLineHeight,
                },
              ]}
            >
              Limpiar
            </Text>
          </Pressable>
        ) : null}
      </View>

      {showPrivacyNote ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[
            styles.privacyNote,
            {
              color: colors.textSecondary,
              fontSize: contextFontSize,
              lineHeight: contextLineHeight,
            },
          ]}
        >
          Tu ubicación solo se usa en este momento y no se guarda.
        </Text>
      ) : null}

      {dir.notice ? (
        <View style={styles.noticeWrap}>
          <MultichannelFeedback
            tone={dir.notice.tone}
            message={dir.notice.message}
          />
          {dir.notice.showRetryLocation ? (
            <SecondaryButton
              label="Intentar de nuevo"
              onPress={() => {
                void dir.requestNearestLocation();
              }}
            />
          ) : null}
          {dir.notice.showOpenSettings ? (
            <SecondaryButton
              label="Abrir Ajustes del teléfono"
              onPress={() => {
                void dir.openSystemSettings();
              }}
            />
          ) : null}
        </View>
      ) : null}

      {dir.loading ? (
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
            Cargando instituciones del directorio...
          </Text>
        </View>
      ) : emptyContent ? (
        emptyContent
      ) : isWideLayout ? (
        <View style={[styles.wideSplit, { paddingBottom: mapBottomMargin }]}>
          <View style={styles.wideLeftCol}>{mapElement}</View>
          <View style={styles.wideRightCol}>
            {dir.selectedItem ? (
              <DirectoryInstitutionCard
                item={dir.selectedItem}
                mode="card"
                isCopied={
                  dir.copiedInstitutionId === dir.selectedItem.institution.id
                }
                onOpenMaps={handleOpenMaps}
                onCallPhone={handleCallPhone}
                onCopyAddress={handleCopyAddress}
                onClose={dir.clearSelection}
                onOpenSocialChannel={(channel) => {
                  void dir.openInstitutionChannel(channel);
                }}
              />
            ) : null}
            <FlatList
              style={styles.listFlex}
              data={dir.items}
              keyExtractor={keyExtractor}
              renderItem={renderListItem}
              ItemSeparatorComponent={DirectorySeparator}
              initialNumToRender={10}
              maxToRenderPerBatch={8}
              windowSize={7}
              removeClippedSubviews={Platform.OS === 'android'}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: listBottomPadding }}
            />
          </View>
        </View>
      ) : viewMode === 'LIST' ? (
        <FlatList
          style={styles.listFlex}
          data={dir.items}
          keyExtractor={keyExtractor}
          renderItem={renderListItem}
          ItemSeparatorComponent={DirectorySeparator}
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: listBottomPadding }}
        />
      ) : (
        <View style={[styles.mapStage, { paddingBottom: mapBottomMargin }]}>
          {mapElement}
        </View>
      )}

      {/* Hoja inferior unificada de detalle en móvil (Mapa y Lista) */}
      {!isWideLayout ? (
        <BottomSheetModal
          visible={Boolean(dir.selectedItem)}
          onClose={dir.clearSelection}
          title="Detalle de institución"
        >
          {dir.selectedItem ? (
            <DirectoryInstitutionCard
              item={dir.selectedItem}
              mode="sheet"
              isCopied={
                dir.copiedInstitutionId === dir.selectedItem.institution.id
              }
              onOpenMaps={handleOpenMaps}
              onCallPhone={handleCallPhone}
              onCopyAddress={handleCopyAddress}
              onOpenSocialChannel={(channel) => {
                void dir.openInstitutionChannel(channel);
              }}
            />
          ) : null}
        </BottomSheetModal>
      ) : null}

      <DirectoryDepartmentSheet
        visible={deptSheetVisible}
        departmentOptions={dir.departmentOptions}
        departmentCounts={dir.departmentCounts}
        departmentFilter={dir.departmentFilter}
        onSelect={handleSelectDepartment}
        onClose={() => setDeptSheetVisible(false)}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: SPACING.sm,
    minHeight: 0,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  searchFlex: {
    flex: 1,
    minWidth: 0,
  },
  modeSwitchBtn: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.button,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs + 2,
    flexShrink: 0,
  },
  modeSwitchText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  chipsScrollWrap: {
    flexGrow: 0,
  },
  chipsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: 1,
  },
  filterChip: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconChip: {
    flexDirection: 'row',
    gap: SPACING.xs + 2,
  },
  filterChipText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  contextRow: {
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  contextText: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONT_FAMILY.medium,
    fontVariant: ['tabular-nums'],
  },
  clearLinkBtn: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.sm,
    justifyContent: 'center',
    flexShrink: 0,
  },
  clearLinkText: {
    fontFamily: FONT_FAMILY.bold,
  },
  privacyNote: {
    fontFamily: FONT_FAMILY.regular,
  },
  noticeWrap: {
    gap: SPACING.sm,
  },
  wideSplit: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: SPACING.lg,
    minHeight: 0,
  },
  wideLeftCol: {
    flex: 1,
    minWidth: 240,
    minHeight: 0,
  },
  wideRightCol: {
    flex: 1,
    minWidth: 240,
    gap: SPACING.sm,
    alignSelf: 'stretch',
    minHeight: 0,
  },
  mapStage: {
    flex: 1,
    minHeight: 260,
  },
  listFlex: {
    flex: 1,
    minHeight: 0,
  },
  mapFallback: {
    flex: 1,
    minHeight: 240,
    borderRadius: RADII.card,
    overflow: 'hidden',
    padding: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  emptyCard: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.md,
  },
  emptyTitle: {
    textAlign: 'center',
    fontFamily: FONT_FAMILY.bold,
  },
  emptyText: {
    textAlign: 'center',
    fontFamily: FONT_FAMILY.regular,
  },
});
