import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import {
  CheckCircle,
  Hand,
  HandsClapping,
  Sparkle,
  WarningCircle,
} from 'phosphor-react-native';
import type { LsnEngineState } from '@/ai/lsnGeometry';
import { formatDisplayGlosa } from '@/features/practice/utils/cameraSessionConfig';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';

import type { CameraModelsStatus } from '../hooks/useCameraAiModels';

export interface ConfidenceProgressBarProps {
  engineState: LsnEngineState;
  activeGlosa: string;
  confidence: number;
  progress: number;
  /** Duración configurada para el anillo radial de confirmación (`1000 | 1500 | 2000 ms`). */
  holdTimeMs?: number;
  targetGlosa?: string | null;
  branch?: string;
  confirmedLabel?: string | null;
  /** Confianza fija del evento confirmado (evita porcentajes engañosos). */
  confirmedConfidence?: number | null;
  /** Estado de carga de los modelos TFLite para no pedir la mano antes de tiempo. */
  modelsStatus?: CameraModelsStatus;
}

function getStatusMeta(
  state: LsnEngineState,
  targetGlosa: string | null | undefined,
  activeGlosa: string,
  confirmedLabel: string | null | undefined,
  modelsStatus: CameraModelsStatus | undefined,
) {
  if (modelsStatus === 'loading') {
    return {
      tone: 'neutral' as const,
      label: 'Preparando modelos de reconocimiento…',
      Icon: Sparkle,
    };
  }
  if (modelsStatus === 'error' || modelsStatus === 'unavailable') {
    return {
      tone: 'warning' as const,
      label: 'Reconocimiento no disponible',
      Icon: WarningCircle,
    };
  }
  const confirmedDisplay = formatDisplayGlosa(confirmedLabel);
  if (confirmedDisplay) {
    return {
      tone: 'success' as const,
      label: `¡Bien! Seña reconocida: ${confirmedDisplay}`,
      Icon: CheckCircle,
    };
  }
  const activeDisplay = formatDisplayGlosa(activeGlosa);
  switch (state) {
    case 'SIN_MANO':
      return {
        tone: 'neutral' as const,
        label: targetGlosa
          ? `Coloca tu mano en el encuadre para hacer «${targetGlosa}»`
          : 'Coloca tu mano frente a la cámara',
        Icon: Hand,
      };
    case 'REPOSO':
      return {
        tone: 'warning' as const,
        label: 'Sube tu mano un poco para iniciar',
        Icon: WarningCircle,
      };
    case 'SALIDA':
      return {
        tone: 'neutral' as const,
        label: 'Vuelve a elevar la mano cuando estés listo',
        Icon: Hand,
      };
    case 'BIMANUAL':
    case 'BIMANUAL_WAIT':
      return {
        tone: 'active' as const,
        label:
          state === 'BIMANUAL_WAIT'
            ? 'Un toque detectado (1000) · repite para 1000000'
            : 'Detectando seña con dos manos',
        Icon: HandsClapping,
      };
    case 'MOVING':
      return {
        tone: 'active' as const,
        label: activeDisplay
          ? `Analizando movimiento · ${activeDisplay}`
          : 'Analizando movimiento…',
        Icon: Sparkle,
      };
    case 'COOLDOWN':
      return {
        tone: 'success' as const,
        label: activeDisplay ? `Listo: ${activeDisplay}` : 'Seña registrada',
        Icon: CheckCircle,
      };
    default:
      return {
        tone: 'active' as const,
        label: activeDisplay
          ? `Detectando: ${activeDisplay}`
          : 'Mantén la seña firme',
        Icon: Sparkle,
      };
  }
}

/**
 * Barra inferior de estado, confianza y progreso de sostenimiento con feedback
 * multicanal (color + icono + texto) conforme a WCAG 2.2 AA.
 */
export function ConfidenceProgressBar({
  engineState,
  activeGlosa,
  confidence,
  progress,
  holdTimeMs,
  targetGlosa,
  confirmedLabel,
  confirmedConfidence,
  modelsStatus,
}: ConfidenceProgressBarProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();

  const isConfirmed = Boolean(formatDisplayGlosa(confirmedLabel));
  const rawConf =
    isConfirmed && confirmedConfidence != null && Number.isFinite(confirmedConfidence)
      ? confirmedConfidence
      : confidence;
  const safeConf = Math.max(0, Math.min(1, Number.isFinite(rawConf) ? rawConf : 0));
  const safeProgress = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const progressPct = Math.round(safeProgress * 100);
  const confPct = Math.round(safeConf * 100);
  const meta = getStatusMeta(
    engineState,
    targetGlosa,
    activeGlosa,
    confirmedLabel,
    modelsStatus,
  );
  const Icon = meta.Icon;

  const accentColor =
    meta.tone === 'success'
      ? colors.success
      : meta.tone === 'warning'
        ? colors.warning
        : meta.tone === 'active'
          ? colors.primary
          : colors.headerSubtleText;

  const ringSize = 44;
  const strokeWidth = 4;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - safeProgress);
  const showHoldDuration =
    typeof holdTimeMs === 'number' &&
    Number.isFinite(holdTimeMs) &&
    holdTimeMs > 0 &&
    (engineState === 'STATIC_HOLD' || engineState === 'MOVING') &&
    !isConfirmed &&
    modelsStatus !== 'loading';

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.card,
        {
          backgroundColor: colors.cameraOverlay,
          borderColor: meta.tone === 'success' ? colors.success : colors.headerGlassBorder,
          borderWidth,
        },
      ]}
    >
      <View style={styles.topRow}>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Progreso de confirmación de seña"
          accessibilityValue={{ min: 0, max: 100, now: progressPct }}
          style={styles.ringWrap}
        >
          <Svg width={ringSize} height={ringSize}>
            <Circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={radius}
              stroke={colors.headerGlassBg}
              strokeWidth={strokeWidth}
              fill="none"
            />
            <Circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={radius}
              stroke={accentColor}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={`${circumference} ${circumference}`}
              strokeDashoffset={strokeDashoffset}
              fill="none"
              transform={`rotate(-90 ${ringSize / 2} ${ringSize / 2})`}
            />
          </Svg>
          <View style={styles.ringIconCenter}>
            {modelsStatus === 'loading' ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Icon size={18} color={accentColor} weight="fill" />
            )}
          </View>
        </View>

        <View style={styles.textCol}>
          <Text
            numberOfLines={2}
            style={[
              styles.label,
              {
                color: colors.onHeader,
                fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
              },
            ]}
          >
            {meta.label}
          </Text>
          {showHoldDuration ? (
            <Text
              style={[
                styles.holdMeta,
                {
                  color: colors.headerSubtleText,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {holdTimeMs === 350
                ? `Confirmación ágil · ${progressPct}%`
                : `Sostén ${(holdTimeMs / 1000).toFixed(1)} s · ${progressPct}%`}
            </Text>
          ) : null}
        </View>

        {safeConf > 0 && engineState !== 'SIN_MANO' && engineState !== 'REPOSO' ? (
          <Text
            style={[
              styles.confidence,
              {
                color: accentColor,
                fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              },
            ]}
          >
            {`${confPct}%`}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md + 2,
    paddingVertical: SPACING.sm + 4,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 2,
  },
  ringWrap: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringIconCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
    gap: 2,
  },
  label: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  holdMeta: {
    fontFamily: FONT_FAMILY.medium,
    fontVariant: ['tabular-nums'],
  },
  confidence: {
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
  },
});
