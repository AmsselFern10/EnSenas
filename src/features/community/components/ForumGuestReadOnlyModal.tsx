import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LockOpen, UserCircle } from 'phosphor-react-native';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';

interface ForumGuestReadOnlyModalProps {
  visible: boolean;
  actionLabel?: string;
  onClose: () => void;
  onGoToAccess: () => void;
}

/**
 * Aviso amable no punitivo (Diseño §8.5) cuando un invitado intenta interactuar
 * en el Foro comunitario (solo lectura sin cuenta).
 */
export const ForumGuestReadOnlyModal = memo(function ForumGuestReadOnlyModal({
  visible,
  actionLabel,
  onClose,
  onGoToAccess,
}: ForumGuestReadOnlyModalProps) {
  const { colors, scaleFont } = useAppTheme();

  const detailText = actionLabel
    ? `Estás explorando el foro en modo de solo lectura. Para ${actionLabel}, inicia sesión o crea una cuenta gratuita en segundos.`
    : 'Estás explorando el foro en modo de solo lectura. Para publicar, responder, votar o reportar necesitas iniciar sesión con una cuenta gratuita.';

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title="Participa con tu cuenta"
      footer={
        <View style={styles.footerActions}>
          <PrimaryButton
            label="Crear cuenta o entrar"
            onPress={onGoToAccess}
            icon={<UserCircle size={20} color={colors.onPrimary} weight="bold" />}
          />
          <SecondaryButton label="Seguir leyendo" onPress={onClose} />
        </View>
      }
    >
      <View style={styles.content}>
        <View style={[styles.iconCircle, { backgroundColor: colors.primarySoft }]}>
          <LockOpen size={26} color={colors.primary} weight="duotone" />
        </View>
        <Text
          style={[
            styles.message,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
            },
          ]}
        >
          {detailText}
        </Text>
        <Text
          style={[
            styles.subNote,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
            },
          ]}
        >
          Tu avance local como invitado se conserva automáticamente al crear tu cuenta.
        </Text>
      </View>
    </BottomSheetModal>
  );
});

const styles = StyleSheet.create({
  content: {
    gap: SPACING.sm,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  subNote: {
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.body,
  },
  footerActions: {
    gap: SPACING.sm,
  },
});
