import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Flame, WifiSlash } from 'phosphor-react-native';
import { CurvedTabBanner } from '@/ui/components/CurvedTabBanner';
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
 * de racha UTC-6 (sin XP ni vidas) y selector segmentado accesible.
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

  const row1 = (
    <View style={styles.topRow}>
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.82}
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
            numberOfLines={1}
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
  );

  return (
    <CurvedTabBanner
      row1={row1}
      row2={
        <SegmentedControl
          variant="onHeader"
          options={HUB_SEGMENTS}
          selected={selectedSegment}
          onSelect={onSelectSegment}
        />
      }
    />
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
    flex: 1,
    minWidth: 0,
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
