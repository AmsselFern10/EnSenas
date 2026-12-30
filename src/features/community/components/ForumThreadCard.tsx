import React, { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChatCircle, DotsThree, EyeSlash } from 'phosphor-react-native';
import type { ForumThreadView } from '@/data/repositories/communityRepository';
import type { TipoVoto } from '@/data/supabase/types';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  FORUM_DEFAULT_AUTHOR_ALIAS,
  formatForumRelativeTime,
  getForumTagLabel,
  wasForumContentEdited,
} from '../utils/forumRules';
import { ForumVotePill } from './ForumVotePill';

interface ForumThreadCardProps {
  thread: ForumThreadView;
  activeVote: TipoVoto | null;
  alreadyReported: boolean;
  onOpenThread: (threadId: string) => void;
  onVote: (threadId: string, tipoVoto: TipoVoto) => void;
  onOpenMenu: (thread: ForumThreadView) => void;
}

/**
 * Tarjeta limpia y escaneable del listado del Foro (antimaximalismo):
 * - Fila 1: insignia discreta del tema (izq.) + menú `•••` (der., 48×48 dp).
 * - Fila 2: siempre dedicada a `Autor · tiempo [· editado]`.
 * - Cuerpo: título (máx. 3 líneas) y extracto (máx. 3 líneas).
 * - Pie minimalista: control de votos plano + contador ligero de comentarios.
 */
export const ForumThreadCard = memo(function ForumThreadCard({
  thread,
  activeVote,
  alreadyReported,
  onOpenThread,
  onVote,
  onOpenMenu,
}: ForumThreadCardProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [focused, setFocused] = useState(false);

  const isHiddenPreventive = thread.estado === 'OCULTO_PREVENTIVO';
  const isEdited = wasForumContentEdited(thread.created_at, thread.updated_at);
  const relativeTime = formatForumRelativeTime(thread.created_at);
  const tagLabel = getForumTagLabel(thread.etiqueta);
  const previewBody =
    typeof thread.extracto === 'string' && thread.extracto.trim().length > 0
      ? thread.extracto
      : thread.cuerpo;
  const statusAnnouncement = isHiddenPreventive ? ' En revisión.' : '';
  const reportedAnnouncement = alreadyReported ? ' Reportada.' : '';

  return (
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
      {/* Fila 1: insignia de tema + menú contextual */}
      <View style={styles.topRow}>
        <View style={styles.badgesGroup}>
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
              numberOfLines={1}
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
                numberOfLines={1}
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
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Más opciones para ${thread.titulo}`}
          onPress={() => {
            triggerSelectionHaptic();
            onOpenMenu(thread);
          }}
          style={({ pressed }) => [
            styles.menuBtn,
            { opacity: pressed ? 0.65 : 1 },
          ]}
        >
          <DotsThree size={24} color={colors.textSecondary} weight="bold" />
        </Pressable>
      </View>

      {/* Fila 2 + Cuerpo clicables */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${tagLabel}.${statusAnnouncement}${reportedAnnouncement} ${thread.titulo}. Por ${thread.autor_alias ?? FORUM_DEFAULT_AUTHOR_ALIAS}, ${relativeTime}. ${thread.votos_count} votos. ${thread.respuestas_count} comentarios.`}
        accessibilityHint="Abre el detalle de la conversación"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPress={() => {
          triggerSelectionHaptic();
          onOpenThread(thread.id);
        }}
        style={({ pressed }) => [
          styles.bodyPressArea,
          { opacity: pressed ? 0.84 : 1 },
        ]}
      >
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
          {`${thread.autor_alias ?? FORUM_DEFAULT_AUTHOR_ALIAS} · ${relativeTime}${isEdited ? ' · editado' : ''}`}
        </Text>

        <Text
          numberOfLines={3}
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

      {/* Pie minimalista: voto plano + contador ligero sin borde */}
      <View style={styles.footerRow}>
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
            styles.commentsCounter,
            { opacity: pressed ? 0.72 : 1 },
          ]}
        >
          <ChatCircle size={19} color={colors.textSecondary} weight="regular" />
          <Text
            style={[
              styles.commentsCounterText,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              },
            ]}
          >
            {`${thread.respuestas_count}`}
          </Text>
        </Pressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.cardLarge,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.sm,
    gap: SPACING.xs,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  badgesGroup: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.xs,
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
  menuBtn: {
    width: TOUCH_TARGET.minSize,
    height: TOUCH_TARGET.minSize,
    marginRight: -SPACING.xs,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  bodyPressArea: {
    gap: SPACING.xs + 1,
    paddingBottom: SPACING.xs,
  },
  authorTime: {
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
  footerRow: {
    paddingTop: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  commentsCounter: {
    minHeight: TOUCH_TARGET.minSize,
    minWidth: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs + 2,
  },
  commentsCounterText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontVariant: ['tabular-nums'],
  },
});
