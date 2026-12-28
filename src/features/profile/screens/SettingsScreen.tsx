import React, { useCallback, useEffect, useRef } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { type Href, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowsClockwise,
  ArrowLeft,
  ArrowSquareOut,
  Camera,
  ChatText,
  DownloadSimple,
  Eye,
  Palette,
  ShieldCheck,
  Trash,
  UsersThree,
  VideoCamera,
} from 'phosphor-react-native';
import { CurvedHeader } from '@/ui/components/CurvedHeader';
import { IconButton } from '@/ui/components/IconButton';
import {
  MultichannelFeedback,
  type FeedbackTone,
} from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  SettingOptionGroup,
  type SettingOptionItem,
  SettingSwitchRow,
} from '../components/SettingsControls';
import { SettingsSectionCard } from '../components/SettingsSectionCard';
import { SETTINGS_COPY } from '../constants/profileCopy';
import { useSettingsController } from '../hooks/useSettingsController';

const HOLD_TIME_OPTIONS: readonly SettingOptionItem[] = [
  { value: '1000', label: '1.0 s', sublabel: 'Rápido' },
  { value: '1500', label: '1.5 s', sublabel: 'Normal' },
  { value: '2000', label: '2.0 s', sublabel: 'Con calma' },
];

const THEME_OPTIONS: readonly SettingOptionItem[] = [
  { value: 'SISTEMA', label: 'Sistema' },
  { value: 'CLARO', label: 'Claro' },
  { value: 'OSCURO', label: 'Oscuro' },
];

const TEXT_SCALE_OPTIONS: readonly SettingOptionItem[] = [
  { value: 'NORMAL', label: 'Normal' },
  { value: 'GRANDE', label: 'Grande' },
  { value: 'EXTRA_GRANDE', label: 'Extra' },
];

export interface SettingsScreenProps {
  initialSection?: string;
}

/**
 * Pantalla 5.1 — Ajustes y Preferencias (sin BottomTabBar).
 * Controlador separado para hidratación, permisos, descargas, respaldo y enlace legal.
 */
export function SettingsScreen({ initialSection }: SettingsScreenProps) {
  const { colors, borderWidth, reducedMotion, scaleFont } = useAppTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const maxContentWidth =
    windowWidth >= 600 || windowWidth > windowHeight ? 720 : 460;

  const controller = useSettingsController();
  const scrollRef = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    if (initialSection !== 'videos' || controller.videosBlockY <= 0) return;
    scrollRef.current?.scrollTo({
      y: Math.max(0, controller.videosBlockY - SPACING.md),
      animated: !reducedMotion,
    });
  }, [controller.videosBlockY, initialSection, reducedMotion]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/profile' as Href);
    }
  }, []);

  const handleReminderToggle = useCallback(
    (next: boolean) => {
      void controller.handleToggleReminder(next);
    },
    [controller.handleToggleReminder],
  );

  const {
    isAuth,
    preferences,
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
    isSyncing,
    storageUsage,
    appVersion,
    syncStatusText,
  } = controller;

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['bottom', 'left', 'right']}
    >
      <StatusBar style="light" />
      <CurvedHeader radius="detail">
        <View style={styles.headerRow}>
          <IconButton
            accessibilityLabel="Volver a Perfil"
            onPress={handleBack}
            style={styles.backButton}
          >
            <ArrowLeft size={22} color={colors.onHeader} weight="bold" />
          </IconButton>
          <View style={styles.headerTextCol}>
            <Text maxFontSizeMultiplier={1.35}
              accessibilityRole="header"
              style={[
                styles.headerTitle,
                {
                  color: colors.onHeader,
                  fontSize: scaleFont(BASE_FONT_SIZES.h1Onboarding, 'h1'),
                },
              ]}
            >
              {SETTINGS_COPY.headerTitle}
            </Text>
            <Text
              maxFontSizeMultiplier={1.35}
              style={[
                styles.headerSubtitle,
                {
                  color: colors.headerSubtleText,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {SETTINGS_COPY.headerSubtitle}
            </Text>
          </View>
        </View>
      </CurvedHeader>

      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={[styles.body, { maxWidth: maxContentWidth }]}>
          {preferenceNotice ? (
            <MultichannelFeedback
              tone={preferenceNotice.tone as FeedbackTone}
              message={preferenceNotice.message}
            />
          ) : null}

          <SettingsSectionCard
            title={SETTINGS_COPY.cameraSection}
            icon={<Camera size={20} color={colors.primary} weight="duotone" />}
            iconBackgroundColor={colors.primarySoft}
          >
            <MultichannelFeedback
              tone="info"
              message="La práctica con cámara aún no está integrada en esta versión. Tus preferencias se guardan para cuando esté disponible."
            />
            <SettingSwitchRow
              title={SETTINGS_COPY.cameraMirror.title}
              help={SETTINGS_COPY.cameraMirror.help}
              value={preferences.camera_mirror_mode}
              onToggle={controller.handleToggleCameraMirror}
            />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <SettingSwitchRow
              title={SETTINGS_COPY.cameraGhost.title}
              help={SETTINGS_COPY.cameraGhost.help}
              value={preferences.camera_ghost_overlay}
              onToggle={controller.handleToggleCameraGhost}
            />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <SettingSwitchRow
              title={SETTINGS_COPY.cameraLandmarks.title}
              help={SETTINGS_COPY.cameraLandmarks.help}
              value={preferences.camera_show_landmarks}
              onToggle={controller.handleToggleCameraLandmarks}
            />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.optionSettingBlock}>
              <Text
                maxFontSizeMultiplier={1.35}
                style={[
                  styles.settingTitle,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                  },
                ]}
              >
                {SETTINGS_COPY.cameraHold.title}
              </Text>
              <Text
                maxFontSizeMultiplier={1.35}
                style={[
                  styles.settingHelp,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {SETTINGS_COPY.cameraHold.help}
              </Text>
              <SettingOptionGroup
                options={HOLD_TIME_OPTIONS}
                selected={String(preferences.camera_hold_time_ms)}
                onSelect={controller.handleSelectHoldTime}
                accessibilityLabel={SETTINGS_COPY.cameraHold.title}
              />
            </View>
          </SettingsSectionCard>

          <SettingsSectionCard
            title={SETTINGS_COPY.appearanceSection}
            icon={<Palette size={20} color={colors.secondary} weight="duotone" />}
            iconBackgroundColor={colors.secondarySoft}
          >
            <View style={styles.optionSettingBlock}>
              <Text
                maxFontSizeMultiplier={1.35}
                style={[
                  styles.settingTitle,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                  },
                ]}
              >
                {SETTINGS_COPY.theme.title}
              </Text>
              <Text
                maxFontSizeMultiplier={1.35}
                style={[
                  styles.settingHelp,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {SETTINGS_COPY.theme.help}
              </Text>
              <SettingOptionGroup
                options={THEME_OPTIONS}
                selected={preferences.tema}
                onSelect={controller.handleSelectTheme}
                accessibilityLabel={SETTINGS_COPY.theme.title}
              />
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <View style={styles.optionSettingBlock}>
              <Text
                maxFontSizeMultiplier={1.35}
                style={[
                  styles.settingTitle,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                  },
                ]}
              >
                {SETTINGS_COPY.textScale.title}
              </Text>
              <Text
                maxFontSizeMultiplier={1.35}
                style={[
                  styles.settingHelp,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {SETTINGS_COPY.textScale.help}
              </Text>
              <SettingOptionGroup
                options={TEXT_SCALE_OPTIONS}
                selected={preferences.text_scale}
                onSelect={controller.handleSelectTextScale}
                accessibilityLabel={SETTINGS_COPY.textScale.title}
              />
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <SettingSwitchRow
              title={SETTINGS_COPY.highContrast.title}
              help={SETTINGS_COPY.highContrast.help}
              value={preferences.high_contrast}
              onToggle={controller.handleToggleHighContrast}
            />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <SettingSwitchRow
              title={SETTINGS_COPY.haptics.title}
              help={SETTINGS_COPY.haptics.help}
              value={preferences.haptics_enabled}
              onToggle={controller.handleToggleHaptics}
            />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <SettingSwitchRow
              title={SETTINGS_COPY.sounds.title}
              help={SETTINGS_COPY.sounds.help}
              value={preferences.sound_effects_enabled}
              onToggle={controller.handleToggleSounds}
            />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <SettingSwitchRow
              title={SETTINGS_COPY.reminder.title}
              help={SETTINGS_COPY.reminder.help}
              value={preferences.recordatorio_racha}
              disabled={reminderBusy}
              onToggle={handleReminderToggle}
            />
            {reminderPermissionBlocked ? (
              <SecondaryButton
                label={SETTINGS_COPY.reminder.openSettings}
                onPress={() => {
                  void controller.handleOpenReminderSettings();
                }}
                style={styles.blockActionButton}
              />
            ) : null}
            {reminderNotice ? (
              <MultichannelFeedback
                tone={reminderNotice.tone}
                message={reminderNotice.message}
              />
            ) : null}

            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.actionSettingBlock}>
              <SecondaryButton
                label={SETTINGS_COPY.appearanceReset.label}
                onPress={() => {
                  void controller.handleResetAppearance();
                }}
                style={styles.blockActionButton}
              />
              {appearanceNotice ? (
                <MultichannelFeedback
                  tone={appearanceNotice.tone}
                  message={appearanceNotice.message}
                />
              ) : null}
            </View>
          </SettingsSectionCard>

          <SettingsSectionCard
            title={SETTINGS_COPY.videosSection}
            icon={
              <VideoCamera size={20} color={colors.primary} weight="duotone" />
            }
            iconBackgroundColor={colors.primarySoft}
            onLayout={controller.handleVideosBlockLayout}
          >
            <View
              accessible
              accessibilityLabel={`Videos guardados: ${storageUsage.usedLabel} de ${storageUsage.maxLabel}`}
              style={styles.storageBlock}
            >
              <View style={styles.storageLabelRow}>
                <Text
                  maxFontSizeMultiplier={1.35}
                  style={[
                    styles.settingTitle,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                    },
                  ]}
                >
                  Espacio usado
                </Text>
                <Text
                  maxFontSizeMultiplier={1.35}
                  style={[
                    styles.storageValue,
                    {
                      color: colors.primary,
                      fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                    },
                  ]}
                >
                  {`${storageUsage.usedLabel} de ${storageUsage.maxLabel}`}
                </Text>
              </View>
              <View
                accessibilityRole="progressbar"
                accessibilityValue={{
                  min: 0,
                  max: 100,
                  now: storageUsage.percent,
                }}
                style={[
                  styles.progressTrack,
                  { backgroundColor: colors.chipNeutral },
                ]}
              >
                <View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor: colors.primary,
                      width: `${Math.max(
                        storageUsage.usedBytes > 0 ? 4 : 0,
                        Math.min(100, storageUsage.percent),
                      )}%`,
                    },
                  ]}
                />
              </View>
              {controller.downloadedResourcesBytes > 0 ? (
                <Text
                  maxFontSizeMultiplier={1.35}
                  style={[
                    styles.storageHint,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  {`Guías y recursos descargados: ${controller.downloadedResourcesLabel}`}
                </Text>
              ) : null}
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <SettingSwitchRow
              title={SETTINGS_COPY.wifiOnly.title}
              help={SETTINGS_COPY.wifiOnly.help}
              value={preferences.wifi_only_downloads ?? true}
              onToggle={controller.handleToggleWifiOnly}
            />

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <View style={styles.actionSettingBlock}>
              <Text
                maxFontSizeMultiplier={1.35}
                style={[
                  styles.settingTitle,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                  },
                ]}
              >
                {SETTINGS_COPY.downloadAll.title}
              </Text>
              <Text
                maxFontSizeMultiplier={1.35}
                style={[
                  styles.settingHelp,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {SETTINGS_COPY.downloadAll.help}
              </Text>
              <PrimaryButton
                label={SETTINGS_COPY.downloadAll.button}
                onPress={() => {
                  void controller.handleDownloadAll();
                }}
                loading={downloading}
                disabled={downloading}
                style={styles.blockActionButton}
                icon={
                  <DownloadSimple
                    size={18}
                    color={colors.onPrimary}
                    weight="bold"
                  />
                }
              />
              {downloadNotice ? (
                <MultichannelFeedback
                  tone={downloadNotice.tone}
                  message={downloadNotice.message}
                />
              ) : null}
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <View style={styles.actionSettingBlock}>
              <Text
                maxFontSizeMultiplier={1.35}
                style={[
                  styles.settingTitle,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                  },
                ]}
              >
                {SETTINGS_COPY.clearVideos.title}
              </Text>
              <Text
                maxFontSizeMultiplier={1.35}
                style={[
                  styles.settingHelp,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {SETTINGS_COPY.clearVideos.help}
              </Text>
              <SecondaryButton
                label={SETTINGS_COPY.clearVideos.button}
                onPress={controller.handleRequestClearVideos}
                disabled={clearing}
                style={styles.blockActionButton}
                icon={<Trash size={18} color={colors.error} weight="regular" />}
              />
              {controller.downloadedResourcesBytes > 0 ? (
                <SecondaryButton
                  label={SETTINGS_COPY.clearResources.button}
                  onPress={() => {
                    void controller.handleClearDownloadedResources();
                  }}
                  style={styles.blockActionButton}
                  icon={<Trash size={18} color={colors.error} weight="regular" />}
                />
              ) : null}
              {clearExpanded ? (
                <View
                  style={[
                    styles.clearConfirmBox,
                    {
                      backgroundColor: colors.warningSoft,
                      borderColor: colors.warning,
                      borderWidth,
                    },
                  ]}
                >
                  <Text
                    maxFontSizeMultiplier={1.35}
                    style={[
                      styles.confirmText,
                      {
                        color: colors.textPrimary,
                        fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                      },
                    ]}
                  >
                    {SETTINGS_COPY.clearVideos.confirmText}
                  </Text>
                  <PrimaryButton
                    label={SETTINGS_COPY.clearVideos.confirmAction}
                    onPress={() => {
                      void controller.handleConfirmClearVideos();
                    }}
                    loading={clearing}
                    disabled={clearing}
                    style={styles.blockActionButton}
                  />
                  <SecondaryButton
                    label="Cancelar"
                    onPress={controller.handleCancelClearVideos}
                    disabled={clearing}
                    style={styles.blockActionButton}
                  />
                </View>
              ) : null}
              {clearNotice ? (
                <MultichannelFeedback
                  tone={clearNotice.tone}
                  message={clearNotice.message}
                />
              ) : null}
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <View style={styles.actionSettingBlock}>
              <Text
                maxFontSizeMultiplier={1.35}
                style={[
                  styles.settingTitle,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                  },
                ]}
              >
                {SETTINGS_COPY.aiModels.title}
              </Text>
              <Text
                maxFontSizeMultiplier={1.35}
                style={[
                  styles.settingHelp,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {SETTINGS_COPY.aiModels.help}
              </Text>
              {controller.aiModelsOverview.items.map((item) => (
                <Text
                  key={item.kind}
                  maxFontSizeMultiplier={1.35}
                  style={[
                    styles.storageHint,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  {`${item.displayName}: v${item.versionCodigo} · ${
                    item.source === 'ota_cache'
                      ? SETTINGS_COPY.aiModels.updatedTag
                      : SETTINGS_COPY.aiModels.bundledTag
                  } (${Math.max(1, Math.round(item.sizeBytes / 1024))} KB)`}
                </Text>
              ))}
              <SecondaryButton
                label={
                  controller.updatingModels
                    ? 'Buscando actualizaciones…'
                    : SETTINGS_COPY.aiModels.button
                }
                onPress={() => {
                  void controller.handleCheckModelUpdates();
                }}
                disabled={controller.updatingModels}
                style={styles.blockActionButton}
                icon={
                  <ArrowsClockwise
                    size={18}
                    color={colors.primary}
                    weight="regular"
                  />
                }
              />
              {controller.modelsNotice ? (
                <MultichannelFeedback
                  tone={controller.modelsNotice.tone}
                  message={controller.modelsNotice.message}
                />
              ) : null}
            </View>
          </SettingsSectionCard>

          <SettingsSectionCard
            title={SETTINGS_COPY.syncSection}
            icon={
              <ArrowsClockwise
                size={20}
                color={colors.primary}
                weight="duotone"
              />
            }
            iconBackgroundColor={colors.primarySoft}
          >
            <View style={styles.actionSettingBlock}>
              <Text maxFontSizeMultiplier={1.35}
                accessibilityLiveRegion="polite"
                style={[
                  styles.settingTitle,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                  },
                ]}
              >
                {syncStatusText}
              </Text>
              {!isAuth ? (
                <Text
                  maxFontSizeMultiplier={1.35}
                  style={[
                    styles.settingHelp,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                    },
                  ]}
                >
                  {SETTINGS_COPY.syncStatus.guestHint}
                </Text>
              ) : null}
              <PrimaryButton
                label={SETTINGS_COPY.syncStatus.button}
                onPress={() => {
                  void controller.handleSyncNow();
                }}
                loading={isSyncing}
                disabled={!isOnline || isSyncing || !isAuth}
                style={styles.blockActionButton}
                icon={
                  <ArrowsClockwise
                    size={18}
                    color={colors.onPrimary}
                    weight="bold"
                  />
                }
              />
              {syncNotice ? (
                <MultichannelFeedback
                  tone={syncNotice.tone}
                  message={syncNotice.message}
                />
              ) : null}
            </View>
          </SettingsSectionCard>

          <SettingsSectionCard
            title={SETTINGS_COPY.aboutSection}
            icon={
              <ShieldCheck
                size={20}
                color={colors.secondary}
                weight="duotone"
              />
            }
            iconBackgroundColor={colors.secondarySoft}
          >
            <View style={styles.aboutRow}>
              <Eye size={20} color={colors.primary} weight="regular" />
              <Text
                maxFontSizeMultiplier={1.35}
                style={[
                  styles.aboutText,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                  },
                ]}
              >
                {SETTINGS_COPY.cameraPrivacy}
              </Text>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.aboutRow}>
              <ChatText size={20} color={colors.secondary} weight="regular" />
              <Text
                maxFontSizeMultiplier={1.35}
                style={[
                  styles.aboutText,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                  },
                ]}
              >
                {SETTINGS_COPY.tutorPrivacy}
              </Text>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.aboutRow}>
              <UsersThree size={20} color={colors.primary} weight="regular" />
              <Text
                maxFontSizeMultiplier={1.35}
                style={[
                  styles.aboutText,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                  },
                ]}
              >
                {SETTINGS_COPY.recognition}
              </Text>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={SETTINGS_COPY.privacyPolicy.title}
              accessibilityHint={SETTINGS_COPY.privacyPolicy.help}
              onPress={() => {
                void controller.handleOpenPrivacyPolicy();
              }}
              style={({ pressed }) => [
                styles.privacyRow,
                { opacity: pressed ? 0.78 : 1 },
              ]}
            >
              <ArrowSquareOut
                size={20}
                color={colors.secondary}
                weight="regular"
              />
              <View style={styles.privacyTextCol}>
                <Text
                  maxFontSizeMultiplier={1.35}
                  style={[
                    styles.settingTitle,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                    },
                  ]}
                >
                  {SETTINGS_COPY.privacyPolicy.title}
                </Text>
                <Text
                  maxFontSizeMultiplier={1.35}
                  style={[
                    styles.settingHelp,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                    },
                  ]}
                >
                  {SETTINGS_COPY.privacyPolicy.help}
                </Text>
              </View>
            </Pressable>
            {privacyNotice ? (
              <MultichannelFeedback
                tone={privacyNotice.tone}
                message={privacyNotice.message}
              />
            ) : null}
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <Text
              maxFontSizeMultiplier={1.35}
              style={[
                styles.versionText,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              {`Versión ${appVersion}`}
            </Text>
          </SettingsSectionCard>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  backButton: {
    marginLeft: -SPACING.sm,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  headerTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  headerSubtitle: {
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.compact,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: SPACING.xxxl,
  },
  body: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    gap: SPACING.xl,
  },
  divider: {
    height: 1,
    marginVertical: SPACING.xs,
  },
  optionSettingBlock: {
    paddingHorizontal: SPACING.xs,
    paddingVertical: SPACING.xs + 2,
    gap: SPACING.xs,
  },
  actionSettingBlock: {
    paddingHorizontal: SPACING.xs,
    paddingVertical: SPACING.xs + 2,
    gap: SPACING.sm,
  },
  settingTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    lineHeight: LINE_HEIGHTS.body,
  },
  settingHelp: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.compact,
  },
  blockActionButton: {
    minHeight: TOUCH_TARGET.primaryButtonHeight,
  },
  storageBlock: {
    paddingHorizontal: SPACING.xs,
    paddingVertical: SPACING.xs + 2,
    gap: SPACING.sm,
  },
  storageHint: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.compact,
  },
  storageLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  storageValue: {
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 8,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: RADII.pill,
  },
  clearConfirmBox: {
    borderRadius: RADII.card,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  confirmText: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  aboutRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xs,
    paddingVertical: SPACING.xs + 2,
  },
  aboutText: {
    flex: 1,
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  privacyRow: {
    minHeight: TOUCH_TARGET.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xs,
    paddingVertical: SPACING.sm,
  },
  privacyTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  versionText: {
    fontFamily: FONT_FAMILY.medium,
    textAlign: 'center',
    paddingVertical: SPACING.xs,
    fontVariant: ['tabular-nums'],
  },
});
