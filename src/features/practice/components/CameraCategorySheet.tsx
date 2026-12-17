import React, { memo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CaretRight } from 'phosphor-react-native';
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
 * Hoja inferior 2.0C — Selector de categorías con `soporta_camara === true`
 * y corpus activo para práctica guiada con cámara (sin Modo Libre).
 */
export const CameraCategorySheet = memo(function CameraCategorySheet({
  visible,
  categories,
  onClose,
  onSelectCategory,
}: CameraCategorySheetProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();
  const [focusedId, setFocusedId] = useState<string | null>(null);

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
        Elige una categoría habilitada para verificar tus señas en vivo con la cámara frontal.
      </Text>

      {categories.length === 0 ? (
        <MultichannelFeedback
          tone="info"
          message="Aún no hay categorías habilitadas para cámara. Puedes practicar con los 6 minijuegos sin cámara."
        />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.list}
        >
          {categories.map(({ category, signCount }) => {
            const tone = category.grupo === 'INTERACCION' ? 'secondary' : 'primary';
            const countText = `${signCount} ${signCount === 1 ? 'seña con cámara' : 'señas con cámara'}`;
            const focused = focusedId === category.id;

            return (
              <Pressable
                key={category.id}
                accessibilityRole="button"
                accessibilityLabel={`${category.nombre}, ${countText}`}
                onFocus={() => setFocusedId(category.id)}
                onBlur={() =>
                  setFocusedId((prev) => (prev === category.id ? null : prev))
                }
                onPress={() => {
                  triggerSelectionHaptic();
                  onSelectCategory(category.id);
                }}
                style={({ pressed }) => [
                  styles.rowCard,
                  {
                    backgroundColor: colors.background,
                    borderColor: focused ? colors.primary : colors.border,
                    borderWidth: focused ? Math.max(borderWidth, 2) : borderWidth,
                    opacity: pressed ? 0.78 : 1,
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
                <CaretRight size={18} color={colors.textSecondary} weight="bold" />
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
});
