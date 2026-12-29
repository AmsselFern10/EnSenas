import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  ArrowCounterClockwise,
  Pause,
  Play,
  WifiSlash,
} from 'phosphor-react-native';
import {
  VIDEO_PLAYBACK_SPEEDS,
  type VideoPlaybackSpeed,
} from '@/core/constants';
import {
  dictionaryRepository,
  type ResolveMediaResult,
} from '@/data/repositories/dictionaryRepository';
import type { MultimediaSena, Sena } from '@/data/supabase/types';
import { HandSignIcon } from '@/ui/components/HandSignIcon';
import { IconButton } from '@/ui/components/IconButton';
import {
  isLsnDynamicLetter,
  LsnAlphabetVector,
  resolveLsnAlphabetTokenFromSign,
} from '@/ui/components/LsnAlphabetVector';
import { MetaChip } from '@/ui/components/MetaChip';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { MOTION_DURATION, MOTION_EASING } from '@/ui/tokens/motion';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import { useGamePlayback } from '../hooks/GamePlaybackContext';
import {
  PresenterVideoHost,
  SpeedTogglePill,
} from './SignMediaControls';
import {
  buildMediaFallbackChain,
  type ResolvedMediaCandidate,
  type SignMediaLoadState,
  type SignPresenterMediaMode,
} from './signMediaFallback';

export {
  buildMediaFallbackChain,
  type ResolvedMediaCandidate,
  type SignMediaLoadState,
  type SignPresenterMediaMode,
};

export interface SignMediaPresenterProps {
  sena: Sena;
  multimedia?: readonly MultimediaSena[];
  isOnline?: boolean;
  wifiOnly?: boolean;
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
  /**
   * Variante visual de superficie: `'card'` (default) para tarjetas principales
   * o `'tile'` para casillas de cuadrícula (escala vectores e íconos según el lado real).
   */
  surface?: 'card' | 'tile';
  compact?: boolean;
  paused?: boolean;
  onReadyStateChange?: (state: SignMediaLoadState) => void;
}

export interface PrefetchSignMediaOptions {
  isOnline: boolean;
  wifiOnly: boolean;
  signal?: AbortSignal;
}

/**
 * Precarga ligera del primer candidato multimedia de la siguiente ronda.
 * Silencia errores porque la resolución real se reintenta al montar la pantalla.
 */
export function prefetchSignMediaCandidate(
  sena: Sena | null | undefined,
  allMedia: readonly MultimediaSena[],
  mediaMode: SignPresenterMediaMode,
  options: PrefetchSignMediaOptions,
): void {
  if (!sena || !options.isOnline || options.signal?.aborted) return;
  const [firstCandidate] = buildMediaFallbackChain(sena.id, allMedia, mediaMode);
  if (!firstCandidate) return;

  if (firstCandidate.kind === 'poster') {
    void dictionaryRepository
      .resolveStoragePathResource(firstCandidate.storagePath, {
        updatedAt: firstCandidate.updatedAt,
        allowNetwork: options.isOnline,
        wifiOnly: options.wifiOnly,
        signal: options.signal,
      })
      .catch(() => {});
  } else {
    void dictionaryRepository
      .resolveMediaResource(firstCandidate.media, {
        allowNetwork: options.isOnline,
        wifiOnly: options.wifiOnly,
        signal: options.signal,
      })
      .catch(() => {});
  }
}

const EMPTY_MULTIMEDIA: readonly MultimediaSena[] = [];

const SPEED_OPTIONS: readonly { value: VideoPlaybackSpeed; label: string; a11y: string }[] = [
  { value: VIDEO_PLAYBACK_SPEEDS.normal, label: '1.0×', a11y: 'Velocidad normal 1.0x' },
  { value: VIDEO_PLAYBACK_SPEEDS.slow, label: '0.5×', a11y: 'Cámara lenta 0.5x' },
];


interface KeyedMediaState {
  scopeKey: string;
  candidate: ResolvedMediaCandidate | null;
  status: SignMediaLoadState;
  uri: string | null;
  error: string | null;
}

/**
 * Puente multimedia desacoplado y blindado para minijuegos (2.2):
 * - Estado clave-valor ligado a `sena.id + mediaMode + cadena`: elimina ventanas
 *   de URI obsoleta de la pregunta anterior (anti-spoiler estricto).
 * - Cadena de respaldo ordenada (`VIDEO -> AVATAR -> IMAGEN -> poster_path -> referencial`).
 * - Cancelación real con `AbortController`, respeto a `wifi_only_downloads`, pausa
 *   manual / `reducedMotion` / confirmación de salida y manejo de error con reintento.
 */
export const SignMediaPresenter = memo(function SignMediaPresenter({
  sena,
  multimedia,
  isOnline: isOnlineProp,
  wifiOnly: wifiOnlyProp,
  mediaMode = 'auto',
  hideTextLabels = true,
  showTypeHint = false,
  showSpeedToggle = false,
  showReplayButton = false,
  defaultPlaybackRate = VIDEO_PLAYBACK_SPEEDS.normal,
  surface = 'card',
  compact = false,
  paused = false,
  onReadyStateChange,
}: SignMediaPresenterProps) {
  const { colors, borderWidth, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const { height: windowHeight } = useWindowDimensions();
  const isCompactHeight = windowHeight < 680;
  const isTileSurface = surface === 'tile';
  const alphabetToken = useMemo(() => resolveLsnAlphabetTokenFromSign(sena), [sena]);
  const hasVectorFallback = Boolean(alphabetToken);
  const playbackCtx = useGamePlayback();
  const isOnline = isOnlineProp ?? playbackCtx.isOnline ?? false;
  const wifiOnly = wifiOnlyProp ?? playbackCtx.wifiOnly ?? true;

  const sourceMediaList = multimedia ?? playbackCtx.multimedia ?? EMPTY_MULTIMEDIA;
  const fallbackChain = useMemo(
    () => buildMediaFallbackChain(sena.id, sourceMediaList, mediaMode),
    [mediaMode, sena.id, sourceMediaList],
  );
  const scopeKey = useMemo(
    () => `${sena.id}|${mediaMode}|${fallbackChain.map((c) => c.key).join(',')}`,
    [fallbackChain, mediaMode, sena.id],
  );

  const [mediaState, setMediaState] = useState<KeyedMediaState>({
    scopeKey,
    candidate: null,
    status: fallbackChain.length > 0 ? 'loading' : 'fallback',
    uri: null,
    error: null,
  });
  const [allowCellularScopeKey, setAllowCellularScopeKey] = useState<string | null>(
    null,
  );
  const [retryTick, setRetryTick] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] =
    useState<VideoPlaybackSpeed>(defaultPlaybackRate);
  const [isPlaying, setIsPlaying] = useState(!reducedMotion);
  const [replayNonce, setReplayNonce] = useState(0);
  const [focusedControl, setFocusedControl] = useState<string | null>(null);

  const allowCellularOverride = allowCellularScopeKey === scopeKey;
  const isExternallyPaused = paused || playbackCtx.paused;

  useEffect(() => {
    setPlaybackSpeed(defaultPlaybackRate);
    setIsPlaying(!reducedMotion);
  }, [defaultPlaybackRate, reducedMotion, sena.id]);

  // Resolver la cadena de respaldo con cancelación real al cambiar pregunta o desmontar
  useEffect(() => {
    if (fallbackChain.length === 0) {
      setMediaState({
        scopeKey,
        candidate: null,
        status: 'fallback',
        uri: null,
        error: null,
      });
      return;
    }

    const controller = new AbortController();
    setMediaState({
      scopeKey,
      candidate: null,
      status: 'loading',
      uri: null,
      error: null,
    });

    void (async () => {
      let lastBlockedError: string | null = null;
      let sawWifiBlocked = false;
      let lastError: string | null = null;

      for (const candidate of fallbackChain) {
        if (controller.signal.aborted) return;

        let result: ResolveMediaResult;
        try {
          if (candidate.kind === 'poster') {
            result = await dictionaryRepository.resolveStoragePathResource(
              candidate.storagePath,
              {
                updatedAt: candidate.updatedAt,
                allowNetwork: isOnline,
                wifiOnly,
                allowCellularOverride,
                signal: controller.signal,
              },
            );
          } else {
            result = await dictionaryRepository.resolveMediaResource(
              candidate.media,
              {
                allowNetwork: isOnline,
                wifiOnly,
                allowCellularOverride,
                signal: controller.signal,
              },
            );
          }
        } catch {
          result = {
            status: 'error',
            uri: null,
            error: 'No se pudo cargar esta demostración en este momento.',
          };
        }

        if (controller.signal.aborted) return;

        if (result.status === 'ready' && result.uri) {
          setMediaState({
            scopeKey,
            candidate,
            status: 'ready',
            uri: result.uri,
            error: null,
          });
          return;
        }

        if (result.status === 'wifi_blocked') {
          sawWifiBlocked = true;
          lastBlockedError =
            result.error ??
            'Solo con Wi-Fi está activo. Puedes descargar usando datos móviles.';
        } else if (result.status === 'error') {
          lastError =
            result.error ??
            'No se pudo cargar esta demostración en este momento.';
        }
      }

      if (controller.signal.aborted) return;

      if (sawWifiBlocked) {
        setMediaState({
          scopeKey,
          candidate: null,
          status: 'wifi_blocked',
          uri: null,
          error: lastBlockedError,
        });
      } else if (lastError) {
        setMediaState({
          scopeKey,
          candidate: null,
          status: 'error',
          uri: null,
          error: lastError,
        });
      } else {
        setMediaState({
          scopeKey,
          candidate: null,
          status: 'fallback',
          uri: null,
          error: null,
        });
      }
    })();

    return () => {
      controller.abort();
    };
  }, [allowCellularOverride, fallbackChain, isOnline, retryTick, scopeKey, wifiOnly]);

  // CR-02: nunca exponer URI ni candidato de una seña distinta a `scopeKey`
  const isCurrentScope = mediaState.scopeKey === scopeKey;
  const effectiveStatus: SignMediaLoadState = isCurrentScope
    ? mediaState.status
    : fallbackChain.length > 0
      ? 'loading'
      : 'fallback';
  const activeCandidate = isCurrentScope ? mediaState.candidate : null;
  const activeUri =
    isCurrentScope && mediaState.status === 'ready' ? mediaState.uri : null;

  useEffect(() => {
    onReadyStateChange?.(effectiveStatus);
  }, [effectiveStatus, onReadyStateChange]);

  const replayOpacity = useSharedValue(1);
  const replayStyle = useAnimatedStyle(() => ({
    opacity: replayOpacity.value,
  }));

  const handleReplay = useCallback(() => {
    triggerSelectionHaptic();
    setReplayNonce((prev) => prev + 1);
    setIsPlaying(true);
    if (!reducedMotion) {
      replayOpacity.value = 0.65;
      replayOpacity.value = withTiming(1, {
        duration: MOTION_DURATION.togglePill,
        easing: MOTION_EASING.easeOut,
      });
    }
  }, [reducedMotion, replayOpacity, triggerSelectionHaptic]);

  const handleTogglePlay = useCallback(() => {
    triggerSelectionHaptic();
    setIsPlaying((prev) => !prev);
  }, [triggerSelectionHaptic]);

  const handleRetry = useCallback(() => {
    triggerSelectionHaptic();
    setRetryTick((prev) => prev + 1);
  }, [triggerSelectionHaptic]);

  const handleAllowCellular = useCallback(() => {
    triggerSelectionHaptic();
    setAllowCellularScopeKey(scopeKey);
    setRetryTick((prev) => prev + 1);
  }, [scopeKey, triggerSelectionHaptic]);

  const handleMediaError = useCallback(() => {
    setMediaState({
      scopeKey,
      candidate: null,
      status: 'error',
      uri: null,
      error: 'No se pudo reproducir este archivo. Puedes reintentar.',
    });
  }, [scopeKey]);

  const isVideoReady = Boolean(
    activeUri &&
    activeCandidate &&
    (activeCandidate.kind === 'video' || activeCandidate.kind === 'avatar'),
  );
  const isImageReady = Boolean(
    activeUri &&
    activeCandidate &&
    (activeCandidate.kind === 'image' || activeCandidate.kind === 'poster'),
  );
  const showReferentialChip =
    !isTileSurface &&
    ((!isVideoReady && !isImageReady && !hasVectorFallback) ||
      Boolean(activeCandidate?.esReferencial));

  const shouldShowControlsBar =
    !compact &&
    (isVideoReady || ((showSpeedToggle || showReplayButton) && mediaMode !== 'image'));

  return (
    <View
      style={[
        isTileSurface ? styles.wrapperTile : styles.wrapper,
        !isTileSurface
          ? {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth,
            }
          : null,
      ]}
    >
      <View
        style={[
          styles.stage,
          isTileSurface
            ? styles.stageTile
            : compact
              ? styles.stageCompact
              : isCompactHeight
                ? styles.stageShortScreen
                : null,
          {
            backgroundColor: isTileSurface
              ? 'transparent'
              : isVideoReady
                ? colors.cameraBackground
                : colors.background,
          },
        ]}
      >
        {isVideoReady && activeUri ? (
          <PresenterVideoHost
            key={`${scopeKey}:${activeUri}`}
            uri={activeUri}
            playbackSpeed={playbackSpeed}
            replayNonce={replayNonce}
            isPlaying={isPlaying}
            isExternallyPaused={isExternallyPaused}
            onPlaybackError={handleMediaError}
          />
        ) : isImageReady && activeUri ? (
          <Image
            key={`${scopeKey}:${activeUri}`}
            source={{ uri: activeUri }}
            style={styles.mediaCanvas}
            resizeMode="contain"
            onError={handleMediaError}
            accessibilityLabel={
              hideTextLabels
                ? 'Ilustración referencial de seña LSN'
                : `Ilustración referencial de ${sena.nombre_comun}`
            }
          />
        ) : effectiveStatus === 'loading' ? (
          <View
            accessibilityLabel="Cargando demostración"
            style={styles.referentialFallback}
          >
            <ActivityIndicator size="small" color={colors.secondary} />
            {!compact ? (
              <Text
                maxFontSizeMultiplier={1.35}
                style={[
                  styles.statusNote,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                  },
                ]}
              >
                Cargando demostración...
              </Text>
            ) : null}
          </View>
        ) : effectiveStatus === 'wifi_blocked' ? (
          <View style={styles.referentialFallback}>
            <WifiSlash size={compact ? 26 : 34} color={colors.secondary} weight="duotone" />
            {!compact ? (
              <>
                <Text
                  maxFontSizeMultiplier={1.35}
                  style={[
                    styles.statusNote,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  Solo con Wi-Fi está activo
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Usar datos móviles para cargar esta demostración"
                  onFocus={() => setFocusedControl('cellular')}
                  onBlur={() => setFocusedControl(null)}
                  onPress={handleAllowCellular}
                  style={({ pressed }) => [
                    styles.inlineActionBtn,
                    {
                      backgroundColor: colors.secondarySoft,
                      borderColor:
                        focusedControl === 'cellular'
                          ? colors.primary
                          : colors.secondaryBorder,
                      borderWidth:
                        focusedControl === 'cellular'
                          ? Math.max(borderWidth, 2)
                          : borderWidth,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}
                >
                  <Text
                    maxFontSizeMultiplier={1.35}
                    style={[
                      styles.inlineActionText,
                      {
                        color: colors.secondary,
                        fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                      },
                    ]}
                  >
                    Usar datos móviles
                  </Text>
                </Pressable>
              </>
            ) : null}
          </View>
        ) : effectiveStatus === 'error' ? (
          <View style={styles.referentialFallback}>
            <HandSignIcon size={compact ? 46 : 68} tone="secondary" />
            {!compact ? (
              <>
                <Text
                  maxFontSizeMultiplier={1.35}
                  style={[
                    styles.statusNote,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  No se pudo cargar la demostración
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Reintentar carga de demostración"
                  onFocus={() => setFocusedControl('retry')}
                  onBlur={() => setFocusedControl(null)}
                  onPress={handleRetry}
                  style={({ pressed }) => [
                    styles.inlineActionBtn,
                    {
                      backgroundColor: colors.chipNeutral,
                      borderColor:
                        focusedControl === 'retry' ? colors.primary : colors.border,
                      borderWidth:
                        focusedControl === 'retry'
                          ? Math.max(borderWidth, 2)
                          : borderWidth,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}
                >
                  <Text
                    maxFontSizeMultiplier={1.35}
                    style={[
                      styles.inlineActionText,
                      {
                        color: colors.textPrimary,
                        fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                      },
                    ]}
                  >
                    Reintentar
                  </Text>
                </Pressable>
              </>
            ) : null}
          </View>
        ) : (
          <Animated.View style={[styles.referentialFallback, replayStyle]}>
            <HandSignIcon size={compact ? 56 : 84} tone="secondary" />
            {!hideTextLabels ? (
              <Text
                maxFontSizeMultiplier={1.35}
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

          <View style={styles.rightControls}>
            {isVideoReady ? (
              <IconButton
                accessibilityLabel={
                  isPlaying ? 'Pausar demostración' : 'Reproducir demostración'
                }
                onPress={handleTogglePlay}
                style={[
                  styles.replayButton,
                  {
                    backgroundColor: colors.chipNeutral,
                    borderColor: colors.border,
                    borderWidth,
                  },
                ]}
              >
                {isPlaying ? (
                  <Pause size={18} color={colors.textPrimary} weight="fill" />
                ) : (
                  <Play size={18} color={colors.textPrimary} weight="fill" />
                )}
              </IconButton>
            ) : null}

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
                <ArrowCounterClockwise
                  size={18}
                  color={colors.textPrimary}
                  weight="bold"
                />
              </IconButton>
            ) : null}
          </View>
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
  wrapperTile: {
    width: '100%',
    height: '100%',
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
  stageTile: {
    width: '100%',
    height: '100%',
    aspectRatio: undefined,
    minHeight: 0,
  },
  stageShortScreen: {
    aspectRatio: 16 / 8,
    minHeight: 128,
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
    gap: SPACING.xs + 2,
    paddingHorizontal: SPACING.md,
  },
  statusNote: {
    fontFamily: FONT_FAMILY.medium,
    textAlign: 'center',
  },
  inlineActionBtn: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineActionText: {
    fontFamily: FONT_FAMILY.semiBold,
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
  rightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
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

