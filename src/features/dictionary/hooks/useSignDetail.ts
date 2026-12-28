import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isCameraEnabledCategoryName } from '@/ai/contract';
import {
  VIDEO_PLAYBACK_SPEEDS,
  type VideoPlaybackSpeed,
} from '@/core/constants';
import { dictionaryRepository } from '@/data/repositories/dictionaryRepository';
import type { Sena } from '@/data/supabase/types';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import {
  filterSigns,
  isValidDictionaryGroup,
  type DictionaryFilterGroup,
} from '@/utils/dictionary';
import {
  buildSignMediaTabs,
  buildStokoeParameters,
  resolveSignPositionLabel,
  resolveSignSiblings,
  type SignMediaTab,
  type SignSiblingsInfo,
} from '../utils/signDetailMedia';

export type MediaResolutionStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'wifi_blocked'
  | 'error'
  | 'fallback';

export interface SignDetailContext {
  group?: string | null;
  query?: string | null;
  categoryId?: string | null;
}

export function useSignDetail(signId: string, context?: SignDetailContext) {
  const categorias = useDictionaryStore((s) => s.categorias);
  const senas = useDictionaryStore((s) => s.senas);
  const multimedia = useDictionaryStore((s) => s.multimedia);
  const favorites = useDictionaryStore((s) => s.favorites);
  const hydrated = useDictionaryStore((s) => s.hydrated);
  const hydrateCatalog = useDictionaryStore((s) => s.hydrateCatalog);
  const toggleFavoriteInStore = useDictionaryStore((s) => s.toggleFavorite);
  const session = useSessionStore((s) => s.session);
  const isOnline = useSyncStore((s) => s.isOnline);
  const wifiOnly = usePreferencesStore(
    (s) => s.preferences.wifi_only_downloads ?? true,
  );
  const { reducedMotion } = useAppTheme();

  useEffect(() => {
    if (!hydrated) {
      void hydrateCatalog().catch(() => {});
    }
  }, [hydrateCatalog, hydrated]);

  const sena = useMemo(
    () => senas.find((item) => item.id === signId && item.activo) ?? null,
    [senas, signId],
  );

  const category = useMemo(
    () =>
      sena
        ? categorias.find((cat) => cat.id === sena.categoria_id && cat.activo) ?? null
        : null,
    [categorias, sena],
  );

  // Mostrar de inmediato las pestañas reales declaradas para la seña (sin esperar descargas)
  const mediaTabs = useMemo<SignMediaTab[]>(
    () => (sena ? buildSignMediaTabs(sena.id, multimedia) : []),
    [multimedia, sena],
  );

  const [selectedTabId, setSelectedTabId] = useState<string>(
    () => mediaTabs[0]?.id ?? '',
  );
  const [resolvedUris, setResolvedUris] = useState<Record<string, string>>({});
  const [posterUri, setPosterUri] = useState<string | null>(null);
  const [mediaStatus, setMediaStatus] = useState<MediaResolutionStatus>('idle');
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [cellularOverrideTabIds, setCellularOverrideTabIds] = useState<string[]>([]);
  const [retryTick, setRetryTick] = useState(0);

  const [playbackSpeed, setPlaybackSpeed] = useState<VideoPlaybackSpeed>(
    VIDEO_PLAYBACK_SPEEDS.normal,
  );
  const [isPlaying, setIsPlaying] = useState(!reducedMotion);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setIsPlaying(!reducedMotion);
  }, [reducedMotion]);

  // Al cambiar de seña: limpiar URIs resueltas para no acumular entradas
  // antiguas en memoria durante la navegación con Anterior/Siguiente.
  useEffect(() => {
    setResolvedUris((prev) => (Object.keys(prev).length === 0 ? prev : {}));
    setMediaError(null);
    setPosterUri(null);
    setCellularOverrideTabIds([]);
    setRetryTick(0);
    setIsFullscreen(false);
  }, [signId]);

  useEffect(() => {
    if (mediaTabs.length > 0) {
      const stillValid = mediaTabs.some((tab) => tab.id === selectedTabId);
      if (!stillValid) {
        setSelectedTabId(mediaTabs[0].id);
      }
    } else if (selectedTabId !== '') {
      setSelectedTabId('');
    }
  }, [mediaTabs, selectedTabId]);

  const activeTab = useMemo(
    () => mediaTabs.find((tab) => tab.id === selectedTabId) ?? mediaTabs[0] ?? null,
    [mediaTabs, selectedTabId],
  );

  const allowCellularForActive = activeTab
    ? cellularOverrideTabIds.includes(activeTab.id)
    : false;

  // Resolver vista previa ligera (poster o imagen ya guardada) sin descargar videos completos
  useEffect(() => {
    let cancelled = false;
    if (!sena) {
      setPosterUri(null);
      return () => {
        cancelled = true;
      };
    }

    void dictionaryRepository
      .resolvePosterUri(sena.id, multimedia, activeTab?.media ?? null)
      .then((uri) => {
        if (!cancelled) {
          setPosterUri(uri);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPosterUri(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeTab?.media, multimedia, sena]);

  // Resolver únicamente la pestaña activa bajo demanda, con cancelación al cambiar o salir
  useEffect(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;

    if (!activeTab) {
      setMediaStatus('fallback');
      setMediaError(null);
      return;
    }

    const existingUri = resolvedUris[activeTab.id];
    if (existingUri && retryTick === 0) {
      setMediaStatus('ready');
      setMediaError(null);
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setMediaStatus('loading');
    setMediaError(null);

    void dictionaryRepository
      .resolveMediaResource(activeTab.media, {
        allowNetwork: isOnline,
        wifiOnly,
        allowCellularOverride: allowCellularForActive,
        signal: controller.signal,
      })
      .then((result) => {
        if (controller.signal.aborted) return;

        if (result.status === 'ready' && result.uri) {
          setResolvedUris((prev) => ({ ...prev, [activeTab.id]: result.uri! }));
          setMediaStatus('ready');
          setMediaError(null);
        } else if (result.status === 'wifi_blocked') {
          setMediaStatus('wifi_blocked');
          setMediaError(
            result.error ??
              'Solo con Wi-Fi está activo. Puedes usar datos móviles si lo deseas.',
          );
        } else if (result.status === 'offline') {
          setMediaStatus('fallback');
          setMediaError(null);
        } else {
          setMediaStatus('error');
          setMediaError(
            result.error ?? 'No se pudo cargar esta demostración en este momento.',
          );
        }
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setMediaStatus('error');
        setMediaError('No se pudo cargar esta demostración en este momento.');
      });

    return () => {
      controller.abort();
    };
    // resolvedUris se consulta al iniciar la resolución para evitar bucles de re-descarga
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab?.id, activeTab?.media, allowCellularForActive, isOnline, retryTick, wifiOnly]);

  const resolvedUri = activeTab ? (resolvedUris[activeTab.id] ?? null) : null;

  const isFavorite = useMemo(
    () => (sena ? favorites.includes(sena.id) : false),
    [favorites, sena],
  );

  const contextGroup = useMemo<DictionaryFilterGroup | null>(() => {
    const raw = typeof context?.group === 'string' ? context.group.trim() : '';
    return raw && isValidDictionaryGroup(raw) ? raw : null;
  }, [context?.group]);
  const contextQuery =
    typeof context?.query === 'string' ? context.query.trim() : '';
  const contextCategoryId =
    typeof context?.categoryId === 'string' ? context.categoryId.trim() : '';
  const hasVisibleListContext =
    contextQuery.length > 0 ||
    contextCategoryId.length > 0 ||
    (contextGroup !== null && contextGroup !== 'TODAS');

  const visiblePool = useMemo<readonly Sena[] | undefined>(() => {
    if (!sena || !hasVisibleListContext) return undefined;
    const pool = filterSigns({
      senas,
      categorias,
      favorites,
      categoryId: contextCategoryId || undefined,
      group: contextCategoryId ? 'TODAS' : (contextGroup ?? 'TODAS'),
      query: contextQuery,
      isCameraCategory: isCameraEnabledCategoryName,
    });
    return pool.some((item) => item.id === sena.id) ? pool : undefined;
  }, [
    categorias,
    contextCategoryId,
    contextGroup,
    contextQuery,
    favorites,
    hasVisibleListContext,
    sena,
    senas,
  ]);

  const siblings = useMemo<SignSiblingsInfo>(
    () =>
      sena
        ? resolveSignSiblings(sena, senas, visiblePool)
        : { prevSignId: null, nextSignId: null, currentIndex: 0, totalCount: 0 },
    [sena, senas, visiblePool],
  );

  const positionLabel = useMemo(
    () =>
      sena
        ? resolveSignPositionLabel(sena, senas, category, visiblePool)
        : 'Diccionario LSN',
    [category, sena, senas, visiblePool],
  );

  const stokoeParameters = useMemo(
    () => (sena ? buildStokoeParameters(sena) : []),
    [sena],
  );

  const toggleFavorite = useCallback(async () => {
    if (!sena) return;
    const isAuth = session?.mode === 'auth' && !session.needsReauth;
    await toggleFavoriteInStore(sena.id, session?.userId ?? null, isAuth);
  }, [sena, session?.mode, session?.needsReauth, session?.userId, toggleFavoriteInStore]);

  const selectMediaTab = useCallback(
    (tabId: string) => {
      setSelectedTabId(tabId);
      setRetryTick(0);
      setIsPlaying(!reducedMotion);
    },
    [reducedMotion],
  );

  const retryMedia = useCallback(() => {
    if (activeTab) {
      setResolvedUris((prev) => {
        if (!(activeTab.id in prev)) return prev;
        const next = { ...prev };
        delete next[activeTab.id];
        return next;
      });
    }
    setRetryTick((prev) => prev + 1);
  }, [activeTab]);

  const allowCellularDownload = useCallback(() => {
    if (!activeTab) return;
    setCellularOverrideTabIds((prev) =>
      prev.includes(activeTab.id) ? prev : [...prev, activeTab.id],
    );
    setRetryTick((prev) => prev + 1);
  }, [activeTab]);

  const togglePlayPause = useCallback(() => {
    setIsPlaying((prev) => !prev);
  }, []);

  const openFullscreen = useCallback(() => {
    setIsFullscreen(true);
  }, []);

  const closeFullscreen = useCallback(() => {
    setIsFullscreen(false);
  }, []);

  return {
    hydrated,
    sena,
    category,
    positionLabel,
    siblings,
    isFavorite,
    toggleFavorite,
    mediaTabs,
    activeTab,
    selectMediaTab,
    resolvedUri,
    posterUri,
    mediaStatus,
    mediaError,
    retryMedia,
    allowCellularDownload,
    playbackSpeed,
    setPlaybackSpeed,
    isPlaying,
    togglePlayPause,
    isFullscreen,
    openFullscreen,
    closeFullscreen,
    stokoeParameters,
  };
}
