import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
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

export interface ConfidenceProgressBarProps {
  engineState: LsnEngineState;
  activeGlosa: string;
  confidence: number;
  progress: number;
  targetGlosa?: string | null;
  branch?: string;
  confirmedLabel?: string | null;
  /** Confianza fija del evento confirmado (evita porcentajes engañosos). */
  confirmedConfidence?: number | null;
}

function getStatusMeta(
  state: LsnEngineState,
  targetGlosa: string | null | undefined,
  activeGlosa: string,
  confirmedLabel: string | null | undefined,
) {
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
  targetGlosa,
  confirmedLabel,
  confirmedConfidence,
}: ConfidenceProgressBarProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();

  const isConfirmed = Boolean(formatDisplayGlosa(confirmedLabel));
  const rawConf =
    isConfirmed && confirmedConfidence != null && Number.isFinite(confirmedConfidence)
      ? confirmedConfidence
      : confidence;
  const safeConf = Math.max(0, Math.min(1, Number.isFinite(rawConf) ? rawConf : 0));
  const safeProgress = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const confPct = Math.round(safeConf * 100);
  const meta = getStatusMeta(engineState, targetGlosa, activeGlosa, confirmedLabel);
  const Icon = meta.Icon;

  const accentColor =
    meta.tone === 'success'
      ? colors.success
      : meta.tone === 'warning'
        ? colors.warning
        : meta.tone === 'active'
          ? colors.primary
          : colors.headerSubtleText;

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
        <Icon size={20} color={accentColor} weight="fill" />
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

      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Progreso de confirmación de seña"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(safeProgress * 100) }}
        style={[styles.track, { backgroundColor: colors.headerGlassBg }]}
      >
        <View
          style={[
            styles.fill,
            {
              width: `${Math.round(safeProgress * 100)}%`,
              backgroundColor: accentColor,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md + 2,
    paddingVertical: SPACING.md,
    gap: SPACING.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  label: {
    flex: 1,
    fontFamily: FONT_FAMILY.semiBold,
  },
  confidence: {
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 8,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: RADII.pill,
  },
});
