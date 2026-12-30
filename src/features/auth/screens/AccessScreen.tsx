import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { type Href, router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, EnvelopeSimple, GoogleLogo, User } from 'phosphor-react-native';
import { IconButton } from '@/ui/components/IconButton';
import {
  type FeedbackTone,
  MultichannelFeedback,
} from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useSessionStore } from '@/store/useSessionStore';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  LINE_HEIGHTS,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';
import { authRepository } from '@/data/repositories/authRepository';
import { OfflineNoticePill } from '../components/OfflineNoticePill';
import {
  buildEmailAuthHref,
  resolvePostAuthRoute,
  sanitizeReturnTo,
} from '../authNavigation';
import { useAuthActions } from '../useAuthActions';

const BIENVENIDO_IMAGE = require('../../../../assets/media/Bienvenido.webp');

interface InlineBanner {
  tone: FeedbackTone;
  message: string;
}

export function AccessScreen() {
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const cleanReturnTo = sanitizeReturnTo(returnTo);
  const postAuthRoute = resolvePostAuthRoute(cleanReturnTo);
  const { width, height } = useWindowDimensions();
  const { colors, isDark, scaleFont } = useAppTheme();
  const { loading, isOnline, enterAsGuest, continueWithGoogle } = useAuthActions();
  const session = useSessionStore((s) => s.session);
  const [banner, setBanner] = useState<InlineBanner | null>(null);
  const [pendingAction, setPendingAction] = useState<'guest' | 'google' | null>(null);
  const actionLockRef = useRef(false);

  useEffect(() => {
    if (cleanReturnTo) {
      void authRepository.rememberPendingReturnTo(cleanReturnTo);
    }
  }, [cleanReturnTo]);

  const heroHeight = Math.round(
    Math.min(
      (width - SPACING.lg * 2) * (1200 / 900),
      Math.max(220, height - 455),
    ),
  );

  const handleBack = () => {
    if (session && cleanReturnTo && router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/onboarding');
    }
  };

  const handleGuestPress = async () => {
    if (actionLockRef.current || loading) return;
    actionLockRef.current = true;
    setBanner(null);
    setPendingAction('guest');
    try {
      const result = await enterAsGuest();
      if (result.status === 'guest') {
        router.replace(postAuthRoute as Href);
      } else if (result.status === 'error') {
        setBanner({ tone: 'error', message: result.message });
      }
    } finally {
      actionLockRef.current = false;
      setPendingAction(null);
    }
  };

  const handleGooglePress = async () => {
    if (actionLockRef.current || loading) return;
    actionLockRef.current = true;
    setBanner(null);
    setPendingAction('google');
    try {
      await authRepository.rememberPendingReturnTo(cleanReturnTo);
      const result = await continueWithGoogle();
      if (result.status === 'authenticated') {
        router.replace(postAuthRoute as Href);
      } else if (result.status === 'cancelled') {
        // El usuario canceló voluntariamente: regresa limpio sin mostrar error falso.
      } else if (result.status === 'offline') {
        setBanner({ tone: 'warning', message: result.message });
      } else if (result.status === 'error') {
        setBanner({ tone: 'error', message: result.message });
      }
    } finally {
      actionLockRef.current = false;
      setPendingAction(null);
    }
  };

  const isBusy = loading || pendingAction !== null;
  const maxContentWidth = width >= 600 || width > height ? 720 : 460;

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['top', 'bottom']}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <View
        style={[
          styles.topBar,
          { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' },
        ]}
      >
        <IconButton accessibilityLabel="Volver" onPress={handleBack}>
          <ArrowLeft size={22} color={colors.textPrimary} weight="bold" />
        </IconButton>

        <Text
          accessibilityRole="text"
          accessibilityLabel="EnSeñas"
          style={[
            styles.topWordmark,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.topbar + 2, 'topbar'),
            },
          ]}
        >
          En
          <Text style={{ color: colors.primary }}>Señas</Text>
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={styles.welcomeArtContainer}>
          <Image
            source={BIENVENIDO_IMAGE}
            style={[styles.welcomeArt, { height: heroHeight }]}
            resizeMode="contain"
            accessibilityLabel="Personaje realizando la seña de ¡Bienvenido! en LSN"
          />
        </View>

        <View style={styles.contentBlock}>
          <View style={styles.headingBlock}>
            <Text
              accessibilityRole="header"
              style={[
                styles.title,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.h1Onboarding + 5, 'h1'),
                  lineHeight: getLineHeightForFontSize(
                    scaleFont(BASE_FONT_SIZES.h1Onboarding + 5, 'h1'),
                    1.28,
                  ),
                },
              ]}
            >
              Empieza cuando quieras
            </Text>
            <Text
              style={[
                styles.subtitle,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                  lineHeight: getLineHeightForFontSize(
                    scaleFont(BASE_FONT_SIZES.body, 'body'),
                    1.45,
                  ),
                },
              ]}
            >
              Usa toda la aplicación sin crear una cuenta.
            </Text>
          </View>

          {banner ? (
            <MultichannelFeedback tone={banner.tone} message={banner.message} />
          ) : null}

          <PrimaryButton
            label="Entrar como invitado"
            loading={pendingAction === 'guest'}
            disabled={isBusy}
            onPress={() => void handleGuestPress()}
            icon={<User size={20} color={colors.onPrimary} weight="bold" />}
          />

          <View style={styles.dividerRow} accessibilityElementsHidden>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
            <Text
              style={[
                styles.dividerText,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              o
            </Text>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
          </View>

          <SecondaryButton
            label="Continuar con correo"
            disabled={isBusy}
            onPress={() => router.push(buildEmailAuthHref(cleanReturnTo) as Href)}
            icon={
              <EnvelopeSimple size={20} color={colors.textPrimary} weight="bold" />
            }
          />

          <SecondaryButton
            label={
              pendingAction === 'google'
                ? 'Conectando con Google...'
                : 'Continuar con Google'
            }
            disabled={isBusy}
            onPress={() => void handleGooglePress()}
            icon={
              <GoogleLogo size={20} color={colors.secondary} weight="bold" />
            }
          />

          {!isOnline ? (
            <OfflineNoticePill message="Sin conexión ahora: puedes entrar como invitado." />
          ) : null}

          <Text
            style={[
              styles.scopeNote,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            EnSeñas es una herramienta de estudio inicial del LSN; no traduce conversaciones ni sustituye a docentes o intérpretes de la comunidad Sorda.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    minHeight: TOUCH_TARGET.topBarHeight,
    paddingHorizontal: SPACING.md,
    paddingRight: SPACING.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topWordmark: {
    fontFamily: FONT_FAMILY.bold,
    letterSpacing: -0.3,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    paddingTop: 0,
    paddingBottom: SPACING.xxxl,
    gap: SPACING.sm,
  },
  welcomeArtContainer: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcomeArt: {
    aspectRatio: 900 / 1200,
    maxWidth: '100%',
  },
  contentBlock: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    gap: SPACING.md,
  },
  headingBlock: {
    alignItems: 'flex-start',
    gap: SPACING.xs,
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'left',
  },
  scopeNote: {
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.compact,
    marginTop: SPACING.xs,
  },
  subtitle: {
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'left',
    lineHeight: LINE_HEIGHTS.body,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    marginVertical: SPACING.xs,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    fontFamily: FONT_FAMILY.medium,
  },
});
