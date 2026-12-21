import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'phosphor-react-native';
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

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reducedMotion ? 'fade' : 'slide'}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={[styles.overlay, { backgroundColor: colors.modalBackdrop }]}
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
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth,
              paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.sm,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <View style={styles.header}>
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
              contentContainerStyle={styles.scrollBodyContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
          ) : (
            <View style={styles.body}>{children}</View>
          )}
          {footer ? <View style={styles.footer}>{footer}</View> : null}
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
  handle: {
    width: 40,
    height: 4,
    borderRadius: RADII.pill,
    alignSelf: 'center',
    marginBottom: SPACING.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
    flex: 1,
  },
  body: {
    flexShrink: 1,
    gap: SPACING.md,
  },
  scrollBody: {
    flexShrink: 1,
  },
  scrollBodyContent: {
    gap: SPACING.md,
    paddingBottom: SPACING.xs,
  },
  footer: {
    paddingTop: SPACING.md,
  },
});
