import React, { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import {
  ChatCircle,
  EyeSlash,
  Flag,
  PencilSimple,
  Trash,
} from 'phosphor-react-native';
import type { ForumThreadView } from '@/data/repositories/communityRepository';
import type { TipoVoto } from '@/data/supabase/types';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { MOTION_DURATION, MOTION_EASING, MOTION_SCALE } from '@/ui/tokens/motion';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  canEditForumContent,
  formatForumRelativeTime,
  getForumTagLabel,
  wasForumContentEdited,
} from '../utils/forumRules';
import { ForumVotePill } from './ForumVotePill';

interface ForumThreadCardProps {
  thread: ForumThreadView;
  index: number;
  currentUserId: string | null;
  isAuthenticated: boolean;
  activeVote: TipoVoto | null;
  alreadyReported: boolean;
  onOpenThread: (threadId: string) => void;
  onVote: (threadId: string, tipoVoto: TipoVoto) => void;
  onRequestEdit: (thread: ForumThreadView) => void;
  onRequestDelete: (thread: ForumThreadView) => void;
  onRequestReport: (thread: ForumThreadView) => void;
}

export const ForumThreadCard = memo(function ForumThreadCard({
  thread,
  index,
  currentUserId,
  isAuthenticated,
  activeVote,
  alreadyReported,
  onOpenThread,
  onVote,
  onRequestEdit,
  onRequestDelete,
  onRequestReport,
}: ForumThreadCardProps) {
  const { colors, borderWidth, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [focused, setFocused] = useState(false);

  const enterOpacity = useSharedValue<number>(0);
  const enterScale = useSharedValue<number>(MOTION_SCALE.enterStart);

  useEffect(() => {
    if (reducedMotion) {
      enterScale.value = 1;
      enterOpacity.value = 0;
      enterOpacity.value = withTiming(1, {
        duration: Math.min(MOTION_DURATION.reducedFade, 180),
        easing: MOTION_EASING.easeOut,
      });
      return;
    }
    const delay = Math.min(index, 6) * MOTION_DURATION.staggerStep;
    enterOpacity.value = 0;
    enterScale.value = MOTION_SCALE.enterStart;
    enterOpacity.value = withDelay(
      delay,
      withTiming(1, {
        duration: MOTION_DURATION.cardEnter,
        easing: MOTION_EASING.easeOut,
      }),
    );
    enterScale.value = withDelay(
      delay,
      withTiming(1, {
        duration: MOTION_DURATION.cardEnter,
        easing: MOTION_EASING.easeOut,
      }),
    );
  }, [enterOpacity, enterScale, index, reducedMotion]);

  const enterStyle = useAnimatedStyle(() => ({
    opacity: enterOpacity.value,
    transform: [{ scale: enterScale.value }],
  }));

  const isAuthor = Boolean(currentUserId && thread.usuario_id === currentUserId);
  const isHiddenPreventive = thread.estado === 'OCULTO_PREVENTIVO';
  const editCheck = canEditForumContent({
    authorId: thread.usuario_id,
    currentUserId,
    isAuthenticated,
    estado: thread.estado,
    createdAt: thread.created_at,
  });
  const isEdited = wasForumContentEdited(thread.created_at, thread.updated_at);
  const relativeTime = formatForumRelativeTime(thread.created_at);
  const tagLabel = getForumTagLabel(thread.etiqueta);
  const previewBody = thread.extracto ?? thread.cuerpo;
  const statusAnnouncement = isHiddenPreventive ? ' En revisión.' : '';

  return (
    <Animated.View style={enterStyle}>
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: focused ? colors.primary : colors.border,
            borderWidth: focused ? Math.max(borderWidth, 2) : borderWidth,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${tagLabel}.${statusAnnouncement} ${thread.titulo}. Por ${thread.autor_alias ?? 'Aprendiz EnSeñas'}, ${relativeTime}. ${thread.votos_count} Me gusta. ${thread.respuestas_count} respuestas.`}
          accessibilityHint="Abre el detalle del hilo y los comentarios"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onPress={() => {
            triggerSelectionHaptic();
            onOpenThread(thread.id);
          }}
          style={({ pressed }) => [
            styles.cardPressArea,
            { opacity: pressed ? 0.84 : 1 },
          ]}
        >
          <View style={styles.metaRow}>
            <View
              style={[
                styles.tagPill,
                {
                  backgroundColor: colors.secondarySoft,
                  borderColor: colors.secondaryBorder,
                  borderWidth,
                },
              ]}
            >
              <Text
                style={[
                  styles.tagText,
                  {
                    color: colors.secondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                  },
                ]}
              >
                {tagLabel}
              </Text>
            </View>

            {isHiddenPreventive ? (
              <View
                style={[
                  styles.hiddenPill,
                  {
                    backgroundColor: colors.warningSoft,
                    borderColor: colors.warning,
                    borderWidth,
                  },
                ]}
              >
                <EyeSlash size={13} color={colors.warningText} weight="bold" />
                <Text
                  style={[
                    styles.hiddenText,
                    {
                      color: colors.warningText,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  En revisión
                </Text>
              </View>
            ) : null}

            <Text
              numberOfLines={1}
              style={[
                styles.authorTime,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {`${thread.autor_alias ?? 'Aprendiz EnSeñas'} · ${relativeTime}${isEdited ? ' · editado' : ''}`}
            </Text>
          </View>

          <Text
            style={[
              styles.title,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.rowTitle + 1, 'rowTitle'),
              },
            ]}
          >
            {thread.titulo}
          </Text>

          <Text
            numberOfLines={3}
            style={[
              styles.bodyPreview,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
              },
            ]}
          >
            {previewBody}
          </Text>
        </Pressable>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <View style={styles.footerRow}>
          <View style={styles.leftActions}>
            <ForumVotePill
              count={thread.votos_count}
              activeVote={activeVote}
              disabled={isHiddenPreventive}
              onVote={(tipo) => onVote(thread.id, tipo)}
            />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Ver ${thread.respuestas_count} comentarios`}
              onPress={() => {
                triggerSelectionHaptic();
                onOpenThread(thread.id);
              }}
              style={({ pressed }) => [
                styles.actionChip,
                {
                  backgroundColor: colors.chipNeutral,
                  borderColor: colors.border,
                  borderWidth,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <ChatCircle size={17} color={colors.textSecondary} weight="regular" />
              <Text
                style={[
                  styles.actionChipText,
                  {
                    color: colors.textPrimary,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {`${thread.respuestas_count}`}
              </Text>
            </Pressable>
          </View>

          <View style={styles.rightActions}>
            {isAuthor ? (
              <>
                {editCheck.allowed ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Editar publicación"
                    onPress={() => {
                      triggerSelectionHaptic();
                      onRequestEdit(thread);
                    }}
                    style={({ pressed }) => [
                      styles.iconActionBtn,
                      {
                        backgroundColor: colors.primarySoft,
                        borderColor: colors.primary,
                        borderWidth,
                        opacity: pressed ? 0.78 : 1,
                      },
                    ]}
                  >
                    <PencilSimple size={17} color={colors.primary} weight="bold" />
                  </Pressable>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Eliminar publicación"
                  onPress={() => {
                    triggerSelectionHaptic();
                    onRequestDelete(thread);
                  }}
                  style={({ pressed }) => [
                    styles.iconActionBtn,
                    {
                      backgroundColor: colors.errorSoft,
                      borderColor: colors.error,
                      borderWidth,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}
                >
                  <Trash size={17} color={colors.error} weight="bold" />
                </Pressable>
              </>
            ) : !isHiddenPreventive ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  alreadyReported ? 'Publicación reportada' : 'Reportar publicación'
                }
                onPress={() => {
                  triggerSelectionHaptic();
                  onRequestReport(thread);
                }}
                style={({ pressed }) => [
                  styles.iconActionBtn,
                  {
                    backgroundColor: alreadyReported
                      ? colors.warningSoft
                      : colors.chipNeutral,
                    borderColor: alreadyReported ? colors.warning : colors.border,
                    borderWidth,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <Flag
                  size={17}
                  color={alreadyReported ? colors.warningText : colors.textSecondary}
                  weight={alreadyReported ? 'fill' : 'regular'}
                />
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.cardLarge,
    overflow: 'hidden',
  },
  cardPressArea: {
    padding: SPACING.md,
    gap: SPACING.xs + 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.xs + 2,
  },
  tagPill: {
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 3,
  },
  tagText: {
    fontFamily: FONT_FAMILY.bold,
  },
  hiddenPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
  },
  hiddenText: {
    fontFamily: FONT_FAMILY.bold,
  },
  authorTime: {
    flexShrink: 1,
    fontFamily: FONT_FAMILY.medium,
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.body,
  },
  bodyPreview: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  divider: {
    height: 1,
  },
  footerRow: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  leftActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
  },
  actionChip: {
    minHeight: TOUCH_TARGET.minSize,
    minWidth: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  actionChipText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontVariant: ['tabular-nums'],
  },
  iconActionBtn: {
    minWidth: TOUCH_TARGET.minSize,
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
