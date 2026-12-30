import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'phosphor-react-native';
import { useAndroidKeyboardInset } from '@/ui/hooks/useAndroidKeyboardInset';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import { IconButton } from './IconButton';

interface BottomSheetModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  scrollable?: boolean;
}

export function BottomSheetModal({
  visible,
  onClose,
  title,
  children,
  footer,
  scrollable = true,
}: BottomSheetModalProps) {
  const { colors, borderWidth, reducedMotion, scaleFont } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const isCompactHeight = windowHeight < 680;
  const { keyboardBottomInset, keyboardVisible } = useAndroidKeyboardInset({
    enabled: visible,
    isModal: true,
  });
  // En modales translúcidos de Android con barra de 3 botones, `endCoordinates.height`
  // puede omitir el alto de `insets.bottom` o la franja de sugerencias del teclado.
  const effectiveKeyboardPadding =
    Platform.OS === 'android' && keyboardVisible
      ? keyboardBottomInset + Math.max(insets.bottom, 0)
      : keyboardBottomInset;
  const sheetMaxHeight =
    Platform.OS === 'android' && keyboardVisible
      ? Math.max(240, windowHeight - effectiveKeyboardPadding - Math.max(insets.top, 24))
      : undefined;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reducedMotion ? 'fade' : 'slide'}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={[
          styles.overlay,
          { backgroundColor: colors.modalBackdrop },
          effectiveKeyboardPadding > 0 ? { paddingBottom: effectiveKeyboardPadding } : null,
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          accessibilityLabel="Cerrar panel"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            isCompactHeight ? styles.sheetCompact : null,
            sheetMaxHeight !== undefined ? { maxHeight: sheetMaxHeight } : null,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth,
              paddingBottom:
                Platform.OS === 'android' && keyboardVisible
                  ? SPACING.sm
                  : Math.max(insets.bottom, isCompactHeight ? SPACING.sm : SPACING.lg) +
                    (isCompactHeight ? 2 : SPACING.sm),
            },
          ]}
        >
          <View
            style={[
              styles.handle,
              isCompactHeight ? styles.handleCompact : null,
              { backgroundColor: colors.border },
            ]}
          />
          <View
            style={[
              styles.header,
              isCompactHeight ? styles.headerCompact : null,
            ]}
          >
            <Text
              maxFontSizeMultiplier={1.35}
              style={[
                styles.title,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                },
              ]}
            >
              {title}
            </Text>
            <IconButton accessibilityLabel="Cerrar" onPress={onClose}>
              <X size={20} color={colors.textSecondary} weight="bold" />
            </IconButton>
          </View>
          {scrollable ? (
            <ScrollView
              style={styles.scrollBody}
              contentContainerStyle={[
                styles.scrollBodyContent,
                isCompactHeight ? styles.scrollBodyContentCompact : null,
              ]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
          ) : (
            <View style={[styles.body, isCompactHeight ? styles.bodyCompact : null]}>
              {children}
            </View>
          )}
          {footer ? (
            <View
              style={[
                styles.footer,
                isCompactHeight ? styles.footerCompact : null,
              ]}
            >
              {footer}
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    maxHeight: '85%',
  },
  sheetCompact: {
    maxHeight: '92%',
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.xs + 2,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: RADII.pill,
    alignSelf: 'center',
    marginBottom: SPACING.sm,
  },
  handleCompact: {
    marginBottom: SPACING.xs,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  headerCompact: {
    marginBottom: SPACING.xs,
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
    flex: 1,
  },
  body: {
    flexShrink: 1,
    gap: SPACING.md,
  },
  bodyCompact: {
    gap: SPACING.sm,
  },
  scrollBody: {
    flexShrink: 1,
  },
  scrollBodyContent: {
    gap: SPACING.md,
    paddingBottom: SPACING.xs,
  },
  scrollBodyContentCompact: {
    gap: SPACING.sm,
    paddingBottom: 2,
  },
  footer: {
    paddingTop: SPACING.md,
  },
  footerCompact: {
    paddingTop: SPACING.sm,
  },
});
