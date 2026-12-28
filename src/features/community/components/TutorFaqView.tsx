import React, { memo, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  View,
  type SectionListRenderItemInfo,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { type Href, router } from 'expo-router';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { CaretDown, CaretRight } from 'phosphor-react-native';
import type { PreguntaFrecuente } from '@/data/supabase/types';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { MOTION_EASING } from '@/ui/tokens/motion';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';
import {
  groupFaqSections,
  resolveTutorFaqLink,
  type FaqSectionGroup,
  type TutorFaqLinkTarget,
} from '../utils/tutorFaqLinks';

const FAQ_ANIMATION_MS = 140;

interface TutorFaqViewProps {
  items: readonly PreguntaFrecuente[];
  articleSlugById?: Readonly<Record<string, string>>;
  onOpenResourceTab?: (resourceId?: string) => void;
  onOpenTutorTab?: () => void;
}

interface FaqAccordionItemProps {
  item: PreguntaFrecuente;
  link: TutorFaqLinkTarget | null;
  expanded: boolean;
  isFirst: boolean;
  isLast: boolean;
  onToggle: (id: string) => void;
  onPressLink: (link: TutorFaqLinkTarget) => void;
}

const FaqAccordionItem = memo(function FaqAccordionItem({
  item,
  link,
  expanded,
  isFirst,
  isLast,
  onToggle,
  onPressLink,
}: FaqAccordionItemProps) {
  const { colors, borderWidth, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const chevronDeg = useSharedValue(expanded ? 180 : 0);
  const answerOpacity = useSharedValue(expanded ? 1 : 0);

  useEffect(() => {
    const duration = reducedMotion ? 0 : FAQ_ANIMATION_MS;
    chevronDeg.value = withTiming(expanded ? 180 : 0, {
      duration,
      easing: MOTION_EASING.easeOut,
    });
    if (!expanded) {
      answerOpacity.value = 0;
      return;
    }
    if (reducedMotion) {
      answerOpacity.value = 1;
      return;
    }
    answerOpacity.value = 0;
    answerOpacity.value = withTiming(1, {
      duration,
      easing: MOTION_EASING.easeOut,
    });
  }, [answerOpacity, chevronDeg, expanded, reducedMotion]);

  const chevronAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${chevronDeg.value}deg` }],
  }));

  const answerAnimatedStyle = useAnimatedStyle(() => ({
    opacity: answerOpacity.value,
  }));

  const questionFontSize = scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle');
  const questionLineHeight = getLineHeightForFontSize(questionFontSize, 1.35);
  const answerFontSize = scaleFont(BASE_FONT_SIZES.body, 'body');
  const answerLineHeight = getLineHeightForFontSize(answerFontSize, 1.5);
  const linkFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
  const linkLineHeight = getLineHeightForFontSize(linkFontSize, 1.35);

  return (
    <View
      style={[
        styles.cardRow,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderLeftWidth: borderWidth,
          borderRightWidth: borderWidth,
          borderTopWidth: isFirst ? borderWidth : 0,
          borderBottomWidth: isLast ? borderWidth : 0,
          borderTopLeftRadius: isFirst ? RADII.cardLarge : 0,
          borderTopRightRadius: isFirst ? RADII.cardLarge : 0,
          borderBottomLeftRadius: isLast ? RADII.cardLarge : 0,
          borderBottomRightRadius: isLast ? RADII.cardLarge : 0,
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
          { opacity: pressed ? 0.76 : 1 },
        ]}
      >
        <Text
          style={[
            styles.questionText,
            {
              color: colors.textPrimary,
              fontSize: questionFontSize,
              lineHeight: questionLineHeight,
            },
          ]}
        >
          {item.pregunta}
        </Text>
        <Animated.View style={[styles.chevronWrap, chevronAnimatedStyle]}>
          <CaretDown
            size={18}
            color={expanded ? colors.primary : colors.textSecondary}
            weight="bold"
          />
        </Animated.View>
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
                fontSize: answerFontSize,
                lineHeight: answerLineHeight,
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
                  borderWidth,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.linkText,
                  {
                    color: colors.primary,
                    fontSize: linkFontSize,
                    lineHeight: linkLineHeight,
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

      {!isLast ? (
        <View
          style={[
            styles.innerDivider,
            {
              backgroundColor: colors.border,
              height: borderWidth,
            },
          ]}
        />
      ) : null}
    </View>
  );
});

export const TutorFaqView = memo(function TutorFaqView({
  items,
  articleSlugById,
  onOpenResourceTab,
  onOpenTutorTab,
}: TutorFaqViewProps) {
  const { colors, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const insets = useContext(SafeAreaInsetsContext);
  const safeBottom = insets?.bottom ?? 0;
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const sections = useMemo(() => groupFaqSections(items), [items]);
  const bottomPadding = safeBottom + SPACING.xl;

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

  const handleOpenTutor = useCallback(() => {
    triggerSelectionHaptic();
    onOpenTutorTab?.();
  }, [onOpenTutorTab, triggerSelectionHaptic]);

  const keyExtractor = useCallback((item: PreguntaFrecuente) => item.id, []);

  const renderItem = useCallback(
    ({ item, index, section }: SectionListRenderItemInfo<PreguntaFrecuente, FaqSectionGroup>) => (
      <FaqAccordionItem
        item={item}
        link={resolveTutorFaqLink(item, articleSlugById)}
        expanded={expandedId === item.id}
        isFirst={index === 0}
        isLast={index === section.data.length - 1}
        onToggle={handleToggle}
        onPressLink={handlePressLink}
      />
    ),
    [articleSlugById, expandedId, handlePressLink, handleToggle],
  );

  const renderSectionHeader = useCallback(
    ({ section }: { section: FaqSectionGroup }) => {
      const fontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
      const isFirstSection = section.key === sections[0]?.key;
      return (
        <Text
          accessibilityRole="header"
          style={[
            styles.sectionHeader,
            isFirstSection ? styles.firstSectionHeader : null,
            {
              color: colors.textSecondary,
              fontSize,
              lineHeight: getLineHeightForFontSize(fontSize, 1.3),
            },
          ]}
        >
          {section.title}
        </Text>
      );
    },
    [colors.textSecondary, scaleFont, sections],
  );

  const footerFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');

  return (
    <SectionList<PreguntaFrecuente, FaqSectionGroup>
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: bottomPadding },
      ]}
      sections={sections}
      extraData={expandedId}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      renderSectionHeader={renderSectionHeader}
      stickySectionHeadersEnabled={false}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      initialNumToRender={12}
      maxToRenderPerBatch={8}
      windowSize={7}
      removeClippedSubviews={Platform.OS === 'android'}
      ListFooterComponent={
        onOpenTutorTab ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="¿No encontraste tu duda? Pregúntale al Tutor LSN"
            accessibilityHint="Abre la pestaña Tutor para hacer una consulta"
            onPress={handleOpenTutor}
            style={({ pressed }) => [
              styles.footerCta,
              { opacity: pressed ? 0.72 : 1 },
            ]}
          >
            <Text
              style={[
                styles.footerText,
                {
                  color: colors.textSecondary,
                  fontSize: footerFontSize,
                  lineHeight: getLineHeightForFontSize(footerFontSize, 1.35),
                },
              ]}
            >
              {'¿No encontraste tu duda? '}
              <Text style={[styles.footerLink, { color: colors.primary }]}>
                Pregúntale al Tutor LSN
              </Text>
            </Text>
            <CaretRight size={15} color={colors.primary} weight="bold" />
          </Pressable>
        ) : undefined
      }
    />
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
  },
  sectionHeader: {
    fontFamily: FONT_FAMILY.bold,
    marginTop: SPACING.lg,
    marginBottom: SPACING.sm,
    paddingHorizontal: 2,
  },
  firstSectionHeader: {
    marginTop: SPACING.sm,
  },
  cardRow: {
    width: '100%',
    overflow: 'hidden',
  },
  questionRow: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  questionText: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONT_FAMILY.semiBold,
  },
  chevronWrap: {
    flexShrink: 0,
  },
  answerWrap: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.md,
  },
  answerText: {
    fontFamily: FONT_FAMILY.regular,
  },
  linkButton: {
    marginTop: SPACING.sm,
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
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
  innerDivider: {
    marginHorizontal: SPACING.md,
  },
  footerCta: {
    marginTop: SPACING.lg,
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  footerText: {
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'center',
    flexShrink: 1,
  },
  footerLink: {
    fontFamily: FONT_FAMILY.semiBold,
  },
});
