import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { type Href, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  CaretRight,
  FilmStrip,
  GearSix,
  PencilSimple,
  SignOut,
} from 'phosphor-react-native';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import {
  CurvedTabBanner,
  TAB_BANNER_CONTROL_RADIUS,
} from '@/ui/components/CurvedTabBanner';
import { IconButton } from '@/ui/components/IconButton';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { TextField } from '@/ui/components/TextField';
import { useAndroidKeyboardInset } from '@/ui/hooks/useAndroidKeyboardInset';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { GuestLinkAccountSheet } from '../components/GuestLinkAccountSheet';
import { PROFILE_COPY } from '../constants/profileCopy';
import { useProfileData } from '../hooks/useProfileData';
import {
  buildStorageUsageSummary,
  formatDedicatedTime,
  validateProfileAlias,
} from '../utils/profileMetrics';

interface MenuRowProps {
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  onPress: () => void;
  tone?: 'default' | 'danger';
}

const MenuRow = memo(function MenuRow({
  title,
  subtitle,
  icon,
  onPress,
  tone = 'default',
}: MenuRowProps) {
  const { colors, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const [focused, setFocused] = useState(false);
  const isDanger = tone === 'danger';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={() => {
        triggerSelectionHaptic();
        onPress();
      }}
      style={({ pressed }) => [
        styles.menuRow,
        {
          borderColor: focused ? colors.primary : 'transparent',
          borderWidth: 2,
          backgroundColor: focused ? colors.primarySoft : colors.surface,
          opacity: pressed ? 0.78 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.menuIconCircle,
          { backgroundColor: isDanger ? colors.errorSoft : colors.primarySoft },
        ]}
      >
        {icon}
      </View>
      <View style={styles.menuTextCol}>
        <Text
          maxFontSizeMultiplier={1.35}
          style={[
            styles.menuTitle,
            {
              color: isDanger ? colors.error : colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
            },
          ]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            maxFontSizeMultiplier={1.35}
            style={[
              styles.menuSubtitle,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              },
            ]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      <CaretRight
        size={18}
        color={isDanger ? colors.error : colors.textSecondary}
        weight="bold"
      />
    </Pressable>
  );
});

interface ProfileBannerPillProps {
  label: string;
  icon?: React.ReactNode;
  accessibilityLabel?: string;
  onPress?: () => void;
}

const ProfileBannerPill = memo(function ProfileBannerPill({
  label,
  icon,
  accessibilityLabel,
  onPress,
}: ProfileBannerPillProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [focused, setFocused] = useState(false);

  const content = (
    <>
      {icon}
      <Text
        numberOfLines={1}
        style={[
          styles.bannerPillText,
          {
            color: colors.onHeader,
            fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'button'),
          },
        ]}
      >
        {label}
      </Text>
    </>
  );

  const baseStyle = [
    styles.bannerPill,
    {
      backgroundColor: colors.headerGlassBg,
      borderColor: focused ? colors.onHeader : colors.headerGlassBorder,
      borderWidth: focused ? Math.max(borderWidth, 2) : borderWidth,
    },
  ];

  if (!onPress) {
    return <View style={baseStyle}>{content}</View>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={() => {
        triggerSelectionHaptic();
        onPress();
      }}
      style={({ pressed }) => [baseStyle, { opacity: pressed ? 0.82 : 1 }]}
    >
      {content}
    </Pressable>
  );
});

/**
 * Pantalla 5.0 — Mi Perfil (Módulo 5).
 * Cabecera curva con avatar, alias/correo y acceso a Ajustes; banner voluntario
 * para invitados; 3 métricas reales; lista agrupada y cierre de sesión seguro.
 */
export function ProfileScreen() {
  const { colors, borderWidth, textScale, scaleFont } = useAppTheme();
  const { keyboardBottomInset, onContainerLayout } = useAndroidKeyboardInset({
    bottomInset: 0,
  });
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const maxContentWidth =
    windowWidth >= 600 || windowWidth > windowHeight ? 720 : 460;

  const {
    isAuth,
    isGuest,
    displayName,
    secondaryLabel,
    initials,
    metrics,
    cacheUsedBytes,
    cacheMaxBytes,
    pendingQueueCount,
    needsReauth,
    updateAlias,
    signOut,
  } = useProfileData();

  const [guestSheetVisible, setGuestSheetVisible] = useState(false);
  const [editingAlias, setEditingAlias] = useState(false);
  const [aliasInput, setAliasInput] = useState(displayName);
  const [aliasError, setAliasError] = useState<string | null>(null);
  const [aliasSavedNotice, setAliasSavedNotice] = useState<string | null>(null);
  const [aliasSaving, setAliasSaving] = useState(false);
  const [discardConfirm, setDiscardConfirm] = useState(false);
  const aliasLockRef = useRef(false);

  const [signOutExpanded, setSignOutExpanded] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const signOutLockRef = useRef(false);

  useEffect(() => {
    if (!editingAlias) {
      setAliasInput(displayName);
    }
  }, [displayName, editingAlias]);

  useEffect(() => {
    if (!isAuth) {
      setEditingAlias(false);
      setAliasError(null);
      setAliasSavedNotice(null);
    }
  }, [isAuth]);

  const storageUsage = buildStorageUsageSummary(cacheUsedBytes, cacheMaxBytes);

  const handleOpenSettings = useCallback(() => {
    router.push('/settings' as Href);
  }, []);

  const handleOpenVideosSettings = useCallback(() => {
    router.push('/settings?section=videos' as Href);
  }, []);

  const normalizedAliasInput = validateProfileAlias(aliasInput).normalized;
  const aliasIsDirty = normalizedAliasInput !== displayName;

  const handleStartEditAlias = useCallback(() => {
    setAliasInput(displayName);
    setAliasError(null);
    setAliasSavedNotice(null);
    setDiscardConfirm(false);
    setEditingAlias(true);
  }, [displayName]);

  const handleCancelEditAlias = useCallback(() => {
    if (aliasIsDirty && !discardConfirm) {
      setDiscardConfirm(true);
      setAliasError(PROFILE_COPY.alias.discardConfirm);
      return;
    }
    setEditingAlias(false);
    setAliasInput(displayName);
    setAliasError(null);
    setDiscardConfirm(false);
  }, [aliasIsDirty, discardConfirm, displayName]);

  const handleSaveAlias = useCallback(async () => {
    if (aliasLockRef.current || aliasSaving || !aliasIsDirty) return;
    const validation = validateProfileAlias(aliasInput);
    if (!validation.isValid) {
      setAliasError(validation.error ?? PROFILE_COPY.alias.emptyError);
      return;
    }
    aliasLockRef.current = true;
    setAliasSaving(true);
    setAliasError(null);
    setAliasSavedNotice(null);
    setDiscardConfirm(false);
    try {
      await updateAlias(validation.normalized);
      setAliasInput(validation.normalized);
      setEditingAlias(false);
      setAliasSavedNotice(PROFILE_COPY.alias.saved);
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message.trim() : '';
      setAliasError(rawMessage || PROFILE_COPY.alias.saveError);
    } finally {
      aliasLockRef.current = false;
      setAliasSaving(false);
    }
  }, [aliasInput, aliasIsDirty, aliasSaving, updateAlias]);

  const handleRequestSignOut = useCallback(() => {
    if (signingOut) return;
    setSignOutError(null);
    setSignOutExpanded((prev) => !prev);
  }, [signingOut]);

  const handleCancelSignOut = useCallback(() => {
    setSignOutExpanded(false);
    setSignOutError(null);
  }, []);

  const handleConfirmSignOut = useCallback(async () => {
    if (signOutLockRef.current || signingOut) return;
    signOutLockRef.current = true;
    setSigningOut(true);
    setSignOutError(null);
    try {
      await signOut();
      router.replace('/(auth)/access' as Href);
    } catch {
      setSignOutError(
        'No pudimos cerrar la sesión en este momento. Inténtalo de nuevo.',
      );
      setSigningOut(false);
      signOutLockRef.current = false;
    }
  }, [signOut, signingOut]);

  const stackMetrics = windowWidth < 340 || textScale === 'EXTRA_GRANDE';

  const metricItems = [
    {
      key: 'mastered',
      label: PROFILE_COPY.metrics.mastered,
      value: String(metrics.masteredSigns),
    },
    {
      key: 'days',
      label: PROFILE_COPY.metrics.days,
      value: String(metrics.streakDays),
    },
    {
      key: 'time',
      label: PROFILE_COPY.metrics.time,
      value: formatDedicatedTime(metrics.totalSeconds),
    },
  ] as const;

  return (
    <SafeAreaView
      onLayout={onContainerLayout}
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['left', 'right']}
    >
      <StatusBar style="light" />
      <CurvedTabBanner
        row1={
          <View style={styles.headerRow}>
            <View
              style={[
                styles.avatar,
                {
                  backgroundColor: colors.headerGlassBg,
                  borderColor: colors.headerGlassBorder,
                  borderWidth,
                },
              ]}
            >
              <Text maxFontSizeMultiplier={1.35}
                style={[
                  styles.avatarText,
                  {
                    color: colors.onHeader,
                    fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'h1'),
                  },
                ]}
              >
                {initials}
              </Text>
            </View>

            <View style={styles.headerTextCol}>
              <Text maxFontSizeMultiplier={1.35}
                accessibilityRole="header"
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[
                  styles.headerName,
                  {
                    color: colors.onHeader,
                    fontSize: scaleFont(BASE_FONT_SIZES.h1Onboarding, 'h1'),
                  },
                ]}
              >
                {displayName}
              </Text>
              <Text maxFontSizeMultiplier={1.35}
                numberOfLines={2}
                style={[
                  styles.headerSecondary,
                  {
                    color: colors.headerSubtleText,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {secondaryLabel}
              </Text>
            </View>

            <IconButton
              accessibilityLabel="Abrir ajustes y preferencias"
              onPress={handleOpenSettings}
              style={[
                styles.settingsButton,
                {
                  backgroundColor: colors.headerGlassBg,
                  borderColor: colors.headerGlassBorder,
                  borderWidth,
                },
              ]}
            >
              <GearSix size={22} color={colors.onHeader} weight="regular" />
            </IconButton>
          </View>
        }
        row2={
          isAuth ? (
            editingAlias ? (
              <ProfileBannerPill label="Editando nombre visible" />
            ) : (
              <ProfileBannerPill
                label={PROFILE_COPY.alias.edit}
                accessibilityLabel={PROFILE_COPY.alias.edit}
                onPress={handleStartEditAlias}
                icon={
                  <PencilSimple
                    size={18}
                    color={colors.onHeader}
                    weight="regular"
                  />
                }
              />
            )
          ) : (
            <ProfileBannerPill label="Sesión de invitado" />
          )
        }
      />

      <KeyboardAvoidingView
        style={[
          styles.flexOne,
          keyboardBottomInset > 0 ? { paddingBottom: keyboardBottomInset } : null,
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}
        >
          <View style={[styles.body, { maxWidth: maxContentWidth }]}>
          {needsReauth ? (
            <MultichannelFeedback
              tone="info"
              message="Tu sesión en la nube necesita volver a iniciarse cuando tengas internet. Tu avance local sigue seguro en este teléfono."
            />
          ) : null}
          {isAuth && editingAlias ? (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderWidth,
                },
              ]}
            >
              <View style={styles.aliasForm}>
                <TextField
                  label={PROFILE_COPY.alias.label}
                  value={aliasInput}
                  onChangeText={(text) => {
                    setAliasInput(text);
                    setDiscardConfirm(false);
                    if (aliasError) setAliasError(null);
                    if (aliasSavedNotice) setAliasSavedNotice(null);
                  }}
                  error={aliasError ?? undefined}
                  editable={!aliasSaving}
                  maxLength={40}
                  autoCapitalize="words"
                  autoComplete="name"
                  returnKeyType="done"
                  onSubmitEditing={() => {
                    void handleSaveAlias();
                  }}
                  placeholder={PROFILE_COPY.alias.placeholder}
                />
                <View style={styles.aliasButtonsRow}>
                  <PrimaryButton
                    label={PROFILE_COPY.alias.save}
                    onPress={() => {
                      void handleSaveAlias();
                    }}
                    loading={aliasSaving}
                    disabled={aliasSaving || !aliasIsDirty}
                    style={styles.aliasFormButton}
                  />
                  <SecondaryButton
                    label={PROFILE_COPY.alias.cancel}
                    onPress={handleCancelEditAlias}
                    disabled={aliasSaving}
                    style={styles.aliasFormButton}
                  />
                </View>
              </View>
            </View>
          ) : null}

          {aliasSavedNotice && !editingAlias ? (
            <Text maxFontSizeMultiplier={1.35}
              accessibilityLiveRegion="polite"
              style={[
                styles.savedNotice,
                {
                  color: colors.success,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              {aliasSavedNotice}
            </Text>
          ) : null}

          {isGuest ? (
            <View
              style={[
                styles.guestBanner,
                {
                  backgroundColor: colors.secondarySoft,
                  borderColor: colors.secondaryBorder,
                  borderWidth,
                },
              ]}
            >
              <Text maxFontSizeMultiplier={1.35}
                accessibilityRole="header"
                style={[
                  styles.guestTitle,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                  },
                ]}
              >
                {PROFILE_COPY.guestBanner.title}
              </Text>
              <Text maxFontSizeMultiplier={1.35}
                style={[
                  styles.guestMessage,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                  },
                ]}
              >
                {PROFILE_COPY.guestBanner.message}
              </Text>
              <PrimaryButton
                label={PROFILE_COPY.guestBanner.cta}
                onPress={() => setGuestSheetVisible(true)}
                style={styles.guestAction}
              />
            </View>
          ) : null}

          <View
            style={[
              styles.metricsCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth,
              },
            ]}
          >
            <View
              style={[
                styles.metricsRow,
                stackMetrics && styles.metricsColumn,
              ]}
            >
              {metricItems.map((item, index) => (
                <React.Fragment key={item.key}>
                  {index > 0 ? (
                    <View
                      style={
                        stackMetrics
                          ? [
                              styles.metricDividerHorizontal,
                              { backgroundColor: colors.border },
                            ]
                          : [
                              styles.metricDividerVertical,
                              { backgroundColor: colors.border },
                            ]
                      }
                    />
                  ) : null}
                  <View
                    accessible
                    accessibilityLabel={`${item.label}: ${item.value}`}
                    style={[
                      styles.metricCell,
                      stackMetrics && styles.metricCellStacked,
                    ]}
                  >
                    <Text maxFontSizeMultiplier={1.35}
                      numberOfLines={2}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                      style={[
                        styles.metricLabel,
                        {
                          color: colors.textSecondary,
                          fontSize: scaleFont(
                            BASE_FONT_SIZES.label + 1,
                            'label',
                          ),
                        },
                      ]}
                    >
                      {item.label}
                    </Text>
                    <Text maxFontSizeMultiplier={1.35}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                      style={[
                        styles.metricValue,
                        {
                          color: colors.primary,
                          fontSize: scaleFont(
                            BASE_FONT_SIZES.splashWordmark,
                            'h1',
                          ),
                        },
                      ]}
                    >
                      {item.value}
                    </Text>
                  </View>
                </React.Fragment>
              ))}
            </View>
            <Text maxFontSizeMultiplier={1.35}
              style={[
                styles.metricsNote,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {PROFILE_COPY.metrics.note}
            </Text>
            {metrics.masteredSigns === 0 && metrics.totalSeconds > 0 ? (
              <Text
                maxFontSizeMultiplier={1.35}
                onPress={() => router.navigate('/(tabs)/practice' as Href)}
                accessibilityRole="link"
                style={[
                  styles.metricsNote,
                  {
                    color: colors.primary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    fontFamily: FONT_FAMILY.semiBold,
                    marginTop: SPACING.xs,
                  },
                ]}
              >
                {PROFILE_COPY.metrics.cameraHint}
              </Text>
            ) : null}
          </View>

          <View
            style={[
              styles.menuCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth,
              },
            ]}
          >
            <MenuRow
              title={PROFILE_COPY.menu.settings}
              subtitle={PROFILE_COPY.menu.settingsSubtitle}
              icon={<GearSix size={20} color={colors.primary} weight="regular" />}
              onPress={handleOpenSettings}
            />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <MenuRow
              title={PROFILE_COPY.menu.videos}
              subtitle={PROFILE_COPY.menu.videosUsageTemplate
                .replace('{used}', storageUsage.usedLabel)
                .replace('{max}', storageUsage.maxLabel)}
              icon={<FilmStrip size={20} color={colors.primary} weight="regular" />}
              onPress={handleOpenVideosSettings}
            />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <MenuRow
              title={
                isAuth
                  ? PROFILE_COPY.menu.signOut
                  : PROFILE_COPY.menu.signOutGuest
              }
              subtitle={
                isAuth
                  ? PROFILE_COPY.menu.signOutAuthSubtitle
                  : PROFILE_COPY.menu.signOutGuestSubtitle
              }
              icon={
                <SignOut
                  size={20}
                  color={colors.error}
                  weight="regular"
                />
              }
              onPress={handleRequestSignOut}
              tone="danger"
            />
          </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <BottomSheetModal
        visible={signOutExpanded}
        onClose={handleCancelSignOut}
        title={
          isAuth ? PROFILE_COPY.menu.signOut : PROFILE_COPY.menu.signOutGuest
        }
        footer={
          <View style={styles.signOutActions}>
            <PrimaryButton
              label={
                isAuth
                  ? PROFILE_COPY.signOut.confirmAction
                  : PROFILE_COPY.signOut.confirmGuestAction
              }
              onPress={() => {
                void handleConfirmSignOut();
              }}
              loading={signingOut}
              disabled={signingOut}
              style={styles.signOutButton}
            />
            <SecondaryButton
              label={PROFILE_COPY.signOut.cancel}
              onPress={handleCancelSignOut}
              disabled={signingOut}
              style={styles.signOutButton}
            />
          </View>
        }
      >
        <View style={styles.signOutContent}>
          {pendingQueueCount > 0 ? (
            <MultichannelFeedback
              tone="warning"
              message={PROFILE_COPY.signOut.pendingWarning}
            />
          ) : null}
          <Text
            maxFontSizeMultiplier={1.35}
            style={[
              styles.confirmQuestion,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
              },
            ]}
          >
            {isAuth
              ? PROFILE_COPY.signOut.confirmAuth
              : PROFILE_COPY.signOut.confirmGuest}
          </Text>
          {signOutError ? (
            <MultichannelFeedback tone="error" message={signOutError} />
          ) : null}
        </View>
      </BottomSheetModal>

      <GuestLinkAccountSheet
        visible={guestSheetVisible}
        onClose={() => setGuestSheetVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  headerRow: {
    minHeight: TOUCH_TARGET.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 2,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerPill: {
    minHeight: 48,
    borderRadius: TAB_BANNER_CONTROL_RADIUS,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs + 2,
  },
  bannerPillText: {
    fontFamily: FONT_FAMILY.semiBold,
    flexShrink: 1,
  },
  avatarText: {
    fontFamily: FONT_FAMILY.bold,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  headerName: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  headerSecondary: {
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.compact,
  },
  settingsButton: {
    borderRadius: RADII.pill,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: SPACING.xxl,
  },
  body: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    gap: SPACING.lg,
  },
  card: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  aliasForm: {
    gap: SPACING.sm,
  },
  aliasButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  aliasFormButton: {
    flexGrow: 1,
    minHeight: TOUCH_TARGET.primaryButtonHeight,
  },
  savedNotice: {
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.compact,
  },
  guestBanner: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  guestTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  guestMessage: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  guestAction: {
    minHeight: TOUCH_TARGET.primaryButtonHeight,
    marginTop: SPACING.xs,
  },
  metricsCard: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: SPACING.sm,
  },
  metricsColumn: {
    flexDirection: 'column',
  },
  metricCell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.xs,
  },
  metricCellStacked: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flex: 0,
    width: '100%',
  },
  metricLabel: {
    fontFamily: FONT_FAMILY.medium,
    textAlign: 'center',
    flexShrink: 1,
  },
  metricValue: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.title,
    fontVariant: ['tabular-nums'],
  },
  metricDividerVertical: {
    width: 1,
    alignSelf: 'stretch',
    marginVertical: SPACING.xs,
  },
  metricDividerHorizontal: {
    height: 1,
    width: '100%',
    marginVertical: SPACING.sm,
  },
  metricsNote: {
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.compact,
  },
  menuCard: {
    borderRadius: RADII.cardLarge,
    overflow: 'hidden',
  },
  menuRow: {
    minHeight: 64,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    borderRadius: RADII.card,
  },
  menuIconCircle: {
    width: 38,
    height: 38,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  menuTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    lineHeight: LINE_HEIGHTS.body,
  },
  menuSubtitle: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.compact,
  },
  divider: {
    height: 1,
    marginHorizontal: SPACING.md,
  },
  signOutContent: {
    gap: SPACING.sm,
  },
  signOutActions: {
    gap: SPACING.sm,
  },
  confirmQuestion: {
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.body,
  },
  signOutButton: {
    minHeight: TOUCH_TARGET.primaryButtonHeight,
  },
});
