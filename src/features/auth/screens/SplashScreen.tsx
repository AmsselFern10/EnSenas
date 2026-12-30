import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SPLASH_TIMINGS } from '@/core/constants';
import { resolveInitialRoute, useStartupRoute } from '@/core/navigation/startupRoute';
import { useSessionStore } from '@/store/useSessionStore';
import { BrandEmblem } from '@/ui/components/BrandEmblem';
import { BrandWordmark } from '@/ui/components/BrandWordmark';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import {
  MOTION_DELAY,
  MOTION_DURATION,
  MOTION_EASING,
  MOTION_SCALE,
} from '@/ui/tokens/motion';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';

export const SPLASH_HOLD_MS = SPLASH_TIMINGS.holdMs;
export const HYDRATION_FAILSAFE_MS = SPLASH_TIMINGS.hydrationFailsafeMs;

export function SplashScreen() {
  const { colors, isDark, reducedMotion, scaleFont } = useAppTheme();
  const { hydrated, route } = useStartupRoute();
  const [holdCompleted, setHoldCompleted] = useState(false);
  const [failsafeReached, setFailsafeReached] = useState(false);
  const didNavigateRef = useRef(false);
  const navTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);

  const containerOpacity = useSharedValue(1);
  const containerScale = useSharedValue(1);

  const emblemOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const emblemScale = useSharedValue(reducedMotion ? 1 : MOTION_SCALE.splashEmblemStart);
  const haloScale = useSharedValue(reducedMotion ? 1 : MOTION_SCALE.splashHaloStart);
  const haloOpacity = useSharedValue(0);

  const wordmarkOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const wordmarkY = useSharedValue(reducedMotion ? 0 : 12);

  const subtitleOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const subtitleY = useSharedValue(reducedMotion ? 0 : 8);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (navTimerRef.current !== null) {
        clearTimeout(navTimerRef.current);
        navTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!reducedMotion) {
      emblemOpacity.set(
        withTiming(1, {
          duration: MOTION_DURATION.entranceFade,
          easing: MOTION_EASING.easeOut,
        }),
      );
      emblemScale.set(
        withSequence(
          withTiming(1, {
            duration: MOTION_DURATION.entranceSlide,
            easing: MOTION_EASING.easeOut,
          }),
          withDelay(
            MOTION_DELAY.breathe,
            withTiming(MOTION_SCALE.splashBreathe, {
              duration: MOTION_DURATION.breathe,
              easing: MOTION_EASING.easeInOut,
            }),
          ),
          withTiming(1, {
            duration: MOTION_DURATION.breathe,
            easing: MOTION_EASING.easeInOut,
          }),
        ),
      );

      haloOpacity.set(
        withSequence(
          withDelay(
            MOTION_DELAY.halo,
            withTiming(0.42, {
              duration: MOTION_DURATION.haloIn,
              easing: MOTION_EASING.easeOut,
            }),
          ),
          withTiming(0, {
            duration: MOTION_DURATION.haloOut,
            easing: MOTION_EASING.easeOut,
          }),
        ),
      );
      haloScale.set(
        withDelay(
          MOTION_DELAY.halo,
          withTiming(MOTION_SCALE.splashHaloEnd, {
            duration: MOTION_DURATION.haloScale,
            easing: MOTION_EASING.easeOut,
          }),
        ),
      );

      wordmarkOpacity.set(
        withDelay(
          MOTION_DELAY.wordmark,
          withTiming(1, {
            duration: MOTION_DURATION.entranceFade,
            easing: MOTION_EASING.easeOut,
          }),
        ),
      );
      wordmarkY.set(
        withDelay(
          MOTION_DELAY.wordmark,
          withTiming(0, {
            duration: MOTION_DURATION.entranceSlide,
            easing: MOTION_EASING.easeOut,
          }),
        ),
      );

      subtitleOpacity.set(
        withDelay(
          MOTION_DELAY.subtitle,
          withTiming(1, {
            duration: MOTION_DURATION.entranceFade,
            easing: MOTION_EASING.easeOut,
          }),
        ),
      );
      subtitleY.set(
        withDelay(
          MOTION_DELAY.subtitle,
          withTiming(0, {
            duration: MOTION_DURATION.entranceSlide,
            easing: MOTION_EASING.easeOut,
          }),
        ),
      );
    }

    const holdTimer = setTimeout(
      () => {
        if (isMountedRef.current) {
          setHoldCompleted(true);
        }
      },
      reducedMotion ? SPLASH_TIMINGS.reducedHoldMs : SPLASH_TIMINGS.holdMs,
    );

    const failsafeTimer = setTimeout(() => {
      if (isMountedRef.current) {
        setFailsafeReached(true);
      }
    }, SPLASH_TIMINGS.hydrationFailsafeMs);

    return () => {
      clearTimeout(holdTimer);
      clearTimeout(failsafeTimer);
    };
  }, [
    emblemOpacity,
    emblemScale,
    haloOpacity,
    haloScale,
    reducedMotion,
    subtitleOpacity,
    subtitleY,
    wordmarkOpacity,
    wordmarkY,
  ]);

  useEffect(() => {
    if (didNavigateRef.current) {
      return;
    }

    const sessionState = useSessionStore.getState();
    const targetRoute =
      hydrated && route
        ? route
        : failsafeReached && sessionState.onboardingSeen
          ? resolveInitialRoute({
              onboardingSeen: sessionState.onboardingSeen,
              session: sessionState.session,
            })
          : failsafeReached && !sessionState.hydrated
            ? null
            : failsafeReached
              ? resolveInitialRoute({
                  onboardingSeen: sessionState.onboardingSeen,
                  session: sessionState.session,
                })
              : null;

    if (!targetRoute || (!holdCompleted && !failsafeReached)) {
      return;
    }

    didNavigateRef.current = true;

    if (reducedMotion) {
      router.replace(targetRoute);
      return;
    }

    containerOpacity.set(
      withTiming(0, {
        duration: MOTION_DURATION.exitFade,
        easing: MOTION_EASING.easeOut,
      }),
    );
    containerScale.set(
      withTiming(1.02, {
        duration: MOTION_DURATION.exitFade,
        easing: MOTION_EASING.easeOut,
      }),
    );

    if (navTimerRef.current !== null) {
      clearTimeout(navTimerRef.current);
    }
    navTimerRef.current = setTimeout(() => {
      navTimerRef.current = null;
      if (isMountedRef.current) {
        router.replace(targetRoute);
      }
    }, MOTION_DURATION.exitFade);
  }, [
    containerOpacity,
    containerScale,
    failsafeReached,
    holdCompleted,
    hydrated,
    reducedMotion,
    route,
  ]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.get(),
    transform: [{ scale: containerScale.get() }],
  }));

  const emblemStyle = useAnimatedStyle(() => ({
    opacity: emblemOpacity.get(),
    transform: [{ scale: emblemScale.get() }],
  }));

  const haloStyle = useAnimatedStyle(() => ({
    opacity: haloOpacity.get(),
    transform: [{ scale: haloScale.get() }],
  }));

  const wordmarkStyle = useAnimatedStyle(() => ({
    opacity: wordmarkOpacity.get(),
    transform: [{ translateY: wordmarkY.get() }],
  }));

  const subtitleStyle = useAnimatedStyle(() => ({
    opacity: subtitleOpacity.get(),
    transform: [{ translateY: subtitleY.get() }],
  }));

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <Animated.View style={[styles.centerLockup, containerStyle]}>
        <View style={styles.emblemStage}>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.haloRing,
              {
                borderColor: colors.primary,
                backgroundColor: colors.primarySoft,
              },
              haloStyle,
            ]}
          />
          <Animated.View style={emblemStyle}>
            <BrandEmblem
              size={112}
              circleColor={colors.primary}
              handsColor={colors.onPrimary}
            />
          </Animated.View>
        </View>

        <Animated.View style={[styles.wordmarkWrap, wordmarkStyle]}>
          <BrandWordmark
            width={198}
            height={94}
            enColor={colors.secondary}
            senasColor={colors.primary}
          />
        </Animated.View>

        <Animated.Text
          style={[
            styles.subtitle,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
            },
            subtitleStyle,
          ]}
        >
          Lenguaje de Señas Nicaragüense
        </Animated.Text>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
  },
  centerLockup: {
    alignItems: 'center',
    gap: SPACING.sm,
  },
  emblemStage: {
    width: 132,
    height: 132,
    alignItems: 'center',
    justifyContent: 'center',
  },
  haloRing: {
    position: 'absolute',
    width: 124,
    height: 124,
    borderRadius: RADII.pill,
    borderWidth: 2,
  },
  wordmarkWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtitle: {
    fontFamily: FONT_FAMILY.medium,
    textAlign: 'center',
    letterSpacing: 0.2,
  },
});
