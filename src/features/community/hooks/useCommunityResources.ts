import { useCallback, useEffect, useRef, useState } from 'react';
import { checkIsWifiConnection } from '@/data/local/networkAdapter';
import {
  type DownloadedResourceEntry,
  LARGE_RESOURCE_CELLULAR_WARNING_BYTES,
  resourceDownloads,
} from '@/data/local/resourceDownloads';
import { canDownloadResource } from '@/utils/resources';
import type { Recurso } from '@/data/supabase/types';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { useSyncStore } from '@/store/useSyncStore';
import {
  isTutorResourceAvailableLocally,
  TUTOR_RESOURCE_UNAVAILABLE_MESSAGE,
} from '../constants/tutorResources';

export type ResourceItemStatus = 'idle' | 'downloading' | 'downloaded' | 'error';

export interface ResourcePreviewItem {
  resource: Recurso;
  localUri: string;
  mimeType: string;
}

export interface ResourceItemRuntimeState {
  status: ResourceItemStatus;
  error: string | null;
  infoMessage?: string | null;
  entry: DownloadedResourceEntry | null;
  needsCellularConfirm: boolean;
}

const EMPTY_STATE: ResourceItemRuntimeState = {
  status: 'idle',
  error: null,
  infoMessage: null,
  entry: null,
  needsCellularConfirm: false,
};

export function useCommunityResources(resources: readonly Recurso[]) {
  const isOnline = useSyncStore((s) => s.isOnline);
  const wifiOnly = usePreferencesStore(
    (s) => s.preferences.wifi_only_downloads ?? true,
  );

  const [itemStates, setItemStates] = useState<
    Record<string, ResourceItemRuntimeState>
  >({});
  const itemStatesRef = useRef<Record<string, ResourceItemRuntimeState>>({});
  itemStatesRef.current = itemStates;
  const [previewItem, setPreviewItem] = useState<ResourcePreviewItem | null>(null);
  const abortMapRef = useRef<Map<string, AbortController>>(new Map());
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      for (const controller of abortMapRef.current.values()) {
        controller.abort();
      }
      abortMapRef.current.clear();
    };
  }, []);

  const hydrateDownloaded = useCallback(async () => {
    try {
      const index = await resourceDownloads.listDownloadedResources();
      if (!mountedRef.current) return;
      setItemStates((prev) => {
        const next: Record<string, ResourceItemRuntimeState> = { ...prev };
        for (const [resourceId, entry] of Object.entries(index)) {
          if (next[resourceId]?.status === 'downloading') continue;
          next[resourceId] = {
            status: 'downloaded',
            error: null,
            entry,
            needsCellularConfirm: false,
          };
        }
        return next;
      });
    } catch {
      // Silencioso: el listado permanece utilizable
    }
  }, []);

  useEffect(() => {
    void hydrateDownloaded();
  }, [hydrateDownloaded, resources.length]);

  const getItemState = useCallback(
    (resourceId: string): ResourceItemRuntimeState =>
      itemStates[resourceId] ?? EMPTY_STATE,
    [itemStates],
  );

  const cancelDownload = useCallback((resourceId: string) => {
    const controller = abortMapRef.current.get(resourceId);
    if (controller) {
      controller.abort();
      abortMapRef.current.delete(resourceId);
    }
    setItemStates((prev) => ({
      ...prev,
      [resourceId]: {
        status: prev[resourceId]?.entry ? 'downloaded' : 'idle',
        error: null,
        entry: prev[resourceId]?.entry ?? null,
        needsCellularConfirm: false,
      },
    }));
  }, []);

  const dismissNotice = useCallback((resourceId: string) => {
    setItemStates((prev) => {
      const current = prev[resourceId];
      if (!current || current.status === 'downloading') return prev;
      return {
        ...prev,
        [resourceId]: {
          status: current.entry ? 'downloaded' : 'idle',
          error: null,
          infoMessage: null,
          entry: current.entry,
          needsCellularConfirm: false,
        },
      };
    });
  }, []);

  const downloadResource = useCallback(
    async (resource: Recurso, options?: { allowCellular?: boolean }) => {
      if (abortMapRef.current.has(resource.id)) {
        return;
      }

      if (!canDownloadResource(resource)) {
        setItemStates((prev) => ({
          ...prev,
          [resource.id]: {
            status: 'error',
            error: TUTOR_RESOURCE_UNAVAILABLE_MESSAGE,
            entry: null,
            needsCellularConfirm: false,
          },
        }));
        return;
      }

      if (!isOnline) {
        setItemStates((prev) => ({
          ...prev,
          [resource.id]: {
            status: 'error',
            error: 'Necesitas conexión a internet para descargar este recurso.',
            entry: prev[resource.id]?.entry ?? null,
            needsCellularConfirm: false,
          },
        }));
        return;
      }

      const isLargeFile =
        typeof resource.tamano_bytes === 'number' &&
        resource.tamano_bytes >= LARGE_RESOURCE_CELLULAR_WARNING_BYTES;

      if (!options?.allowCellular && (wifiOnly || isLargeFile)) {
        const isWifi = await checkIsWifiConnection();
        if (isWifi === false) {
          setItemStates((prev) => ({
            ...prev,
            [resource.id]: {
              status: 'idle',
              error:
                'Estás usando datos móviles. Confirma si deseas descargar este archivo ahora.',
              entry: prev[resource.id]?.entry ?? null,
              needsCellularConfirm: true,
            },
          }));
          return;
        }
      }

      const controller = new AbortController();
      abortMapRef.current.set(resource.id, controller);

      setItemStates((prev) => ({
        ...prev,
        [resource.id]: {
          status: 'downloading',
          error: null,
          entry: prev[resource.id]?.entry ?? null,
          needsCellularConfirm: false,
        },
      }));

      try {
        const entry = await resourceDownloads.downloadResource(resource, {
          signal: controller.signal,
        });
        if (!mountedRef.current || controller.signal.aborted) return;
        setItemStates((prev) => ({
          ...prev,
          [resource.id]: {
            status: 'downloaded',
            error: null,
            entry,
            needsCellularConfirm: false,
          },
        }));
      } catch (err) {
        if (!mountedRef.current || controller.signal.aborted) return;
        const message =
          err instanceof Error && err.message.trim().length > 0
            ? err.message
            : 'No se pudo descargar este recurso ahora.';
        setItemStates((prev) => ({
          ...prev,
          [resource.id]: {
            status: 'error',
            error: message,
            entry: prev[resource.id]?.entry ?? null,
            needsCellularConfirm: false,
          },
        }));
      } finally {
        abortMapRef.current.delete(resource.id);
      }
    },
    [isOnline, wifiOnly],
  );

  const deleteDownload = useCallback(async (resourceId: string) => {
    try {
      await resourceDownloads.deleteDownloadedResource(resourceId);
      if (!mountedRef.current) return;
      setItemStates((prev) => ({
        ...prev,
        [resourceId]: EMPTY_STATE,
      }));
    } catch {
      if (!mountedRef.current) return;
      setItemStates((prev) => ({
        ...prev,
        [resourceId]: {
          ...(prev[resourceId] ?? EMPTY_STATE),
          status: 'error',
          error: 'No se pudo eliminar la copia guardada.',
        },
      }));
    }
  }, []);

  const openResource = useCallback(
    async (resource: Recurso) => {
      const state = itemStatesRef.current[resource.id];

      if (state?.entry) {
        const isInlineMedia =
          resource.tipo_recurso === 'IMAGEN' || resource.tipo_recurso === 'VIDEO';
        if (isInlineMedia) {
          setPreviewItem({
            resource,
            localUri: state.entry.localUri,
            mimeType: state.entry.mimeType,
          });
          return;
        }
        const opened = await resourceDownloads.openDownloadedResource(
          state.entry,
          resource.titulo,
        );
        if (!opened && mountedRef.current) {
          setItemStates((prev) => ({
            ...prev,
            [resource.id]: {
              ...state,
              status: 'error',
              error: 'No hay una aplicación disponible para abrir este archivo en tu teléfono.',
            },
          }));
        }
        return;
      }

      if (resource.tipo_recurso === 'ENLACE' && resource.url_externa) {
        const opened = await resourceDownloads.openExternalResource(resource);
        if (!opened && mountedRef.current) {
          setItemStates((prev) => ({
            ...prev,
            [resource.id]: {
              status: 'error',
              error: 'No se pudo abrir este enlace de forma segura.',
              entry: null,
              needsCellularConfirm: false,
            },
          }));
        }
        return;
      }

      if (!isTutorResourceAvailableLocally(resource) && !canDownloadResource(resource)) {
        setItemStates((prev) => ({
          ...prev,
          [resource.id]: {
            status: 'idle',
            error: TUTOR_RESOURCE_UNAVAILABLE_MESSAGE,
            entry: null,
            needsCellularConfirm: false,
          },
        }));
        return;
      }

      await downloadResource(resource);
    },
    [downloadResource],
  );

  const openInApp = useCallback(
    async (resource: Recurso) => {
      const state = itemStatesRef.current[resource.id];
      if (state?.entry) {
        await openResource(resource);
        return;
      }
      if (!isOnline) {
        setItemStates((prev) => ({
          ...prev,
          [resource.id]: {
            ...(prev[resource.id] ?? EMPTY_STATE),
            status: 'error',
            error:
              'Necesitas conexión a internet para ver este recurso en línea o haberlo descargado antes.',
          },
        }));
        return;
      }
      const opened = await resourceDownloads.openResourceInApp(resource);
      if (!opened && mountedRef.current) {
        setItemStates((prev) => ({
          ...prev,
          [resource.id]: {
            ...(prev[resource.id] ?? EMPTY_STATE),
            status: 'error',
            error: 'No se pudo abrir este recurso en el visor de la app.',
          },
        }));
      }
    },
    [isOnline, openResource],
  );

  const openInBrowser = useCallback(
    async (resource: Recurso) => {
      if (!isOnline) {
        setItemStates((prev) => ({
          ...prev,
          [resource.id]: {
            ...(prev[resource.id] ?? EMPTY_STATE),
            status: 'error',
            error: 'Necesitas conexión a internet para abrir este archivo en el navegador.',
          },
        }));
        return;
      }
      const opened = await resourceDownloads.openResourceInBrowser(resource);
      if (!opened && mountedRef.current) {
        setItemStates((prev) => ({
          ...prev,
          [resource.id]: {
            ...(prev[resource.id] ?? EMPTY_STATE),
            status: 'error',
            error: 'No se pudo abrir el navegador en este dispositivo.',
          },
        }));
      }
    },
    [isOnline],
  );

  const exportDownload = useCallback(async (resource: Recurso) => {
    const state = itemStatesRef.current[resource.id];
    if (!state?.entry) return;
    try {
      const result = await resourceDownloads.exportDownloadedResource(
        resource,
        state.entry,
      );
      if (!mountedRef.current) return;
      if (result === 'saved') {
        setItemStates((prev) => ({
          ...prev,
          [resource.id]: {
            ...(prev[resource.id] ?? state),
            status: 'downloaded',
            error: null,
            infoMessage: 'Copia guardada en tu dispositivo.',
            needsCellularConfirm: false,
          },
        }));
      } else if (result === 'unsupported') {
        setItemStates((prev) => ({
          ...prev,
          [resource.id]: {
            ...(prev[resource.id] ?? state),
            status: 'error',
            error: 'No se pudo guardar una copia en tu dispositivo.',
            infoMessage: null,
          },
        }));
      }
    } catch {
      if (!mountedRef.current) return;
      setItemStates((prev) => ({
        ...prev,
        [resource.id]: {
          ...(prev[resource.id] ?? state),
          status: 'error',
          error: 'No se pudo guardar una copia en tu dispositivo.',
          infoMessage: null,
        },
      }));
    }
  }, []);

  const closePreview = useCallback(() => {
    setPreviewItem(null);
  }, []);

  return {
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
    refreshDownloads: hydrateDownloaded,
  };
}
