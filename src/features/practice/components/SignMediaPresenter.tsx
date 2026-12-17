import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { type VideoPlayer, VideoView, useVideoPlayer } from 'expo-video';
import { ArrowCounterClockwise } from 'phosphor-react-native';
import {
  VIDEO_PLAYBACK_SPEEDS,
  type VideoPlaybackSpeed,
} from '@/core/constants';
import { dictionaryRepository } from '@/data/repositories/dictionaryRepository';
import type { MultimediaSena, Sena } from '@/data/supabase/types';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { useSyncStore } from '@/store/useSyncStore';
import { HandSignIcon } from '@/ui/components/HandSignIcon';
import { IconButton } from '@/ui/components/IconButton';
import { MetaChip } from '@/ui/components/MetaChip';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { MOTION_DURATION, MOTION_EASING, MOTION_SCALE } from '@/ui/tokens/motion';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';

export type SignPresenterMediaMode = 'video' | 'image' | 'auto';

interface SignMediaPresenterProps {
  sena: Sena;
  multimedia?: readonly MultimediaSena[];
  mediaMode?: SignPresenterMediaMode;
  /**
   * Regla anti-spoiler obligatoria: cuando es true (default), oculta glosa,
   * nombre común o descripciones que revelen la respuesta.
   */
  hideTextLabels?: boolean;
  showTypeHint?: boolean;
  showSpeedToggle?: boolean;
  showReplayButton?: boolean;
  defaultPlaybackRate?: VideoPlaybackSpeed;
  compact?: boolean;
}

const SPEED_OPTIONS: readonly { value: VideoPlaybackSpeed; label: string; a11y: string }[] = [
  { value: VIDEO_PLAYBACK_SPEEDS.normal, label: '1.0×', a11y: 'Velocidad normal 1.0x' },
  { value: VIDEO_PLAYBACK_SPEEDS.slow, label: '0.5×', a11y: 'Cámara lenta 0.5x' },
];

function pickCandidateMedia(
  senaId: string,
  allMedia: readonly MultimediaSena[],
  mediaMode: SignPresenterMediaMode,
): MultimediaSena | null {
  const active = allMedia
    .filter((m) => m.activo && m.sena_id === senaId)
    .slice()
    .sort((a, b) => {
      if (a.es_principal !== b.es_principal) return a.es_principal ? -1 : 1;
      if (a.orden !== b.orden) return a.orden - b.orden;
      return a.id.localeCompare(b.id);
    });

  if (mediaMode === 'image') {
    return active.find((m) => m.tipo_recurso === 'IMAGEN') ?? null;
  }

  if (mediaMode === 'video') {
    return (
      active.find((m) => m.tipo_recurso === 'VIDEO') ??
      active.find((m) => m.tipo_recurso === 'AVATAR') ??
      null
    );
  }

  return (
    active.find((m) => m.tipo_recurso === 'VIDEO') ??
    active.find((m) => m.tipo_recurso === 'AVATAR') ??
    active.find((m) => m.tipo_recurso === 'IMAGEN') ??
    null
  );
}

interface PresenterVideoHostProps {
  uri: string;
  playbackSpeed: VideoPlaybackSpeed;
  replayNonce: number;
  isAppForeground: boolean;
}

function PresenterVideoHost({
  uri,
  playbackSpeed,
  replayNonce,
  isAppForeground,
}: PresenterVideoHostProps) {
  const player: VideoPlayer = useVideoPlayer(uri, (instance) => {
    instance.loop = true;
    instance.muted = true;
    instance.playbackRate = playbackSpeed;
    instance.play();
  });

  useEffect(() => {
    player.loop = true;
    player.muted = true;
    player.playbackRate = playbackSpeed;
    if (isAppForeground) {
      player.play();
    } else {
      player.pause();
    }
  }, [isAppForeground, playbackSpeed, player]);

  useEffect(() => {
    if (replayNonce > 0 && isAppForeground) {
      player.currentTime = 0;
      player.play();
    }
  }, [isAppForeground, player, replayNonce]);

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

const SpeedTogglePill = memo(function SpeedTogglePill({
  option,
  active,
  onPress,
}: SpeedTogglePillProps) {
  const { colors, borderWidth, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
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

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: active }}
        accessibilityLabel={option.a11y}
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
            borderColor: active ? colors.secondary : colors.border,
            borderWidth,
            opacity: pressed && reducedMotion ? 0.78 : 1,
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
          {option.label}
        </Text>
      </Pressable>
    </Animated.View>
  );
});

/**
 * Puente multimedia desacoplado para minijuegos (2.2):
 * - Resuelve video/avatar/imagen desde caché local / repositorio sin usar supabase directo.
 * - Si aún no hay archivo real o falla en modo avión, muestra «Ilustración referencial».
 * - Aplica regla anti-spoiler (`hideTextLabels = true`) sin filtrar glosa ni nombre común.
 * - Cuando `mediaMode === 'image'` nunca monta <VideoView> para mantener 60 FPS en pares.
 */
export const SignMediaPresenter = memo(function SignMediaPresenter({
  sena,
  multimedia,
  mediaMode = 'auto',
  hideTextLabels = true,
  showTypeHint = false,
  showSpeedToggle = false,
  showReplayButton = false,
  defaultPlaybackRate = VIDEO_PLAYBACK_SPEEDS.normal,
  compact = false,
}: SignMediaPresenterProps) {
  const { colors, borderWidth, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const storeMedia = useDictionaryStore((s) => s.multimedia);
  const isOnline = useSyncStore((s) => s.isOnline);

  const sourceMediaList = multimedia ?? storeMedia;
  const candidate = useMemo(
    () => pickCandidateMedia(sena.id, sourceMediaList, mediaMode),
    [mediaMode, sena.id, sourceMediaList],
  );

  const [resolvedUri, setResolvedUri] = useState<string | null>(null);
  const [playbackSpeed, setPlaybackSpeed] =
    useState<VideoPlaybackSpeed>(defaultPlaybackRate);
  const [replayNonce, setReplayNonce] = useState(0);
  const [isAppForeground, setIsAppForeground] = useState(
    AppState.currentState === 'active',
  );

  useEffect(() => {
    setPlaybackSpeed(defaultPlaybackRate);
  }, [defaultPlaybackRate, sena.id]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      setIsAppForeground(next === 'active');
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setResolvedUri(null);

    if (!candidate) {
      return () => {
        cancelled = true;
      };
    }

    void dictionaryRepository
      .resolveMediaUri(candidate, { allowNetwork: isOnline })
      .then((uri) => {
        if (!cancelled) {
          setResolvedUri(uri);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setResolvedUri(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [candidate, isOnline]);

  const replayOpacity = useSharedValue(1);
  const replayStyle = useAnimatedStyle(() => ({
    opacity: replayOpacity.value,
  }));

  const handleReplay = useCallback(() => {
    triggerSelectionHaptic();
    setReplayNonce((prev) => prev + 1);
    if (!reducedMotion) {
      replayOpacity.value = 0.65;
      replayOpacity.value = withTiming(1, {
        duration: MOTION_DURATION.togglePill,
        easing: MOTION_EASING.easeOut,
      });
    }
  }, [reducedMotion, replayOpacity, triggerSelectionHaptic]);

  const isVideoCandidate =
    mediaMode !== 'image' &&
    Boolean(
      candidate &&
        (candidate.tipo_recurso === 'VIDEO' || candidate.tipo_recurso === 'AVATAR'),
    );
  const hasReadyVideo = Boolean(isVideoCandidate && resolvedUri);
  const hasReadyImage = Boolean(
    candidate && candidate.tipo_recurso === 'IMAGEN' && resolvedUri,
  );
  const showReferentialChip =
    (!hasReadyVideo && !hasReadyImage) || Boolean(candidate?.es_referencial);

  const shouldShowControlsBar =
    (showSpeedToggle || showReplayButton) && mediaMode !== 'image' && !compact;

  return (
    <View
      style={[
        styles.wrapper,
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
          compact && styles.stageCompact,
          {
            backgroundColor: hasReadyVideo
              ? colors.cameraBackground
              : colors.background,
          },
        ]}
      >
        {hasReadyVideo && resolvedUri ? (
          <PresenterVideoHost
            key={`${sena.id}:${resolvedUri}`}
            uri={resolvedUri}
            playbackSpeed={playbackSpeed}
            replayNonce={replayNonce}
            isAppForeground={isAppForeground}
          />
        ) : hasReadyImage && resolvedUri ? (
          <Image
            source={{ uri: resolvedUri }}
            style={styles.mediaCanvas}
            resizeMode="contain"
            accessibilityLabel={
              hideTextLabels
                ? 'Ilustración referencial de seña LSN'
                : `Ilustración referencial de ${sena.nombre_comun}`
            }
          />
        ) : (
          <Animated.View style={[styles.referentialFallback, replayStyle]}>
            <HandSignIcon size={compact ? 56 : 84} tone="secondary" />
            {!hideTextLabels ? (
              <Text
                numberOfLines={1}
                style={[
                  styles.revealedLabel,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                  },
                ]}
              >
                {sena.nombre_comun.trim()}
              </Text>
            ) : null}
          </Animated.View>
        )}

        {showReferentialChip || showTypeHint ? (
          <View style={styles.badgeOverlay} pointerEvents="none">
            {showReferentialChip ? (
              <MetaChip label="Ilustración referencial" />
            ) : null}
            {showTypeHint ? (
              <MetaChip
                label={sena.tipo === 'ESTATICA' ? 'Estática' : 'Dinámica'}
              />
            ) : null}
          </View>
        ) : null}
      </View>

      {shouldShowControlsBar ? (
        <View
          style={[
            styles.speedBar,
            {
              borderTopColor: colors.border,
              borderTopWidth: borderWidth,
            },
          ]}
        >
          {showSpeedToggle ? (
            <View
              style={styles.speedGroup}
              accessibilityRole="radiogroup"
              accessibilityLabel="Velocidad de reproducción"
            >
              {SPEED_OPTIONS.map((opt) => (
                <SpeedTogglePill
                  key={opt.label}
                  option={opt}
                  active={playbackSpeed === opt.value}
                  onPress={setPlaybackSpeed}
                />
              ))}
            </View>
          ) : (
            <View />
          )}

          {showReplayButton ? (
            <IconButton
              accessibilityLabel="Repetir demostración"
              onPress={handleReplay}
              style={[
                styles.replayButton,
                {
                  backgroundColor: colors.chipNeutral,
                  borderColor: colors.border,
                  borderWidth,
                },
              ]}
            >
              <ArrowCounterClockwise size={18} color={colors.textPrimary} weight="bold" />
            </IconButton>
          ) : null}
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: RADII.cardLarge,
    overflow: 'hidden',
  },
  stage: {
    width: '100%',
    aspectRatio: 16 / 10,
    minHeight: 168,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  stageCompact: {
    aspectRatio: 1,
    minHeight: 112,
    paddingTop: SPACING.xxl,
  },
  mediaCanvas: {
    width: '100%',
    height: '100%',
  },
  referentialFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.md,
  },
  revealedLabel: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
  },
  badgeOverlay: {
    position: 'absolute',
    top: SPACING.sm,
    left: SPACING.sm,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  speedBar: {
    minHeight: TOUCH_TARGET.minSize + SPACING.xs,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  speedGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  speedPill: {
    minHeight: TOUCH_TARGET.minSize,
    minWidth: 64,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  speedText: {
    fontVariant: ['tabular-nums'],
  },
  replayButton: {
    borderRadius: RADII.pill,
  },
});
