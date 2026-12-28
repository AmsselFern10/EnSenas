import React from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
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
  nextActionLabel = 'Volver al Diccionario',
  onNextSign,
  onPracticeAgain,
}: TargetSignPanelProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const { reps, goal, feedback, completed } = snapshot;
  const safeProgress = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));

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
        <ToneIcon tone={feedback.tone} color={accent} />
        <View style={styles.feedbackText}>
          <Text
            numberOfLines={2}
            style={{
              color: colors.onHeader,
              fontFamily: FONT_FAMILY.semiBold,
              fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
            }}
          >
            {feedback.message}
          </Text>
          {feedback.tip ? (
            <Text
              numberOfLines={2}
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

      <View
        accessibilityRole="progressbar"
        accessibilityLabel={`Progreso de confirmación de ${glosa}`}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(safeProgress * 100) }}
        style={[styles.track, { backgroundColor: colors.headerGlassBg }]}
      >
        <View
          style={[
            styles.fill,
            {
              width: `${Math.round(safeProgress * 100)}%`,
              backgroundColor: feedback.tone === 'neutral' ? colors.primary : accent,
            },
          ]}
        />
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
    96,
    Math.min(200, Math.round(windowHeight * 0.28)),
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
      showsVerticalScrollIndicator={false}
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
  feedbackRow: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.sm },
  feedbackText: { flex: 1, gap: 2 },
  track: {
    height: 6,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: RADII.pill,
  },
  completionActions: { gap: SPACING.sm, marginTop: SPACING.xs },
  reference: { flexGrow: 0 },
  referenceContent: { gap: SPACING.sm, paddingBottom: 2 },
  refImage: { width: '100%', height: 120, borderRadius: RADII.chip },
  refRows: { gap: 2 },
});
