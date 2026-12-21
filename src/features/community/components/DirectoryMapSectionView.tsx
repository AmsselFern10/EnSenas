import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import {
  CaretDown as ChevronDown,
  List as ListIcon,
  MapPin,
  MapTrifold,
  NavigationArrow,
} from 'phosphor-react-native';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { SearchBar } from '@/ui/components/SearchBar';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { useDirectoryMap } from '../hooks/useDirectoryMap';
import {
  DIRECTORY_TYPE_FILTER_CHIPS,
  type DirectoryInstitutionWithDistance,
  type DirectoryTypeFilter,
  getDirectoryTypeLabel,
  isWithinNicaraguaBounds,
} from '../utils/directoryMap';
import { DirectoryDepartmentSheet } from './DirectoryDepartmentSheet';
import { DirectoryInstitutionCard } from './DirectoryInstitutionCard';
import { DirectoryListRow, DirectorySeparator } from './DirectoryListRow';
import {
  DirectoryTypeIcon,
  getDirectoryTypeColors,
} from './DirectoryTypeIcon';
import { DirectoryVectorMap } from './DirectoryVectorMap';
import { MapErrorBoundary } from './MapErrorBoundary';

const LOCATION_PRIVACY_NOTE_DURATION_MS = 6000;

export interface DirectoryMapSectionViewProps {
  initialInstitutionId?: string;
}

export const DirectoryMapSectionView = memo(function DirectoryMapSectionView({
  initialInstitutionId,
}: DirectoryMapSectionViewProps = {}) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isWideLayout = windowWidth >= 600 || windowWidth > windowHeight;

  const dir = useDirectoryMap(true);
  const [deptSheetVisible, setDeptSheetVisible] = useState(false);
  const [showPrivacyNote, setShowPrivacyNote] = useState(false);
  const [viewMode, setViewMode] = useState<'MAP' | 'LIST'>('MAP');
  const [mapFailed, setMapFailed] = useState(false);
  const [focusedControl, setFocusedControl] = useState<string | null>(null);
  const [selectedCardHeight, setSelectedCardHeight] = useState(0);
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
    if (!dir.selectedItem) {
      setSelectedCardHeight(0);
    }
  }, [dir.selectedItem]);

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
    if (!dir.userLocation) {
      setShowPrivacyNote(true);
      if (privacyTimerRef.current !== null) {
        clearTimeout(privacyTimerRef.current);
      }
      privacyTimerRef.current = setTimeout(() => {
        privacyTimerRef.current = null;
        setShowPrivacyNote(false);
      }, LOCATION_PRIVACY_NOTE_DURATION_MS);
    }
    void dir.requestNearestLocation();
  }, [dir.requestNearestLocation, dir.userLocation, triggerSelectionHaptic]);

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
  const deptChipLabel =
    dir.departmentFilter === 'ALL' ? 'Todos' : dir.departmentFilter;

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
      void dir.copyInstitutionAddress(selected.institution);
    }
  }, [dir.copyInstitutionAddress, dir.selectedItem]);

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

  const handleCardLayout = useCallback(
    (event: { nativeEvent: { layout: { height: number } } }) => {
      const nextHeight = Math.ceil(event.nativeEvent.layout.height);
      setSelectedCardHeight((prev) =>
        nextHeight > 0 && Math.abs(prev - nextHeight) > 1 ? nextHeight : prev,
      );
    },
    [],
  );

  const selectedCard = useMemo(
    () =>
      dir.selectedItem ? (
        <DirectoryInstitutionCard
          item={dir.selectedItem}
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
      ) : null,
    [
      dir.clearSelection,
      dir.copiedInstitutionId,
      dir.openInstitutionChannel,
      dir.selectedItem,
      handleCallPhone,
      handleCopyAddress,
      handleOpenMaps,
    ],
  );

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
        bottomControlsOffset={
          dir.selectedItem && !isWideLayout
            ? selectedCardHeight + SPACING.sm
            : 0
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

  const listHeader = dir.selectedItem ? (
    <View style={styles.listHeaderContent}>
      {selectedCard}
      <View style={styles.listHeader}>
        <Text
          accessibilityLiveRegion="polite"
          style={[
            styles.listTitle,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
            },
          ]}
        >
          {`Directorio (${dir.items.length})`}
        </Text>
      </View>
    </View>
  ) : null;

  return (
    <View style={styles.container}>
      <View style={styles.searchRow}>
        <View style={styles.searchFlex}>
          <SearchBar
            value={dir.searchQuery}
            onChangeText={dir.setSearchQuery}
            placeholder="Buscar nombre o municipio..."
          />
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerca de mí"
          accessibilityHint="Usa tu ubicación temporal para ordenar las instituciones por cercanía"
          accessibilityState={{ busy: dir.locationLoading, disabled: dir.locationLoading }}
          disabled={dir.locationLoading}
          onFocus={() => setFocusedControl('nearby')}
          onBlur={() => setFocusedControl(null)}
          onPress={handleNearbyPress}
          style={({ pressed }) => [
            styles.nearbyBtn,
            {
              backgroundColor: colors.primarySoft,
              borderColor: colors.primary,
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
          ) : (
            <NavigationArrow size={18} color={colors.primary} weight="bold" />
          )}
        </Pressable>
      </View>

      {dir.userLocation ? (
        <View style={styles.locationActiveRow}>
          <View style={styles.locationActiveTextCol}>
            <MapPin size={16} color={colors.success} weight="fill" />
            <Text
              style={[
                styles.locationActiveText,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              Ubicación temporal activa
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quitar ubicación"
            onFocus={() => setFocusedControl('clear-location')}
            onBlur={() => setFocusedControl(null)}
            onPress={() => {
              triggerSelectionHaptic();
              setShowPrivacyNote(false);
              dir.clearUserLocation();
            }}
            style={({ pressed }) => [
              styles.clearLocationBtn,
              {
                backgroundColor: colors.chipNeutral,
                borderColor:
                  focusedControl === 'clear-location'
                    ? colors.primary
                    : colors.border,
                borderWidth:
                  focusedControl === 'clear-location'
                    ? Math.max(borderWidth, 2)
                    : borderWidth,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.clearLocationText,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              Quitar
            </Text>
          </Pressable>
        </View>
      ) : null}

      {showPrivacyNote ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[
            styles.privacyNote,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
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

      <View style={styles.filtersRow}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.typeScroll}
          contentContainerStyle={styles.chipsScroll}
        >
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
                    backgroundColor: selected
                      ? colors.primary
                      : colors.chipNeutral,
                    borderColor: focused
                      ? colors.primary
                      : selected
                        ? colors.primary
                        : colors.border,
                    borderWidth: focused
                      ? Math.max(borderWidth, 2)
                      : borderWidth,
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
      </View>

      {dir.departmentOptions.length > 1 ||
      (!isWideLayout && dir.items.length > 0) ? (
        <View style={styles.viewControlsRow}>
          {dir.departmentOptions.length > 1 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Filtrar por departamento: ${selectedDeptLabel}`}
              accessibilityState={{ expanded: deptSheetVisible }}
              onFocus={() => setFocusedControl('department')}
              onBlur={() => setFocusedControl(null)}
              onPress={handleOpenDepartment}
              style={({ pressed }) => [
                styles.deptChip,
                {
                  backgroundColor: colors.surface,
                  borderColor:
                    focusedControl === 'department' ||
                    dir.departmentFilter !== 'ALL'
                      ? colors.secondary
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
                  styles.deptChipText,
                  {
                    color:
                      dir.departmentFilter === 'ALL'
                        ? colors.textSecondary
                        : colors.secondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                  },
                ]}
              >
                {deptChipLabel}
              </Text>
              <ChevronDown
                size={15}
                color={
                  dir.departmentFilter === 'ALL'
                    ? colors.textSecondary
                    : colors.secondary
                }
                weight="bold"
              />
            </Pressable>
          ) : (
            <View style={styles.viewControlsSpacer} />
          )}

          {!isWideLayout && dir.items.length > 0 ? (
            <View
              accessibilityRole="tablist"
              style={[
                styles.viewToggle,
                {
                  backgroundColor: colors.chipNeutral,
                  borderColor: colors.border,
                  borderWidth,
                },
              ]}
            >
              {(
                [
                  { value: 'MAP', label: 'Mapa' },
                  { value: 'LIST', label: 'Lista' },
                ] as const
              ).map((option) => {
                const selected = viewMode === option.value;
                const focused = focusedControl === `view-${option.value}`;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="tab"
                    accessibilityLabel={
                      option.value === 'MAP' ? 'Ver mapa' : 'Ver lista'
                    }
                    accessibilityState={{ selected }}
                    onFocus={() => setFocusedControl(`view-${option.value}`)}
                    onBlur={() => setFocusedControl(null)}
                    onPress={() => {
                      triggerSelectionHaptic();
                      if (option.value === 'MAP' && mapFailed) {
                        setMapFailed(false);
                      }
                      setViewMode(option.value);
                    }}
                    style={({ pressed }) => [
                      styles.viewToggleBtn,
                      {
                        backgroundColor: selected
                          ? colors.surface
                          : 'transparent',
                        borderColor:
                          focused || selected ? colors.primary : 'transparent',
                        borderWidth:
                          focused || selected
                            ? Math.max(borderWidth, 1.5)
                            : borderWidth,
                        opacity: pressed ? 0.82 : 1,
                      },
                    ]}
                  >
                    {option.value === 'MAP' ? (
                      <MapTrifold
                        size={15}
                        color={
                          selected
                            ? colors.textPrimary
                            : colors.textSecondary
                        }
                        weight="duotone"
                      />
                    ) : (
                      <ListIcon
                        size={15}
                        color={
                          selected
                            ? colors.textPrimary
                            : colors.textSecondary
                        }
                        weight="bold"
                      />
                    )}
                    <Text
                      style={[
                        styles.viewToggleText,
                        {
                          color: selected
                            ? colors.textPrimary
                            : colors.textSecondary,
                          fontSize: scaleFont(
                            BASE_FONT_SIZES.label,
                            'label',
                          ),
                        },
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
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
        <View style={styles.wideSplit}>
          <View style={styles.wideLeftCol}>{mapElement}</View>
          <View style={styles.wideRightCol}>
            {selectedCard}
            <View style={styles.listHeader}>
              <Text
                accessibilityLiveRegion="polite"
                style={[
                  styles.listTitle,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                  },
                ]}
              >
                {`Directorio (${dir.items.length})`}
              </Text>
            </View>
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
              contentContainerStyle={styles.listContent}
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
          ListHeaderComponent={listHeader ?? undefined}
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
        />
      ) : (
        <View style={styles.mapStage}>
          {mapElement}
          {selectedCard ? (
            <View
              pointerEvents="box-none"
              onLayout={handleCardLayout}
              style={styles.mapCardOverlay}
            >
              {selectedCard}
            </View>
          ) : null}
        </View>
      )}


      <DirectoryDepartmentSheet
        visible={deptSheetVisible}
        departmentOptions={dir.departmentOptions}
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
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  searchFlex: {
    flex: 1,
    minWidth: 0,
  },
  nearbyBtn: {
    width: 44,
    height: 44,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  locationActiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  locationActiveTextCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    flexShrink: 1,
  },
  locationActiveText: {
    fontFamily: FONT_FAMILY.medium,
    flexShrink: 1,
  },
  clearLocationBtn: {
    minHeight: TOUCH_TARGET.segmentedHeight,
    paddingHorizontal: SPACING.sm + 2,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearLocationText: {
    fontFamily: FONT_FAMILY.medium,
  },
  privacyNote: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  noticeWrap: {
    gap: SPACING.sm,
  },
  filtersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  viewControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    width: '100%',
  },
  viewControlsSpacer: {
    flex: 1,
  },
  typeScroll: {
    flex: 1,
    minWidth: 0,
  },
  chipsScroll: {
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
    flexShrink: 0,
  },
  filterChipText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  deptChip: {
    minHeight: TOUCH_TARGET.minSize,
    maxWidth: 126,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    flexShrink: 0,
  },
  deptChipText: {
    fontFamily: FONT_FAMILY.semiBold,
    flexShrink: 1,
  },
  viewToggle: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    padding: 2,
    gap: 2,
    minHeight: TOUCH_TARGET.minSize,
  },
  viewToggleBtn: {
    minHeight: TOUCH_TARGET.segmentedHeight,
    borderRadius: 10,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  viewToggleText: {
    fontFamily: FONT_FAMILY.semiBold,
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
    minHeight: 280,
    position: 'relative',
  },
  mapCardOverlay: {
    position: 'absolute',
    left: SPACING.sm,
    right: SPACING.sm,
    bottom: SPACING.lg + SPACING.sm,
  },
  listFlex: {
    flex: 1,
    minHeight: 0,
  },
  listContent: {
    paddingBottom: SPACING.xxl,
  },
  listHeaderContent: {
    gap: SPACING.md,
  },
  listHeader: {
    paddingTop: SPACING.xs,
  },
  listTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  mapFallback: {
    flex: 1,
    minHeight: 240,
    marginBottom: SPACING.lg,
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
    lineHeight: LINE_HEIGHTS.body,
  },
  emptyText: {
    textAlign: 'center',
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
});

