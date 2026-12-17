import React, { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  BookOpenText,
  FlagCheckered,
  GraduationCap,
  LockSimple,
} from 'phosphor-react-native';
import { StatusBadge } from '@/ui/components/MetaChip';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  LESSON_ROADMAP_PREVIEW,
  type LessonRoadmapNode,
} from '../constants/practiceModes';

interface LessonPreviewPathProps {
  onGoToActivities: () => void;
}

const NODE_CIRCLE_SIZE = 56;

function getNodeAlignment(index: number): 'flex-start' | 'center' | 'flex-end' {
  switch (index % 4) {
    case 0:
      return 'flex-start';
    case 1:
      return 'center';
    case 2:
      return 'flex-end';
    default:
      return 'center';
  }
}

/**
 * Vista 2.0B — Ruta de Lecciones (Próximamente · Fase 2) con sendero vertical
 * arquitectónico en S sobrio (sin estética arcade ni amarillo decorativo) y Zero Dead Screens.
 */
export const LessonPreviewPath = memo(function LessonPreviewPath({
  onGoToActivities,
}: LessonPreviewPathProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const [selectedNode, setSelectedNode] = useState<LessonRoadmapNode | null>(null);

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.bannerCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.secondaryBorder,
            borderWidth,
          },
        ]}
      >
        <StatusBadge label="Próximamente · Fase 2" tone="secondary" />
        <Text
          accessibilityRole="header"
          style={[
            styles.bannerTitle,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
            },
          ]}
        >
          Ruta de lecciones guiadas
        </Text>
        <Text
          style={[
            styles.bannerBody,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
            },
          ]}
        >
          Anticipo de las unidades estructuradas previstas para la siguiente etapa. Hoy puedes estudiar con los 6 minijuegos y la cámara guiada en Actividades.
        </Text>
      </View>

      {selectedNode ? (
        <MultichannelFeedback
          tone="info"
          message={`«${selectedNode.title}» estará disponible en Fase 2. Pulsa «Practicar hoy en Actividades» para comenzar ahora.`}
        />
      ) : null}

      <View
        style={[
          styles.routeCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth,
          },
        ]}
      >
        <View style={styles.routeHeader}>
          <View style={[styles.routeIcon, { backgroundColor: colors.primarySoft }]}>
            <GraduationCap size={18} color={colors.primary} weight="duotone" />
          </View>
          <View style={styles.routeHeaderText}>
            <Text
              style={[
                styles.routeLabel,
                {
                  color: colors.primary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              Ruta 1
            </Text>
            <Text
              style={[
                styles.routeTitle,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                },
              ]}
            >
              Primeros pasos en LSN
            </Text>
          </View>
        </View>

        <View style={styles.pathColumn}>
          {LESSON_ROADMAP_PREVIEW.map((node, idx) => {
            const alignment = getNodeAlignment(idx);
            const isSelected = selectedNode?.id === node.id;
            const isMilestone = Boolean(node.isMilestone);
            const circleBg = isMilestone
              ? colors.secondarySoft
              : isSelected
                ? colors.primarySoft
                : colors.background;
            const circleBorder = isMilestone
              ? colors.secondary
              : isSelected
                ? colors.primary
                : colors.border;

            return (
              <View key={node.id} style={styles.nodeStepWrap}>
                {idx > 0 ? (
                  <View
                    accessibilityElementsHidden
                    style={[
                      styles.connectorLine,
                      { backgroundColor: colors.border },
                    ]}
                  />
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${node.title}. ${node.subtitle}. Disponible en Fase 2`}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setSelectedNode(node);
                  }}
                  style={({ pressed }) => [
                    styles.nodePressable,
                    { alignSelf: alignment, opacity: pressed ? 0.8 : 1 },
                  ]}
                >
                  <View
                    style={[
                      styles.nodeCircle,
                      {
                        backgroundColor: circleBg,
                        borderColor: circleBorder,
                        borderWidth: borderWidth + 1,
                      },
                    ]}
                  >
                    {isMilestone ? (
                      <FlagCheckered
                        size={24}
                        color={colors.secondary}
                        weight="duotone"
                      />
                    ) : (
                      <Text
                        style={[
                          styles.nodeOrder,
                          {
                            color: isSelected ? colors.primary : colors.textPrimary,
                            fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                          },
                        ]}
                      >
                        {node.order}
                      </Text>
                    )}
                  </View>

                  <View style={styles.nodeMeta}>
                    <Text
                      style={[
                        styles.nodeTitle,
                        {
                          color: colors.textPrimary,
                          fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                        },
                      ]}
                    >
                      {node.title}
                    </Text>
                    <Text
                      style={[
                        styles.nodeSubtitle,
                        {
                          color: colors.textSecondary,
                          fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                        },
                      ]}
                    >
                      {node.subtitle}
                    </Text>
                  </View>
                </Pressable>
              </View>
            );
          })}
        </View>
      </View>

      <View
        style={[
          styles.upcomingRouteCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth,
          },
        ]}
      >
        <View style={[styles.routeIcon, { backgroundColor: colors.chipNeutral }]}>
          <BookOpenText size={18} color={colors.textSecondary} weight="duotone" />
        </View>
        <View style={styles.routeHeaderText}>
          <Text
            style={[
              styles.upcomingTitle,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
              },
            ]}
          >
            Ruta 2 · Aula y clases
          </Text>
          <Text
            style={[
              styles.upcomingSubtitle,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            Anticipo curricular para etapa posterior
          </Text>
        </View>
        <LockSimple size={18} color={colors.textSecondary} weight="regular" />
      </View>

      <PrimaryButton
        label="Practicar hoy en Actividades"
        onPress={onGoToActivities}
        style={styles.ctaButton}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: SPACING.lg,
  },
  bannerCard: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  bannerTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  bannerBody: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  routeCard: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  routeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  routeIcon: {
    width: 36,
    height: 36,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeHeaderText: {
    flex: 1,
    gap: 2,
  },
  routeLabel: {
    fontFamily: FONT_FAMILY.bold,
  },
  routeTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  pathColumn: {
    paddingTop: SPACING.xs,
    gap: SPACING.xs,
  },
  nodeStepWrap: {
    gap: SPACING.xs,
  },
  connectorLine: {
    width: 2,
    height: 18,
    alignSelf: 'center',
  },
  nodePressable: {
    maxWidth: '88%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  nodeCircle: {
    width: NODE_CIRCLE_SIZE,
    height: NODE_CIRCLE_SIZE,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeOrder: {
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
  },
  nodeMeta: {
    flexShrink: 1,
    gap: 2,
  },
  nodeTitle: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  nodeSubtitle: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.tight,
  },
  upcomingRouteCard: {
    borderRadius: RADII.card,
    padding: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    opacity: 0.72,
  },
  upcomingTitle: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  upcomingSubtitle: {
    fontFamily: FONT_FAMILY.regular,
  },
  ctaButton: {
    minHeight: 50,
  },
});
