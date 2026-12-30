import React, { memo, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { type VideoPlayer, VideoView } from 'expo-video';
import {
  ArrowClockwise,
  ArrowsOut,
  Pause,
  Play,
  WifiHigh,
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
  posterUri?: string | null;
  mediaStatus: MediaResolutionStatus;
  mediaError?: string | null;
  player: VideoPlayer | null;
  isFullscreen: boolean;
  isScreenFocused?: boolean;
  playbackSpeed: VideoPlaybackSpeed;
  isPlaying: boolean;
  onTogglePlayPause: () => void;
  onChangeSpeed: (speed: VideoPlaybackSpeed) => void;
  onOpenFullscreen: () => void;
  onRetryMedia?: () => void;
  onAllowCellular?: () => void;
  /** Cambio rápido a otro recurso multimedia cuando el activo falla. */
  onTryNextMedia?: () => void;
}

const SPEED_OPTIONS: readonly {
  value: VideoPlaybackSpeed;
  label: string;
  a11y: string;
}[] = [
  {
    value: VIDEO_PLAYBACK_SPEEDS.normal,
    label: '1.0x',
    a11y: 'Velocidad normal 1.0x',
  },
  {
    value: VIDEO_PLAYBACK_SPEEDS.medium,
    label: '0.75x',
    a11y: 'Velocidad intermedia 0.75x',
  },
  {
    value: VIDEO_PLAYBACK_SPEEDS.slow,
    label: '0.5x',
    a11y: 'Cámara lenta 0.5x',
  },
];

/**
 * Barra de progreso de 3 px aislada en su propio componente memoizado:
 * escucha `timeUpdate` (~4 Hz) sin re-renderizar el visor completo.
 */
const VideoProgressBar = memo(function VideoProgressBar({
  player,
  visible,
}: {
  player: VideoPlayer | null;
  visible: boolean;
}) {
  const { colors } = useAppTheme();
  const [progressRatio, setProgressRatio] = useState(0);

  useEffect(() => {
    setProgressRatio(0);
    if (!player || !visible) return;
    const timeSub = player.addListener('timeUpdate', ({ currentTime }) => {
      const duration = player.duration;
      if (
        typeof duration === 'number' &&
        duration > 0 &&
        Number.isFinite(duration)
      ) {
        setProgressRatio(Math.max(0, Math.min(1, currentTime / duration)));
      }
    });
    return () => {
      timeSub.remove();
    };
  }, [player, visible]);

  if (!visible) return null;

  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.progressTrack, { backgroundColor: colors.headerGlassBg }]}
    >
      <View
        style={[
          styles.progressFill,
          {
            backgroundColor: colors.primary,
            width: `${Math.round(progressRatio * 100)}%`,
          },
        ]}
      />
    </View>
  );
});

/**
 * Visor demostrativo minimalista en bucle continuo con vista previa, carga sutil,
 * manejo de errores con reintento, respeto a solo Wi-Fi y pausa automática al salir.
 */
export const SignDemoPlayer = memo(function SignDemoPlayer({
  sena,
  activeTab,
  resolvedUri,
  posterUri = null,
  mediaStatus,
  mediaError = null,
  player,
  isFullscreen,
  isScreenFocused = true,
  playbackSpeed,
  isPlaying,
  onTogglePlayPause,
  onChangeSpeed,
  onOpenFullscreen,
  onRetryMedia,
  onAllowCellular,
  onTryNextMedia,
}: SignDemoPlayerProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const { height: windowHeight } = useWindowDimensions();
  const isCompactHeight = windowHeight < 680;
  const [isAppForeground, setIsAppForeground] = useState(
    AppState.currentState === 'active',
  );
  const [focusedSpeed, setFocusedSpeed] = useState<VideoPlaybackSpeed | null>(
    null,
  );
  const [imageFailed, setImageFailed] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [playerFailed, setPlayerFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [resolvedUri]);

  useEffect(() => {
    setPosterFailed(false);
  }, [posterUri]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setIsAppForeground(nextState === 'active');
    });
    return () => sub.remove();
  }, []);

  const isVideoTab = activeTab?.kind === 'video' || activeTab?.kind === 'avatar';
  const isImageTab = activeTab?.kind === 'image';
  const hasReadyVideo = Boolean(
    isVideoTab && resolvedUri && player && mediaStatus === 'ready' && !playerFailed,
  );
  const hasReadyImage = Boolean(
    isImageTab && resolvedUri && mediaStatus === 'ready' && !imageFailed,
  );
  const showPoster = Boolean(posterUri && !posterFailed);

  // Escuchar estado real y progreso del reproductor nativo
  useEffect(() => {
    setPlayerReady(false);
    setPlayerFailed(false);

    if (!player) return;

    player.timeUpdateEventInterval = 0.25;
    if (player.status === 'readyToPlay') {
      setPlayerReady(true);
    } else if (player.status === 'error') {
      setPlayerFailed(true);
    }

    const statusSub = player.addListener('statusChange', ({ status }) => {
      if (status === 'readyToPlay') {
        setPlayerReady(true);
        setPlayerFailed(false);
      } else if (status === 'error') {
        setPlayerFailed(true);
        setPlayerReady(false);
      }
    });

    return () => {
      statusSub.remove();
    };
  }, [player]);

  // Controlar reproducción respetando foco de pantalla y segundo plano
  useEffect(() => {
    if (!player || !hasReadyVideo) return;
    player.loop = true;
    player.muted = true;
    player.playbackRate = playbackSpeed;
    if (isPlaying && isAppForeground && isScreenFocused) {
      player.play();
    } else {
      player.pause();
    }
  }, [hasReadyVideo, isAppForeground, isPlaying, isScreenFocused, playbackSpeed, player]);

  const showErrorState = mediaStatus === 'error' || playerFailed;
  const showWifiBlocked = mediaStatus === 'wifi_blocked';
  const showLoading = mediaStatus === 'loading';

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
          isCompactHeight ? styles.stageCompactHeight : null,
          {
            backgroundColor: hasReadyVideo
              ? colors.cameraBackground
              : colors.background,
          },
        ]}
      >
        {hasReadyVideo && !isFullscreen ? (
          <>
            <VideoView
              player={player}
              style={styles.mediaCanvas}
              contentFit="contain"
              nativeControls={false}
              surfaceType="textureView"
            />
            {!playerReady && showPoster && posterUri ? (
              <Image
                source={{ uri: posterUri }}
                style={StyleSheet.absoluteFill}
                resizeMode="contain"
                onError={() => setPosterFailed(true)}
                accessibilityLabel={`Vista previa de ${sena.glosa}`}
              />
            ) : null}
          </>
        ) : hasReadyImage && resolvedUri ? (
          <Image
            source={{ uri: resolvedUri }}
            style={styles.mediaCanvas}
            resizeMode="contain"
            onError={() => setImageFailed(true)}
            accessibilityLabel={`Demostración visual de ${sena.glosa}`}
          />
        ) : showLoading ? (
          <View style={styles.centeredVisual}>
            {showPoster && posterUri ? (
              <Image
                source={{ uri: posterUri }}
                style={styles.posterPreview}
                resizeMode="contain"
                onError={() => setPosterFailed(true)}
              />
            ) : (
              <HandSignIcon size={76} tone="secondary" />
            )}
            <ActivityIndicator size="small" color={colors.primary} />
            <Text
              style={[
                styles.stateMessage,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              Cargando demostración...
            </Text>
          </View>
        ) : showWifiBlocked ? (
          <View style={styles.centeredVisual}>
            <WifiHigh size={44} color={colors.primary} weight="duotone" />
            <Text
              style={[
                styles.stateMessage,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                },
              ]}
            >
              {mediaError ??
                'Solo con Wi-Fi está activo. Conéctate a Wi-Fi o descarga con datos móviles.'}
            </Text>
            {onAllowCellular ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Descargar esta demostración con datos móviles"
                onPress={() => {
                  triggerSelectionHaptic();
                  onAllowCellular();
                }}
                style={({ pressed }) => [
                  styles.inlineActionBtn,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primary,
                    borderWidth,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.inlineActionText,
                    {
                      color: colors.primary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                    },
                  ]}
                >
                  Usar datos móviles
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : showErrorState ? (
          <View style={styles.centeredVisual}>
            <HandSignIcon size={72} tone="secondary" />
            <Text
              style={[
                styles.stateMessage,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              {mediaError ?? 'No se pudo reproducir esta demostración ahora.'}
            </Text>
            {onRetryMedia ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Reintentar carga de demostración"
                onPress={() => {
                  triggerSelectionHaptic();
                  onRetryMedia();
                }}
                style={({ pressed }) => [
                  styles.inlineActionBtn,
                  {
                    backgroundColor: colors.chipNeutral,
                    borderColor: colors.border,
                    borderWidth,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <ArrowClockwise size={16} color={colors.textPrimary} weight="bold" />
                <Text
                  style={[
                    styles.inlineActionText,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                    },
                  ]}
                >
                  Reintentar
                </Text>
              </Pressable>
            ) : null}
            {onTryNextMedia ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Probar otro recurso multimedia"
                onPress={() => {
                  triggerSelectionHaptic();
                  onTryNextMedia();
                }}
                style={({ pressed }) => [
                  styles.inlineActionBtn,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primary,
                    borderWidth,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.inlineActionText,
                    {
                      color: colors.primary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                    },
                  ]}
                >
                  Probar otro recurso
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : showPoster && posterUri ? (
          <Image
            source={{ uri: posterUri }}
            style={styles.mediaCanvas}
            resizeMode="contain"
            onError={() => setPosterFailed(true)}
            accessibilityLabel={`Vista previa referencial de ${sena.glosa}`}
          />
        ) : (
          <View style={styles.centeredVisual}>
            <HandSignIcon size={92} tone="secondary" />
          </View>
        )}

        <VideoProgressBar
          player={player}
          visible={hasReadyVideo && !isFullscreen}
        />
      </View>

      <View
        style={[
          styles.controlsBar,
          isImageTab ? styles.controlsBarImage : null,
          { borderTopColor: colors.border, borderTopWidth: borderWidth },
        ]}
      >
        {!isImageTab ? (
          <>
            <IconButton
              accessibilityLabel={
                isPlaying ? 'Pausar demostración' : 'Reproducir demostración'
              }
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
                        backgroundColor: active
                          ? colors.secondarySoft
                          : colors.chipNeutral,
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
                          fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                        },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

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
    overflow: 'hidden',
  },
  stageCompactHeight: {
    aspectRatio: 16 / 9,
    minHeight: 156,
  },
  mediaCanvas: {
    width: '100%',
    height: '100%',
  },
  posterPreview: {
    width: 112,
    height: 112,
  },
  centeredVisual: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
    gap: SPACING.sm,
  },
  stateMessage: {
    fontFamily: FONT_FAMILY.medium,
    textAlign: 'center',
  },
  inlineActionBtn: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    marginTop: SPACING.xs,
  },
  inlineActionText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
  },
  progressFill: {
    height: '100%',
  },
  controlsBar: {
    minHeight: TOUCH_TARGET.minSize + SPACING.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  controlsBarImage: {
    justifyContent: 'flex-end',
  },
  controlCircle: {
    borderRadius: RADII.pill,
  },
  speedGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  speedPill: {
    minHeight: TOUCH_TARGET.minSize,
    minWidth: 48,
    paddingHorizontal: SPACING.sm + 2,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  speedText: {
    fontVariant: ['tabular-nums'],
  },
});
