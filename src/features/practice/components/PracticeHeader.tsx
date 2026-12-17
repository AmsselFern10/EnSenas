import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Flame, WifiSlash } from 'phosphor-react-native';
import { CurvedHeader } from '@/ui/components/CurvedHeader';
import { SegmentedControl, type SegmentedOption } from '@/ui/components/SegmentedControl';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import type { PracticeHubSegment } from '../hooks/usePracticeHub';

interface PracticeHeaderProps {
  selectedSegment: PracticeHubSegment;
  onSelectSegment: (segment: PracticeHubSegment) => void;
  streakDays: number;
  isOnline: boolean;
  onStreakPress: () => void;
}

const HUB_SEGMENTS: readonly SegmentedOption<PracticeHubSegment>[] = [
  { value: 'ACTIVITIES', label: 'Actividades' },
  { value: 'LESSONS', label: 'Lecciones · Pronto' },
];

/**
 * Cabecera curva institucional del Hub de Práctica (2.0) con indicador discreto
 * de racha UTC-6 (sin XP ni vidas) y selector segmentado accesible (>= 48 dp).
 */
export const PracticeHeader = memo(function PracticeHeader({
  selectedSegment,
  onSelectSegment,
  streakDays,
  isOnline,
  onStreakPress,
}: PracticeHeaderProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();

  const statusText =
    streakDays > 0
      ? `${streakDays} ${streakDays === 1 ? 'día' : 'días'}`
      : isOnline
        ? 'Sin racha hoy'
        : 'Sin conexión listo';

  return (
    <CurvedHeader radius="root">
      <View style={styles.topRow}>
        <Text
          accessibilityRole="header"
          style={[
            styles.title,
            {
              color: colors.onHeader,
              fontSize: scaleFont(BASE_FONT_SIZES.h1Onboarding, 'h1'),
            },
          ]}
        >
          Practicar
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            streakDays > 0
              ? `Ver detalle de mi racha: ${streakDays} ${streakDays === 1 ? 'día' : 'días'}`
              : 'Ver detalle de mi racha'
          }
          accessibilityHint="Abre el detalle de tu racha sin salir de esta pantalla"
          onPress={onStreakPress}
          style={({ pressed }) => [
            styles.streakTouchArea,
            { opacity: pressed ? 0.78 : 1 },
          ]}
        >
          <View
            style={[
              styles.streakPill,
              {
                backgroundColor: colors.headerGlassBg,
                borderColor: colors.headerGlassBorder,
                borderWidth,
              },
            ]}
          >
            {streakDays > 0 ? (
              <Flame size={15} color={colors.headerStreakIcon} weight="fill" />
            ) : isOnline ? (
              <View
                style={[styles.dot, { backgroundColor: colors.headerStatusDot }]}
              />
            ) : (
              <WifiSlash
                size={15}
                color={colors.headerSubtleText}
                weight="bold"
              />
            )}
            <Text
              style={[
                styles.streakText,
                {
                  color: colors.onHeader,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {statusText}
            </Text>
          </View>
        </Pressable>
      </View>

      <SegmentedControl
        variant="onHeader"
        options={HUB_SEGMENTS}
        selected={selectedSegment}
        onSelect={onSelectSegment}
      />
    </CurvedHeader>
  );
});

const styles = StyleSheet.create({
  topRow: {
    minHeight: TOUCH_TARGET.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  streakTouchArea: {
    minHeight: TOUCH_TARGET.minSize,
    minWidth: TOUCH_TARGET.minSize,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  streakPill: {
    minHeight: 34,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: RADII.pill,
  },
  streakText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontVariant: ['tabular-nums'],
  },
});
