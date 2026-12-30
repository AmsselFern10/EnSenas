import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  ArrowLeft,
  CameraRotate,
  HandEye,
  ShieldCheck,
} from 'phosphor-react-native';
import { IconButton } from '@/ui/components/IconButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';

export interface CameraHudOverlayProps {
  title: string;
  subtitle: string;
  onBack: () => void;
  onToggleCamera?: () => void;
  onToggleLandmarks?: () => void;
  landmarksEnabled?: boolean;
  showControls?: boolean;
  modelSourceLabel?: string | null;
  children?: React.ReactNode;
}

/**
 * Capa superior/inferior de controles accesibles sobre la vista de cámara.
 * Garantiza botones >= 48 dp, aviso de privacidad y jerarquía clara.
 */
export function CameraHudOverlay({
  title,
  subtitle,
  onBack,
  onToggleCamera,
  onToggleLandmarks,
  landmarksEnabled = true,
  showControls = true,
  modelSourceLabel,
  children,
}: CameraHudOverlayProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();

  return (
    <View style={styles.container} pointerEvents="box-none">
      <View style={styles.topBar}>
        <IconButton
          accessibilityLabel="Volver"
          onPress={onBack}
          style={[
            styles.circleBtn,
            {
              backgroundColor: colors.cameraOverlay,
              borderColor: colors.headerGlassBorder,
              borderWidth,
            },
          ]}
        >
          <ArrowLeft size={22} color={colors.onHeader} weight="bold" />
        </IconButton>

        <View
          style={[
            styles.titlePill,
            {
              backgroundColor: colors.cameraOverlay,
              borderColor: colors.headerGlassBorder,
              borderWidth,
            },
          ]}
        >
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={[
                styles.title,
                {
                  color: colors.onHeader,
                  fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                },
              ]}
            >
              {title}
            </Text>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.25}
              style={[
                styles.subtitle,
                {
                  color: colors.headerSubtleText,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {modelSourceLabel ? `${subtitle} · ${modelSourceLabel}` : subtitle}
            </Text>
        </View>

        {showControls && onToggleLandmarks ? (
          <IconButton
            accessibilityLabel={
              landmarksEnabled
                ? 'Ocultar puntos sobre la mano'
                : 'Mostrar puntos sobre la mano'
            }
            accessibilityState={{ selected: landmarksEnabled }}
            onPress={onToggleLandmarks}
            style={[
              styles.circleBtn,
              {
                backgroundColor: landmarksEnabled
                  ? colors.primary
                  : colors.cameraOverlay,
                borderColor: landmarksEnabled
                  ? colors.primary
                  : colors.headerGlassBorder,
                borderWidth,
              },
            ]}
          >
            <HandEye
              size={20}
              color={landmarksEnabled ? colors.onPrimary : colors.onHeader}
              weight={landmarksEnabled ? 'fill' : 'regular'}
            />
          </IconButton>
        ) : null}

        {showControls && onToggleCamera ? (
          <IconButton
            accessibilityLabel="Cambiar cámara frontal o trasera"
            onPress={onToggleCamera}
            style={[
              styles.circleBtn,
              {
                backgroundColor: colors.cameraOverlay,
                borderColor: colors.headerGlassBorder,
                borderWidth,
              },
            ]}
          >
            <CameraRotate size={20} color={colors.onHeader} weight="regular" />
          </IconButton>
        ) : null}
      </View>

      <View style={styles.bottomArea} pointerEvents="box-none">
        {children}
        <View style={styles.privacyRow} pointerEvents="none">
          <ShieldCheck size={14} color={colors.headerStatusDot} weight="fill" />
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.25}
            style={[
              styles.privacyText,
              {
                color: colors.headerSubtleText,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            Procesado solo en tu teléfono · sin grabación
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  topBar: {
    minHeight: TOUCH_TARGET.topBarHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  circleBtn: {
    width: TOUCH_TARGET.minSize,
    height: TOUCH_TARGET.minSize,
    borderRadius: RADII.pill,
  },
  titlePill: {
    flex: 1,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    gap: 1,
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
    letterSpacing: 0.3,
  },
  subtitle: {
    fontFamily: FONT_FAMILY.medium,
  },
  bottomArea: {
    gap: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs + 2,
  },
  privacyText: {
    fontFamily: FONT_FAMILY.medium,
  },
});
