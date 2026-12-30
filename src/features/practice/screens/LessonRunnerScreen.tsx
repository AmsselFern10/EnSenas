import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { type Href, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  Camera,
  CheckCircle,
} from 'phosphor-react-native';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { usePracticeStore } from '@/store/usePracticeStore';
import { useSessionStore } from '@/store/useSessionStore';
import { CurvedHeader } from '@/ui/components/CurvedHeader';
import { IconButton } from '@/ui/components/IconButton';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  LINE_HEIGHTS,
} from '@/ui/tokens/typography';
import { resolveManaguaDateKey } from '@/utils/dates';
import { generateUuidV4 } from '@/utils/uuid';
import { SignMediaPresenter } from '../components/SignMediaPresenter';
import {
  buildLessonSteps,
  findLessonById,
  findNextLessonInRoute,
  type LessonQuickQuestion,
} from '../lessons/lessonCatalog';
import { lessonProgressRepository } from '../lessons/lessonProgressRepository';
import { buildCameraHref } from '../utils/preGameConfig';

export interface LessonRunnerScreenProps {
  lessonId: string;
}

/**
 * Stepper secuencial integrado para las 2 rutas de Lecciones (100 % Offline-First).
 * Ejecuta pasos breves: micro-teoría -> muestra de señas (Stokoe/vectores) ->
 * comprobación rápida sin temporizador -> reto opcional con Cámara IA (si aplica).
 */
export function LessonRunnerScreen({ lessonId }: LessonRunnerScreenProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const maxWidth = windowWidth >= 600 ? 640 : 460;

  const senas = useDictionaryStore((s) => s.senas);
  const categorias = useDictionaryStore((s) => s.categorias);
  const hydrated = useDictionaryStore((s) => s.hydrated);
  const hydrateCatalog = useDictionaryStore((s) => s.hydrateCatalog);
  const recordSession = usePracticeStore((s) => s.recordSession);
  const session = useSessionStore((s) => s.session);

  const userId = session?.mode === 'auth' ? session.userId : null;
  const isAuth = session?.mode === 'auth' && !session.needsReauth;

  useEffect(() => {
    if (!hydrated) {
      void hydrateCatalog().catch(() => {});
    }
  }, [hydrateCatalog, hydrated]);

  const lesson = useMemo(() => findLessonById(lessonId), [lessonId]);
  const nextLesson = useMemo(
    () => (lesson ? findNextLessonInRoute(lesson.id) : null),
    [lesson],
  );
  const steps = useMemo(
    () => (lesson ? buildLessonSteps(lesson, { categorias, senas }) : []),
    [categorias, lesson, senas],
  );

  const [stepIndex, setStepIndex] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const startedAtRef = useRef<number>(Date.now());
  const savedCompletionRef = useRef(false);

  useEffect(() => {
    setStepIndex(0);
    setCompleted(false);
    setAnswers({});
    startedAtRef.current = Date.now();
    savedCompletionRef.current = false;
  }, [lessonId]);

  const activeStep = steps[stepIndex] ?? null;

  const finalizeLesson = useCallback(
    async (cameraOpened: boolean) => {
      if (!lesson) return;
      if (!savedCompletionRef.current) {
        savedCompletionRef.current = true;
        await lessonProgressRepository
          .saveLessonCompletion(
            {
              lessonId: lesson.id,
              routeId: lesson.routeId,
              completedAt: new Date().toISOString(),
              stepsCompleted: steps.length,
              totalSteps: Math.max(1, steps.length),
              cameraCompleted: cameraOpened,
            },
            userId,
          )
          .catch(() => {});

        // Registrar una sesión ligera para sostener la racha diaria UTC-6 si hay señas reales
        const checkStep = steps.find((s) => s.kind === 'quick_check');
        if (checkStep && checkStep.kind === 'quick_check') {
          const validSignIds = checkStep.senaIdsForSession.slice(0, 3);
          if (validSignIds.length > 0) {
            const nowIso = new Date().toISOString();
            const durationSeconds = Math.max(
              10,
              Math.min(
                1800,
                Math.round((Date.now() - startedAtRef.current) / 1000),
              ),
            );
            void recordSession(
              {
                id: generateUuidV4(),
                tipo_actividad: 'VERDADERO_FALSO',
                categoria_id: checkStep.categoryId,
                ocurrio_en: nowIso,
                fecha_local: resolveManaguaDateKey(nowIso),
                duracion_segundos: durationSeconds,
                con_temporizador: false,
                dispositivo_modelo: null,
                intentos: validSignIds.map((senaId) => ({
                  id: generateUuidV4(),
                  sena_id: senaId,
                  resultado: 'ACIERTO' as const,
                  tiempo_ms: 1000,
                  confianza_ia: null,
                  version_modelo_id: null,
                  ocurrio_en: nowIso,
                })),
              },
              isAuth,
            ).catch(() => {});
          }
        }
      }
      setCompleted(true);
    },
    [isAuth, lesson, recordSession, steps, userId],
  );

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/practice' as Href);
    }
  }, []);

  const handleSelectAnswer = useCallback((questionId: string, idx: number) => {
    setAnswers((prev) => ({ ...prev, [questionId]: idx }));
  }, []);

  const handleAdvance = useCallback(() => {
    if (stepIndex + 1 < steps.length) {
      setStepIndex((prev) => prev + 1);
    } else {
      void finalizeLesson(false);
    }
  }, [finalizeLesson, stepIndex, steps.length]);

  const handleOpenCamera = useCallback(
    async (categoryId: string, mode: 'category' | 'spelling') => {
      await finalizeLesson(true);
      router.push(buildCameraHref({ mode, categoryId }) as Href);
    },
    [finalizeLesson],
  );

  const allQuestionsAnswered = useMemo(() => {
    if (!activeStep || activeStep.kind !== 'quick_check') return true;
    return activeStep.questions.every((q) => typeof answers[q.id] === 'number');
  }, [activeStep, answers]);

  if (!lesson) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: colors.background }]}
        edges={['bottom', 'left', 'right']}
      >
        <StatusBar style="light" />
        <CurvedHeader
          radius="root"
          style={{ paddingTop: insets.top + SPACING.xs }}
        >
          <View style={styles.headerRow}>
            <IconButton accessibilityLabel="Volver" onPress={handleBack}>
              <ArrowLeft size={24} color={colors.onHeader} weight="bold" />
            </IconButton>
            <Text
              numberOfLines={1}
              style={[
                styles.headerTitle,
                {
                  color: colors.onHeader,
                  fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                },
              ]}
            >
              Lección no encontrada
            </Text>
          </View>
        </CurvedHeader>
        <View style={styles.centerFallback}>
          <PrimaryButton
            label="Volver a Lecciones"
            onPress={handleBack}
          />
        </View>
      </SafeAreaView>
    );
  }

  const progressRatio =
    steps.length > 0 ? Math.min(1, (stepIndex + (completed ? 1 : 0)) / steps.length) : 1;

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['bottom', 'left', 'right']}
    >
      <StatusBar style="light" />

      <CurvedHeader
        radius="root"
        style={{
          paddingTop: insets.top + SPACING.xs,
          paddingBottom: SPACING.md,
          paddingHorizontal: SPACING.md,
        }}
      >
        <View style={styles.headerRow}>
          <IconButton accessibilityLabel="Volver a Lecciones" onPress={handleBack}>
            <ArrowLeft size={24} color={colors.onHeader} weight="bold" />
          </IconButton>
          <View style={styles.headerTextWrap}>
            <Text
              numberOfLines={1}
              style={[
                styles.headerTitle,
                {
                  color: colors.onHeader,
                  fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                },
              ]}
            >
              {lesson.title}
            </Text>
            <Text
              style={[
                styles.headerSubtitle,
                {
                  color: colors.headerSubtleText,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {completed
                ? 'Unidad completada'
                : `Paso ${stepIndex + 1} de ${steps.length} · ${lesson.durationLabel}`}
            </Text>
          </View>
        </View>
        <View
          style={[
            styles.progressTrack,
            { backgroundColor: colors.headerGlassBg },
          ]}
        >
          <View
            style={[
              styles.progressFill,
              {
                backgroundColor: colors.onHeader,
                width: `${Math.round(progressRatio * 100)}%`,
              },
            ]}
          />
        </View>
      </CurvedHeader>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={[styles.body, { maxWidth }]}>
          {completed ? (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderWidth,
                },
              ]}
            >
              <CheckCircle size={40} color={colors.success} weight="fill" />
              <Text
                accessibilityRole="header"
                style={[
                  styles.sectionTitle,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.h1Hero, 'h1'),
                  },
                ]}
              >
                ¡Completaste esta unidad!
              </Text>
              <Text
                style={[
                  styles.paragraph,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                  },
                ]}
              >
                Tu avance quedó guardado en este teléfono (funciona sin conexión). Puedes repasar cualquier unidad cuando quieras.
              </Text>
              <View style={styles.actionsStack}>
                {nextLesson ? (
                  <PrimaryButton
                    label={`Siguiente: ${nextLesson.title}`}
                    onPress={() =>
                      router.replace(`/practice/lesson/${nextLesson.id}` as Href)
                    }
                    icon={
                      <ArrowRight size={18} color={colors.onPrimary} weight="bold" />
                    }
                  />
                ) : null}
                <SecondaryButton
                  label="Volver a Lecciones"
                  onPress={handleBack}
                />
              </View>
            </View>
          ) : activeStep?.kind === 'theory' ? (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderWidth,
                },
              ]}
            >
              {activeStep.paragraphs.map((text, idx) => (
                <Text
                  key={`${activeStep.id}-p-${idx}`}
                  style={[
                    styles.paragraph,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                    },
                  ]}
                >
                  {text}
                </Text>
              ))}
              {activeStep.articleSlug ? (
                <SecondaryButton
                  label="Leer artículo completo"
                  onPress={() =>
                    router.push(
                      `/community/article/${encodeURIComponent(activeStep.articleSlug!)}` as Href,
                    )
                  }
                  icon={
                    <BookOpenText
                      size={18}
                      color={colors.textPrimary}
                      weight="duotone"
                    />
                  }
                />
              ) : null}
              <PrimaryButton
                label="Continuar"
                onPress={handleAdvance}
                icon={
                  <ArrowRight size={18} color={colors.onPrimary} weight="bold" />
                }
              />
            </View>
          ) : activeStep?.kind === 'sign_showcase' ? (
            <View style={styles.stackGap}>
              <Text
                accessibilityRole="header"
                style={[
                  styles.sectionTitle,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                  },
                ]}
              >
                {activeStep.title}
              </Text>
              {activeStep.signs.map((sign) => (
                <View
                  key={sign.id}
                  style={[
                    styles.card,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      borderWidth,
                    },
                  ]}
                >
                  <SignMediaPresenter
                    sena={sign}
                    mediaMode="auto"
                    hideTextLabels={false}
                    showTypeHint
                    compact
                  />
                  <Text
                    style={[
                      styles.signHeading,
                      {
                        color: colors.textPrimary,
                        fontSize: scaleFont(BASE_FONT_SIZES.glosa, 'topbar'),
                      },
                    ]}
                  >
                    {sign.nombre_comun} · {sign.glosa}
                  </Text>
                  <View style={styles.stokoeGrid}>
                    <StokoeLine label="Configuración" value={sign.configuracion_mano} />
                    <StokoeLine label="Ubicación" value={sign.punto_articulacion} />
                    <StokoeLine label="Orientación" value={sign.orientacion_palma} />
                    <StokoeLine label="Movimiento" value={sign.movimiento_trazo} />
                  </View>
                </View>
              ))}
              <PrimaryButton
                label="Ir a la comprobación rápida"
                onPress={handleAdvance}
                icon={
                  <ArrowRight size={18} color={colors.onPrimary} weight="bold" />
                }
              />
            </View>
          ) : activeStep?.kind === 'quick_check' ? (
            <View style={styles.stackGap}>
              <Text
                accessibilityRole="header"
                style={[
                  styles.sectionTitle,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                  },
                ]}
              >
                {activeStep.title}
              </Text>
              {activeStep.questions.map((q, qIdx) => (
                <QuestionCard
                  key={q.id}
                  index={qIdx}
                  question={q}
                  selectedIndex={answers[q.id]}
                  onSelect={(optIdx) => handleSelectAnswer(q.id, optIdx)}
                />
              ))}
              <PrimaryButton
                label={
                  stepIndex + 1 < steps.length
                    ? 'Continuar'
                    : 'Finalizar unidad'
                }
                disabled={!allQuestionsAnswered}
                onPress={handleAdvance}
              />
            </View>
          ) : activeStep?.kind === 'camera_optional' ? (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderWidth,
                },
              ]}
            >
              <Camera size={36} color={colors.primary} weight="duotone" />
              <Text
                accessibilityRole="header"
                style={[
                  styles.sectionTitle,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.h1Hero, 'h1'),
                  },
                ]}
              >
                {activeStep.title}
              </Text>
              <Text
                style={[
                  styles.paragraph,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                  },
                ]}
              >
                {activeStep.description}
              </Text>
              <View style={styles.actionsStack}>
                <PrimaryButton
                  label="Practicar con cámara"
                  onPress={() =>
                    void handleOpenCamera(activeStep.categoryId, activeStep.mode)
                  }
                  icon={
                    <Camera size={18} color={colors.onPrimary} weight="bold" />
                  }
                />
                <SecondaryButton
                  label="Saltar y finalizar"
                  onPress={() => void finalizeLesson(false)}
                />
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function StokoeLine({ label, value }: { label: string; value: string }) {
  const { colors, scaleFont } = useAppTheme();
  return (
    <Text
      style={{
        color: colors.textSecondary,
        fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
        fontFamily: FONT_FAMILY.regular,
        lineHeight: LINE_HEIGHTS.compact,
      }}
    >
      <Text style={{ color: colors.textPrimary, fontFamily: FONT_FAMILY.semiBold }}>
        {label}:{' '}
      </Text>
      {value}
    </Text>
  );
}

function QuestionCard({
  index,
  question,
  selectedIndex,
  onSelect,
}: {
  index: number;
  question: LessonQuickQuestion;
  selectedIndex: number | undefined;
  onSelect: (idx: number) => void;
}) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const hasAnswer = typeof selectedIndex === 'number';
  const isCorrect = selectedIndex === question.correctIndex;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth,
        },
      ]}
    >
      <Text
        style={[
          styles.questionPrompt,
          {
            color: colors.textPrimary,
            fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
          },
        ]}
      >
        {index + 1}. {question.prompt}
      </Text>
      <View style={styles.optionsCol}>
        {question.options.map((opt, idx) => {
          const selected = selectedIndex === idx;
          const borderCol = selected
            ? idx === question.correctIndex
              ? colors.success
              : colors.error
            : colors.border;
          const bgCol = selected
            ? idx === question.correctIndex
              ? colors.successSoft
              : colors.errorSoft
            : colors.background;
          return (
            <Pressable
              key={`${question.id}-opt-${idx}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => onSelect(idx)}
              style={({ pressed }) => [
                styles.optionBtn,
                {
                  backgroundColor: bgCol,
                  borderColor: borderCol,
                  borderWidth: selected ? Math.max(borderWidth, 2) : borderWidth,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.optionText,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                  },
                ]}
              >
                {opt}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {hasAnswer ? (
        <MultichannelFeedback
          tone={isCorrect ? 'success' : 'info'}
          message={question.feedback}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRow: {
    minHeight: TOUCH_TARGET.topBarHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  headerTextWrap: {
    flex: 1,
    gap: 2,
  },
  headerTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  headerSubtitle: {
    fontFamily: FONT_FAMILY.medium,
  },
  progressTrack: {
    height: 6,
    borderRadius: RADII.pill,
    overflow: 'hidden',
    marginTop: SPACING.xs,
  },
  progressFill: {
    height: '100%',
    borderRadius: RADII.pill,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  body: {
    width: '100%',
    alignSelf: 'center',
  },
  stackGap: {
    gap: SPACING.md,
  },
  card: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  sectionTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  paragraph: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.relaxed,
  },
  signHeading: {
    fontFamily: FONT_FAMILY.bold,
  },
  stokoeGrid: {
    gap: SPACING.xs,
  },
  questionPrompt: {
    fontFamily: FONT_FAMILY.semiBold,
    lineHeight: LINE_HEIGHTS.body,
  },
  optionsCol: {
    gap: SPACING.sm,
  },
  optionBtn: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    justifyContent: 'center',
  },
  optionText: {
    fontFamily: FONT_FAMILY.medium,
  },
  actionsStack: {
    gap: SPACING.sm,
  },
  centerFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
});
