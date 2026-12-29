import React, { memo, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { type Href, router } from 'expo-router';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  ArrowRight,
  BookOpen,
  Camera,
  PaperPlaneRight,
  Sparkle as Sparkles,
  WifiSlash,
} from 'phosphor-react-native';
import { buildAuthAccessHref } from '@/features/auth';
import { useAndroidKeyboardInset } from '@/ui/hooks/useAndroidKeyboardInset';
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
  type TutorReferenceCard,
  type TutorReferenceKind,
  type TutorSuggestion,
} from '../constants/tutorResources';
import type {
  TutorChatController,
  TutorChatMessage,
} from '../hooks/useTutorResources';

interface TutorChatViewProps {
  chat: TutorChatController;
  isOnline: boolean;
  isAuthenticated?: boolean;
  onOpenResourceTab?: (resourceId?: string) => void;
  onOpenFaqTab?: () => void;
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

function renderBoldSegments(
  text: string,
  baseColor: string,
  keyPrefix: string,
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /\*\*([^*]+)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let seg = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    nodes.push(
      <Text
        key={`${keyPrefix}-b-${seg}`}
        style={[styles.boldText, { color: baseColor }]}
      >
        {match[1]}
      </Text>,
    );
    lastIndex = match.index + match[0].length;
    seg += 1;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

/**
 * Renderizador ligero y seguro de Markdown básico (párrafos cortos, **negritas** y viñetas)
 * sin dependencias externas.
 */
const TutorFormattedText = memo(function TutorFormattedText({
  text,
  color,
  fontSize,
  selectable = true,
}: {
  text: string;
  color: string;
  fontSize: number;
  selectable?: boolean;
}) {
  const blocks = text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);

  if (blocks.length === 0) return null;

  return (
    <View style={styles.formattedWrap}>
      {blocks.map((block, blockIdx) => {
        const lines = block
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => line.length > 0);
        const isBulletBlock = lines.every((line) => /^(?:[-*•]\s+)/.test(line));

        if (isBulletBlock) {
          return (
            <View key={`blk-${blockIdx}`} style={styles.bulletList}>
              {lines.map((line, lineIdx) => {
                const content = line.replace(/^(?:[-*•]\s+)/, '');
                return (
                  <View key={`li-${blockIdx}-${lineIdx}`} style={styles.bulletRow}>
                    <Text
                      style={[
                        styles.bulletDot,
                        { color, fontSize },
                      ]}
                    >
                      •
                    </Text>
                    <Text
                      selectable={selectable}
                      style={[
                        styles.tutorText,
                        styles.bulletContent,
                        { color, fontSize },
                      ]}
                    >
                      {renderBoldSegments(content, color, `li-${blockIdx}-${lineIdx}`)}
                    </Text>
                  </View>
                );
              })}
            </View>
          );
        }

        // Mezcla de párrafo + viñetas dentro de un solo bloque separado por \n
        const hasMixedBullets = lines.some((line) => /^(?:[-*•]\s+)/.test(line));
        if (hasMixedBullets) {
          return (
            <View key={`blk-${blockIdx}`} style={styles.bulletList}>
              {lines.map((line, lineIdx) => {
                if (/^(?:[-*•]\s+)/.test(line)) {
                  const content = line.replace(/^(?:[-*•]\s+)/, '');
                  return (
                    <View key={`mx-${blockIdx}-${lineIdx}`} style={styles.bulletRow}>
                      <Text style={[styles.bulletDot, { color, fontSize }]}>•</Text>
                      <Text
                        selectable={selectable}
                        style={[
                          styles.tutorText,
                          styles.bulletContent,
                          { color, fontSize },
                        ]}
                      >
                        {renderBoldSegments(content, color, `mx-${blockIdx}-${lineIdx}`)}
                      </Text>
                    </View>
                  );
                }
                return (
                  <Text
                    key={`tx-${blockIdx}-${lineIdx}`}
                    selectable={selectable}
                    style={[styles.tutorText, { color, fontSize }]}
                  >
                    {renderBoldSegments(line, color, `tx-${blockIdx}-${lineIdx}`)}
                  </Text>
                );
              })}
            </View>
          );
        }

        return (
          <Text
            key={`p-${blockIdx}`}
            selectable={selectable}
            style={[styles.tutorText, { color, fontSize }]}
          >
            {renderBoldSegments(lines.join(' '), color, `p-${blockIdx}`)}
          </Text>
        );
      })}
    </View>
  );
});

interface TutorMessageItemProps {
  message: TutorChatMessage;
  onReferencePress: (reference: TutorReferenceCard) => void;
  onRetry: (question: string) => void;
}

const TutorMessageItem = memo(function TutorMessageItem({
  message,
  onReferencePress,
  onRetry,
}: TutorMessageItemProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const focusRingWidth = Math.max(borderWidth, 2);

  if (message.role === 'user') {
    return (
      <View
        style={[
          styles.userBubble,
          { backgroundColor: colors.primarySoft },
        ]}
      >
        <Text
          selectable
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
    );
  }

  return (
    <View style={styles.tutorBlock}>
      <TutorFormattedText
        text={message.text}
        color={colors.textPrimary}
        fontSize={scaleFont(BASE_FONT_SIZES.body, 'body')}
      />

      {message.retryQuestion ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reintentar consulta"
          onPress={() => {
            triggerSelectionHaptic();
            onRetry(message.retryQuestion!);
          }}
          style={({ pressed }) => [
            styles.retryButton,
            {
              backgroundColor: colors.surface,
              borderColor: colors.primary,
              borderWidth,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <ArrowClockwise size={16} color={colors.primary} weight="bold" />
          <Text
            style={[
              styles.retryButtonText,
              {
                color: colors.primary,
                fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              },
            ]}
          >
            Reintentar
          </Text>
        </Pressable>
      ) : null}

      {message.references.slice(0, 2).map((reference) => (
        <Pressable
          key={reference.id}
          accessibilityRole="button"
          accessibilityLabel={reference.title}
          accessibilityHint={reference.subtitle}
          onFocus={() => setFocusedKey(reference.id)}
          onBlur={() => setFocusedKey(null)}
          onPress={() => onReferencePress(reference)}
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
            <ReferenceIcon kind={reference.kind} color={colors.primary} />
          </View>
          <View style={styles.referenceTextCol}>
            <Text
              style={[
                styles.referenceTitle,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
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
          <ArrowRight size={16} color={colors.textSecondary} weight="bold" />
        </Pressable>
      ))}
    </View>
  );
});

interface TutorComposerProps {
  disabled: boolean;
  loading: boolean;
  hasMessages: boolean;
  resetToken: number;
  onSend: (text: string) => void;
}

/**
 * Subcomponente aislado para el campo de entrada: teclear no re-renderiza
 * la lista de mensajes en dispositivos Android de gama de entrada.
 */
const TutorComposer = memo(function TutorComposer({
  disabled,
  loading,
  hasMessages,
  resetToken,
  onSend,
}: TutorComposerProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [draft, setDraft] = useState('');
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const focusRingWidth = Math.max(borderWidth, 2);

  useEffect(() => {
    setDraft('');
  }, [resetToken]);

  const canSend = !disabled && !loading && draft.trim().length > 0;
  const showCounter = draft.length > TUTOR_INPUT_COUNTER_THRESHOLD;

  const handleSend = useCallback(() => {
    const clean = draft.trim();
    if (disabled || loading || !clean) return;
    triggerSelectionHaptic();
    setDraft('');
    onSend(clean);
  }, [disabled, draft, loading, onSend, triggerSelectionHaptic]);

  return (
    <View
      style={[
        styles.composer,
        {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          borderTopWidth: borderWidth,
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
          {`${draft.length}/${TUTOR_INPUT_MAX_LENGTH}`}
        </Text>
      ) : null}

      <View style={styles.composerRow}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          editable={!disabled}
          placeholder={
            disabled
              ? 'Conéctate e inicia sesión para escribir...'
              : TUTOR_INPUT_PLACEHOLDER
          }
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel="Escribe tu duda sobre LSN"
          maxFontSizeMultiplier={1.35}
          maxLength={TUTOR_INPUT_MAX_LENGTH}
          multiline
          textAlignVertical="center"
          returnKeyType="send"
          blurOnSubmit={false}
          onSubmitEditing={handleSend}
          onFocus={() => setFocusedKey('input')}
          onBlur={() => setFocusedKey(null)}
          style={[
            styles.input,
            {
              backgroundColor: colors.surface,
              borderColor:
                focusedKey === 'input' ? colors.primary : colors.border,
              borderWidth:
                focusedKey === 'input' ? focusRingWidth : borderWidth,
              color: colors.textPrimary,
              opacity: disabled ? 0.65 : 1,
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
          onPress={handleSend}
          style={({ pressed }) => [
            styles.sendButton,
            {
              backgroundColor: canSend ? colors.primary : colors.chipNeutral,
              borderColor:
                focusedKey === 'send' ? colors.primary : 'transparent',
              borderWidth: focusedKey === 'send' ? focusRingWidth : 0,
              opacity: !canSend ? 0.6 : pressed ? 0.8 : 1,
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

      {!hasMessages ? (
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
  );
});

const MessageSeparator = memo(function MessageSeparator() {
  return <View style={styles.messageSeparator} />;
});

export const TutorChatView = memo(function TutorChatView({
  chat,
  isOnline,
  isAuthenticated = true,
  onOpenResourceTab,
  onOpenFaqTab,
}: TutorChatViewProps) {
  const { colors, borderWidth, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const insets = useContext(SafeAreaInsetsContext);
  const safeTop = insets?.top ?? 0;
  const { keyboardBottomInset, keyboardVisible, onContainerLayout } =
    useAndroidKeyboardInset({
      bottomInset: 0,
    });
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const isCompactHeight = windowHeight < 680;
  const isNarrowStatusRow = windowWidth < 400 || chat.hasMessages;
  const listRef = useRef<FlatList<TutorChatMessage> | null>(null);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState(0);
  const focusRingWidth = Math.max(borderWidth, 2);

  const handleContentSizeChange = useCallback(() => {
    if (chat.messages.length === 0) return;
    listRef.current?.scrollToEnd({ animated: !reducedMotion });
  }, [chat.messages.length, reducedMotion]);

  useEffect(() => {
    if (!keyboardVisible || chat.messages.length === 0) return undefined;
    const timer = setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: !reducedMotion });
    }, 80);
    return () => clearTimeout(timer);
  }, [chat.messages.length, keyboardVisible, reducedMotion]);

  const handleSuggestionPress = useCallback(
    (suggestion: TutorSuggestion) => {
      triggerSelectionHaptic();
      chat.selectSuggestion(suggestion);
    },
    [chat, triggerSelectionHaptic],
  );

  const handleSendText = useCallback(
    (text: string) => {
      chat.sendQuestionText(text);
    },
    [chat],
  );

  const handleRetry = useCallback(
    (question: string) => {
      chat.retryQuestion(question);
    },
    [chat],
  );

  const handleResetPress = useCallback(() => {
    triggerSelectionHaptic();
    chat.resetConversation();
    setResetToken((prev) => prev + 1);
  }, [chat, triggerSelectionHaptic]);

  const handleReferencePress = useCallback(
    (reference: TutorReferenceCard) => {
      triggerSelectionHaptic();
      if (reference.href.includes('subtab=RECURSOS') && onOpenResourceTab) {
        const match = reference.href.match(/[?&]resourceId=([^&]+)/);
        const resourceId = match?.[1] ? decodeURIComponent(match[1]) : undefined;
        onOpenResourceTab(resourceId);
        return;
      }
      router.push(reference.href as Href);
    },
    [onOpenResourceTab, triggerSelectionHaptic],
  );

  const handleOpenDictionary = useCallback(() => {
    triggerSelectionHaptic();
    router.push('/(tabs)/dictionary' as Href);
  }, [triggerSelectionHaptic]);

  const handleOpenFaq = useCallback(() => {
    triggerSelectionHaptic();
    if (onOpenFaqTab) {
      onOpenFaqTab();
      return;
    }
    router.push('/(tabs)/community?section=tutor&subtab=PREGUNTAS' as Href);
  }, [onOpenFaqTab, triggerSelectionHaptic]);

  const renderMessage = useCallback(
    ({ item }: ListRenderItemInfo<TutorChatMessage>) => (
      <TutorMessageItem
        message={item}
        onReferencePress={handleReferencePress}
        onRetry={handleRetry}
      />
    ),
    [handleReferencePress, handleRetry],
  );

  const keyExtractor = useCallback((item: TutorChatMessage) => item.id, []);

  const showGuestBanner = !isAuthenticated || chat.requiresAuth;
  const composerDisabled = !isOnline || showGuestBanner;

  const listFooter = (
    <View style={styles.listFooterWrap}>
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
    </View>
  );

  return (
    <KeyboardAvoidingView
      onLayout={onContainerLayout}
      style={[
        styles.container,
        keyboardBottomInset > 0 ? { paddingBottom: keyboardBottomInset } : null,
      ]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? safeTop + 104 : 0}
    >
      {/* Barra superior compacta fija de 1 línea: sin botones flotantes sobre mensajes */}
      <View
        style={[
          styles.statusBarRow,
          {
            backgroundColor: colors.background,
            borderBottomColor: colors.border,
            borderBottomWidth: chat.hasMessages ? borderWidth : 0,
          },
        ]}
      >
        <View style={styles.statusIndicator}>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: isOnline ? colors.success : colors.textSecondary },
            ]}
          />
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={[
              styles.statusText,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            {isOnline
              ? isNarrowStatusRow && chat.hasMessages
                ? 'En línea · Temporal'
                : 'En línea · Conversación temporal'
              : 'Sin conexión'}
          </Text>
        </View>

        {chat.hasMessages ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Iniciar nueva conversación"
            onFocus={() => setFocusedKey('reset')}
            onBlur={() => setFocusedKey(null)}
            onPress={handleResetPress}
            style={({ pressed }) => [
              styles.resetButton,
              windowWidth < 360 ? styles.resetButtonCompact : null,
              {
                backgroundColor: colors.surface,
                borderColor: focusedKey === 'reset' ? colors.primary : colors.border,
                borderWidth: focusedKey === 'reset' ? focusRingWidth : borderWidth,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <ArrowCounterClockwise
              size={16}
              color={colors.textSecondary}
              weight="bold"
            />
            <Text
              numberOfLines={1}
              style={[
                styles.resetButtonText,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {windowWidth < 380 ? 'Nueva' : 'Nueva conversación'}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {chat.hasMessages ? (
        <FlatList
          ref={listRef}
          style={styles.messagesScroll}
          contentContainerStyle={styles.messagesContent}
          data={chat.messages}
          keyExtractor={keyExtractor}
          renderItem={renderMessage}
          ItemSeparatorComponent={MessageSeparator}
          ListFooterComponent={listFooter}
          onContentSizeChange={handleContentSizeChange}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={7}
          removeClippedSubviews={false}
        />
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
            <View style={styles.offlineBlock}>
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
              <View style={styles.offlineQuickRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Ver Preguntas frecuentes sin conexión"
                  onPress={handleOpenFaq}
                  style={({ pressed }) => [
                    styles.quickJumpBtn,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.primary,
                      borderWidth,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.quickJumpText,
                      {
                        color: colors.primary,
                        fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                      },
                    ]}
                  >
                    Ver Preguntas
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Abrir Diccionario visual sin conexión"
                  onPress={handleOpenDictionary}
                  style={({ pressed }) => [
                    styles.quickJumpBtn,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      borderWidth,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.quickJumpText,
                      {
                        color: colors.textPrimary,
                        fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                      },
                    ]}
                  >
                    Abrir Diccionario
                  </Text>
                </Pressable>
              </View>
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
              <View style={styles.offlineQuickRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Ver Preguntas frecuentes"
                  onPress={handleOpenFaq}
                  style={({ pressed }) => [
                    styles.quickJumpBtn,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      borderWidth,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.quickJumpText,
                      {
                        color: colors.textPrimary,
                        fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                      },
                    ]}
                  >
                    Ver Preguntas
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Abrir Diccionario visual"
                  onPress={handleOpenDictionary}
                  style={({ pressed }) => [
                    styles.quickJumpBtn,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      borderWidth,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.quickJumpText,
                      {
                        color: colors.textPrimary,
                        fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                      },
                    ]}
                  >
                    Diccionario
                  </Text>
                </Pressable>
              </View>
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

          {!showGuestBanner ? (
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
          ) : null}
        </ScrollView>
      )}

      <TutorComposer
        disabled={composerDisabled}
        loading={chat.loading}
        hasMessages={chat.hasMessages}
        resetToken={resetToken}
        onSend={handleSendText}
      />
    </KeyboardAvoidingView>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  statusBarRow: {
    minHeight: TOUCH_TARGET.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.xs,
  },
  statusIndicator: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    flexShrink: 0,
  },
  statusText: {
    fontFamily: FONT_FAMILY.medium,
    flexShrink: 1,
  },
  resetButton: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    flexShrink: 0,
  },
  resetButtonCompact: {
    paddingHorizontal: SPACING.sm + 2,
  },
  resetButtonText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  initialScroll: {
    flex: 1,
  },
  initialContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.lg,
    gap: SPACING.sm,
  },
  initialContentCompact: {
    justifyContent: 'flex-start',
    paddingVertical: SPACING.md,
    paddingBottom: SPACING.xl,
    gap: SPACING.xs + 2,
  },
  initialTitle: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.hero,
  },
  supportText: {
    maxWidth: 340,
    textAlign: 'center',
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  offlineBlock: {
    width: '100%',
    maxWidth: 340,
    gap: SPACING.sm,
    alignItems: 'center',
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
  offlineQuickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: SPACING.sm,
    width: '100%',
  },
  quickJumpBtn: {
    flex: 1,
    minWidth: 132,
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickJumpText: {
    fontFamily: FONT_FAMILY.semiBold,
    textAlign: 'center',
  },
  suggestionsList: {
    width: '100%',
    maxWidth: 340,
    marginTop: SPACING.md,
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
    minHeight: TOUCH_TARGET.minSize,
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
  },
  messageSeparator: {
    height: SPACING.md,
  },
  listFooterWrap: {
    marginTop: SPACING.md,
    gap: SPACING.sm,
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
  formattedWrap: {
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xs,
  },
  bulletList: {
    gap: SPACING.xs + 2,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    paddingLeft: SPACING.xs,
  },
  bulletDot: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.relaxed,
  },
  bulletContent: {
    flex: 1,
    minWidth: 0,
  },
  tutorText: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.relaxed,
  },
  boldText: {
    fontFamily: FONT_FAMILY.bold,
  },
  retryButton: {
    alignSelf: 'flex-start',
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  retryButtonText: {
    fontFamily: FONT_FAMILY.semiBold,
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
