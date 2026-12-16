import React, { useCallback, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowRight } from 'phosphor-react-native';
import { useSessionStore } from '@/store/useSessionStore';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { LIGHT_COLORS } from '@/ui/tokens/colors';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { OnboardingDots } from '../components/OnboardingDots';
import { ONBOARDING_SLIDES, type OnboardingSlideItem } from '../onboardingSlides';

export function OnboardingScreen() {
  const { width, height } = useWindowDimensions();
  const { colors, isDark, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const completeOnboarding = useSessionStore((s) => s.completeOnboarding);

  const listRef = useRef<FlatList<OnboardingSlideItem>>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const isLastSlide = activeIndex === ONBOARDING_SLIDES.length - 1;
  const rawCardSize = Math.min(width * 0.82, height * 0.4);
  const cardSize = Math.round(Math.min(350, Math.max(240, rawCardSize)));

  const finishOnboarding = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await completeOnboarding();
      router.replace('/(auth)/access');
    } finally {
      setSubmitting(false);
    }
  }, [completeOnboarding, submitting]);

  const goToSlide = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(ONBOARDING_SLIDES.length - 1, index));
      triggerSelectionHaptic();
      listRef.current?.scrollToIndex({ index: clamped, animated: true });
      setActiveIndex(clamped);
    },
    [triggerSelectionHaptic],
  );

  const handlePrimaryPress = useCallback(() => {
    if (isLastSlide) {
      void finishOnboarding();
    } else {
      goToSlide(activeIndex + 1);
    }
  }, [activeIndex, finishOnboarding, goToSlide, isLastSlide]);

  const handleMomentumEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (width <= 0) return;
      const nextIndex = Math.round(event.nativeEvent.contentOffset.x / width);
      if (
        nextIndex !== activeIndex &&
        nextIndex >= 0 &&
        nextIndex < ONBOARDING_SLIDES.length
      ) {
        setActiveIndex(nextIndex);
      }
    },
    [activeIndex, width],
  );

  const renderSlide = useCallback(
    ({ item }: { item: OnboardingSlideItem }) => (
      <View style={[styles.slidePage, { width }]}>
        <ScrollView
          contentContainerStyle={styles.slideScrollContent}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <View
            style={[
              styles.illustrationFrame,
              {
                width: cardSize,
                height: cardSize,
                backgroundColor: LIGHT_COLORS.surface,
                borderColor: colors.border,
                borderWidth: Math.max(borderWidth, 1),
              },
            ]}
          >
            <Image
              source={item.image}
              style={styles.illustrationImage}
              resizeMode="contain"
              accessibilityLabel={item.imageAlt}
            />
          </View>

          <View style={styles.textBlock}>
            <Text
              accessibilityRole="header"
              style={[
                styles.title,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.h1Onboarding + 3, 'h1'),
                },
              ]}
            >
              {item.title}
            </Text>
            <Text
              style={[
                styles.subtitle,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.body + 1, 'body'),
                },
              ]}
            >
              {item.subtitle}
            </Text>
          </View>
        </ScrollView>
      </View>
    ),
    [
      borderWidth,
      cardSize,
      colors.border,
      colors.textPrimary,
      colors.textSecondary,
      scaleFont,
      width,
    ],
  );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['top', 'bottom']}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <View style={styles.topBar}>
        <Text
          accessibilityLabel={`Lámina ${activeIndex + 1} de ${ONBOARDING_SLIDES.length}`}
          style={[
            styles.stepBadge,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
            },
          ]}
        >
          {activeIndex + 1} / {ONBOARDING_SLIDES.length}
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Saltar introducción"
          disabled={submitting}
          hitSlop={8}
          onPress={() => void finishOnboarding()}
          style={({ pressed }) => [
            styles.skipButton,
            {
              opacity: pressed || submitting ? 0.65 : 1,
            },
          ]}
        >
          <Text
            style={[
              styles.skipLabel,
              {
                color: colors.secondary,
                fontSize: scaleFont(BASE_FONT_SIZES.buttonPrimary, 'button'),
              },
            ]}
          >
            Saltar
          </Text>
        </Pressable>
      </View>

      <FlatList
        ref={listRef}
        data={ONBOARDING_SLIDES}
        keyExtractor={(item) => item.id}
        renderItem={renderSlide}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleMomentumEnd}
        getItemLayout={(_, index) => ({
          length: width,
          offset: width * index,
          index,
        })}
        style={styles.carousel}
      />

      <View style={styles.footer}>
        <OnboardingDots
          count={ONBOARDING_SLIDES.length}
          activeIndex={activeIndex}
          onSelect={goToSlide}
        />

        <PrimaryButton
          label={isLastSlide ? 'Comenzar' : 'Siguiente'}
          loading={submitting}
          onPress={handlePrimaryPress}
          icon={
            <ArrowRight size={18} color={colors.onPrimary} weight="bold" />
          }
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    minHeight: TOUCH_TARGET.topBarHeight,
    paddingHorizontal: SPACING.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepBadge: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  skipButton: {
    minWidth: TOUCH_TARGET.minSize,
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADII.button,
  },
  skipLabel: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  carousel: {
    flex: 1,
  },
  slidePage: {
    flex: 1,
    paddingHorizontal: SPACING.xl,
  },
  slideScrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingVertical: SPACING.sm,
    gap: SPACING.md,
  },
  illustrationFrame: {
    borderRadius: RADII.headerRoot,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  illustrationImage: {
    width: '100%',
    height: '100%',
    borderRadius: RADII.headerInner,
  },
  textBlock: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.title,
  },
  subtitle: {
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.relaxed,
  },
  footer: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xl,
    gap: SPACING.lg,
  },
});
