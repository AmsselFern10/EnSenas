import React, { memo } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'phosphor-react-native';
import type { Sena } from '@/data/supabase/types';
import { IconButton } from '@/ui/components/IconButton';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { SignMediaPresenter } from './SignMediaPresenter';

export interface SignQuickPreviewModalProps {
  visible: boolean;
  sena: Sena | null;
  title?: string;
  hideTextLabels?: boolean;
  onClose: () => void;
}

/**
 * Vista ampliada accesible para inspeccionar una seña desde minijuegos
 * (Encuentra el par, Encuentra el diferente y Asociación inversa) sin
 * seleccionarla ni revelar spoilers antes de responder.
 */
export const SignQuickPreviewModal = memo(function SignQuickPreviewModal({
  visible,
  sena,
  title = 'Vista ampliada',
  hideTextLabels = true,
  onClose,
}: SignQuickPreviewModalProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  if (!visible || !sena) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.backdrop,
          {
            backgroundColor: colors.modalBackdrop,
            paddingTop: Math.max(insets.top, SPACING.lg),
            paddingBottom: Math.max(insets.bottom, SPACING.lg),
          },
        ]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel="Cerrar vista ampliada"
          onPress={onClose}
        />

        <View
          accessibilityViewIsModal
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth,
              maxHeight: Math.max(360, windowHeight * 0.84),
            },
          ]}
        >
          <View style={styles.header}>
            <Text
              maxFontSizeMultiplier={1.35}
              numberOfLines={1}
              style={[
                styles.title,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.rowTitle + 1, 'rowTitle'),
                },
              ]}
            >
              {title}
            </Text>
            <IconButton
              accessibilityLabel="Cerrar vista ampliada"
              onPress={onClose}
            >
              <X size={20} color={colors.textPrimary} weight="bold" />
            </IconButton>
          </View>

          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            <SignMediaPresenter
              sena={sena}
              mediaMode="auto"
              hideTextLabels={hideTextLabels}
              showTypeHint={!hideTextLabels}
              showSpeedToggle
              showReplayButton
            />

            {!hideTextLabels ? (
              <View style={styles.detailsBlock}>
                <Text
                  maxFontSizeMultiplier={1.35}
                  style={[
                    styles.signTitle,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.glosa, 'topbar'),
                    },
                  ]}
                >
                  {sena.nombre_comun}
                </Text>
                <Text
                  maxFontSizeMultiplier={1.35}
                  style={[
                    styles.glosaText,
                    {
                      color: colors.secondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  {sena.glosa}
                </Text>
                {sena.definicion ? (
                  <Text
                    maxFontSizeMultiplier={1.35}
                    style={[
                      styles.bodyText,
                      {
                        color: colors.textSecondary,
                        fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                        lineHeight: LINE_HEIGHTS.body,
                      },
                    ]}
                  >
                    {sena.definicion}
                  </Text>
                ) : null}
              </View>
            ) : (
              <Text
                maxFontSizeMultiplier={1.35}
                style={[
                  styles.helperText,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    lineHeight: LINE_HEIGHTS.compact,
                  },
                ]}
              >
                Observa la forma, orientación y movimiento de la mano antes de elegir tu respuesta.
              </Text>
            )}
          </ScrollView>

          <PrimaryButton
            label="Cerrar"
            onPress={onClose}
            accessibilityLabel="Cerrar vista ampliada"
          />
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    borderRadius: RADII.cardLarge,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  title: {
    flex: 1,
    fontFamily: FONT_FAMILY.bold,
  },
  scrollBody: {
    gap: SPACING.md,
  },
  detailsBlock: {
    gap: SPACING.xs,
  },
  signTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  glosaText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  bodyText: {
    fontFamily: FONT_FAMILY.regular,
  },
  helperText: {
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'center',
  },
});
