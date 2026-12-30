import React, { memo, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CaretRight } from 'phosphor-react-native';
import { isActiveCameraModelCategoryName } from '@/ai/contract';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { CategoryIcon } from '@/ui/components/CategoryIcon';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import type { CameraCategoryEntry } from '../utils/preGameConfig';

interface CameraCategorySheetProps {
  visible: boolean;
  categories: readonly CameraCategoryEntry[];
  onClose: () => void;
  onSelectCategory: (categoryId: string) => void;
}

/**
 * Hoja inferior 2.0C — Selector de categorías para práctica guiada con cámara.
 * Muestra primero las categorías con modelo IA desplegado y marca las restantes
 * como «Próximamente» para evitar abrir sesiones sin soporte de reconocimiento.
 */
export const CameraCategorySheet = memo(function CameraCategorySheet({
  visible,
  categories,
  onClose,
  onSelectCategory,
}: CameraCategorySheetProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const [focusedId, setFocusedId] = useState<string | null>(null);

  const orderedCategories = useMemo(() => {
    const active: CameraCategoryEntry[] = [];
    const upcoming: CameraCategoryEntry[] = [];
    for (const entry of categories) {
      if (isActiveCameraModelCategoryName(entry.category.nombre)) {
        active.push(entry);
      } else {
        upcoming.push(entry);
      }
    }
    return [...active, ...upcoming];
  }, [categories]);

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title="Práctica por categoría"
    >
      <Text
        style={[
          styles.lead,
          {
            color: colors.textSecondary,
            fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
          },
        ]}
      >
        Elige una categoría con modelo activo para verificar tus señas en vivo con la cámara frontal.
      </Text>

      {orderedCategories.length === 0 ? (
        <MultichannelFeedback
          tone="info"
          message="Aún no hay categorías habilitadas para cámara. Puedes practicar con los 6 minijuegos sin cámara."
        />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.list}
        >
          {orderedCategories.map(({ category, signCount }) => {
            const hasModel = isActiveCameraModelCategoryName(category.nombre);
            const tone = category.grupo === 'INTERACCION' ? 'secondary' : 'primary';
            const countText = hasModel
              ? `${signCount} ${signCount === 1 ? 'seña con cámara' : 'señas con cámara'}`
              : 'Próximamente · modelo en preparación';
            const focused = focusedId === category.id;

            return (
              <Pressable
                key={category.id}
                disabled={!hasModel}
                accessibilityRole="button"
                accessibilityState={{ disabled: !hasModel }}
                accessibilityLabel={
                  hasModel
                    ? `${category.nombre}, ${countText}`
                    : `${category.nombre}, próximamente, modelo en preparación`
                }
                onFocus={() => setFocusedId(category.id)}
                onBlur={() =>
                  setFocusedId((prev) => (prev === category.id ? null : prev))
                }
                onPress={() => {
                  if (!hasModel) return;
                  triggerSelectionHaptic();
                  onSelectCategory(category.id);
                }}
                style={({ pressed }) => [
                  styles.rowCard,
                  {
                    backgroundColor: colors.background,
                    borderColor:
                      focused && hasModel ? colors.primary : colors.border,
                    borderWidth:
                      focused && hasModel ? Math.max(borderWidth, 2) : borderWidth,
                    opacity: !hasModel ? 0.68 : pressed ? 0.78 : 1,
                  },
                ]}
              >
                <CategoryIcon iconName={category.icono} tone={tone} size={40} />
                <View style={styles.rowText}>
                  <Text
                    style={[
                      styles.rowTitle,
                      {
                        color: colors.textPrimary,
                        fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                      },
                    ]}
                  >
                    {category.nombre}
                  </Text>
                  <Text
                    style={[
                      styles.rowCount,
                      {
                        color: colors.textSecondary,
                        fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                      },
                    ]}
                  >
                    {countText}
                  </Text>
                </View>
                {hasModel ? (
                  <CaretRight size={18} color={colors.textSecondary} weight="bold" />
                ) : (
                  <View
                    style={[
                      styles.soonBadge,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        borderWidth,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.soonText,
                        {
                          color: colors.textSecondary,
                          fontSize: scaleFont(BASE_FONT_SIZES.label - 1, 'label'),
                        },
                      ]}
                    >
                      Próximamente
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </BottomSheetModal>
  );
});

const styles = StyleSheet.create({
  lead: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  list: {
    gap: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  rowCard: {
    minHeight: TOUCH_TARGET.minSize + SPACING.sm,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  rowCount: {
    fontFamily: FONT_FAMILY.medium,
    fontVariant: ['tabular-nums'],
  },
  soonBadge: {
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
  },
  soonText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
});
