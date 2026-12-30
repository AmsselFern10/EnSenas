import React, { memo, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { type VideoPlayer, VideoView, useVideoPlayer } from 'expo-video';
import type { VideoPlaybackSpeed } from '@/core/constants';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { MOTION_DURATION, MOTION_EASING, MOTION_SCALE } from '@/ui/tokens/motion';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';

interface PresenterVideoHostProps {
  uri: string;
  playbackSpeed: VideoPlaybackSpeed;
  replayNonce: number;
  isPlaying: boolean;
  isExternallyPaused: boolean;
  onPlaybackError: () => void;
}

/**
 * Aloja `<VideoView>` y registra el listener de `AppState` únicamente cuando
 * existe un video real listo (0 listeners en modo imagen o fallback).
 */
export function PresenterVideoHost({
  uri,
  playbackSpeed,
  replayNonce,
  isPlaying,
  isExternallyPaused,
  onPlaybackError,
}: PresenterVideoHostProps) {
  const [isAppForeground, setIsAppForeground] = useState(
    AppState.currentState === 'active',
  );
  const errorReportedRef = useRef(false);

  const player: VideoPlayer = useVideoPlayer(uri, (instance) => {
    instance.loop = true;
    instance.muted = true;
    instance.playbackRate = playbackSpeed;
    if (isPlaying && !isExternallyPaused && AppState.currentState === 'active') {
      instance.play();
    } else {
      instance.pause();
    }
  });

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      setIsAppForeground(next === 'active');
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    errorReportedRef.current = false;
    if (typeof player.addListener !== 'function') return;
    const subscription = player.addListener('statusChange', (payload) => {
      if (
        payload &&
        payload.status === 'error' &&
        !errorReportedRef.current
      ) {
        errorReportedRef.current = true;
        onPlaybackError();
      }
    });
    return () => {
      subscription.remove();
    };
  }, [onPlaybackError, player]);

  useEffect(() => {
    player.loop = true;
    player.muted = true;
    player.playbackRate = playbackSpeed;
    if (isPlaying && !isExternallyPaused && isAppForeground) {
      player.play();
    } else {
      player.pause();
    }
  }, [isAppForeground, isExternallyPaused, isPlaying, playbackSpeed, player]);

  useEffect(() => {
    if (replayNonce > 0 && isAppForeground && !isExternallyPaused) {
      player.currentTime = 0;
      if (isPlaying) {
        player.play();
      }
    }
  }, [isAppForeground, isExternallyPaused, isPlaying, player, replayNonce]);

  return (
    <VideoView
      player={player}
      style={styles.mediaCanvas}
      contentFit="contain"
      nativeControls={false}
      surfaceType="textureView"
    />
  );
}

interface SpeedTogglePillProps {
  option: { value: VideoPlaybackSpeed; label: string; a11y: string };
  active: boolean;
  onPress: (speed: VideoPlaybackSpeed) => void;
}

export const SpeedTogglePill = memo(function SpeedTogglePill({
  option,
  active,
  onPress,
}: SpeedTogglePillProps) {
  const { colors, borderWidth, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [focused, setFocused] = useState(false);
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    if (reducedMotion) return;
    scale.value = withTiming(MOTION_SCALE.pressed, {
      duration: MOTION_DURATION.press,
      easing: MOTION_EASING.easeOut,
    });
  };

  const handlePressOut = () => {
    if (reducedMotion) {
      scale.value = 1;
      return;
    }
    scale.value = withTiming(1, {
      duration: MOTION_DURATION.togglePill,
      easing: MOTION_EASING.easeInOut,
    });
  };

  const resolvedBorderColor = focused
    ? colors.primary
    : active
      ? colors.secondary
      : colors.border;
  const resolvedBorderWidth = focused ? Math.max(borderWidth, 2) : borderWidth;

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: active }}
        accessibilityLabel={option.a11y}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={() => {
          if (!active) {
            triggerSelectionHaptic();
            onPress(option.value);
          }
        }}
        style={({ pressed }) => [
          styles.speedPill,
          {
            backgroundColor: active ? colors.secondarySoft : colors.chipNeutral,
            borderColor: resolvedBorderColor,
            borderWidth: resolvedBorderWidth,
            opacity: pressed && reducedMotion ? 0.78 : 1,
          },
        ]}
      >
        <Text
          maxFontSizeMultiplier={1.35}
          style={[
            styles.speedText,
            {
              color: active ? colors.secondary : colors.textSecondary,
              fontFamily: active ? FONT_FAMILY.bold : FONT_FAMILY.medium,
              fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
            },
          ]}
        >
          {option.label}
        </Text>
      </Pressable>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  mediaCanvas: {
    width: '100%',
    height: '100%',
  },
  speedPill: {
    minHeight: TOUCH_TARGET.minSize,
    minWidth: 56,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  speedText: {
    fontVariant: ['tabular-nums'],
  },
});
