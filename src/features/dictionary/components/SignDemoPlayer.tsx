import React, { memo, useEffect, useState } from 'react';
import {
  AppState,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { type VideoPlayer, VideoView } from 'expo-video';
import {
  ArrowsOut,
  Pause,
  Play,
} from 'phosphor-react-native';
import {
  VIDEO_PLAYBACK_SPEEDS,
  type VideoPlaybackSpeed,
} from '@/core/constants';
import type { Sena } from '@/data/supabase/types';
import { HandSignIcon } from '@/ui/components/HandSignIcon';
import { IconButton } from '@/ui/components/IconButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import type { MediaResolutionStatus } from '../hooks/useSignDetail';
import type { SignMediaTab } from '../utils/signDetailMedia';

interface SignDemoPlayerProps {
  sena: Sena;
  activeTab: SignMediaTab | null;
  resolvedUri: string | null;
  mediaStatus: MediaResolutionStatus;
  player: VideoPlayer | null;
  isFullscreen: boolean;
  playbackSpeed: VideoPlaybackSpeed;
  isPlaying: boolean;
  onTogglePlayPause: () => void;
  onChangeSpeed: (speed: VideoPlaybackSpeed) => void;
  onOpenFullscreen: () => void;
}

const SPEED_OPTIONS: readonly { value: VideoPlaybackSpeed; label: string; a11y: string }[] = [
  { value: VIDEO_PLAYBACK_SPEEDS.normal, label: '1.0x', a11y: 'Velocidad normal 1.0x' },
  { value: VIDEO_PLAYBACK_SPEEDS.slow, label: '0.5x', a11y: 'Cámara lenta 0.5x' },
];

/**
 * Visor demostrativo minimalista en bucle continuo sin textos técnicos ni superposiciones,
 * con barra inferior limpia de 3 controles esenciales (>= 48 dp):
 * Pausar/Reproducir, selector 1.0x / 0.5x y Pantalla completa.
 */
export const SignDemoPlayer = memo(function SignDemoPlayer({
  sena,
  activeTab,
  resolvedUri,
  mediaStatus,
  player,
  isFullscreen,
  playbackSpeed,
  isPlaying,
  onTogglePlayPause,
  onChangeSpeed,
  onOpenFullscreen,
}: SignDemoPlayerProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const [isAppForeground, setIsAppForeground] = useState(
    AppState.currentState === 'active',
  );
  const [focusedSpeed, setFocusedSpeed] = useState<VideoPlaybackSpeed | null>(
    null,
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setIsAppForeground(nextState === 'active');
    });
    return () => sub.remove();
  }, []);

  const isVideoTab = activeTab?.kind === 'video' || activeTab?.kind === 'avatar';
  const isImageTab = activeTab?.kind === 'image';
  const hasReadyVideo = Boolean(isVideoTab && resolvedUri && player && mediaStatus === 'ready');
  const hasReadyImage = Boolean(isImageTab && resolvedUri && mediaStatus === 'ready');

  useEffect(() => {
    if (!player || !hasReadyVideo) return;
    player.loop = true;
    player.muted = true;
    player.playbackRate = playbackSpeed;
    if (isPlaying && isAppForeground) {
      player.play();
    } else {
      player.pause();
    }
  }, [hasReadyVideo, isAppForeground, isPlaying, playbackSpeed, player]);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth,
        },
      ]}
    >
      <View
        style={[
          styles.stage,
          {
            backgroundColor: hasReadyVideo
              ? colors.cameraBackground
              : colors.background,
          },
        ]}
      >
        {hasReadyVideo && !isFullscreen ? (
          <VideoView
            player={player}
            style={styles.mediaCanvas}
            contentFit="contain"
            nativeControls={false}
            surfaceType="textureView"
          />
        ) : hasReadyImage && resolvedUri ? (
          <Image
            source={{ uri: resolvedUri }}
            style={styles.mediaCanvas}
            resizeMode="contain"
            accessibilityLabel={`Demostración visual de ${sena.glosa}`}
          />
        ) : (
          <View style={styles.centeredVisual}>
            <HandSignIcon size={92} tone="secondary" />
          </View>
        )}
      </View>

      <View
        style={[
          styles.controlsBar,
          { borderTopColor: colors.border, borderTopWidth: borderWidth },
        ]}
      >
        <IconButton
          accessibilityLabel={isPlaying ? 'Pausar demostración' : 'Reproducir demostración'}
          disabled={!hasReadyVideo}
          onPress={() => {
            if (!hasReadyVideo) return;
            triggerSelectionHaptic();
            onTogglePlayPause();
          }}
          style={[
            styles.controlCircle,
            {
              backgroundColor: colors.primarySoft,
              opacity: hasReadyVideo ? 1 : 0.42,
            },
          ]}
        >
          {isPlaying && hasReadyVideo ? (
            <Pause size={20} color={colors.primary} weight="fill" />
          ) : (
            <Play size={20} color={colors.primary} weight="fill" />
          )}
        </IconButton>

        <View
          style={styles.speedGroup}
          accessibilityRole="radiogroup"
          accessibilityLabel="Velocidad de reproducción"
        >
          {SPEED_OPTIONS.map((opt) => {
            const active = playbackSpeed === opt.value;
            const focused = focusedSpeed === opt.value;
            return (
              <Pressable
                key={opt.label}
                disabled={!hasReadyVideo}
                accessibilityRole="radio"
                accessibilityState={{ checked: active, disabled: !hasReadyVideo }}
                accessibilityLabel={opt.a11y}
                onFocus={() => setFocusedSpeed(opt.value)}
                onBlur={() =>
                  setFocusedSpeed((prev) => (prev === opt.value ? null : prev))
                }
                onPress={() => {
                  if (!hasReadyVideo || active) return;
                  triggerSelectionHaptic();
                  onChangeSpeed(opt.value);
                }}
                style={({ pressed }) => [
                  styles.speedPill,
                  {
                    backgroundColor: active ? colors.secondarySoft : colors.chipNeutral,
                    borderColor: focused
                      ? colors.primary
                      : active
                        ? colors.secondary
                        : colors.border,
                    borderWidth: focused ? Math.max(borderWidth, 2) : borderWidth,
                    opacity: !hasReadyVideo ? 0.42 : pressed ? 0.78 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.speedText,
                    {
                      color: active ? colors.secondary : colors.textSecondary,
                      fontFamily: active ? FONT_FAMILY.bold : FONT_FAMILY.medium,
                      fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                    },
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <IconButton
          accessibilityLabel="Ampliar a pantalla completa"
          onPress={() => {
            triggerSelectionHaptic();
            onOpenFullscreen();
          }}
          style={[
            styles.controlCircle,
            { backgroundColor: colors.chipNeutral },
          ]}
        >
          <ArrowsOut size={20} color={colors.textPrimary} weight="bold" />
        </IconButton>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    borderRadius: RADII.cardLarge,
    overflow: 'hidden',
  },
  stage: {
    width: '100%',
    aspectRatio: 16 / 10,
    minHeight: 196,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaCanvas: {
    width: '100%',
    height: '100%',
  },
  centeredVisual: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlsBar: {
    minHeight: TOUCH_TARGET.minSize + SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  controlCircle: {
    borderRadius: RADII.pill,
  },
  speedGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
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
