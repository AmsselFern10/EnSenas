import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowRight, CheckCircle, Flame, Play, User } from 'phosphor-react-native';
import { CurvedHeader } from '@/ui/components/CurvedHeader';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import type { HomeHeroState } from '../activeCategory';

interface HomeHeroHeaderProps {
  greetingTitle: string;
  offlineStatusLabel: string;
  isGuest: boolean;
  streakDays: number;
  heroState: HomeHeroState;
  onPrimaryAction: () => void;
  onStreakPress: () => void;
}

/**
 * Zona 1 de Inicio Contextual: cabecera curva con identidad EnSeñas,
 * estado sin conexión, constancia UTC-6 y bloque focal único (Zero Dead Screens).
 */
export const HomeHeroHeader = memo(function HomeHeroHeader({
  greetingTitle,
  offlineStatusLabel,
  isGuest,
  streakDays,
  heroState,
  onPrimaryAction,
  onStreakPress,
}: HomeHeroHeaderProps) {
  const { colors, scaleFont } = useAppTheme();
  const invertedIconColor = colors.invertedButtonText;

  const hasStreak = streakDays > 0;
  const pillLabel = hasStreak
    ? `${streakDays} ${streakDays === 1 ? 'día' : 'días'}`
    : isGuest
      ? 'Invitado'
      : 'Activo';

  const progressPercent =
    heroState.kind === 'active'
      ? Math.round(heroState.progressRatio * 100)
      : 0;

  return (
    <CurvedHeader radius="root">
      <View style={styles.topRow}>
        <View style={styles.greetingColumn}>
          <Text
            numberOfLines={1}
            style={[
              styles.greeting,
              {
                color: colors.onHeader,
                fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
              },
            ]}
          >
            {greetingTitle}
          </Text>

          <View style={styles.statusRow}>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: colors.headerStatusDot },
              ]}
            />
            <Text
              numberOfLines={1}
              style={[
                styles.statusText,
                {
                  color: colors.headerSubtleText,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {offlineStatusLabel}
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            hasStreak
              ? `Ver detalle de mi racha: ${pillLabel}`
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
              },
            ]}
          >
            {hasStreak ? (
              <Flame
                size={15}
                color={colors.headerStreakIcon}
                weight="fill"
              />
            ) : isGuest ? (
              <User size={15} color={colors.onHeader} weight="bold" />
            ) : (
              <CheckCircle
                size={15}
                color={colors.headerStatusDot}
                weight="fill"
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
              {pillLabel}
            </Text>
          </View>
        </Pressable>
      </View>

      <View
        style={[
          styles.divider,
          { backgroundColor: colors.headerDivider },
        ]}
      />

      {heroState.kind === 'first_time' ? (
        <View style={styles.heroBlock}>
          <Text
            accessibilityRole="header"
            style={[
              styles.heroTitle,
              {
                color: colors.onHeader,
                fontSize: scaleFont(BASE_FONT_SIZES.h1Hero, 'h1'),
              },
            ]}
          >
            {heroState.title}
          </Text>
          <PrimaryButton
            variant="inverted"
            label={heroState.ctaLabel}
            onPress={onPrimaryAction}
            style={styles.ctaButton}
            icon={<Play size={18} color={invertedIconColor} weight="fill" />}
          />
        </View>
      ) : (
        <View style={styles.heroBlock}>
          <View style={styles.activeHeaderRow}>
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              style={[
                styles.heroTitle,
                styles.activeTitle,
                {
                  color: colors.onHeader,
                  fontSize: scaleFont(BASE_FONT_SIZES.h1Hero, 'h1'),
                },
              ]}
            >
              {heroState.title}
            </Text>
            <Text
              numberOfLines={1}
              style={[
                styles.progressCount,
                {
                  color: colors.headerSubtleText,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {heroState.progressLabel}
            </Text>
          </View>

          <View
            accessibilityRole="progressbar"
            accessibilityValue={{
              min: 0,
              max: 100,
              now: progressPercent,
            }}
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
                  width: `${Math.max(4, progressPercent)}%`,
                },
              ]}
            />
          </View>

          <PrimaryButton
            variant="inverted"
            label={heroState.ctaLabel}
            onPress={onPrimaryAction}
            style={styles.ctaButton}
            icon={<ArrowRight size={18} color={invertedIconColor} weight="bold" />}
          />
        </View>
      )}
    </CurvedHeader>
  );
});

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  greetingColumn: {
    flex: 1,
    gap: 2,
  },
  greeting: {
    fontFamily: FONT_FAMILY.bold,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: RADII.pill,
  },
  statusText: {
    fontFamily: FONT_FAMILY.medium,
    flexShrink: 1,
  },
  streakTouchArea: {
    minHeight: TOUCH_TARGET.minSize,
    minWidth: TOUCH_TARGET.minSize,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  streakPill: {
    minHeight: 34,
    paddingHorizontal: SPACING.md,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  streakText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontVariant: ['tabular-nums'],
  },
  divider: {
    height: 1,
    width: '100%',
  },
  heroBlock: {
    gap: SPACING.xs + 2,
  },
  activeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  activeTitle: {
    flexShrink: 1,
  },
  progressCount: {
    fontFamily: FONT_FAMILY.semiBold,
    fontVariant: ['tabular-nums'],
  },
  heroTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  progressTrack: {
    height: 5,
    borderRadius: RADII.pill,
    overflow: 'hidden',
    marginTop: 2,
  },
  progressFill: {
    height: '100%',
    borderRadius: RADII.pill,
  },
  ctaButton: {
    marginTop: SPACING.sm,
  },
});
