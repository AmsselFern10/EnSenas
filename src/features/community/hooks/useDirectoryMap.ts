import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { communityRepository } from '@/data/repositories/communityRepository';
import { CATALOG_SYNC_TTL_MS, useSyncStore } from '@/store/useSyncStore';
import {
  copyTextToClipboard,
  type DeviceCoordinates,
  getCurrentLocationPermissionState,
  type LocationLookupResult,
  type LocationPermissionResolution,
  openDeviceSettingsSafe,
  openSafeExternalUrl,
  openSafeTelUrl,
  requestCurrentLocationOnce,
} from '../adapters/deviceAdapters';
import { DIRECTORY_SOCIAL_ENRICHMENT } from '../constants/directoryChannels';
import {
  buildGoogleMapsDirectionsUrl,
  type DirectoryInstitutionExtended,
  type DirectoryInstitutionWithDistance,
  type DirectorySocialChannel,
  type DirectoryTypeFilter,
  filterAndSortDirectoryEntries,
  formatDirectoryLocation,
  getDepartmentCounts,
  getDynamicDepartmentOptions,
  sanitizeDirectoryEntries,
} from '../utils/directoryMap';

export interface DirectoryNotice {
  tone: 'info' | 'success' | 'warning' | 'error';
  message: string;
  showRetryLocation?: boolean;
  showOpenSettings?: boolean;
}

export const DIRECTORY_SEARCH_DEBOUNCE_MS = 180;

export interface UseDirectoryMapController {
  items: DirectoryInstitutionWithDistance[];
  hasAnyEntries: boolean;
  selectedItem: DirectoryInstitutionWithDistance | null;
  selectedId: string | null;
  departmentOptions: string[];
  departmentCounts: Readonly<Record<string, number>>;
  typeFilter: DirectoryTypeFilter;
  departmentFilter: string;
  searchQuery: string;
  debouncedSearchQuery: string;
  userLocation: DeviceCoordinates | null;
  locationLoading: boolean;
  locationPermissionState: LocationPermissionResolution['state'] | null;
  loading: boolean;
  copiedInstitutionId: string | null;
  notice: DirectoryNotice | null;
  nearestInstitutionId: string | null;
  setTypeFilter: (filter: DirectoryTypeFilter) => void;
  setDepartmentFilter: (department: string) => void;
  setSearchQuery: (query: string) => void;
  clearFilters: () => void;
  selectInstitution: (id: string) => void;
  clearSelection: () => void;
  requestNearestLocation: () => Promise<void>;
  clearUserLocation: () => void;
  openInstitutionMaps: (institution: DirectoryInstitutionExtended) => Promise<void>;
  openInstitutionPhone: (institution: DirectoryInstitutionExtended) => Promise<void>;
  openInstitutionChannel: (channel: DirectorySocialChannel) => Promise<void>;
  copyInstitutionAddress: (institution: DirectoryInstitutionExtended) => Promise<void>;
  openSystemSettings: () => Promise<void>;
  dismissNotice: () => void;
}

export function useDirectoryMap(enabled: boolean = true): UseDirectoryMapController {
  const isOnline = useSyncStore((s) => s.isOnline);
  const lastCatalogSyncAt = useSyncStore((s) => s.lastCatalogSyncAt);

  const [entries, setEntries] = useState<DirectoryInstitutionExtended[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [typeFilter, setTypeFilter] = useState<DirectoryTypeFilter>('ALL');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQueryInput] = useState<string>('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<DeviceCoordinates | null>(null);
  const [locationLoading, setLocationLoading] = useState<boolean>(false);
  const [locationPermissionState, setLocationPermissionState] = useState<
    LocationPermissionResolution['state'] | null
  >(null);
  const [copiedInstitutionId, setCopiedInstitutionId] = useState<string | null>(null);
  const [notice, setNotice] = useState<DirectoryNotice | null>(null);

  const mountedRef = useRef(true);
  const locationCancelledRef = useRef(false);
  const locationLockRef = useRef(false);
  const actionLockRef = useRef(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPermissionStateRef = useRef<LocationPermissionResolution['state'] | null>(
    null,
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      locationCancelledRef.current = true;
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (searchTimerRef.current !== null) {
        clearTimeout(searchTimerRef.current);
        searchTimerRef.current = null;
      }
    };
  }, []);

  const updatePermissionState = useCallback(
    (state: LocationPermissionResolution['state'] | null) => {
      lastPermissionStateRef.current = state;
      setLocationPermissionState(state);
    },
    [],
  );

  const setSearchQuery = useCallback((query: string) => {
    setSearchQueryInput(query);
    if (searchTimerRef.current !== null) {
      clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    searchTimerRef.current = setTimeout(() => {
      searchTimerRef.current = null;
      if (mountedRef.current) {
        setDebouncedSearchQuery(query);
      }
    }, DIRECTORY_SEARCH_DEBOUNCE_MS);
  }, []);

  useEffect(() => {
    if (!enabled) {
      locationCancelledRef.current = true;
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void getCurrentLocationPermissionState().then((permission) => {
      if (!active || !mountedRef.current) return;
      updatePermissionState(permission.state);
    });
    return () => {
      active = false;
    };
  }, [enabled, updatePermissionState]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        locationCancelledRef.current = true;
        if (mountedRef.current) {
          setLocationLoading(false);
        }
        locationLockRef.current = false;
        return;
      }
      void (async () => {
        const permission = await getCurrentLocationPermissionState();
        if (!mountedRef.current) return;
        const previous = lastPermissionStateRef.current;
        updatePermissionState(permission.state);
        if (
          permission.state === 'granted' &&
          (previous === 'denied_permanent' ||
            previous === 'denied_temp' ||
            previous === 'services_disabled' ||
            previous === 'undetermined')
        ) {
          setNotice({
            tone: 'info',
            message:
              'El permiso de ubicación ya está activo. Toca «Cerca de mí» para ordenar por cercanía.',
          });
        }
      })();
    });
    return () => subscription.remove();
  }, [updatePermissionState]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;

    const loadDirectory = async () => {
      try {
        const cachedRaw = await communityRepository.loadCachedDirectoryEntries();
        if (!active || !mountedRef.current) return;
        const sanitizedCached = sanitizeDirectoryEntries(
          cachedRaw,
          DIRECTORY_SOCIAL_ENRICHMENT,
        );
        setEntries(sanitizedCached);
        setLoading(false);

        const catalogRecentlySynced =
          lastCatalogSyncAt !== null &&
          Date.now() - lastCatalogSyncAt < CATALOG_SYNC_TTL_MS;

        if (isOnline && (!catalogRecentlySynced || sanitizedCached.length === 0)) {
          const remote = await communityRepository.refreshDirectoryEntries();
          if (!active || !mountedRef.current) return;
          if (!remote.fromCache) {
            setEntries(
              sanitizeDirectoryEntries(remote.entries, DIRECTORY_SOCIAL_ENRICHMENT),
            );
          }
        }
      } catch {
        if (active && mountedRef.current) {
          setLoading(false);
        }
      }
    };

    void loadDirectory();
    return () => {
      active = false;
    };
  }, [enabled, isOnline, lastCatalogSyncAt]);

  const departmentOptions = useMemo(
    () => getDynamicDepartmentOptions(entries),
    [entries],
  );

  const departmentCounts = useMemo(
    () => getDepartmentCounts(entries),
    [entries],
  );

  useEffect(() => {
    if (
      departmentFilter !== 'ALL' &&
      !departmentOptions.includes(departmentFilter)
    ) {
      setDepartmentFilter('ALL');
    }
  }, [departmentFilter, departmentOptions]);

  const filteredResult = useMemo(
    () =>
      filterAndSortDirectoryEntries({
        entries,
        typeFilter,
        departmentFilter,
        query: debouncedSearchQuery,
        userLocation,
      }),
    [
      debouncedSearchQuery,
      departmentFilter,
      entries,
      typeFilter,
      userLocation,
    ],
  );

  useEffect(() => {
    const list = filteredResult.items;
    if (list.length === 0) {
      if (selectedId !== null) setSelectedId(null);
      return;
    }
    if (selectedId && !list.some((item) => item.institution.id === selectedId)) {
      setSelectedId(null);
    }
  }, [filteredResult.items, selectedId]);

  const selectedItem = useMemo(() => {
    if (!selectedId) return null;
    return (
      filteredResult.items.find(
        (item) => item.institution.id === selectedId,
      ) ?? null
    );
  }, [filteredResult.items, selectedId]);

  const selectInstitution = useCallback((id: string) => {
    setSelectedId(id);
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedId(null);
  }, []);

  const clearFilters = useCallback(() => {
    if (searchTimerRef.current !== null) {
      clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    setTypeFilter('ALL');
    setDepartmentFilter('ALL');
    setSearchQueryInput('');
    setDebouncedSearchQuery('');
  }, []);

  const dismissNotice = useCallback(() => {
    setNotice(null);
  }, []);

  const clearUserLocation = useCallback(() => {
    locationCancelledRef.current = true;
    locationLockRef.current = false;
    setLocationLoading(false);
    setUserLocation(null);
    setNotice({
      tone: 'info',
      message: 'Se quitó la ubicación temporal. Mostrando el orden habitual.',
    });
  }, []);

  const requestNearestLocation = useCallback(async () => {
    if (locationLockRef.current) return;
    locationLockRef.current = true;
    locationCancelledRef.current = false;
    setLocationLoading(true);
    setNotice(null);

    try {
      const result: LocationLookupResult = await requestCurrentLocationOnce(
        undefined,
        {
          isCancelled: () => locationCancelledRef.current || !mountedRef.current,
        },
      );

      if (!mountedRef.current || locationCancelledRef.current) {
        return;
      }

      if (result.status === 'granted') {
        updatePermissionState('granted');
        setUserLocation(result.coords);
        const sortedWithNewCoords = filterAndSortDirectoryEntries({
          entries,
          typeFilter,
          departmentFilter,
          query: debouncedSearchQuery,
          userLocation: result.coords,
        });
        if (sortedWithNewCoords.nearestInstitutionId) {
          setSelectedId(sortedWithNewCoords.nearestInstitutionId);
          const nearest = sortedWithNewCoords.items.find(
            (i) => i.institution.id === sortedWithNewCoords.nearestInstitutionId,
          );
          setNotice({
            tone: 'success',
            message: nearest?.distanceLabel
              ? `Institución más cercana: ${nearest.institution.nombre} (${nearest.distanceLabel}).`
              : 'Ubicación aplicada para ordenar por cercanía.',
          });
        } else {
          setNotice({
            tone: 'info',
            message:
              'Calculamos tu ubicación, pero las instituciones visibles aún tienen coordenadas por confirmar.',
          });
        }
        return;
      }

      const permissionResultState: LocationPermissionResolution['state'] =
        result.status === 'denied_permanent'
          ? 'denied_permanent'
          : result.status === 'denied_temp'
            ? 'denied_temp'
            : result.status === 'services_disabled'
              ? 'services_disabled'
              : result.status === 'undetermined'
                ? 'undetermined'
                : result.status === 'unavailable'
                  ? 'unavailable'
                  : 'denied_temp';
      updatePermissionState(permissionResultState);

      setNotice({
        tone: result.status === 'unavailable' ? 'info' : 'warning',
        message: result.message,
        showRetryLocation:
          result.status === 'denied_temp' ||
          result.status === 'undetermined' ||
          result.status === 'timeout' ||
          result.status === 'error',
        showOpenSettings:
          result.status === 'denied_permanent' ||
          result.status === 'services_disabled',
      });
    } finally {
      locationLockRef.current = false;
      if (mountedRef.current) {
        setLocationLoading(false);
      }
    }
  }, [
    debouncedSearchQuery,
    departmentFilter,
    entries,
    typeFilter,
    updatePermissionState,
  ]);

  const openInstitutionMaps = useCallback(
    async (institution: DirectoryInstitutionExtended) => {
      if (actionLockRef.current) return;
      actionLockRef.current = true;
      try {
        const mapsUrl = buildGoogleMapsDirectionsUrl(institution);
        if (!mapsUrl) {
          setNotice({
            tone: 'warning',
            message: 'Esta institución aún no tiene una ubicación disponible para mapas.',
          });
          return;
        }
        const res = await openSafeExternalUrl(mapsUrl);
        if (!res.ok && mountedRef.current) {
          setNotice({
            tone: 'warning',
            message:
              res.errorMessage ??
              'No encontramos una aplicación de mapas en tu teléfono.',
          });
        }
      } finally {
        actionLockRef.current = false;
      }
    },
    [],
  );

  const openInstitutionPhone = useCallback(
    async (institution: DirectoryInstitutionExtended) => {
      if (actionLockRef.current) return;
      actionLockRef.current = true;
      try {
        if (!institution.telefono) {
          setNotice({
            tone: 'warning',
            message: 'Esta institución aún no tiene un teléfono disponible.',
          });
          return;
        }
        const res = await openSafeTelUrl(institution.telefono);
        if (!res.ok && mountedRef.current) {
          setNotice({
            tone: 'warning',
            message:
              res.errorMessage ??
              'No pudimos iniciar la llamada en este momento.',
          });
        }
      } finally {
        actionLockRef.current = false;
      }
    },
    [],
  );

  const openInstitutionChannel = useCallback(
    async (channel: DirectorySocialChannel) => {
      if (actionLockRef.current) return;
      actionLockRef.current = true;
      try {
        const res = await openSafeExternalUrl(channel.url);
        if (!res.ok && mountedRef.current) {
          setNotice({
            tone: 'warning',
            message:
              res.errorMessage ??
              `No pudimos abrir ${channel.label} en este momento.`,
          });
        }
      } finally {
        actionLockRef.current = false;
      }
    },
    [],
  );

  const copyInstitutionAddress = useCallback(
    async (institution: DirectoryInstitutionExtended) => {
      if (actionLockRef.current) return;
      actionLockRef.current = true;
      try {
        const locationLabel = formatDirectoryLocation(
          institution.municipio,
          institution.departamento,
        );
        const fullAddress = locationLabel
          ? `${institution.direccion}, ${locationLabel}`
          : institution.direccion;
        const copied = await copyTextToClipboard(fullAddress);
        if (!mountedRef.current) return;

        if (!copied) {
          setNotice({
            tone: 'warning',
            message: 'No pudimos copiar la dirección en este momento.',
          });
          return;
        }

        setCopiedInstitutionId(institution.id);
        setNotice({
          tone: 'success',
          message: 'Dirección copiada.',
        });

        if (copyTimerRef.current !== null) {
          clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = setTimeout(() => {
          if (mountedRef.current) {
            setCopiedInstitutionId(null);
          }
          copyTimerRef.current = null;
        }, 2500);
      } finally {
        actionLockRef.current = false;
      }
    },
    [],
  );

  const openSystemSettings = useCallback(async () => {
    const ok = await openDeviceSettingsSafe();
    if (!ok && mountedRef.current) {
      setNotice({
        tone: 'info',
        message: 'Abre Ajustes de tu teléfono para revisar los permisos de ubicación.',
      });
    }
  }, []);

  return {
    items: filteredResult.items,
    hasAnyEntries: entries.length > 0,
    selectedItem,
    selectedId: selectedItem?.institution.id ?? null,
    departmentOptions,
    departmentCounts,
    typeFilter,
    departmentFilter,
    searchQuery,
    debouncedSearchQuery,
    userLocation,
    locationLoading,
    locationPermissionState,
    loading,
    copiedInstitutionId,
    notice,
    nearestInstitutionId: filteredResult.nearestInstitutionId,
    setTypeFilter,
    setDepartmentFilter,
    setSearchQuery,
    clearFilters,
    selectInstitution,
    clearSelection,
    requestNearestLocation,
    clearUserLocation,
    openInstitutionMaps,
    openInstitutionPhone,
    openInstitutionChannel,
    copyInstitutionAddress,
    openSystemSettings,
    dismissNotice,
  };
}
