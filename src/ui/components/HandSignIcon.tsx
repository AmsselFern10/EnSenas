import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII } from '@/ui/tokens/spacing';

interface HandSignIconProps {
  size?: number;
  tone?: 'primary' | 'secondary';
}

/**
 * Icono minimalista compartido de mano abierta con cinco dedos (sin ondas ni adornos).
 * Reutilizado en Inicio Contextual y en las tarjetas del Diccionario Visual.
 */
export function HandSignIcon({
  size = 68,
  tone = 'secondary',
}: HandSignIconProps) {
  const { colors, borderWidth } = useAppTheme();
  const svgSize = Math.round(size * 0.6);
  const bg = tone === 'primary' ? colors.primarySoft : colors.secondarySoft;
  const stroke = tone === 'primary' ? colors.primary : colors.secondary;
  const border = tone === 'primary' ? colors.border : colors.secondaryBorder;

  return (
    <View
      accessibilityElementsHidden
      style={[
        styles.stage,
        {
          width: size,
          height: size,
          borderRadius: RADII.card,
          backgroundColor: bg,
          borderColor: border,
          borderWidth,
        },
      ]}
    >
      <Svg width={svgSize} height={svgSize} viewBox="0 0 48 48" fill="none">
        <Path
          d="M14 25V17.5C14 16.4 14.9 15.5 16 15.5C17.1 15.5 18 16.4 18 17.5V24M18 24V13.5C18 12.4 18.9 11.5 20 11.5C21.1 11.5 22 12.4 22 13.5V23M22 23V11C22 9.9 22.9 9 24 9C25.1 9 26 9.9 26 11V23M26 23V13.5C26 12.4 26.9 11.5 28 11.5C29.1 11.5 30 12.4 30 13.5V26L32.2 23.2C33 22.2 34.4 22 35.4 22.8C36.4 23.6 36.5 25 35.7 26L31.2 31.8C29.5 34.5 26.8 36 23.5 36H22.5C17.8 36 14 32.2 14 27.5V25Z"
          stroke={stroke}
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
