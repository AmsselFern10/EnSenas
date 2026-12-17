import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  VIDEO_PLAYBACK_SPEEDS,
  type VideoPlaybackSpeed,
} from '@/core/constants';
import { dictionaryRepository } from '@/data/repositories/dictionaryRepository';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';
import {
  buildSignMediaTabs,
  buildStokoeParameters,
  resolveSignPositionLabel,
  resolveSignSiblings,
  type SignMediaTab,
  type SignSiblingsInfo,
} from '../utils/signDetailMedia';

export type MediaResolutionStatus = 'idle' | 'loading' | 'ready' | 'fallback';

export function useSignDetail(signId: string) {
  const categorias = useDictionaryStore((s) => s.categorias);
  const senas = useDictionaryStore((s) => s.senas);
  const multimedia = useDictionaryStore((s) => s.multimedia);
  const favorites = useDictionaryStore((s) => s.favorites);
  const hydrated = useDictionaryStore((s) => s.hydrated);
  const hydrateCatalog = useDictionaryStore((s) => s.hydrateCatalog);
  const toggleFavoriteInStore = useDictionaryStore((s) => s.toggleFavorite);
  const session = useSessionStore((s) => s.session);
  const isOnline = useSyncStore((s) => s.isOnline);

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

  const candidateTabs = useMemo<SignMediaTab[]>(
    () => (sena ? buildSignMediaTabs(sena.id, multimedia) : []),
    [multimedia, sena],
  );

  const [mediaTabs, setMediaTabs] = useState<SignMediaTab[]>([]);
  const [resolvedUris, setResolvedUris] = useState<Record<string, string>>({});
  const [selectedTabId, setSelectedTabId] = useState<string>('');
  const [mediaStatus, setMediaStatus] = useState<MediaResolutionStatus>('idle');

  const [playbackSpeed, setPlaybackSpeed] = useState<VideoPlaybackSpeed>(
    VIDEO_PLAYBACK_SPEEDS.normal,
  );
  const [isPlaying, setIsPlaying] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    setIsPlaying(true);
    setIsFullscreen(false);
    setSelectedTabId('');
  }, [signId]);

  useEffect(() => {
    let cancelled = false;

    if (candidateTabs.length === 0) {
      setMediaTabs([]);
      setResolvedUris({});
      setMediaStatus('fallback');
      return () => {
        cancelled = true;
      };
    }

    setMediaStatus('loading');
    void Promise.all(
      candidateTabs.map(async (tab) => {
        try {
          const uri = await dictionaryRepository.resolveMediaUri(tab.media, {
            allowNetwork: isOnline,
          });
          return { tab, uri };
        } catch {
          return { tab, uri: null };
        }
      }),
    ).then((results) => {
      if (cancelled) return;

      const available: SignMediaTab[] = [];
      const uriMap: Record<string, string> = {};

      for (const entry of results) {
        if (entry.uri) {
          available.push(entry.tab);
          uriMap[entry.tab.id] = entry.uri;
        }
      }

      setMediaTabs(available);
      setResolvedUris(uriMap);
      setMediaStatus(available.length > 0 ? 'ready' : 'fallback');
    });

    return () => {
      cancelled = true;
    };
  }, [candidateTabs, isOnline]);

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

  const resolvedUri = activeTab ? (resolvedUris[activeTab.id] ?? null) : null;

  const isFavorite = useMemo(
    () => (sena ? favorites.includes(sena.id) : false),
    [favorites, sena],
  );

  const siblings = useMemo<SignSiblingsInfo>(
    () =>
      sena
        ? resolveSignSiblings(sena, senas)
        : { prevSignId: null, nextSignId: null, currentIndex: 0, totalCount: 0 },
    [sena, senas],
  );

  const positionLabel = useMemo(
    () => (sena ? resolveSignPositionLabel(sena, senas, category) : 'Diccionario LSN'),
    [category, sena, senas],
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

  const selectMediaTab = useCallback((tabId: string) => {
    setSelectedTabId(tabId);
    setIsPlaying(true);
  }, []);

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
    mediaStatus,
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
