import React from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import {
  BookOpen,
  CaretDown,
  CheckCircle,
  Lightbulb,
  WarningCircle,
  XCircle,
} from 'phosphor-react-native';
import type { TargetSessionSnapshot, TargetTone } from '@/ai/targetSignSession';
import type { MultimediaSena, Sena } from '@/data/supabase/types';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import { useSignReferenceImage } from '../hooks/useSignReferenceImage';

export interface TargetSignPanelProps {
  snapshot: TargetSessionSnapshot;
  glosa: string;
  sign: Sena;
  multimedia: readonly MultimediaSena[];
  wifiOnly: boolean;
  referenceOpen: boolean;
  onToggleReference: () => void;
  /** Progreso de sostenimiento (0..1) solo para la seña objetivo. */
  progress?: number;
  /** Duración configurada de confirmación (`350 | 1000 | 1500 | 2000 ms`). */
  holdTimeMs?: number;
  /** `true` mientras se cargan los modelos locales TFLite. */
  isLoadingModels?: boolean;
  /** Texto del CTA primario al completar la meta. */
  nextActionLabel?: string;
  onNextSign?: () => void;
  onPracticeAgain?: () => void;
}

function ToneIcon({ tone, color }: { tone: TargetTone; color: string }) {
  if (tone === 'good') return <CheckCircle size={20} color={color} weight="fill" />;
  if (tone === 'bad') return <XCircle size={20} color={color} weight="fill" />;
  if (tone === 'adjust') return <WarningCircle size={20} color={color} weight="fill" />;
  return <Lightbulb size={20} color={color} weight="fill" />;
}

/**
 * Panel compacto de seña objetivo: contador de repeticiones, feedback
 * «bien / ajustar / mal» con icono + texto + color, consejo accionable y
 * acceso a la referencia (imagen + configuración articulatoria) sin cubrir el
 * encuadre: la referencia se despliega inline y solo se carga al abrirla.
 */
export function TargetSignPanel({
  snapshot,
  glosa,
  sign,
  multimedia,
  wifiOnly,
  referenceOpen,
  onToggleReference,
  progress = 0,
  holdTimeMs,
  isLoadingModels = false,
  nextActionLabel = 'Volver al Diccionario',
  onNextSign,
  onPracticeAgain,
}: TargetSignPanelProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const { reps, goal, feedback, completed } = snapshot;
  const safeProgress = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const progressPct = Math.round(safeProgress * 100);
  const ringSize = 40;
  const strokeWidth = 4;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - safeProgress);
  const showHoldMeta =
    typeof holdTimeMs === 'number' &&
    Number.isFinite(holdTimeMs) &&
    holdTimeMs > 0 &&
    !completed &&
    feedback.kind === 'holding';

  const accent =
    feedback.tone === 'good'
      ? colors.success
      : feedback.tone === 'bad'
        ? colors.error
        : feedback.tone === 'adjust'
          ? colors.warning
          : colors.headerSubtleText;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.cameraOverlay,
          borderColor: feedback.tone === 'neutral' ? colors.headerGlassBorder : accent,
          borderWidth,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <View
          style={styles.dots}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Repeticiones de ${glosa}`}
          accessibilityValue={{ min: 0, max: goal, now: reps }}
        >
          {Array.from({ length: goal }, (_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                {
                  backgroundColor: i < reps ? colors.success : 'transparent',
                  borderColor: i < reps ? colors.success : colors.headerSubtleText,
                },
              ]}
            />
          ))}
          <Text
            style={[
              styles.counter,
              { color: colors.onHeader, fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label') },
            ]}
          >
            {`${reps} de ${goal}`}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            referenceOpen ? 'Ocultar referencia de la seña' : 'Ver cómo se hace la seña'
          }
          accessibilityState={{ expanded: referenceOpen }}
          onPress={onToggleReference}
          style={[
            styles.refBtn,
            {
              borderColor: colors.headerGlassBorder,
              backgroundColor: referenceOpen ? colors.primary : colors.headerGlassBg,
              borderWidth,
            },
          ]}
        >
          {referenceOpen ? (
            <CaretDown size={16} color={colors.onPrimary} weight="bold" />
          ) : (
            <BookOpen size={16} color={colors.onHeader} weight="bold" />
          )}
          <Text
            style={{
              color: referenceOpen ? colors.onPrimary : colors.onHeader,
              fontFamily: FONT_FAMILY.semiBold,
              fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
            }}
          >
            {referenceOpen ? 'Ocultar' : 'Cómo se hace'}
          </Text>
        </Pressable>
      </View>

      <View accessibilityLiveRegion="polite" style={styles.feedbackRow}>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel={`Progreso de confirmación de ${glosa}`}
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
              stroke={feedback.tone === 'neutral' ? colors.primary : accent}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={`${circumference} ${circumference}`}
              strokeDashoffset={strokeDashoffset}
              fill="none"
              transform={`rotate(-90 ${ringSize / 2} ${ringSize / 2})`}
            />
          </Svg>
          <View style={styles.ringIconCenter}>
            {isLoadingModels ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <ToneIcon tone={feedback.tone} color={accent} />
            )}
          </View>
        </View>
        <View style={styles.feedbackText}>
          <Text
            numberOfLines={2}
            maxFontSizeMultiplier={1.3}
            style={{
              color: colors.onHeader,
              fontFamily: FONT_FAMILY.semiBold,
              fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
            }}
          >
            {feedback.message}
          </Text>
          {showHoldMeta ? (
            <Text
              maxFontSizeMultiplier={1.25}
              style={{
                color: colors.headerSubtleText,
                fontFamily: FONT_FAMILY.medium,
                fontVariant: ['tabular-nums'],
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              }}
            >
              {holdTimeMs === 350
                ? `Confirmación ágil · ${progressPct}%`
                : `Sostén ${(holdTimeMs / 1000).toFixed(1)} s · ${progressPct}%`}
            </Text>
          ) : feedback.tip ? (
            <Text
              numberOfLines={2}
              maxFontSizeMultiplier={1.3}
              style={{
                color: colors.headerSubtleText,
                fontFamily: FONT_FAMILY.medium,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              }}
            >
              {feedback.tip}
            </Text>
          ) : null}
        </View>
      </View>

      {completed && (onNextSign || onPracticeAgain) ? (
        <View style={styles.completionActions}>
          {onNextSign ? (
            <PrimaryButton label={nextActionLabel} onPress={onNextSign} />
          ) : null}
          {onPracticeAgain ? (
            <SecondaryButton label="Practicar de nuevo" onPress={onPracticeAgain} />
          ) : null}
        </View>
      ) : null}

      {referenceOpen ? (
        <SignReferenceContent sign={sign} multimedia={multimedia} wifiOnly={wifiOnly} />
      ) : null}
    </View>
  );
}

function SignReferenceContent({
  sign,
  multimedia,
  wifiOnly,
}: {
  sign: Sena;
  multimedia: readonly MultimediaSena[];
  wifiOnly: boolean;
}) {
  const { colors, scaleFont } = useAppTheme();
  const { height: windowHeight } = useWindowDimensions();
  const imageUri = useSignReferenceImage(sign.id, multimedia, wifiOnly);
  const referenceMaxHeight = Math.max(
    112,
    Math.min(220, Math.round(windowHeight * 0.30)),
  );

  const rows: Array<[string, string]> = [
    ['Configuración de la mano', sign.configuracion_mano],
    ['Punto de articulación', sign.punto_articulacion],
    ['Orientación de la palma', sign.orientacion_palma],
    ['Movimiento', sign.movimiento_trazo],
  ];

  return (
    <ScrollView
      nestedScrollEnabled
      showsVerticalScrollIndicator
      persistentScrollbar
      style={[styles.reference, { maxHeight: referenceMaxHeight }]}
      contentContainerStyle={styles.referenceContent}
    >
      {imageUri ? (
        <Image
          source={{ uri: imageUri }}
          style={styles.refImage}
          resizeMode="contain"
          accessibilityLabel={`Referencia visual de la seña ${sign.glosa}`}
        />
      ) : null}
      <View style={styles.refRows}>
        {rows.map(([label, value]) =>
          value && value.trim().length > 0 ? (
            <Text
              key={label}
              style={{
                color: colors.onHeader,
                fontFamily: FONT_FAMILY.medium,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              }}
            >
              <Text style={{ fontFamily: FONT_FAMILY.bold, color: colors.headerSubtleText }}>
                {`${label}: `}
              </Text>
              {value}
            </Text>
          ) : null,
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md + 2,
    paddingVertical: SPACING.sm + 2,
    gap: SPACING.sm,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  dots: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs + 2 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  counter: { fontFamily: FONT_FAMILY.bold, marginLeft: SPACING.xs },
  refBtn: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
  },
  feedbackRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm + 2 },
  ringWrap: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringIconCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedbackText: { flex: 1, gap: 2 },
  completionActions: { gap: SPACING.sm, marginTop: SPACING.xs },
  reference: { flexGrow: 0 },
  referenceContent: { gap: SPACING.xs + 2, paddingRight: SPACING.xs, paddingBottom: 4 },
  refImage: { width: '100%', height: 96, borderRadius: RADII.chip },
  refRows: { gap: 2 },
});
