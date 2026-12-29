import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, type LayoutChangeEvent } from 'react-native';
import Constants from 'expo-constants';
import {
  type AiModelOverviewItem,
  aiModelsRepository,
} from '@/data/repositories/aiModelsRepository';
import { checkIsWifiConnection } from '@/data/local/networkAdapter';
import { resourceDownloads } from '@/data/local/resourceDownloads';
import {
  type AppPreferences,
  DEFAULT_APP_PREFERENCES,
} from '@/data/repositories/profileRepository';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';
import type { FeedbackTone } from '@/ui/components/MultichannelFeedback';
import { SETTINGS_COPY } from '../constants/profileCopy';
import { openValidatedHttpsUrl, PRIVACY_POLICY_URL } from '../utils/externalLinks';
import { buildStorageUsageSummary, formatMegabytes } from '../utils/profileMetrics';
import {
  cancelDailyStreakReminder,
  getReminderActualStatus,
  openReminderSystemSettings,
  REMINDER_SUCCESS_MESSAGE,
  scheduleDailyStreakReminder,
} from '../utils/reminderNotifications';
import { downloadAllVideos } from '../utils/videoDownloads';
import { playAppSound } from '@/utils/sounds';

export type HoldTimeMs = 1000 | 1500 | 2000;

export interface NoticeState {
  tone: FeedbackTone;
  message: string;
}

export function buildSyncStatusText(
  isOnline: boolean,
  pendingQueueCount: number,
): string {
  if (!isOnline) {
    return SETTINGS_COPY.syncStatus.offline;
  }
  if (pendingQueueCount > 0) {
    const unit =
      pendingQueueCount === 1
        ? SETTINGS_COPY.syncStatus.pendingSuffixSingular
        : SETTINGS_COPY.syncStatus.pendingSuffixPlural;
    return `${SETTINGS_COPY.syncStatus.pendingPrefix} ${pendingQueueCount} ${unit}`;
  }
  return SETTINGS_COPY.syncStatus.upToDate;
}

export function useSettingsController() {
  const session = useSessionStore((state) => state.session);
  const isAuth = session?.mode === 'auth';
  const userId = session?.mode === 'auth' ? session.userId : null;

  const preferences = usePreferencesStore((state) => state.preferences);
  const preferencesHydrated = usePreferencesStore((state) => state.hydrated);
  const hydratePreferences = usePreferencesStore(
    (state) => state.hydratePreferences,
  );
  const updatePreference = usePreferencesStore((state) => state.updatePreference);

  const dictionaryHydrated = useDictionaryStore((state) => state.hydrated);
  const hydrateCatalog = useDictionaryStore((state) => state.hydrateCatalog);
  const multimedia = useDictionaryStore((state) => state.multimedia);
  const cacheStats = useDictionaryStore((state) => state.cacheStats);
  const refreshCacheStats = useDictionaryStore((state) => state.refreshCacheStats);
  const clearVideoCache = useDictionaryStore((state) => state.clearVideoCache);

  const isOnline = useSyncStore((state) => state.isOnline);
  const pendingQueueCount = useSyncStore((state) => state.pendingQueueCount);
  const isSyncing = useSyncStore((state) => state.isSyncing);
  const syncNow = useSyncStore((state) => state.syncNow);

  const mountedRef = useRef(true);
  const reminderLockRef = useRef(false);
  const downloadLockRef = useRef(false);
  const clearLockRef = useRef(false);
  const syncLockRef = useRef(false);

  const [videosBlockY, setVideosBlockY] = useState(0);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [reminderNotice, setReminderNotice] = useState<NoticeState | null>(null);
  const [reminderPermissionBlocked, setReminderPermissionBlocked] =
    useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<NoticeState | null>(null);
  const [clearExpanded, setClearExpanded] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearNotice, setClearNotice] = useState<NoticeState | null>(null);
  const [preferenceNotice, setPreferenceNotice] = useState<NoticeState | null>(
    null,
  );
  const [appearanceNotice, setAppearanceNotice] = useState<NoticeState | null>(
    null,
  );
  const [syncNotice, setSyncNotice] = useState<NoticeState | null>(null);
  const [privacyNotice, setPrivacyNotice] = useState<NoticeState | null>(null);
  const [downloadedResourcesBytes, setDownloadedResourcesBytes] = useState(0);
  const [aiModelsOverview, setAiModelsOverview] = useState<{
    items: AiModelOverviewItem[];
    otaBytes: number;
    bundledBytes: number;
  }>({ items: [], otaBytes: 0, bundledBytes: 0 });
  const [updatingModels, setUpdatingModels] = useState(false);
  const [modelsNotice, setModelsNotice] = useState<NoticeState | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!preferencesHydrated) {
      void hydratePreferences().catch(() => {});
    }
    if (!dictionaryHydrated) {
      void hydrateCatalog().catch(() => {});
    }
    void refreshCacheStats().catch(() => {});
    void resourceDownloads
      .getDownloadedResourcesTotalBytes()
      .then((bytes) => {
        if (mountedRef.current) setDownloadedResourcesBytes(bytes);
      })
      .catch(() => {});
    void aiModelsRepository
      .getModelsOverview()
      .then((overview) => {
        if (mountedRef.current) setAiModelsOverview(overview);
      })
      .catch(() => {});
  }, [
    dictionaryHydrated,
    hydrateCatalog,
    hydratePreferences,
    preferencesHydrated,
    refreshCacheStats,
  ]);

  const applyPreference = useCallback(
    async (patch: Partial<AppPreferences>): Promise<boolean> => {
      setPreferenceNotice(null);
      try {
        await updatePreference(patch, userId, isAuth);
        return true;
      } catch {
        if (mountedRef.current) {
          setPreferenceNotice({
            tone: 'warning',
            message: SETTINGS_COPY.preferenceSaveError,
          });
        }
        return false;
      }
    },
    [isAuth, updatePreference, userId],
  );

  const reconcileReminder = useCallback(async () => {
    const status = await getReminderActualStatus();
    if (!mountedRef.current) return;
    setReminderPermissionBlocked(!status.granted && !status.canAskAgain);
    if (!preferencesHydrated || reminderLockRef.current) return;
    const actualActive = status.granted && status.scheduled;
    const currentPref =
      usePreferencesStore.getState().preferences.recordatorio_racha;
    if (currentPref !== actualActive) {
      await applyPreference({ recordatorio_racha: actualActive });
    }
  }, [applyPreference, preferencesHydrated]);

  useEffect(() => {
    void reconcileReminder();
  }, [reconcileReminder]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void reconcileReminder();
      }
    });
    return () => subscription.remove();
  }, [reconcileReminder]);

  const handleToggleReminder = useCallback(
    async (nextValue: boolean) => {
      if (reminderLockRef.current) return;
      reminderLockRef.current = true;
      setReminderBusy(true);
      setReminderNotice(null);
      try {
        if (!nextValue) {
          await cancelDailyStreakReminder();
          await applyPreference({ recordatorio_racha: false });
          setReminderPermissionBlocked(false);
          if (mountedRef.current) {
            setReminderNotice({
              tone: 'info',
              message: 'El recordatorio diario quedó desactivado.',
            });
          }
          return;
        }
        const result = await scheduleDailyStreakReminder();
        if (result.scheduled) {
          await applyPreference({ recordatorio_racha: true });
          if (mountedRef.current) {
            setReminderPermissionBlocked(false);
            setReminderNotice({
              tone: 'success',
              message: result.message ?? REMINDER_SUCCESS_MESSAGE,
            });
          }
        } else {
          await applyPreference({ recordatorio_racha: false });
          if (mountedRef.current) {
            setReminderPermissionBlocked(result.canAskAgain === false);
            setReminderNotice({
              tone: 'warning',
              message: result.message ?? 'No se pudo activar el recordatorio.',
            });
          }
        }
      } finally {
        reminderLockRef.current = false;
        if (mountedRef.current) {
          setReminderBusy(false);
        }
      }
    },
    [applyPreference],
  );

  const handleOpenReminderSettings = useCallback(async () => {
    const opened = await openReminderSystemSettings();
    if (!opened && mountedRef.current) {
      setReminderNotice({
        tone: 'warning',
        message: SETTINGS_COPY.reminder.openSettingsError,
      });
    }
  }, []);

  const handleDownloadAll = useCallback(async () => {
    if (downloadLockRef.current) return;
    downloadLockRef.current = true;
    setDownloading(true);
    setDownloadNotice(null);
    try {
      const isWifi = await checkIsWifiConnection();
      const result = await downloadAllVideos({
        multimedia,
        isOnline,
        isWifi,
        wifiOnly: preferences.wifi_only_downloads ?? true,
        checkWifi: checkIsWifiConnection,
      });
      if (mountedRef.current) {
        setDownloadNotice({
          tone: result.downloaded > 0 ? 'success' : 'info',
          message: result.message,
        });
      }
      await refreshCacheStats().catch(() => {});
      const resourceBytes = await resourceDownloads
        .getDownloadedResourcesTotalBytes()
        .catch(() => 0);
      if (mountedRef.current) setDownloadedResourcesBytes(resourceBytes);
    } catch {
      if (mountedRef.current) {
        setDownloadNotice({
          tone: 'warning',
          message: SETTINGS_COPY.downloadAll.error,
        });
      }
    } finally {
      downloadLockRef.current = false;
      if (mountedRef.current) {
        setDownloading(false);
      }
    }
  }, [
    isOnline,
    multimedia,
    preferences.wifi_only_downloads,
    refreshCacheStats,
  ]);

  const handleRequestClearVideos = useCallback(() => {
    if (clearing) return;
    setClearNotice(null);
    setClearExpanded((prev) => !prev);
  }, [clearing]);

  const handleCancelClearVideos = useCallback(() => {
    setClearExpanded(false);
  }, []);

  const handleConfirmClearVideos = useCallback(async () => {
    if (clearLockRef.current || clearing) return;
    clearLockRef.current = true;
    setClearing(true);
    setClearNotice(null);
    try {
      await clearVideoCache();
      await refreshCacheStats().catch(() => {});
      if (mountedRef.current) {
        setClearExpanded(false);
        setClearNotice({
          tone: 'success',
          message: SETTINGS_COPY.clearVideos.success,
        });
      }
    } catch {
      if (mountedRef.current) {
        setClearNotice({
          tone: 'warning',
          message: SETTINGS_COPY.clearVideos.error,
        });
      }
    } finally {
      clearLockRef.current = false;
      if (mountedRef.current) {
        setClearing(false);
      }
    }
  }, [clearVideoCache, clearing, refreshCacheStats]);

  const handleClearDownloadedResources = useCallback(async () => {
    setDownloadNotice(null);
    try {
      await resourceDownloads.clearAllDownloadedResources();
      if (mountedRef.current) setDownloadedResourcesBytes(0);
      if (mountedRef.current) {
        setDownloadNotice({
          tone: 'success',
          message: SETTINGS_COPY.clearResources.success,
        });
      }
    } catch {
      if (mountedRef.current) {
        setDownloadNotice({
          tone: 'warning',
          message: SETTINGS_COPY.clearResources.error,
        });
      }
    }
  }, []);

  const handleSelectTheme = useCallback(
    (value: string) => {
      if (value === 'SISTEMA' || value === 'CLARO' || value === 'OSCURO') {
        void applyPreference({ tema: value });
      }
    },
    [applyPreference],
  );

  const handleSelectTextScale = useCallback(
    (value: string) => {
      if (
        value === 'NORMAL' ||
        value === 'GRANDE' ||
        value === 'EXTRA_GRANDE'
      ) {
        void applyPreference({ text_scale: value });
      }
    },
    [applyPreference],
  );

  const handleSelectHoldTime = useCallback(
    (value: string) => {
      if (value === '350') {
        void applyPreference({ camera_hold_time_ms: 350 });
      } else if (value === '1000') {
        void applyPreference({ camera_hold_time_ms: 1000 });
      } else if (value === '1500') {
        void applyPreference({ camera_hold_time_ms: 1500 });
      } else if (value === '2000') {
        void applyPreference({ camera_hold_time_ms: 2000 });
      }
    },
    [applyPreference],
  );

  const handleToggleCameraMirror = useCallback(
    (next: boolean) => {
      void applyPreference({ camera_mirror_mode: next });
    },
    [applyPreference],
  );

  const handleToggleCameraGhost = useCallback(
    (next: boolean) => {
      void applyPreference({ camera_ghost_overlay: next });
    },
    [applyPreference],
  );

  const handleToggleCameraLandmarks = useCallback(
    (next: boolean) => {
      void applyPreference({ camera_show_landmarks: next });
    },
    [applyPreference],
  );

  const handleToggleHighContrast = useCallback(
    (next: boolean) => {
      void applyPreference({ high_contrast: next });
    },
    [applyPreference],
  );

  const handleToggleHaptics = useCallback(
    (next: boolean) => {
      void applyPreference({ haptics_enabled: next });
    },
    [applyPreference],
  );

  const handleToggleSounds = useCallback(
    (next: boolean) => {
      void applyPreference({ sound_effects_enabled: next });
    },
    [applyPreference],
  );

  const handleToggleWifiOnly = useCallback(
    (next: boolean) => {
      void applyPreference({ wifi_only_downloads: next });
    },
    [applyPreference],
  );

  const handleResetAppearance = useCallback(async () => {
    setAppearanceNotice(null);
    const ok = await applyPreference({
      tema: DEFAULT_APP_PREFERENCES.tema,
      text_scale: DEFAULT_APP_PREFERENCES.text_scale,
      high_contrast: DEFAULT_APP_PREFERENCES.high_contrast,
    });
    if (!mountedRef.current) return;
    if (ok) {
      void playAppSound(
        'success',
        usePreferencesStore.getState().preferences.sound_effects_enabled,
      );
    }
    setAppearanceNotice(
      ok
        ? { tone: 'success', message: SETTINGS_COPY.appearanceReset.done }
        : { tone: 'warning', message: SETTINGS_COPY.appearanceReset.error },
    );
  }, [applyPreference]);

  const handleSyncNow = useCallback(async () => {
    if (syncLockRef.current || isSyncing || !isOnline) return;
    syncLockRef.current = true;
    setSyncNotice(null);
    try {
      await syncNow(isAuth);
      const state = useSyncStore.getState();
      if (!mountedRef.current) return;
      if (state.lastError) {
        setSyncNotice({
          tone: 'warning',
          message: SETTINGS_COPY.syncStatus.warning,
        });
      } else if (state.pendingQueueCount > 0) {
        setSyncNotice({
          tone: 'warning',
          message: buildSyncStatusText(true, state.pendingQueueCount),
        });
      } else {
        void playAppSound(
          'success',
          usePreferencesStore.getState().preferences.sound_effects_enabled,
        );
        setSyncNotice({
          tone: 'success',
          message: SETTINGS_COPY.syncStatus.success,
        });
      }
      await refreshCacheStats().catch(() => {});
    } catch {
      if (mountedRef.current) {
        setSyncNotice({
          tone: 'warning',
          message: SETTINGS_COPY.syncStatus.warning,
        });
      }
    } finally {
      syncLockRef.current = false;
    }
  }, [isAuth, isOnline, isSyncing, refreshCacheStats, syncNow]);

  const handleOpenPrivacyPolicy = useCallback(async () => {
    setPrivacyNotice(null);
    const opened = await openValidatedHttpsUrl(PRIVACY_POLICY_URL);
    if (!opened && mountedRef.current) {
      setPrivacyNotice({
        tone: 'warning',
        message: SETTINGS_COPY.privacyPolicy.error,
      });
    }
  }, []);

  const handleCheckModelUpdates = useCallback(async () => {
    if (updatingModels) return;
    setUpdatingModels(true);
    setModelsNotice(null);
    try {
      const wifiOnly = preferences.wifi_only_downloads ?? true;
      const result = await aiModelsRepository.syncActiveModels({ wifiOnly });
      const overview = await aiModelsRepository.getModelsOverview();
      if (!mountedRef.current) return;
      setAiModelsOverview(overview);
      switch (result.status) {
        case 'updated':
          setModelsNotice({
            tone: 'success',
            message: SETTINGS_COPY.aiModels.updatedSuccess,
          });
          break;
        case 'up_to_date':
          setModelsNotice({
            tone: 'info',
            message: SETTINGS_COPY.aiModels.upToDate,
          });
          break;
        case 'skipped_cellular':
          setModelsNotice({
            tone: 'warning',
            message: SETTINGS_COPY.aiModels.skippedCellular,
          });
          break;
        case 'offline':
          setModelsNotice({
            tone: 'warning',
            message: SETTINGS_COPY.aiModels.offline,
          });
          break;
        case 'error':
          setModelsNotice({
            tone: 'warning',
            message: SETTINGS_COPY.aiModels.error,
          });
          break;
      }
    } catch {
      if (mountedRef.current) {
        setModelsNotice({
          tone: 'warning',
          message: SETTINGS_COPY.aiModels.error,
        });
      }
    } finally {
      if (mountedRef.current) setUpdatingModels(false);
    }
  }, [preferences.wifi_only_downloads, updatingModels]);

  const handleVideosBlockLayout = useCallback((event: LayoutChangeEvent) => {
    setVideosBlockY(Math.ceil(event.nativeEvent.layout.y));
  }, []);

  const storageUsage = useMemo(
    () => buildStorageUsageSummary(cacheStats.usedBytes, cacheStats.maxBytes),
    [cacheStats.maxBytes, cacheStats.usedBytes],
  );

  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const syncStatusText = buildSyncStatusText(isOnline, pendingQueueCount);

  return {
    isAuth,
    preferences,
    videosBlockY,
    reminderBusy,
    reminderNotice,
    reminderPermissionBlocked,
    downloading,
    downloadNotice,
    clearExpanded,
    clearing,
    clearNotice,
    preferenceNotice,
    appearanceNotice,
    syncNotice,
    privacyNotice,
    isOnline,
    pendingQueueCount,
    isSyncing,
    storageUsage,
    downloadedResourcesLabel: formatMegabytes(downloadedResourcesBytes),
    downloadedResourcesBytes,
    aiModelsOverview,
    aiModelsOtaLabel: formatMegabytes(aiModelsOverview.otaBytes),
    updatingModels,
    modelsNotice,
    appVersion,
    syncStatusText,
    handleCheckModelUpdates,
    handleToggleReminder,
    handleOpenReminderSettings,
    handleDownloadAll,
    handleRequestClearVideos,
    handleCancelClearVideos,
    handleConfirmClearVideos,
    handleClearDownloadedResources,
    handleSelectTheme,
    handleSelectTextScale,
    handleSelectHoldTime,
    handleToggleCameraMirror,
    handleToggleCameraGhost,
    handleToggleCameraLandmarks,
    handleToggleHighContrast,
    handleToggleHaptics,
    handleToggleSounds,
    handleToggleWifiOnly,
    handleResetAppearance,
    handleSyncNow,
    handleOpenPrivacyPolicy,
    handleVideosBlockLayout,
  };
}
