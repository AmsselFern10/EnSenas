import React, { memo, useEffect, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { type VideoPlayer, VideoView } from 'expo-video';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowCounterClockwise, Pause, Play, X } from 'phosphor-react-native';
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

interface SignFullscreenModalProps {
  visible: boolean;
  sena: Sena;
  activeTab: SignMediaTab | null;
  resolvedUri: string | null;
  mediaStatus: MediaResolutionStatus;
  player: VideoPlayer | null;
  playbackSpeed: VideoPlaybackSpeed;
  isPlaying: boolean;
  onTogglePlayPause: () => void;
  onChangeSpeed: (speed: VideoPlaybackSpeed) => void;
  onClose: () => void;
}

const SPEED_OPTIONS: readonly { value: VideoPlaybackSpeed; label: string }[] = [
  { value: VIDEO_PLAYBACK_SPEEDS.normal, label: '1.0x Normal' },
  { value: VIDEO_PLAYBACK_SPEEDS.medium, label: '0.75x Media' },
  { value: VIDEO_PLAYBACK_SPEEDS.slow, label: '0.5x Lenta' },
];

/**
 * Visor inmersivo 1.3B en pantalla completa sobre superficie oscura (colors.cameraBackground).
 * Conserva controles de reproducción y velocidad (1.0× / 0.75× / 0.5×) >= 48 × 48 dp.
 */
export const SignFullscreenModal = memo(function SignFullscreenModal({
  visible,
  sena,
  activeTab,
  resolvedUri,
  mediaStatus,
  player,
  playbackSpeed,
  isPlaying,
  onTogglePlayPause,
  onChangeSpeed,
  onClose,
}: SignFullscreenModalProps) {
  const { colors, borderWidth, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [focusedSpeed, setFocusedSpeed] = useState<VideoPlaybackSpeed | null>(
    null,
  );
  const [exitFocused, setExitFocused] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [resolvedUri]);

  const isVideoTab = activeTab?.kind === 'video' || activeTab?.kind === 'avatar';
  const isImageTab = activeTab?.kind === 'image';
  const hasReadyVideo = Boolean(
    visible && isVideoTab && resolvedUri && player && mediaStatus === 'ready',
  );
  const hasReadyImage = Boolean(
    visible && isImageTab && resolvedUri && mediaStatus === 'ready' && !imageFailed,
  );

  return (
    <Modal
      visible={visible}
      transparent={false}
      animationType={reducedMotion ? 'fade' : 'slide'}
      supportedOrientations={['portrait', 'landscape']}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <SafeAreaView
        style={[styles.screen, { backgroundColor: colors.cameraBackground }]}
        edges={['top', 'bottom', 'left', 'right']}
      >
        <StatusBar style="light" />

        <View style={styles.topBar}>
          <View style={styles.titleBlock}>
            <Text
              numberOfLines={1}
              style={[
                styles.glosa,
                {
                  color: colors.onHeader,
                  fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                },
              ]}
            >
              {sena.glosa.trim().toUpperCase()}
            </Text>
            {activeTab?.label ? (
              <Text
                numberOfLines={1}
                style={[
                  styles.subtitle,
                  {
                    color: colors.headerSubtleText,
                    fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                  },
                ]}
              >
                {activeTab.label}
              </Text>
            ) : null}
          </View>

          <IconButton
            accessibilityLabel="Cerrar pantalla completa"
            onPress={onClose}
            style={[
              styles.closeButton,
              {
                backgroundColor: colors.headerGlassBg,
                borderColor: colors.headerGlassBorder,
                borderWidth,
              },
            ]}
          >
            <X size={22} color={colors.onHeader} weight="bold" />
          </IconButton>
        </View>

        <View style={styles.stage}>
          {hasReadyVideo ? (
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
              onError={() => setImageFailed(true)}
              accessibilityLabel={`Ilustración ampliada de ${sena.glosa}`}
            />
          ) : (
            <View style={styles.guideStage}>
              <HandSignIcon size={120} tone="primary" />
            </View>
          )}
        </View>

        <View style={styles.bottomBar}>
          {hasReadyVideo ? (
            <>
              <IconButton
                accessibilityLabel={isPlaying ? 'Pausar video' : 'Reproducir video'}
                onPress={() => {
                  triggerSelectionHaptic();
                  onTogglePlayPause();
                }}
                style={[
                  styles.bottomActionBtn,
                  {
                    backgroundColor: colors.headerGlassBg,
                    borderColor: colors.headerGlassBorder,
                    borderWidth,
                  },
                ]}
              >
                {isPlaying ? (
                  <Pause size={22} color={colors.onHeader} weight="fill" />
                ) : (
                  <Play size={22} color={colors.onHeader} weight="fill" />
                )}
              </IconButton>

              <IconButton
                accessibilityLabel="Repetir video desde el inicio"
                onPress={() => {
                  triggerSelectionHaptic();
                  if (player) {
                    player.currentTime = 0;
                    if (!isPlaying) {
                      onTogglePlayPause();
                    }
                    player.play();
                  }
                }}
                style={[
                  styles.bottomActionBtn,
                  {
                    backgroundColor: colors.headerGlassBg,
                    borderColor: colors.headerGlassBorder,
                    borderWidth,
                  },
                ]}
              >
                <ArrowCounterClockwise size={20} color={colors.onHeader} weight="bold" />
              </IconButton>

              <View
                style={styles.speedRow}
                accessibilityRole="radiogroup"
                accessibilityLabel="Velocidad de reproducción"
              >
                {SPEED_OPTIONS.map((opt) => {
                  const active = playbackSpeed === opt.value;
                  const focused = focusedSpeed === opt.value;
                  return (
                    <Pressable
                      key={opt.label}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: active }}
                      onFocus={() => setFocusedSpeed(opt.value)}
                      onBlur={() =>
                        setFocusedSpeed((prev) => (prev === opt.value ? null : prev))
                      }
                      onPress={() => {
                        if (!active) {
                          triggerSelectionHaptic();
                          onChangeSpeed(opt.value);
                        }
                      }}
                      style={({ pressed }) => [
                        styles.speedPill,
                        {
                          backgroundColor: active
                            ? colors.invertedButtonBg
                            : colors.headerGlassBg,
                          borderColor: focused
                            ? colors.primary
                            : colors.headerGlassBorder,
                          borderWidth: focused
                            ? Math.max(borderWidth, 2)
                            : borderWidth,
                          opacity: pressed ? 0.78 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.speedText,
                          {
                            color: active
                              ? colors.invertedButtonText
                              : colors.onHeader,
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
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar pantalla completa"
              onFocus={() => setExitFocused(true)}
              onBlur={() => setExitFocused(false)}
              onPress={onClose}
              style={({ pressed }) => [
                styles.exitFullButton,
                {
                  backgroundColor: colors.headerGlassBg,
                  borderColor: exitFocused
                    ? colors.primary
                    : colors.headerGlassBorder,
                  borderWidth: exitFocused
                    ? Math.max(borderWidth, 2)
                    : borderWidth,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.exitFullText,
                  {
                    color: colors.onHeader,
                    fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                  },
                ]}
              >
                Volver a la ficha
              </Text>
            </Pressable>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
});

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  glosa: {
    fontFamily: FONT_FAMILY.bold,
    letterSpacing: 0.45,
  },
  subtitle: {
    fontFamily: FONT_FAMILY.medium,
  },
  closeButton: {
    borderRadius: RADII.pill,
  },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  mediaCanvas: {
    width: '100%',
    height: '100%',
  },
  guideStage: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  bottomBar: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  bottomActionBtn: {
    borderRadius: RADII.pill,
  },
  speedRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  speedPill: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  speedText: {
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
  },
  exitFullButton: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.xxl,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitFullText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
});
