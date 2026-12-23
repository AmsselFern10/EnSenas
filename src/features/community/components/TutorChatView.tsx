import React, { memo, useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { type Href, router } from 'expo-router';
import {
  ArrowCounterClockwise,
  ArrowRight,
  BookOpen,
  Camera,
  PaperPlaneRight,
  Sparkle as Sparkles,
  WifiSlash,
} from 'phosphor-react-native';
import { buildAuthAccessHref } from '@/features/auth';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  LINE_HEIGHTS,
} from '@/ui/tokens/typography';
import {
  TUTOR_GUEST_LINE,
  TUTOR_INPUT_COUNTER_THRESHOLD,
  TUTOR_INPUT_MAX_LENGTH,
  TUTOR_INPUT_PLACEHOLDER,
  TUTOR_LOADING_LINE,
  TUTOR_OFFLINE_LINE,
  TUTOR_PRIVACY_LINE,
  TUTOR_SUPPORT_LINE,
  TUTOR_SUGGESTIONS,
  type TutorReferenceKind,
  type TutorSuggestion,
} from '../constants/tutorResources';
import type { TutorChatController } from '../hooks/useTutorResources';

interface TutorChatViewProps {
  chat: TutorChatController;
  isOnline: boolean;
  isAuthenticated?: boolean;
  onOpenResourceTab?: () => void;
}

function ReferenceIcon({
  kind,
  color,
}: {
  kind: TutorReferenceKind;
  color: string;
}) {
  switch (kind) {
    case 'camera':
      return <Camera size={18} color={color} weight="duotone" />;
    case 'culture':
    case 'dictionary':
    default:
      return <BookOpen size={18} color={color} weight="duotone" />;
  }
}

export const TutorChatView = memo(function TutorChatView({
  chat,
  isOnline,
  isAuthenticated = true,
  onOpenResourceTab,
}: TutorChatViewProps) {
  const { colors, borderWidth, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const { height: windowHeight } = useWindowDimensions();
  const isCompactHeight = windowHeight < 680;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const focusRingWidth = Math.max(borderWidth, 2);

  const handleContentSizeChange = useCallback(() => {
    scrollRef.current?.scrollToEnd({ animated: !reducedMotion });
  }, [reducedMotion]);

  const handleSuggestionPress = useCallback(
    (suggestion: TutorSuggestion) => {
      triggerSelectionHaptic();
      chat.selectSuggestion(suggestion);
    },
    [chat, triggerSelectionHaptic],
  );

  const handleSendPress = useCallback(() => {
    const canSend = chat.input.trim().length > 0 && !chat.loading;
    if (!canSend) return;
    triggerSelectionHaptic();
    chat.sendMessage();
  }, [chat, triggerSelectionHaptic]);

  const handleResetPress = useCallback(() => {
    if (chat.loading) return;
    triggerSelectionHaptic();
    chat.resetConversation();
  }, [chat, triggerSelectionHaptic]);

  const handleReferencePress = useCallback(
    (href: string) => {
      triggerSelectionHaptic();
      if (href.includes('subtab=RECURSOS') && onOpenResourceTab) {
        onOpenResourceTab();
        return;
      }
      router.push(href as Href);
    },
    [onOpenResourceTab, triggerSelectionHaptic],
  );

  const canSend = chat.input.trim().length > 0 && !chat.loading;
  const showCounter = chat.input.length > TUTOR_INPUT_COUNTER_THRESHOLD;
  const showGuestBanner = !isAuthenticated || chat.requiresAuth;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={0}
    >
      {chat.hasMessages ? (
        <View style={styles.chatHeaderRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Iniciar nueva conversación"
            accessibilityState={{ disabled: chat.loading }}
            disabled={chat.loading}
            onFocus={() => setFocusedKey('reset')}
            onBlur={() => setFocusedKey(null)}
            onPress={handleResetPress}
            style={({ pressed }) => [
              styles.resetButton,
              {
                backgroundColor: colors.surface,
                borderColor: focusedKey === 'reset' ? colors.primary : colors.border,
                borderWidth: focusedKey === 'reset' ? focusRingWidth : borderWidth,
                opacity: chat.loading ? 0.5 : pressed ? 0.8 : 1,
              },
            ]}
          >
            <ArrowCounterClockwise size={16} color={colors.textSecondary} weight="bold" />
            <Text
              style={[
                styles.resetButtonText,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              Nueva conversación
            </Text>
          </Pressable>
        </View>
      ) : null}

      {chat.hasMessages ? (
        <ScrollView
          ref={scrollRef}
          style={styles.messagesScroll}
          contentContainerStyle={styles.messagesContent}
          onContentSizeChange={handleContentSizeChange}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {chat.messages.map((message) =>
            message.role === 'user' ? (
              <View
                key={message.id}
                style={[
                  styles.userBubble,
                  { backgroundColor: colors.primarySoft },
                ]}
              >
                <Text
                  style={[
                    styles.userText,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                    },
                  ]}
                >
                  {message.text}
                </Text>
              </View>
            ) : (
              <View key={message.id} style={styles.tutorBlock}>
                <Text
                  style={[
                    styles.tutorText,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                    },
                  ]}
                >
                  {message.text}
                </Text>

                {message.references.slice(0, 2).map((reference) => (
                  <Pressable
                    key={reference.id}
                    accessibilityRole="button"
                    accessibilityLabel={reference.title}
                    accessibilityHint={reference.subtitle}
                    onFocus={() => setFocusedKey(reference.id)}
                    onBlur={() => setFocusedKey(null)}
                    onPress={() => handleReferencePress(reference.href)}
                    style={({ pressed }) => [
                      styles.referenceCard,
                      {
                        backgroundColor: colors.surface,
                        borderColor:
                          focusedKey === reference.id ? colors.primary : colors.border,
                        borderWidth:
                          focusedKey === reference.id ? focusRingWidth : borderWidth,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.referenceIconCircle,
                        { backgroundColor: colors.primarySoft },
                      ]}
                    >
                      <ReferenceIcon
                        kind={reference.kind}
                        color={colors.primary}
                      />
                    </View>
                    <View style={styles.referenceTextCol}>
                      <Text
                        style={[
                          styles.referenceTitle,
                          {
                            color: colors.textPrimary,
                            fontSize: scaleFont(
                              BASE_FONT_SIZES.label + 1,
                              'label',
                            ),
                          },
                        ]}
                      >
                        {reference.title}
                      </Text>
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.referenceSubtitle,
                          {
                            color: colors.textSecondary,
                            fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                          },
                        ]}
                      >
                        {reference.subtitle}
                      </Text>
                    </View>
                    <ArrowRight
                      size={16}
                      color={colors.textSecondary}
                      weight="bold"
                    />
                  </Pressable>
                ))}
              </View>
            ),
          )}

          {chat.loading ? (
            <View
              accessibilityLiveRegion="polite"
              style={[
                styles.loadingRow,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderWidth,
                },
              ]}
            >
              <ActivityIndicator size="small" color={colors.primary} />
              <Text
                style={[
                  styles.loadingText,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {TUTOR_LOADING_LINE}
              </Text>
            </View>
          ) : null}

          {showGuestBanner ? (
            <View
              accessibilityLiveRegion="polite"
              style={[
                styles.guestBanner,
                {
                  backgroundColor: colors.secondarySoft,
                  borderColor: colors.secondaryBorder,
                  borderWidth,
                },
              ]}
            >
              <Text
                style={[
                  styles.guestBannerText,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {TUTOR_GUEST_LINE}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Iniciar sesión para usar el Tutor"
                onFocus={() => setFocusedKey('guest-cta')}
                onBlur={() => setFocusedKey(null)}
                onPress={() => {
                  triggerSelectionHaptic();
                  router.push(
                    buildAuthAccessHref('/(tabs)/community?section=tutor') as Href,
                  );
                }}
                style={({ pressed }) => [
                  styles.guestCtaBtn,
                  {
                    backgroundColor: colors.primary,
                    borderColor:
                      focusedKey === 'guest-cta' ? colors.onPrimary : 'transparent',
                    borderWidth: focusedKey === 'guest-cta' ? focusRingWidth : 0,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.guestCtaText,
                    {
                      color: colors.onPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                    },
                  ]}
                >
                  Iniciar sesión
                </Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.initialScroll}
          contentContainerStyle={[
            styles.initialContent,
            isCompactHeight ? styles.initialContentCompact : null,
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Sparkles
            size={isCompactHeight ? 22 : 28}
            color={colors.primary}
            weight="duotone"
          />
          <Text
            accessibilityRole="header"
            style={[
              styles.initialTitle,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
              },
            ]}
          >
            Tutor LSN
          </Text>

          {!isOnline ? (
            <View style={styles.offlineRow}>
              <WifiSlash size={16} color={colors.textSecondary} weight="bold" />
              <Text
                style={[
                  styles.offlineText,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {TUTOR_OFFLINE_LINE}
              </Text>
            </View>
          ) : showGuestBanner ? (
            <View
              style={[
                styles.guestBanner,
                {
                  backgroundColor: colors.secondarySoft,
                  borderColor: colors.secondaryBorder,
                  borderWidth,
                },
              ]}
            >
              <Text
                style={[
                  styles.guestBannerText,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {TUTOR_GUEST_LINE}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Iniciar sesión para usar el Tutor"
                onFocus={() => setFocusedKey('guest-cta')}
                onBlur={() => setFocusedKey(null)}
                onPress={() => {
                  triggerSelectionHaptic();
                  router.push(
                    buildAuthAccessHref('/(tabs)/community?section=tutor') as Href,
                  );
                }}
                style={({ pressed }) => [
                  styles.guestCtaBtn,
                  {
                    backgroundColor: colors.primary,
                    borderColor:
                      focusedKey === 'guest-cta' ? colors.onPrimary : 'transparent',
                    borderWidth: focusedKey === 'guest-cta' ? focusRingWidth : 0,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.guestCtaText,
                    {
                      color: colors.onPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                    },
                  ]}
                >
                  Iniciar sesión
                </Text>
              </Pressable>
            </View>
          ) : (
            <Text
              style={[
                styles.supportText,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                },
              ]}
            >
              {TUTOR_SUPPORT_LINE}
            </Text>
          )}

          <View
            style={[
              styles.suggestionsList,
              isCompactHeight ? styles.suggestionsListCompact : null,
            ]}
          >
            {TUTOR_SUGGESTIONS.map((suggestion) => (
              <Pressable
                key={suggestion.id}
                accessibilityRole="button"
                accessibilityLabel={suggestion.question}
                onFocus={() => setFocusedKey(suggestion.id)}
                onBlur={() => setFocusedKey(null)}
                onPress={() => handleSuggestionPress(suggestion)}
                style={({ pressed }) => [
                  styles.suggestion,
                  isCompactHeight ? styles.suggestionCompact : null,
                  {
                    backgroundColor: colors.surface,
                    borderColor:
                      focusedKey === suggestion.id ? colors.primary : colors.border,
                    borderWidth:
                      focusedKey === suggestion.id ? focusRingWidth : borderWidth,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.suggestionText,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                    },
                  ]}
                >
                  {suggestion.question}
                </Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      )}

      <View
        style={[
          styles.composer,
          {
            backgroundColor: colors.background,
            borderTopColor: colors.border,
          },
        ]}
      >
        {showCounter ? (
          <Text
            style={[
              styles.counterText,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            {`${chat.input.length}/${TUTOR_INPUT_MAX_LENGTH}`}
          </Text>
        ) : null}

        <View style={styles.composerRow}>
          <TextInput
            value={chat.input}
            onChangeText={chat.setInput}
            placeholder={TUTOR_INPUT_PLACEHOLDER}
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel="Escribe tu duda sobre LSN"
            maxLength={TUTOR_INPUT_MAX_LENGTH}
            multiline
            textAlignVertical="center"
            returnKeyType="send"
            blurOnSubmit={false}
            onSubmitEditing={handleSendPress}
            onFocus={() => setFocusedKey('input')}
            onBlur={() => setFocusedKey(null)}
            style={[
              styles.input,
              {
                backgroundColor: colors.surface,
                borderColor: focusedKey === 'input' ? colors.primary : colors.border,
                borderWidth: focusedKey === 'input' ? focusRingWidth : borderWidth,
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.inputMin, 'body'),
              },
            ]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Enviar pregunta"
            accessibilityState={{ disabled: !canSend }}
            disabled={!canSend}
            onFocus={() => setFocusedKey('send')}
            onBlur={() => setFocusedKey(null)}
            onPress={handleSendPress}
            style={({ pressed }) => [
              styles.sendButton,
              {
                backgroundColor: canSend ? colors.primary : colors.chipNeutral,
                borderColor: focusedKey === 'send' ? colors.textPrimary : 'transparent',
                borderWidth: focusedKey === 'send' ? focusRingWidth : 0,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <PaperPlaneRight
              size={20}
              color={canSend ? colors.onPrimary : colors.textSecondary}
              weight="fill"
            />
          </Pressable>
        </View>

        {!chat.hasMessages ? (
          <Text
            style={[
              styles.privacyNote,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            {TUTOR_PRIVACY_LINE}
          </Text>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  chatHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
  },
  resetButton: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  resetButtonText: {
    fontFamily: FONT_FAMILY.medium,
  },
  initialScroll: {
    flex: 1,
  },
  initialContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.xl,
    gap: SPACING.sm,
  },
  initialContentCompact: {
    justifyContent: 'flex-start',
    paddingVertical: SPACING.md,
    paddingBottom: SPACING.xxl,
    gap: SPACING.xs + 2,
  },
  initialTitle: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.hero,
  },
  supportText: {
    maxWidth: 320,
    textAlign: 'center',
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  offlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: SPACING.xs + 2,
  },
  offlineText: {
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.body,
    textAlign: 'center',
  },
  suggestionsList: {
    width: '100%',
    maxWidth: 320,
    marginTop: SPACING.lg,
    gap: SPACING.sm,
  },
  suggestionsListCompact: {
    marginTop: SPACING.sm,
    gap: SPACING.xs + 2,
  },
  suggestion: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionCompact: {
    minHeight: 42,
    paddingVertical: SPACING.xs + 2,
  },
  suggestionText: {
    textAlign: 'center',
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.body,
  },
  messagesScroll: {
    flex: 1,
  },
  messagesContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.lg,
    gap: SPACING.md,
  },
  userBubble: {
    alignSelf: 'flex-end',
    maxWidth: '86%',
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  userText: {
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.body,
  },
  tutorBlock: {
    alignSelf: 'stretch',
    gap: SPACING.sm,
  },
  tutorText: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.relaxed,
    paddingHorizontal: SPACING.xs,
  },
  referenceCard: {
    minHeight: TOUCH_TARGET.topBarHeight,
    borderRadius: RADII.button,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  referenceIconCircle: {
    width: 34,
    height: 34,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  referenceTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  referenceTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    lineHeight: LINE_HEIGHTS.compact,
  },
  referenceSubtitle: {
    fontFamily: FONT_FAMILY.regular,
  },
  composer: {
    borderTopWidth: 1,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm,
    gap: SPACING.xs,
  },
  counterText: {
    alignSelf: 'flex-end',
    fontFamily: FONT_FAMILY.medium,
    fontVariant: ['tabular-nums'],
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  input: {
    flex: 1,
    minHeight: TOUCH_TARGET.minSize,
    maxHeight: 112,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    fontFamily: FONT_FAMILY.regular,
  },
  sendButton: {
    width: TOUCH_TARGET.minSize,
    height: TOUCH_TARGET.minSize,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacyNote: {
    textAlign: 'center',
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.compact,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  loadingText: {
    flex: 1,
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.body,
  },
  guestBanner: {
    width: '100%',
    maxWidth: 340,
    borderRadius: RADII.card,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  guestBannerText: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  guestCtaBtn: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guestCtaText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
});
