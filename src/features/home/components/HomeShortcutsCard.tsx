import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  BookOpenText,
  Camera,
  CaretRight,
  ChatCircleDots,
  GearSix,
  MapPin,
  PuzzlePiece,
} from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import type { HomeShortcutIconName, HomeShortcutItem } from '../shortcuts';

interface HomeShortcutsCardProps {
  shortcuts: readonly HomeShortcutItem[];
  onSelectShortcut: (item: HomeShortcutItem) => void;
}

function ShortcutIcon({
  iconName,
  color,
}: {
  iconName: HomeShortcutIconName;
  color: string;
}) {
  switch (iconName) {
    case 'Camera':
      return <Camera size={20} color={color} weight="duotone" />;
    case 'PuzzlePiece':
      return <PuzzlePiece size={20} color={color} weight="duotone" />;
    case 'ChatCircleDots':
      return <ChatCircleDots size={20} color={color} weight="duotone" />;
    case 'GearSix':
      return <GearSix size={20} color={color} weight="duotone" />;
    case 'BookOpenText':
      return <BookOpenText size={20} color={color} weight="duotone" />;
    case 'MapPin':
      return <MapPin size={20} color={color} weight="duotone" />;
  }
}

/**
 * Zona 3 de Inicio Contextual: lista única agrupada de los 6 accesos rápidos
 * oficiales (Cámara IA, Minijuegos, Historia del LSN, Mapa de escuelas LSN, Asistente LSN y Ajustes).
 */
export const HomeShortcutsCard = memo(function HomeShortcutsCard({
  shortcuts,
  onSelectShortcut,
}: HomeShortcutsCardProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth,
        },
      ]}
    >
      {shortcuts.map((item, index) => {
        const isPrimary = item.tone === 'primary';
        const iconBg = isPrimary ? colors.primarySoft : colors.secondarySoft;
        const iconColor = isPrimary ? colors.primary : colors.secondary;
        const showDivider = index < shortcuts.length - 1;

        return (
          <View key={item.id}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.title}. ${item.subtitle}`}
              onPress={() => {
                triggerSelectionHaptic();
                onSelectShortcut(item);
              }}
              style={({ pressed }) => [
                styles.row,
                { opacity: pressed ? 0.72 : 1 },
              ]}
            >
              <View style={[styles.iconBox, { backgroundColor: iconBg }]}>
                <ShortcutIcon iconName={item.iconName} color={iconColor} />
              </View>

              <View style={styles.textColumn}>
                <Text
                  numberOfLines={2}
                  style={[
                    styles.title,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                    },
                  ]}
                >
                  {item.title}
                </Text>
                <Text
                  numberOfLines={2}
                  style={[
                    styles.subtitle,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  {item.subtitle}
                </Text>
              </View>

              <CaretRight size={18} color={colors.textSecondary} weight="bold" />
            </Pressable>

            {showDivider ? (
              <View
                style={[styles.divider, { backgroundColor: colors.border }]}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    borderRadius: RADII.cardLarge,
    overflow: 'hidden',
  },
  row: {
    minHeight: Math.max(58, TOUCH_TARGET.minSize),
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textColumn: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
  },
  title: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  subtitle: {
    fontFamily: FONT_FAMILY.regular,
  },
  divider: {
    height: 1,
    marginLeft: SPACING.lg + 40 + SPACING.md,
  },
});
