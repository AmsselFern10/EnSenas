import React from 'react';
import Svg, { G, Path } from 'react-native-svg';
import { LIGHT_COLORS } from '@/ui/tokens/colors';

interface BrandWordmarkProps {
  width?: number;
  height?: number;
  enColor?: string;
  senasColor?: string;
}

/**
 * Logotipo tipográfico grueso de EnSeñas con fondo 100 % transparente.
 * Trazos vectoriales fieles al maestro Diseños/06_Identidad_Visual/enseñas_identidad_visual/diseños/logotipo_grueso.svg.
 */
export function BrandWordmark({
  width = 188,
  height = 89,
  enColor = LIGHT_COLORS.secondary,
  senasColor = LIGHT_COLORS.primary,
}: BrandWordmarkProps) {
  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 150000 71229.75"
      accessibilityRole="image"
      accessibilityLabel="EnSeñas"
    >
      <G>
        <Path
          fill="none"
          stroke={enColor}
          strokeWidth={5842.33}
          strokeLinecap="round"
          strokeMiterlimit={22.9256}
          d="M24938.51 43345.1l-5150.56 0c-5788,0 -10524.27,-4735.91 -10524.27,-10524.27 0,-5788.35 4735.91,-10524.27 10524.27,-10524.27l5150.56 0m-15674.83 10524.27l11711.54 0"
        />
        <Path
          fill="none"
          stroke={enColor}
          strokeWidth={5842.33}
          strokeLinecap="round"
          strokeMiterlimit={22.9256}
          d="M32728.41 29026.43c5902.59,0 10687.62,6410.72 10687.62,14318.67m-10687.62 -14318.67l0 24058.38m10687.62 -24058.38l0 14318.67"
        />
        <Path
          fill="none"
          stroke={senasColor}
          strokeWidth={5842.33}
          strokeLinecap="round"
          strokeMiterlimit={22.9256}
          d="M66880.6 22296.57l-10412.72 0c-2894.18,0 -5262.11,2367.94 -5262.11,5262.15 0,2894.18 2367.94,5262.11 5262.11,5262.11m-5262.11 10524.27l10412.72 0c2894.18,0 5262.11,-2367.94 5262.11,-5262.15 0,-2894.18 -2367.94,-5262.11 -5262.11,-5262.11m-5150.6 0l5150.6 0"
        />
        <Path
          fill="none"
          stroke={senasColor}
          strokeWidth={5842.33}
          strokeLinecap="round"
          strokeMiterlimit={22.9256}
          d="M85333.84 43345.1l-3503.77 0c-3937.42,0 -7159.35,-3221.7 -7159.35,-7159.31 0,-3937.66 3221.7,-7159.35 7159.35,-7159.35l3503.77 0m-10663.12 7159.35l7967 0"
        />
        <Path
          fill="none"
          stroke={senasColor}
          strokeWidth={5842.33}
          strokeLinecap="round"
          strokeMiterlimit={22.9256}
          d="M93123.35 29026.43c5889.07,0 10663.12,6410.72 10663.12,14318.67m-10663.12 -14318.67l0 24058.38m10663.12 -24058.38l0 14318.67"
        />
        <Path
          fill="none"
          stroke={senasColor}
          strokeWidth={5842.33}
          strokeLinecap="round"
          strokeMiterlimit={22.9256}
          d="M93123.35 20724.32c0,-1424.56 1193.51,-2579.39 2665.78,-2579.39 1472.27,0 2665.78,1154.83 2665.78,2579.39m0 0c0,1424.56 1193.51,2579.39 2665.78,2579.39 1472.27,0 2665.78,-1154.83 2665.78,-2579.39"
        />
        <Path
          fill="none"
          stroke={senasColor}
          strokeWidth={5842.33}
          strokeLinecap="round"
          strokeMiterlimit={22.9256}
          d="M111575.98 43345.1l0 -8665.23c0,-3109.41 2399.17,-5653.43 5331.56,-5653.43 2932.38,0 5331.56,2544.06 5331.56,5653.43l0 8665.23m-10663.12 -6324.48l10663.12 0"
        />
        <Path
          fill="none"
          stroke={senasColor}
          strokeWidth={5842.33}
          strokeLinecap="round"
          strokeMiterlimit={22.9256}
          d="M140692.11 29026.43l-7083.48 0c-1968.79,0 -3579.64,1610.85 -3579.64,3579.68 0,1968.83 1610.85,3579.64 3579.64,3579.64m-3579.64 7159.35l7083.44 0c1968.83,0 3579.68,-1610.85 3579.68,-3579.68 0,-1968.83 -1610.85,-3579.68 -3579.68,-3579.68m-3503.8 0l3503.8 0"
        />
      </G>
    </Svg>
  );
}
