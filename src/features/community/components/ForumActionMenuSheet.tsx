import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Clock,
  Flag,
  PencilSimple,
  Trash,
} from 'phosphor-react-native';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { canEditForumContent } from '../utils/forumRules';

export interface ForumActionMenuTarget {
  kind: 'thread' | 'comment' | 'reply';
  id: string;
  usuario_id: string;
  estado: string;
  created_at: string;
  alreadyReported: boolean;
}

export interface ForumActionMenuSheetProps {
  target: ForumActionMenuTarget | null;
  currentUserId: string | null;
  isAuthenticated: boolean;
  onClose: () => void;
  onEdit: (target: ForumActionMenuTarget) => void;
  onDelete: (target: ForumActionMenuTarget) => void;
  onReport: (target: ForumActionMenuTarget) => void;
}

/**
 * Menú contextual unificado (`•••`) para tarjetas del listado, publicación
 * principal y comentarios. Muestra únicamente las acciones válidas según
 * autoría, sesión, estado y la ventana estricta de 15 minutos.
 */
export const ForumActionMenuSheet = memo(function ForumActionMenuSheet({
  target,
  currentUserId,
  isAuthenticated,
  onClose,
  onEdit,
  onDelete,
  onReport,
}: ForumActionMenuSheetProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();

  if (!target) {
    return null;
  }

  const isAuthor = Boolean(currentUserId && target.usuario_id === currentUserId);
  const isHidden = target.estado === 'OCULTO_PREVENTIVO';
  const noun =
    target.kind === 'thread'
      ? 'publicación'
      : target.kind === 'reply'
        ? 'respuesta'
        : 'comentario';

  const editCheck = canEditForumContent({
    authorId: target.usuario_id,
    currentUserId,
    isAuthenticated,
    estado: target.estado,
    createdAt: target.created_at,
  });

  const handleAction = (fn: (t: ForumActionMenuTarget) => void) => {
    triggerSelectionHaptic();
    const captured = target;
    onClose();
    fn(captured);
  };

  return (
    <BottomSheetModal
      visible={Boolean(target)}
      onClose={onClose}
      title={`Opciones de ${noun}`}
      scrollable={false}
    >
      <View style={styles.list}>
        {isAuthor ? (
          <>
            {editCheck.allowed ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Editar ${noun}`}
                onPress={() => handleAction(onEdit)}
                style={({ pressed }) => [
                  styles.item,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    borderWidth,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <PencilSimple size={20} color={colors.primary} weight="bold" />
                <View style={styles.itemTextCol}>
                  <Text
                    style={[
                      styles.itemTitle,
                      {
                        color: colors.textPrimary,
                        fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                      },
                    ]}
                  >
                    {`Editar ${noun}`}
                  </Text>
                  <Text
                    style={[
                      styles.itemHelper,
                      {
                        color: colors.textSecondary,
                        fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                      },
                    ]}
                  >
                    {`Te quedan ${editCheck.remainingMinutes} min de edición`}
                  </Text>
                </View>
              </Pressable>
            ) : editCheck.reason === 'WINDOW_EXPIRED' ? (
              <View
                style={[
                  styles.infoNote,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    borderWidth,
                  },
                ]}
              >
                <Clock size={18} color={colors.textSecondary} weight="regular" />
                <Text
                  style={[
                    styles.itemHelper,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                    },
                  ]}
                >
                  La ventana de 15 min para editar esta publicación ya cerró.
                </Text>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Eliminar ${noun}`}
              onPress={() => handleAction(onDelete)}
              style={({ pressed }) => [
                styles.item,
                {
                  backgroundColor: colors.errorSoft,
                  borderColor: colors.error,
                  borderWidth,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Trash size={20} color={colors.error} weight="bold" />
              <View style={styles.itemTextCol}>
                <Text
                  style={[
                    styles.itemTitle,
                    {
                      color: colors.error,
                      fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                    },
                  ]}
                >
                  {`Eliminar ${noun}`}
                </Text>
                <Text
                  style={[
                    styles.itemHelper,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  Esta acción es permanente y requiere confirmación.
                </Text>
              </View>
            </Pressable>
          </>
        ) : !isHidden ? (
          target.alreadyReported ? (
            <View
              style={[
                styles.infoNote,
                {
                  backgroundColor: colors.warningSoft,
                  borderColor: colors.warning,
                  borderWidth,
                },
              ]}
            >
              <Flag size={18} color={colors.warningText} weight="fill" />
              <Text
                style={[
                  styles.itemHelper,
                  {
                    color: colors.warningText,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                Ya reportaste este contenido. Gracias por ayudar a cuidar el espacio.
              </Text>
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Reportar ${noun}`}
              onPress={() => handleAction(onReport)}
              style={({ pressed }) => [
                styles.item,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  borderWidth,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Flag size={20} color={colors.warningText} weight="bold" />
              <View style={styles.itemTextCol}>
                <Text
                  style={[
                    styles.itemTitle,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                    },
                  ]}
                >
                  {`Reportar ${noun}`}
                </Text>
                <Text
                  style={[
                    styles.itemHelper,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  Ayuda a mantener el respeto y rigor en el foro.
                </Text>
              </View>
            </Pressable>
          )
        ) : (
          <View
            style={[
              styles.infoNote,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
                borderWidth,
              },
            ]}
          >
            <Text
              style={[
                styles.itemHelper,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              Este contenido está en revisión preventiva.
            </Text>
          </View>
        )}
      </View>
    </BottomSheetModal>
  );
});

const styles = StyleSheet.create({
  list: {
    gap: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  item: {
    minHeight: TOUCH_TARGET.minSize + 8,
    borderRadius: RADII.button,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  itemTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  itemTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    lineHeight: LINE_HEIGHTS.body,
  },
  itemHelper: {
    flexShrink: 1,
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.compact,
  },
  infoNote: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
});
