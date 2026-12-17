import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  BookOpen,
  Bus,
  ChalkboardTeacher,
  Clock,
  HandPalm,
  Handshake,
  Hash,
  MapPin,
  Palette,
  Smiley,
  TextAa,
  UsersThree,
} from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII } from '@/ui/tokens/spacing';

interface CategoryIconProps {
  iconName: string;
  tone?: 'primary' | 'secondary';
  size?: number;
}

function renderPhosphorIcon(iconName: string, color: string, iconSize: number) {
  switch (iconName) {
    case 'TextAa':
      return <TextAa size={iconSize} color={color} weight="duotone" />;
    case 'Hash':
      return <Hash size={iconSize} color={color} weight="duotone" />;
    case 'Handshake':
      return <Handshake size={iconSize} color={color} weight="duotone" />;
    case 'Smiley':
      return <Smiley size={iconSize} color={color} weight="duotone" />;
    case 'Palette':
      return <Palette size={iconSize} color={color} weight="duotone" />;
    case 'HandPalm':
      return <HandPalm size={iconSize} color={color} weight="duotone" />;
    case 'UsersThree':
      return <UsersThree size={iconSize} color={color} weight="duotone" />;
    case 'MapPin':
      return <MapPin size={iconSize} color={color} weight="duotone" />;
    case 'Bus':
      return <Bus size={iconSize} color={color} weight="duotone" />;
    case 'ChalkboardTeacher':
      return <ChalkboardTeacher size={iconSize} color={color} weight="duotone" />;
    case 'Clock':
      return <Clock size={iconSize} color={color} weight="duotone" />;
    default:
      return <BookOpen size={iconSize} color={color} weight="duotone" />;
  }
}

/**
 * Icono duotono 40 × 40 dp reutilizable para las 11 categorías oficiales del catálogo LSN.
 */
export function CategoryIcon({
  iconName,
  tone = 'primary',
  size = 40,
}: CategoryIconProps) {
  const { colors } = useAppTheme();
  const bg = tone === 'primary' ? colors.primarySoft : colors.secondarySoft;
  const fg = tone === 'primary' ? colors.primary : colors.secondary;
  const iconSize = Math.round(size * 0.55);

  return (
    <View
      accessibilityElementsHidden
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: RADII.button,
          backgroundColor: bg,
        },
      ]}
    >
      {renderPhosphorIcon(iconName, fg, iconSize)}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
