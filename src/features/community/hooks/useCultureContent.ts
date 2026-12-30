import { useEffect, useMemo, useRef, useState } from 'react';
import { communityRepository } from '@/data/repositories/communityRepository';
import type { ArticuloCultural } from '@/data/supabase/types';
import { useSyncStore } from '@/store/useSyncStore';
import { getCultureSectionBySlug } from '../constants/cultureSections';
import {
  resolveCultureSectionContent,
  resolveDynamicCultureArticle,
  type ResolvedCultureSection,
} from '../utils/cultureContent';

export const CULTURE_ARTICLES_REFRESH_TTL_MS = 5 * 60 * 1000;

export interface CultureArticlesState {
  articles: ArticuloCultural[];
  loading: boolean;
}

/**
 * Carga los artículos culturales desde el catálogo local/empaquetado con
 * stale-while-revalidate ligero: pinta caché local y refresca al cambiar la
 * sincronización del catálogo o tras el TTL cuando hay conexión.
 */
export function useCultureArticles(): CultureArticlesState {
  const [articles, setArticles] = useState<ArticuloCultural[]>([]);
  const [loading, setLoading] = useState(true);
  const isOnline = useSyncStore((state) => state.isOnline);
  const lastCatalogSyncAt = useSyncStore((state) => state.lastCatalogSyncAt);
  const loadedRef = useRef(false);
  const lastLoadedAtRef = useRef(0);
  const syncMarkerRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const now = Date.now();
    const isFresh =
      loadedRef.current &&
      now - lastLoadedAtRef.current < CULTURE_ARTICLES_REFRESH_TTL_MS;
    const sameSyncMarker =
      lastCatalogSyncAt === syncMarkerRef.current;

    if (isFresh && (!isOnline || sameSyncMarker)) {
      return () => {
        cancelled = true;
      };
    }

    void communityRepository
      .loadOfflineCommunityContent()
      .then((content) => {
        if (cancelled) return;
        loadedRef.current = true;
        lastLoadedAtRef.current = Date.now();
        syncMarkerRef.current = lastCatalogSyncAt;
        setArticles(Array.isArray(content.articulos) ? content.articulos : []);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setArticles([]);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOnline, lastCatalogSyncAt]);

  return { articles, loading };
}

export interface CultureSectionState {
  section: ReturnType<typeof getCultureSectionBySlug>;
  resolved: ResolvedCultureSection | null;
  loading: boolean;
}

export function useResolvedCultureSection(slug: string): CultureSectionState {
  const { articles, loading } = useCultureArticles();
  const baseSection = useMemo(() => getCultureSectionBySlug(slug), [slug]);
  const resolved = useMemo(() => {
    if (baseSection) {
      return resolveCultureSectionContent(baseSection, articles);
    }
    return resolveDynamicCultureArticle(slug, articles);
  }, [articles, baseSection, slug]);
  return {
    section: resolved?.section ?? baseSection,
    resolved,
    loading,
  };
}
