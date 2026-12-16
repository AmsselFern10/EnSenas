import React from 'react';
import { StyleSheet, View } from 'react-native';
import { RADII, SPACING } from '@/ui/tokens/spacing';

interface TabIconPillProps {
  focused: boolean;
  activeBg: string;
  children: React.ReactNode;
}

/**
 * Píldora indicadora reutilizable para los íconos de la barra de navegación inferior.
 */
export function TabIconPill({
  focused,
  activeBg,
  children,
}: TabIconPillProps) {
  return (
    <View style={[styles.pill, focused && { backgroundColor: activeBg }]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: SPACING.md + 2,
    paddingVertical: SPACING.xs - 1,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
