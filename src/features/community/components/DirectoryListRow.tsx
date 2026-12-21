import React, { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  type DirectoryInstitutionWithDistance,
  getDirectoryTypeLabel,
  isWithinNicaraguaBounds,
} from '../utils/directoryMap';
import {
  DirectoryTypeIcon,
  getDirectoryTypeColors,
} from './DirectoryTypeIcon';

interface DirectoryListRowProps {
  entry: DirectoryInstitutionWithDistance;
  selected: boolean;
  onSelect: (id: string) => void;
}

export const DirectoryListRow = memo(function DirectoryListRow({
  entry,
  selected,
  onSelect,
}: DirectoryListRowProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [focused, setFocused] = useState(false);
  const inst = entry.institution;
  const { accent, soft } = getDirectoryTypeColors(inst.tipo, colors);
  const coordinateNote = !inst.hasValidCoordinates
    ? ' · Ubicación por confirmar'
    : !isWithinNicaraguaBounds(inst.latitud, inst.longitud)
      ? ' · Fuera del mapa referencial'
      : '';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${inst.nombre}, ${getDirectoryTypeLabel(inst.tipo)} en ${inst.municipio}, ${inst.departamento}${entry.distanceLabel ? `, ${entry.distanceLabel}` : ''}`}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={() => {
        triggerSelectionHaptic();
        onSelect(inst.id);
      }}
      style={({ pressed }) => [
        styles.directoryRow,
        {
          backgroundColor: selected ? colors.primarySoft : colors.surface,
          borderColor: focused
            ? colors.primary
            : selected
              ? colors.primary
              : colors.border,
          borderWidth:
            focused || selected ? Math.max(borderWidth, 2) : borderWidth,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <View style={[styles.rowIconBox, { backgroundColor: soft }]}>
        <DirectoryTypeIcon tipo={inst.tipo} color={accent} size={18} />
      </View>

      <View style={styles.rowTextCol}>
        <Text
          style={[
            styles.rowTitle,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
            },
          ]}
        >
          {inst.nombre}
        </Text>
        <Text
          style={[
            styles.rowSubtitle,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
            },
          ]}
        >
          {`${getDirectoryTypeLabel(inst.tipo)} · ${inst.municipio}, ${inst.departamento}${entry.distanceLabel ? ` · ${entry.distanceLabel}` : coordinateNote}`}
        </Text>
      </View>
    </Pressable>
  );
});

export function DirectorySeparator() {
  return <View style={styles.listSeparator} />;
}


const styles = StyleSheet.create({
  listSeparator: {
    height: SPACING.sm,
  },
  directoryRow: {
    minHeight: Math.max(64, TOUCH_TARGET.minSize),
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  rowIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    lineHeight: LINE_HEIGHTS.body,
  },
  rowSubtitle: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.compact,
  },
});
