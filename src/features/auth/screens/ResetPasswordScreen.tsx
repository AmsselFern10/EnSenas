import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Linking from 'expo-linking';
import { type Href, router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, CheckCircle, Eye, EyeSlash, LockSimple } from 'phosphor-react-native';
import { CurvedHeader } from '@/ui/components/CurvedHeader';
import { IconButton } from '@/ui/components/IconButton';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAndroidKeyboardInset } from '@/ui/hooks/useAndroidKeyboardInset';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { buildEmailAuthHref } from '../authNavigation';
import { AuthTextField } from '../components/AuthTextField';
import { usePasswordRecovery } from '../usePasswordRecovery';

type RecoveryStatus = 'checking' | 'ready' | 'invalid' | 'success';

function buildRecoveryUrl(
  initialUrl: string | null,
  params: Record<string, string | undefined>,
): string {
  if (initialUrl && initialUrl.includes('/reset-password')) {
    return initialUrl;
  }
  const query = new URLSearchParams();
  for (const key of [
    'code',
    'access_token',
    'refresh_token',
    'token_hash',
    'type',
    'error',
    'error_description',
  ]) {
    const value = params[key];
    if (typeof value === 'string' && value.length > 0) {
      query.set(key, value);
    }
  }
  if (query.toString().length > 0) {
    return `ensenas://reset-password?${query.toString()}`;
  }
  return initialUrl && /[?#](code|access_token|token_hash)=/.test(initialUrl)
    ? initialUrl
    : '';
}

export function ResetPasswordScreen() {
  const params = useLocalSearchParams<{
    code?: string;
    access_token?: string;
    refresh_token?: string;
    token_hash?: string;
    type?: string;
    error?: string;
    error_description?: string;
  }>();
  const { colors, isDark, scaleFont } = useAppTheme();
  const { establishing, updating, error, establishFromUrl, updatePassword } =
    usePasswordRecovery();
  const [status, setStatus] = useState<RecoveryStatus>('checking');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const handledUrlRef = useRef<string | null>(null);

  const handleRecoveryUrl = useCallback(
    async (rawUrl: string) => {
      const cleanUrl = rawUrl.trim();
      if (!cleanUrl || handledUrlRef.current === cleanUrl) {
        return;
      }
      handledUrlRef.current = cleanUrl;
      setStatus('checking');
      const ready = await establishFromUrl(cleanUrl);
      setStatus(ready ? 'ready' : 'invalid');
    },
    [establishFromUrl],
  );

  useEffect(() => {
    let active = true;

    const subscription = Linking.addEventListener('url', ({ url }) => {
      if (!active || !url) return;
      if (url.includes('/reset-password') || /[?#](code|access_token|token_hash)=/.test(url)) {
        void handleRecoveryUrl(url);
      }
    });

    void (async () => {
      const initialUrl = await Linking.getInitialURL().catch(() => null);
      if (!active) return;
      const url = buildRecoveryUrl(initialUrl, {
        code: typeof params.code === 'string' ? params.code : undefined,
        access_token:
          typeof params.access_token === 'string' ? params.access_token : undefined,
        refresh_token:
          typeof params.refresh_token === 'string' ? params.refresh_token : undefined,
        token_hash:
          typeof params.type === 'string' && params.type === 'recovery'
            ? params.token_hash
            : undefined,
        type: typeof params.type === 'string' ? params.type : undefined,
        error: typeof params.error === 'string' ? params.error : undefined,
        error_description:
          typeof params.error_description === 'string'
            ? params.error_description
            : undefined,
      });
      await handleRecoveryUrl(url);
    })();

    return () => {
      active = false;
      subscription.remove();
    };
  }, [
    handleRecoveryUrl,
    params.access_token,
    params.code,
    params.error,
    params.error_description,
    params.refresh_token,
    params.token_hash,
    params.type,
  ]);

  const handleBackToLogin = useCallback(() => {
    router.replace(buildEmailAuthHref() as Href);
  }, []);

  const handleSubmit = useCallback(async () => {
    const ok = await updatePassword(password, confirmation);
    if (ok) {
      setPassword('');
      setConfirmation('');
      setStatus('success');
    }
  }, [confirmation, password, updatePassword]);

  const insets = useSafeAreaInsets();
  const { keyboardBottomInset, onContainerLayout } = useAndroidKeyboardInset({
    bottomInset: insets.bottom,
  });
  const confirmInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const loading = status === 'checking' || establishing;
  const heading =
    status === 'success'
      ? 'Contraseña actualizada'
      : status === 'invalid'
        ? 'Enlace no disponible'
        : 'Crea una nueva contraseña';

  return (
    <SafeAreaView
      onLayout={onContainerLayout}
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['bottom', 'left', 'right']}
    >
      <StatusBar style="light" />
      <CurvedHeader radius="root" style={styles.header}>
        <View style={styles.headerRow}>
          <IconButton
            accessibilityLabel="Volver al inicio de sesión"
            onPress={handleBackToLogin}
          >
            <ArrowLeft size={24} color={colors.onHeader} weight="bold" />
          </IconButton>
          <Text
            style={[
              styles.headerTitle,
              { color: colors.onHeader, fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar') },
            ]}
          >
            Recuperar contraseña
          </Text>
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
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.content}>
            <Text
              accessibilityRole="header"
              style={[
                styles.heading,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.h1Onboarding, 'h1'),
                },
              ]}
            >
              {heading}
            </Text>

            {loading ? (
              <Text
                style={[
                  styles.description,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                  },
                ]}
              >
                Validando el enlace de recuperación...
              </Text>
            ) : null}

            {status === 'invalid' ? (
              <>
                <MultichannelFeedback
                  tone="warning"
                  message={
                    error ??
                    'El enlace de recuperación no es válido o expiró. Solicita uno nuevo.'
                  }
                />
                <SecondaryButton
                  label="Volver a iniciar sesión"
                  onPress={handleBackToLogin}
                />
              </>
            ) : null}

            {status === 'success' ? (
              <>
                <View style={styles.successRow}>
                  <CheckCircle size={28} color={colors.success} weight="fill" />
                  <Text
                    style={[
                      styles.description,
                      {
                        color: colors.textPrimary,
                        fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                      },
                    ]}
                  >
                    Ya puedes iniciar sesión con tu nueva contraseña.
                  </Text>
                </View>
                <PrimaryButton label="Iniciar sesión" onPress={handleBackToLogin} />
              </>
            ) : null}

            {status === 'ready' ? (
              <>
                {error ? <MultichannelFeedback tone="error" message={error} /> : null}
                <Text
                  style={[
                    styles.description,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                    },
                  ]}
                >
                  Elige una contraseña de al menos 6 caracteres y confírmala.
                </Text>
                <AuthTextField
                  label="Nueva contraseña"
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                  }}
                  placeholder="Mínimo 6 caracteres"
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType="next"
                  onSubmitEditing={() => confirmInputRef.current?.focus()}
                  editable={!updating}
                  leftIcon={
                    <LockSimple size={20} color={colors.textSecondary} weight="regular" />
                  }
                  rightAccessory={
                    <IconButton
                      accessibilityLabel={
                        showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
                      }
                      onPress={() => setShowPassword((prev) => !prev)}
                    >
                      {showPassword ? (
                        <EyeSlash size={20} color={colors.textSecondary} weight="regular" />
                      ) : (
                        <Eye size={20} color={colors.textSecondary} weight="regular" />
                      )}
                    </IconButton>
                  }
                />
                <AuthTextField
                  inputRef={confirmInputRef}
                  label="Confirmar contraseña"
                  value={confirmation}
                  onChangeText={(text) => setConfirmation(text)}
                  placeholder="Escribe la misma contraseña"
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType="done"
                  editable={!updating}
                  onSubmitEditing={() => void handleSubmit()}
                  leftIcon={
                    <LockSimple size={20} color={colors.textSecondary} weight="regular" />
                  }
                />
                <PrimaryButton
                  label="Guardar nueva contraseña"
                  loading={updating}
                  disabled={updating}
                  onPress={() => void handleSubmit()}
                />
              </>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingTop: SPACING.md,
    paddingBottom: SPACING.lg,
  },
  headerRow: {
    minHeight: TOUCH_TARGET.topBarHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  headerTitle: {
    flex: 1,
    fontFamily: FONT_FAMILY.bold,
  },
  flex: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  content: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    gap: SPACING.lg,
  },
  heading: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.title,
  },
  description: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  successRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
});
