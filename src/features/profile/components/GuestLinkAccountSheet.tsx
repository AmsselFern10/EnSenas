import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { type Href, router } from 'expo-router';
import {
  EnvelopeSimple,
  Eye,
  EyeSlash,
  GoogleLogo,
  LockSimple,
  User,
} from 'phosphor-react-native';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { IconButton } from '@/ui/components/IconButton';
import { MultichannelFeedback, type FeedbackTone } from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import {
  SegmentedControl,
  type SegmentedOption,
} from '@/ui/components/SegmentedControl';
import { TextField } from '@/ui/components/TextField';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  buildEmailAuthHref,
  useAuthActions,
  type AuthValidationErrors,
} from '@/features/auth';
import { PROFILE_COPY } from '../constants/profileCopy';

type LinkMode = 'login' | 'register';
type BannerTone = FeedbackTone;

interface BannerState {
  tone: BannerTone;
  message: string;
}

const MODE_OPTIONS: readonly SegmentedOption<LinkMode>[] = [
  { value: 'login', label: PROFILE_COPY.linkSheet.loginTab },
  { value: 'register', label: PROFILE_COPY.linkSheet.registerTab },
];

export interface GuestLinkAccountSheetProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * Hoja inferior para vincular la sesión de invitado con correo o Google.
 * Reutiliza los casos de uso de autenticación existentes, que disparan la
 * migración idempotente del progreso local al iniciar sesión.
 */
export function GuestLinkAccountSheet({
  visible,
  onClose,
}: GuestLinkAccountSheetProps) {
  const { colors, scaleFont } = useAppTheme();
  const { loading, migrating, loginWithEmail, registerWithEmail, continueWithGoogle } =
    useAuthActions();

  const [mode, setMode] = useState<LinkMode>('login');
  const [alias, setAlias] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<AuthValidationErrors>({});
  const [banner, setBanner] = useState<BannerState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const actionLockRef = useRef(false);
  const emailInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const passwordInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const isBusy = loading || migrating || submitting;

  useEffect(() => {
    if (!visible) {
      actionLockRef.current = false;
      setFieldErrors({});
      setBanner(null);
      setSubmitting(false);
      setShowPassword(false);
    }
  }, [visible]);

  const handleModeChange = useCallback(
    (nextMode: LinkMode) => {
      if (isBusy || actionLockRef.current) return;
      setMode(nextMode);
      setFieldErrors({});
      setBanner(null);
    },
    [isBusy],
  );

  const handleSubmit = useCallback(async () => {
    if (isBusy || actionLockRef.current) return;
    actionLockRef.current = true;
    setFieldErrors({});
    setBanner(null);
    setSubmitting(true);

    try {
      const result =
        mode === 'login'
          ? await loginWithEmail({ email, password })
          : await registerWithEmail({ alias, email, password });

      if (result.status === 'authenticated') {
        setBanner({
          tone: 'success',
          message: 'Cuenta vinculada. Tu avance se conservará en la nube.',
        });
        onClose();
        return;
      }
      if (result.status === 'validation_error') {
        setFieldErrors(result.fieldErrors);
        setBanner({ tone: 'error', message: result.message });
        return;
      }
      if (result.status === 'confirmation_required') {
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
      actionLockRef.current = false;
      setSubmitting(false);
    }
  }, [
    alias,
    email,
    isBusy,
    loginWithEmail,
    mode,
    onClose,
    password,
    registerWithEmail,
  ]);

  const handleGoogle = useCallback(async () => {
    if (isBusy || actionLockRef.current) return;
    actionLockRef.current = true;
    setBanner(null);
    setSubmitting(true);
    try {
      const result = await continueWithGoogle();
      if (result.status === 'authenticated') {
        setBanner({
          tone: 'success',
          message: 'Cuenta vinculada. Tu avance se conservará en la nube.',
        });
        onClose();
      } else if (result.status === 'cancelled') {
        setBanner({
          tone: 'info',
          message: result.message || PROFILE_COPY.linkSheet.googleCancelled,
        });
      } else if (result.status === 'offline') {
        setBanner({ tone: 'warning', message: result.message });
      } else if (result.status === 'error') {
        setBanner({ tone: 'error', message: result.message });
      }
    } finally {
      actionLockRef.current = false;
      setSubmitting(false);
    }
  }, [continueWithGoogle, isBusy, onClose]);

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title={PROFILE_COPY.linkSheet.title}
    >
      <View style={styles.container}>
        <Text
          maxFontSizeMultiplier={1.35}
          style={[
            styles.subtitle,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
            },
          ]}
        >
          {PROFILE_COPY.linkSheet.subtitle}
        </Text>

        <SegmentedControl
          options={MODE_OPTIONS}
          selected={mode}
          onSelect={handleModeChange}
          disabled={isBusy}
        />

        {mode === 'register' ? (
          <TextField
            label={PROFILE_COPY.linkSheet.aliasLabel}
            value={alias}
            onChangeText={(text) => {
              setAlias(text);
              if (fieldErrors.alias) {
                setFieldErrors((prev) => ({ ...prev, alias: undefined }));
              }
            }}
            error={fieldErrors.alias}
            leftIcon={<User size={18} color={colors.textSecondary} weight="regular" />}
            autoCapitalize="words"
            autoComplete="name"
            returnKeyType="next"
            onSubmitEditing={() => emailInputRef.current?.focus()}
            editable={!isBusy}
            placeholder={PROFILE_COPY.linkSheet.aliasPlaceholder}
          />
        ) : null}

        <TextField
          inputRef={emailInputRef}
          label={PROFILE_COPY.linkSheet.emailLabel}
          value={email}
          onChangeText={(text) => {
            setEmail(text);
            if (fieldErrors.email) {
              setFieldErrors((prev) => ({ ...prev, email: undefined }));
            }
          }}
          error={fieldErrors.email}
          leftIcon={
            <EnvelopeSimple
              size={18}
              color={colors.textSecondary}
              weight="regular"
            />
          }
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          returnKeyType="next"
          onSubmitEditing={() => passwordInputRef.current?.focus()}
          editable={!isBusy}
          placeholder={PROFILE_COPY.linkSheet.emailPlaceholder}
        />

        <TextField
          inputRef={passwordInputRef}
          label={PROFILE_COPY.linkSheet.passwordLabel}
          value={password}
          onChangeText={(text) => {
            setPassword(text);
            if (fieldErrors.password) {
              setFieldErrors((prev) => ({ ...prev, password: undefined }));
            }
          }}
          error={fieldErrors.password}
          leftIcon={<LockSimple size={18} color={colors.textSecondary} weight="regular" />}
          rightAccessory={
            <IconButton
              accessibilityLabel={
                showPassword
                  ? PROFILE_COPY.linkSheet.hidePassword
                  : PROFILE_COPY.linkSheet.showPassword
              }
              onPress={() => setShowPassword((prev) => !prev)}
              disabled={isBusy}
            >
              {showPassword ? (
                <EyeSlash size={20} color={colors.textSecondary} weight="regular" />
              ) : (
                <Eye size={20} color={colors.textSecondary} weight="regular" />
              )}
            </IconButton>
          }
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          returnKeyType="done"
          onSubmitEditing={() => {
            void handleSubmit();
          }}
          editable={!isBusy}
          placeholder={PROFILE_COPY.linkSheet.passwordPlaceholder}
        />

        {mode === 'login' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="¿Olvidó su contraseña?"
            disabled={isBusy}
            onPress={() => {
              onClose();
              router.push(buildEmailAuthHref() as Href);
            }}
            style={styles.forgotButton}
          >
            <Text
              maxFontSizeMultiplier={1.35}
              style={[
                styles.forgotText,
                {
                  color: colors.secondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              ¿Olvidó su contraseña?
            </Text>
          </Pressable>
        ) : null}

        {banner ? (
          <MultichannelFeedback tone={banner.tone} message={banner.message} />
        ) : null}

        <PrimaryButton
          label={
            mode === 'login'
              ? PROFILE_COPY.linkSheet.submitLogin
              : PROFILE_COPY.linkSheet.submitRegister
          }
          onPress={() => {
            void handleSubmit();
          }}
          loading={submitting}
          disabled={isBusy}
          style={styles.actionButton}
        />

        <View style={styles.separatorRow}>
          <View style={[styles.line, { backgroundColor: colors.border }]} />
          <Text
            maxFontSizeMultiplier={1.35}
            style={[
              styles.separatorText,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            o
          </Text>
          <View style={[styles.line, { backgroundColor: colors.border }]} />
        </View>

        <SecondaryButton
          label={PROFILE_COPY.linkSheet.google}
          onPress={() => {
            void handleGoogle();
          }}
          disabled={isBusy}
          style={styles.actionButton}
          icon={<GoogleLogo size={18} color={colors.textPrimary} weight="bold" />}
        />
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: SPACING.md,
    paddingBottom: SPACING.xs,
  },
  subtitle: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  actionButton: {
    minHeight: 52,
  },
  separatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  line: {
    flex: 1,
    height: 1,
  },
  separatorText: {
    fontFamily: FONT_FAMILY.medium,
  },
  forgotButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  forgotText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
});
