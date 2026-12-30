import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { type Href, router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { authRepository } from '@/data/repositories/authRepository';
import { useSessionStore } from '@/store/useSessionStore';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import { mapAuthErrorMessage } from '../validation';

if (typeof WebBrowser.maybeCompleteAuthSession === 'function') {
  WebBrowser.maybeCompleteAuthSession();
}

function isCallbackUrl(url: string): boolean {
  return (
    url.includes('/callback') ||
    /[?#](code|access_token|error|error_description)=/.test(url)
  );
}

/**
 * Ruta receptora del enlace profundo OAuth (`ensenas://...(auth)/callback`).
 * Procesa tanto el flujo inline de WebBrowser como el arranque frío Android.
 */
export function OAuthCallbackScreen() {
  const { colors, scaleFont } = useAppTheme();
  const hydrated = useSessionStore((s) => s.hydrated);
  const loading = useSessionStore((s) => s.loading);
  const migrating = useSessionStore((s) => s.migrating);
  const session = useSessionStore((s) => s.session);
  const completeOAuthCallback = useSessionStore((s) => s.completeOAuthCallback);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const handledUrlRef = useRef<string | null>(null);
  const navigatedRef = useRef(false);

  const finishNavigation = useCallback(async () => {
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    const route = await authRepository.consumePendingReturnTo();
    router.replace(route as Href);
  }, []);

  const processUrl = useCallback(
    async (url: string) => {
      if (!url || !isCallbackUrl(url) || handledUrlRef.current === url) {
        return false;
      }
      handledUrlRef.current = url;
      setErrorMessage(null);
      const ok = await completeOAuthCallback(url);
      if (ok) {
        await finishNavigation();
        return true;
      }
      const currentError = useSessionStore.getState().error;
      if (currentError) {
        setErrorMessage(mapAuthErrorMessage(currentError));
      }
      return false;
    },
    [completeOAuthCallback, finishNavigation],
  );

  useEffect(() => {
    if (!hydrated) return;
    let active = true;

    const handleUrlEvent = ({ url }: { url: string }) => {
      if (!active) return;
      void processUrl(url);
    };
    const subscription = Linking.addEventListener('url', handleUrlEvent);

    void (async () => {
      const initialUrl = await Linking.getInitialURL().catch(() => null);
      if (active && initialUrl && (await processUrl(initialUrl))) {
        return;
      }
      if (!active) return;
      if (session?.mode === 'auth') {
        await finishNavigation();
        return;
      }
      if (!handledUrlRef.current && !session) {
        await authRepository.clearPendingReturnTo();
        router.replace('/(auth)/access');
      }
    })();

    return () => {
      active = false;
      subscription.remove();
    };
  }, [finishNavigation, hydrated, processUrl, session]);

  const busy =
    loading || migrating || (!errorMessage && session?.mode !== 'auth');

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      {errorMessage ? (
        <View style={styles.errorWrap}>
          <MultichannelFeedback tone="error" message={errorMessage} />
          <SecondaryButton
            label="Volver a Acceso"
            onPress={async () => {
              await authRepository.clearPendingReturnTo();
              router.replace('/(auth)/access');
            }}
          />
        </View>
      ) : (
        <>
          {busy ? <ActivityIndicator size="large" color={colors.primary} /> : null}
          <Text
            style={[
              styles.label,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
              },
            ]}
          >
            Completando inicio de sesión...
          </Text>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
  },
  label: {
    fontFamily: FONT_FAMILY.medium,
    textAlign: 'center',
  },
  errorWrap: {
    width: '100%',
    maxWidth: 420,
    gap: SPACING.md,
  },
});
