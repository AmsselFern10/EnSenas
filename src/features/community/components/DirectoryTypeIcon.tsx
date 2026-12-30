import React from 'react';
import {
  Buildings,
  GraduationCap,
  UsersThree,
} from 'phosphor-react-native';
import type { TipoInstitucionApoyo } from '@/data/supabase/types';
import type { ThemeColors } from '@/ui/tokens/colors';

type IconWeight = 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone';

interface DirectoryTypeIconProps {
  tipo: TipoInstitucionApoyo;
  color: string;
  size?: number;
  weight?: IconWeight;
}

export function DirectoryTypeIcon({
  tipo,
  color,
  size = 18,
  weight = 'duotone',
}: DirectoryTypeIconProps) {
  switch (tipo) {
    case 'ASOCIACION_SORDOS':
      return <UsersThree size={size} color={color} weight={weight} />;
    case 'ESCUELA_ESPECIAL':
      return <GraduationCap size={size} color={color} weight={weight} />;
    case 'INSTITUCION_APOYO':
    default:
      return <Buildings size={size} color={color} weight={weight} />;
  }
}

export function getDirectoryTypeColors(
  tipo: TipoInstitucionApoyo,
  colors: ThemeColors,
): { accent: string; soft: string } {
  if (tipo === 'ASOCIACION_SORDOS') {
    return { accent: colors.primary, soft: colors.primarySoft };
  }
  if (tipo === 'ESCUELA_ESPECIAL') {
    return { accent: colors.secondary, soft: colors.secondarySoft };
  }
  return { accent: colors.success, soft: colors.successSoft };
}
