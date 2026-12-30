import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { type Href, router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  EnvelopeSimple,
  Eye,
  EyeSlash,
  Info,
  LockSimple,
  User,
} from 'phosphor-react-native';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { CurvedHeader } from '@/ui/components/CurvedHeader';
import { IconButton } from '@/ui/components/IconButton';
import {
  type FeedbackTone,
  MultichannelFeedback,
} from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import {
  SegmentedControl,
  type SegmentedOption,
} from '@/ui/components/SegmentedControl';
import { useAndroidKeyboardInset } from '@/ui/hooks/useAndroidKeyboardInset';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { authRepository } from '@/data/repositories/authRepository';
import { GUEST_MIGRATION_HINT } from '../authUseCases';
import {
  resolvePostAuthRoute,
  sanitizeReturnTo,
} from '../authNavigation';
import { AuthTextField } from '../components/AuthTextField';
import { OfflineNoticePill } from '../components/OfflineNoticePill';
import { useAuthActions } from '../useAuthActions';
import { ALIAS_MAX_LENGTH, type AuthValidationErrors } from '../validation';

type AuthMode = 'login' | 'register';

const HOLA_IMAGE = require('../../../../assets/media/Hola.webp');
const HOLA_ASPECT_RATIO = 875 / 1200;

const AUTH_MODE_OPTIONS: readonly SegmentedOption<AuthMode>[] = [
  { value: 'login', label: 'Entrar' },
  { value: 'register', label: 'Crear cuenta' },
];

interface FormBanner {
  tone: FeedbackTone;
  message: string;
}

export function EmailAuthScreen() {
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const cleanReturnTo = sanitizeReturnTo(returnTo);
  const postAuthRoute = resolvePostAuthRoute(cleanReturnTo);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { keyboardBottomInset, onContainerLayout } = useAndroidKeyboardInset({
    bottomInset: insets.bottom,
  });
  const emailInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const passwordInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const confirmPasswordInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const { colors, borderWidth, highContrast, scaleFont } = useAppTheme();
  const {
    loading,
    migrating,
    isOnline,
    loginWithEmail,
    registerWithEmail,
    requestPasswordReset,
    resendVerificationEmail,
  } = useAuthActions();

  const avatarWidth = Math.round(
    Math.min(
      Math.max(120, width * 0.48),
      height * 0.275 * HOLA_ASPECT_RATIO,
      220,
    ),
  );
  const avatarHeight = Math.round(avatarWidth / HOLA_ASPECT_RATIO);

  const [mode, setMode] = useState<AuthMode>('login');
  const [alias, setAlias] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [confirmPasswordError, setConfirmPasswordError] = useState<string | null>(
    null,
  );
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<AuthValidationErrors>({});
  const [banner, setBanner] = useState<FormBanner | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  // Estado del modal «¿Olvidó su contraseña?»
  const [resetVisible, setResetVisible] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetEmailError, setResetEmailError] = useState<string | undefined>(undefined);
  const [resetBanner, setResetBanner] = useState<FormBanner | null>(null);
  const [resetSending, setResetSending] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetCooldownSeconds, setResetCooldownSeconds] = useState(0);
  const resetLockRef = useRef(false);

  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState<string | null>(
    null,
  );
  const [resendSending, setResendSending] = useState(false);
  const [resendCooldownSeconds, setResendCooldownSeconds] = useState(0);
  const resendLockRef = useRef(false);

  const isBusy = loading || migrating || submitting;

  useEffect(() => {
    if (resetCooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setResetCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resetCooldownSeconds]);

  useEffect(() => {
    if (resendCooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setResendCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldownSeconds]);

  useEffect(() => {
    if (cleanReturnTo) {
      void authRepository.rememberPendingReturnTo(cleanReturnTo);
    }
  }, [cleanReturnTo]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/access');
    }
  };

  const handleModeChange = (nextMode: AuthMode) => {
    if (isBusy || submitLockRef.current) return;
    setMode(nextMode);
    setFieldErrors({});
    setConfirmPasswordError(null);
    setBanner(null);
    setPendingConfirmationEmail(null);
  };

  const clearFieldError = (field: keyof AuthValidationErrors) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (banner) {
      setBanner(null);
    }
  };

  const handleSubmit = async () => {
    if (isBusy || submitLockRef.current) return;
    submitLockRef.current = true;
    setFieldErrors({});
    setConfirmPasswordError(null);
    setBanner(null);
    const confirmMismatch =
      mode === 'register' && password !== confirmPassword;
    setSubmitting(true);

    try {
      const result =
        mode === 'login'
          ? await loginWithEmail({ email, password })
          : await registerWithEmail({ alias, email, password });

      if (result.status === 'authenticated') {
        setPendingConfirmationEmail(null);
        await authRepository.clearPendingReturnTo();
        router.replace(postAuthRoute as Href);
        return;
      }

      if (result.status === 'validation_error') {
        setFieldErrors(result.fieldErrors);
        if (confirmMismatch) {
          setConfirmPasswordError('Las contraseñas no coinciden.');
        }
        setBanner({ tone: 'error', message: result.message });
        return;
      }

      if (confirmMismatch) {
        setConfirmPasswordError('Las contraseñas no coinciden.');
        setBanner({
          tone: 'error',
          message: 'Las contraseñas no coinciden.',
        });
        return;
      }

      if (result.status === 'confirmation_required') {
        setPendingConfirmationEmail(email.trim().toLowerCase());
        setResendCooldownSeconds(60);
        setBanner({ tone: 'info', message: result.message });
        return;
      }

      if (result.status === 'offline') {
        setBanner({ tone: 'warning', message: result.message });
        return;
      }

      if (result.status === 'error') {
        setBanner({ tone: 'error', message: result.message });
      }
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleResendConfirmation = async () => {
    const targetEmail = (pendingConfirmationEmail ?? email).trim().toLowerCase();
    if (!targetEmail || resendSending || resendLockRef.current) return;
    if (resendCooldownSeconds > 0) return;
    resendLockRef.current = true;
    setResendSending(true);
    try {
      const result = await resendVerificationEmail(targetEmail);
      if (result.status === 'sent') {
        setResendCooldownSeconds(60);
        setBanner({ tone: 'success', message: result.message });
        return;
      }
      if (result.status === 'offline') {
        setBanner({ tone: 'warning', message: result.message });
        return;
      }
      if (result.status === 'error' || result.status === 'validation_error') {
        setBanner({ tone: 'error', message: result.message });
      }
    } finally {
      resendLockRef.current = false;
      setResendSending(false);
    }
  };

  const openPasswordResetModal = () => {
    if (isBusy || submitLockRef.current) return;
    setResetEmail(email.trim());
    setResetEmailError(undefined);
    setResetBanner(null);
    setResetSent(false);
    setResetVisible(true);
  };

  const handleSendPasswordReset = async () => {
    if (resetSending || resetLockRef.current) return;
    if (resetCooldownSeconds > 0) return;
    resetLockRef.current = true;
    setResetEmailError(undefined);
    setResetBanner(null);
    setResetSending(true);

    try {
      const result = await requestPasswordReset(resetEmail);

      if (result.status === 'sent') {
        setResetSent(true);
        setResetCooldownSeconds(60);
        setResetBanner({ tone: 'success', message: result.message });
        return;
      }

      if (result.status === 'validation_error') {
        setResetEmailError(result.fieldErrors.email ?? result.message);
        setResetBanner({ tone: 'error', message: result.message });
        return;
      }

      if (result.status === 'offline') {
        setResetBanner({ tone: 'warning', message: result.message });
        return;
      }

      if (result.status === 'error') {
        setResetBanner({ tone: 'error', message: result.message });
      }
    } finally {
      resetLockRef.current = false;
      setResetSending(false);
    }
  };

  return (
    <SafeAreaView
      onLayout={onContainerLayout}
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['bottom', 'left', 'right']}
    >
      <StatusBar style="light" />

      <CurvedHeader
        radius="root"
        style={{
          paddingTop: insets.top + SPACING.xs,
          paddingBottom: 0,
          paddingHorizontal: 0,
        }}
      >
        <View style={styles.headerRow}>
          <IconButton accessibilityLabel="Volver" onPress={handleBack}>
            <ArrowLeft size={24} color={colors.onHeader} weight="bold" />
          </IconButton>
          <Text
            numberOfLines={1}
            style={[
              styles.headerTitle,
              {
                color: colors.onHeader,
                fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
              },
            ]}
          >
            Cuenta con correo
          </Text>
        </View>

        <View style={styles.headerAvatarWrap}>
          <Image
            source={HOLA_IMAGE}
            style={{ width: avatarWidth, height: avatarHeight }}
            resizeMode="contain"
            accessibilityRole="image"
            accessibilityLabel="Personaje saludando con la seña de Hola en LSN"
          />
        </View>
      </CurvedHeader>

      <KeyboardAvoidingView
        style={[
          styles.flex,
          keyboardBottomInset > 0 ? { paddingBottom: keyboardBottomInset } : null,
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.formContainer}>
            <SegmentedControl
              options={AUTH_MODE_OPTIONS}
              selected={mode}
              onSelect={handleModeChange}
              disabled={isBusy}
            />

            {!isOnline ? (
              <OfflineNoticePill message="Sin conexión ahora: necesitas internet para entrar o crear cuenta." />
            ) : null}

            {banner ? (
              <MultichannelFeedback tone={banner.tone} message={banner.message} />
            ) : null}

            {pendingConfirmationEmail && mode === 'register' ? (
              <SecondaryButton
                label={
                  resendSending
                    ? 'Reenviando correo...'
                    : resendCooldownSeconds > 0
                      ? `Reenviar correo (${resendCooldownSeconds} s)`
                      : 'Reenviar correo de confirmación'
                }
                disabled={resendSending || resendCooldownSeconds > 0 || !isOnline}
                onPress={() => void handleResendConfirmation()}
              />
            ) : null}

            <View style={styles.fieldsStack}>
              {mode === 'register' ? (
                <AuthTextField
                  label="Nombre o alias"
                  value={alias}
                  onChangeText={(text) => {
                    setAlias(text);
                    clearFieldError('alias');
                  }}
                  placeholder="Tu nombre o alias"
                  maxLength={ALIAS_MAX_LENGTH}
                  autoCapitalize="words"
                  autoComplete="name"
                  textContentType="name"
                  returnKeyType="next"
                  onSubmitEditing={() => emailInputRef.current?.focus()}
                  editable={!isBusy}
                  error={fieldErrors.alias}
                  leftIcon={
                    <User size={20} color={colors.textSecondary} weight="regular" />
                  }
                />
              ) : null}

              <AuthTextField
                inputRef={emailInputRef}
                label="Correo electrónico"
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  clearFieldError('email');
                }}
                placeholder="correo@ejemplo.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="next"
                onSubmitEditing={() => passwordInputRef.current?.focus()}
                editable={!isBusy}
                error={fieldErrors.email}
                leftIcon={
                  <EnvelopeSimple
                    size={20}
                    color={colors.textSecondary}
                    weight="regular"
                  />
                }
              />

              <AuthTextField
                inputRef={passwordInputRef}
                label="Contraseña"
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  clearFieldError('password');
                  if (confirmPasswordError) setConfirmPasswordError(null);
                }}
                placeholder="Mínimo 6 caracteres"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete={mode === 'login' ? 'password' : 'new-password'}
                textContentType={mode === 'login' ? 'password' : 'newPassword'}
                returnKeyType={mode === 'register' ? 'next' : 'done'}
                onSubmitEditing={() => {
                  if (mode === 'register') {
                    confirmPasswordInputRef.current?.focus();
                  } else {
                    void handleSubmit();
                  }
                }}
                editable={!isBusy}
                error={fieldErrors.password}
                leftIcon={
                  <LockSimple
                    size={20}
                    color={colors.textSecondary}
                    weight="regular"
                  />
                }
                rightAccessory={
                  <IconButton
                    accessibilityLabel={
                      showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
                    }
                    onPress={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? (
                      <EyeSlash
                        size={20}
                        color={colors.textSecondary}
                        weight="regular"
                      />
                    ) : (
                      <Eye size={20} color={colors.textSecondary} weight="regular" />
                    )}
                  </IconButton>
                }
              />

              {mode === 'register' ? (
                <AuthTextField
                  inputRef={confirmPasswordInputRef}
                  label="Confirmar contraseña"
                  value={confirmPassword}
                  onChangeText={(text) => {
                    setConfirmPassword(text);
                    if (confirmPasswordError) setConfirmPasswordError(null);
                  }}
                  placeholder="Escribe la misma contraseña"
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType="done"
                  onSubmitEditing={() => void handleSubmit()}
                  editable={!isBusy}
                  error={confirmPasswordError ?? undefined}
                  leftIcon={
                    <LockSimple
                      size={20}
                      color={colors.textSecondary}
                      weight="regular"
                    />
                  }
                />
              ) : null}
            </View>

            {mode === 'login' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="¿Olvidó su contraseña?"
                disabled={isBusy}
                onPress={openPasswordResetModal}
                style={({ pressed }) => [
                  styles.forgotButton,
                  { opacity: pressed || isBusy ? 0.65 : 1 },
                ]}
              >
                <Text
                  style={[
                    styles.forgotText,
                    {
                      color: colors.secondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                      textDecorationLine: highContrast ? 'underline' : 'none',
                    },
                  ]}
                >
                  ¿Olvidó su contraseña?
                </Text>
              </Pressable>
            ) : (
              <View
                style={[
                  styles.migrationHintBox,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.border,
                    borderWidth,
                  },
                ]}
              >
                <Info size={18} color={colors.primary} weight="fill" />
                <Text
                  style={[
                    styles.migrationHintText,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  {GUEST_MIGRATION_HINT}
                </Text>
              </View>
            )}

            <PrimaryButton
              label={mode === 'login' ? 'Entrar' : 'Crear cuenta'}
              loading={submitting || migrating}
              disabled={isBusy}
              onPress={() => void handleSubmit()}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <BottomSheetModal
        visible={resetVisible}
        onClose={() => setResetVisible(false)}
        title="Recuperar contraseña"
      >
        <View style={styles.resetBody}>
          <Text
            style={[
              styles.resetDescription,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
              },
            ]}
          >
            Escribe tu correo registrado y te enviaremos un enlace para restablecer tu contraseña.
          </Text>

          {resetBanner ? (
            <MultichannelFeedback
              tone={resetBanner.tone}
              message={resetBanner.message}
            />
          ) : null}

          <AuthTextField
            label="Correo electrónico"
            value={resetEmail}
            onChangeText={(text) => {
              setResetEmail(text);
              setResetSent(false);
              if (resetEmailError) setResetEmailError(undefined);
              if (resetBanner) setResetBanner(null);
            }}
            placeholder="correo@ejemplo.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="send"
            onSubmitEditing={() => void handleSendPasswordReset()}
            editable={!resetSending}
            error={resetEmailError}
            leftIcon={
              <EnvelopeSimple
                size={20}
                color={colors.textSecondary}
                weight="regular"
              />
            }
          />

          <PrimaryButton
            label={
              resetSent
                ? 'Listo, volver a Entrar'
                : resetCooldownSeconds > 0
                  ? `Podrás reenviar en ${resetCooldownSeconds} s`
                  : 'Enviar enlace'
            }
            loading={resetSending}
            disabled={
              resetSending || (!resetSent && resetCooldownSeconds > 0)
            }
            onPress={() => {
              if (resetSent) {
                setResetVisible(false);
              } else if (resetCooldownSeconds <= 0) {
                void handleSendPasswordReset();
              }
            }}
          />
        </View>
      </BottomSheetModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRow: {
    minHeight: TOUCH_TARGET.topBarHeight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.xs,
    paddingRight: SPACING.lg,
    gap: SPACING.xs,
  },
  headerTitle: {
    flex: 1,
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'left',
  },
  headerAvatarWrap: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: -SPACING.xs,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  formContainer: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    gap: SPACING.lg,
  },
  fieldsStack: {
    gap: SPACING.md,
  },
  forgotButton: {
    minHeight: TOUCH_TARGET.minSize,
    alignSelf: 'flex-start',
    justifyContent: 'center',
    paddingVertical: SPACING.xs,
    paddingRight: SPACING.sm,
  },
  forgotText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  migrationHintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADII.card,
  },
  migrationHintText: {
    flex: 1,
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.compact,
  },
  resetBody: {
    gap: SPACING.md,
  },
  resetDescription: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
});
