import React, { memo, useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { type Href, router } from 'expo-router';
import {
  Camera,
  CaretRight,
  CheckCircle,
  Clock,
  PlayCircle,
} from 'phosphor-react-native';
import { useSessionStore } from '@/store/useSessionStore';
import { MetaChip } from '@/ui/components/MetaChip';
import { SegmentedControl, type SegmentedOption } from '@/ui/components/SegmentedControl';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  LINE_HEIGHTS,
} from '@/ui/tokens/typography';
import {
  getLessonsByRoute,
  LESSON_ROUTES,
} from '../lessons/lessonCatalog';
import {
  lessonProgressRepository,
  type LessonProgressMap,
  type LessonRouteId,
} from '../lessons/lessonProgressRepository';

interface LessonPreviewPathProps {
  onGoToActivities?: () => void;
}

const ROUTE_OPTIONS: readonly SegmentedOption<LessonRouteId>[] =
  LESSON_ROUTES.map((r) => ({
    value: r.id,
    label: r.shortLabel,
  }));

/**
 * Vista de Lecciones con 2 Rutas paralelas sin bloqueos punitivos (100 % Offline-First):
 * - Ruta 1: Bases del LSN y Cultura Sorda (6 unidades)
 * - Ruta 2: Vocabulario y Comunicación Cotidiana (6 unidades)
 */
export const LessonPreviewPath = memo(function LessonPreviewPath({
  onGoToActivities: _onGoToActivities,
}: LessonPreviewPathProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const session = useSessionStore((s) => s.session);
  const userId = session?.mode === 'auth' ? session.userId : null;

  const [activeRoute, setActiveRoute] = useState<LessonRouteId>('bases_lsn');
  const [progressMap, setProgressMap] = useState<LessonProgressMap>({});

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void lessonProgressRepository.getLessonProgress(userId).then((loaded) => {
        if (active) setProgressMap(loaded);
      });
      return () => {
        active = false;
      };
    }, [userId]),
  );

  const routeMeta = useMemo(
    () => LESSON_ROUTES.find((r) => r.id === activeRoute) ?? LESSON_ROUTES[0],
    [activeRoute],
  );
  const lessons = useMemo(() => getLessonsByRoute(activeRoute), [activeRoute]);

  const completedCount = useMemo(
    () => lessons.filter((l) => Boolean(progressMap[l.id])).length,
    [lessons, progressMap],
  );
  const nextRecommendedId = useMemo(
    () => lessons.find((l) => !progressMap[l.id])?.id ?? null,
    [lessons, progressMap],
  );
  const progressRatio =
    lessons.length > 0 ? Math.min(1, completedCount / lessons.length) : 0;

  return (
    <View style={styles.container}>
      <SegmentedControl
        options={ROUTE_OPTIONS}
        selected={activeRoute}
        onSelect={setActiveRoute}
        variant="default"
      />

      <View
        style={[
          styles.summaryCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth,
          },
        ]}
      >
        <View style={styles.summaryTopRow}>
          <Text
            accessibilityRole="header"
            style={[
              styles.routeTitle,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
              },
            ]}
          >
            {routeMeta.title}
          </Text>
          <Text
            style={[
              styles.routeCount,
              {
                color: colors.primary,
                fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              },
            ]}
          >
            {completedCount} de {lessons.length} completadas
          </Text>
        </View>
        <Text
          style={[
            styles.routeDescription,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
            },
          ]}
        >
          {routeMeta.description}
        </Text>
        <View
          style={[
            styles.progressTrack,
            { backgroundColor: colors.chipNeutral },
          ]}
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
        <Text
          style={[
            styles.offlineHint,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
            },
          ]}
        >
          Todas las unidades están disponibles sin internet y sin bloqueos.
        </Text>
      </View>

      <View style={styles.listStack}>
        {lessons.map((lesson) => {
          const isCompleted = Boolean(progressMap[lesson.id]);
          const isNext = !isCompleted && lesson.id === nextRecommendedId;
          const borderColor = isNext
            ? colors.primary
            : isCompleted
              ? colors.success
              : colors.border;

          return (
            <Pressable
              key={lesson.id}
              accessibilityRole="button"
              accessibilityLabel={`Unidad ${lesson.order}: ${lesson.title}. ${
                isCompleted ? 'Completada' : isNext ? 'Siguiente recomendada' : 'Disponible'
              }`}
              onPress={() => {
                triggerSelectionHaptic();
                router.push(`/practice/lesson/${lesson.id}` as Href);
              }}
              style={({ pressed }) => [
                styles.lessonCard,
                {
                  backgroundColor: colors.surface,
                  borderColor,
                  borderWidth: isNext ? Math.max(borderWidth, 2) : borderWidth,
                  opacity: pressed ? 0.82 : 1,
                },
              ]}
            >
              <View
                style={[
                  styles.orderBadge,
                  {
                    backgroundColor: isCompleted
                      ? colors.successSoft
                      : isNext
                        ? colors.primarySoft
                        : colors.chipNeutral,
                  },
                ]}
              >
                {isCompleted ? (
                  <CheckCircle size={22} color={colors.success} weight="fill" />
                ) : isNext ? (
                  <PlayCircle size={22} color={colors.primary} weight="fill" />
                ) : (
                  <Text
                    style={[
                      styles.orderText,
                      {
                        color: colors.chipNeutralText,
                        fontSize: scaleFont(BASE_FONT_SIZES.body, 'label'),
                      },
                    ]}
                  >
                    {lesson.order}
                  </Text>
                )}
              </View>

              <View style={styles.lessonInfo}>
                <View style={styles.titleRow}>
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.lessonTitle,
                      {
                        color: colors.textPrimary,
                        fontSize: scaleFont(BASE_FONT_SIZES.rowTitle + 1, 'rowTitle'),
                      },
                    ]}
                  >
                    {lesson.title}
                  </Text>
                </View>
                <Text
                  numberOfLines={2}
                  style={[
                    styles.lessonSubtitle,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                    },
                  ]}
                >
                  {lesson.subtitle}
                </Text>
                <View style={styles.metaRow}>
                  <View style={styles.metaInline}>
                    <Clock size={14} color={colors.textSecondary} weight="regular" />
                    <Text
                      style={[
                        styles.metaText,
                        {
                          color: colors.textSecondary,
                          fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                        },
                      ]}
                    >
                      {lesson.durationLabel}
                    </Text>
                  </View>
                  {lesson.supportsCamera ? (
                    <View style={styles.metaInline}>
                      <Camera size={14} color={colors.primary} weight="duotone" />
                      <Text
                        style={[
                          styles.metaText,
                          {
                            color: colors.primary,
                            fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                          },
                        ]}
                      >
                        Cámara opcional
                      </Text>
                    </View>
                  ) : null}
                  {isNext ? <MetaChip label="Siguiente" /> : null}
                  {isCompleted ? <MetaChip label="Completada" /> : null}
                </View>
              </View>

              <CaretRight size={18} color={colors.textSecondary} weight="bold" />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: SPACING.md,
  },
  summaryCard: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  summaryTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  routeTitle: {
    fontFamily: FONT_FAMILY.bold,
    flexShrink: 1,
  },
  routeCount: {
    fontFamily: FONT_FAMILY.semiBold,
    fontVariant: ['tabular-nums'],
  },
  routeDescription: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  progressTrack: {
    height: 8,
    borderRadius: RADII.pill,
    overflow: 'hidden',
    marginTop: SPACING.xs,
  },
  progressFill: {
    height: '100%',
    borderRadius: RADII.pill,
  },
  offlineHint: {
    fontFamily: FONT_FAMILY.regular,
  },
  listStack: {
    gap: SPACING.sm,
  },
  lessonCard: {
    minHeight: Math.max(72, TOUCH_TARGET.minSize),
    borderRadius: RADII.cardLarge,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  orderBadge: {
    width: 40,
    height: 40,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderText: {
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
  },
  lessonInfo: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  lessonTitle: {
    fontFamily: FONT_FAMILY.bold,
    flexShrink: 1,
  },
  lessonSubtitle: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.compact,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: 2,
  },
  metaInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontFamily: FONT_FAMILY.medium,
  },
});
