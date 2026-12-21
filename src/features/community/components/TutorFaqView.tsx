import React, { memo, useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { type Href, router } from 'expo-router';
import {
  CaretDown as ChevronDown,
  CaretRight,
  CaretUp as ChevronUp,
} from 'phosphor-react-native';
import type { PreguntaFrecuente } from '@/data/supabase/types';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { MOTION_DURATION, MOTION_EASING } from '@/ui/tokens/motion';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  LINE_HEIGHTS,
} from '@/ui/tokens/typography';
import {
  resolveTutorFaqLink,
  type TutorFaqLinkTarget,
} from '../utils/tutorFaqLinks';

interface TutorFaqViewProps {
  items: readonly PreguntaFrecuente[];
  articleSlugById?: Readonly<Record<string, string>>;
  onOpenResourceTab?: (resourceId?: string) => void;
}

interface FaqAccordionItemProps {
  item: PreguntaFrecuente;
  link: TutorFaqLinkTarget | null;
  expanded: boolean;
  isLast: boolean;
  onToggle: (id: string) => void;
  onPressLink: (link: TutorFaqLinkTarget) => void;
}

const FaqAccordionItem = memo(function FaqAccordionItem({
  item,
  link,
  expanded,
  isLast,
  onToggle,
  onPressLink,
}: FaqAccordionItemProps) {
  const { colors, borderWidth, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const answerOpacity = useSharedValue(0);

  useEffect(() => {
    if (!expanded) {
      answerOpacity.value = 0;
      return;
    }
    answerOpacity.value = 0;
    answerOpacity.value = withTiming(1, {
      duration: reducedMotion
        ? Math.min(MOTION_DURATION.reducedFade, 140)
        : Math.min(MOTION_DURATION.cardEnter, MOTION_DURATION.feedbackPulse),
      easing: MOTION_EASING.easeOut,
    });
  }, [answerOpacity, expanded, reducedMotion]);

  const answerAnimatedStyle = useAnimatedStyle(() => ({
    opacity: answerOpacity.value,
  }));

  return (
    <View
      style={[
        styles.item,
        {
          borderBottomColor: colors.border,
          borderBottomWidth: isLast ? 0 : Math.max(borderWidth, 1),
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={item.pregunta}
        accessibilityHint={
          expanded ? 'Ocultar respuesta' : 'Mostrar respuesta'
        }
        accessibilityState={{ expanded }}
        onPress={() => {
          triggerSelectionHaptic();
          onToggle(item.id);
        }}
        style={({ pressed }) => [
          styles.questionRow,
          { opacity: pressed ? 0.78 : 1 },
        ]}
      >
        <Text
          style={[
            styles.questionText,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.rowTitle + 1, 'rowTitle'),
            },
          ]}
        >
          {item.pregunta}
        </Text>
        {expanded ? (
          <ChevronUp size={18} color={colors.secondary} weight="bold" />
        ) : (
          <ChevronDown size={18} color={colors.textSecondary} weight="bold" />
        )}
      </Pressable>

      {expanded ? (
        <Animated.View
          accessibilityLiveRegion="polite"
          style={[styles.answerWrap, answerAnimatedStyle]}
        >
          <Text
            style={[
              styles.answerText,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
              },
            ]}
          >
            {item.respuesta}
          </Text>
          {link ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={link.label}
              accessibilityHint="Abre el contenido relacionado con esta respuesta"
              onPress={() => onPressLink(link)}
              style={({ pressed }) => [
                styles.linkButton,
                {
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.primary,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.linkText,
                  {
                    color: colors.primary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {link.label}
              </Text>
              <CaretRight size={16} color={colors.primary} weight="bold" />
            </Pressable>
          ) : null}
        </Animated.View>
      ) : null}
    </View>
  );
});

export const TutorFaqView = memo(function TutorFaqView({
  items,
  articleSlugById,
  onOpenResourceTab,
}: TutorFaqViewProps) {
  const { triggerSelectionHaptic } = useAppTheme();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const handleToggle = useCallback((id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  }, []);

  const handlePressLink = useCallback(
    (link: TutorFaqLinkTarget) => {
      triggerSelectionHaptic();
      if (link.kind === 'recurso' && onOpenResourceTab) {
        onOpenResourceTab(link.id);
        return;
      }
      router.push(link.href as Href);
    },
    [onOpenResourceTab, triggerSelectionHaptic],
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {items.map((item, index) => (
        <FaqAccordionItem
          key={item.id}
          item={item}
          link={resolveTutorFaqLink(item, articleSlugById)}
          expanded={expandedId === item.id}
          isLast={index === items.length - 1}
          onToggle={handleToggle}
          onPressLink={handlePressLink}
        />
      ))}
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xxl,
  },
  item: {
    width: '100%',
  },
  questionRow: {
    minHeight: TOUCH_TARGET.topBarHeight,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  questionText: {
    flex: 1,
    fontFamily: FONT_FAMILY.semiBold,
    lineHeight: LINE_HEIGHTS.body,
  },
  answerWrap: {
    paddingBottom: SPACING.md,
    paddingRight: SPACING.lg,
  },
  answerText: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.relaxed,
  },
  linkButton: {
    marginTop: SPACING.sm,
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  linkText: {
    flex: 1,
    fontFamily: FONT_FAMILY.semiBold,
  },
});
