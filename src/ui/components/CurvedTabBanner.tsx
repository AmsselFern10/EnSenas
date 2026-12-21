import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CurvedHeader } from '@/ui/components/CurvedHeader';
import { SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';

/**
 * Medidas oficiales del banner unificado de pestañas principales:
 * - Fila 1 (título + píldora) = 48 dp
 * - Separación vertical = 12 dp
 * - Fila 2 (control) = 48 dp
 * - Padding vertical = 16 dp arriba + 20 dp abajo
 * Total: 144 dp + safeAreaTop, idéntico en Diccionario, Practicar, Comunidad y Perfil.
 */
export const TAB_BANNER_ROW_HEIGHT = TOUCH_TARGET.minSize;
export const TAB_BANNER_MIN_HEIGHT =
  SPACING.lg + TAB_BANNER_ROW_HEIGHT + SPACING.md + TAB_BANNER_ROW_HEIGHT + SPACING.xl;
export const TAB_BANNER_CONTROL_RADIUS = 14;
export const TAB_BANNER_ACTIVE_RADIUS = 10;
export const TAB_BANNER_CONTROL_MIN_HEIGHT = 48;
export const TAB_BANNER_COMPACT_PADDING = 4;
export const TAB_BANNER_COMPACT_HEIGHT =
  TAB_BANNER_COMPACT_PADDING + TAB_BANNER_CONTROL_MIN_HEIGHT + TAB_BANNER_COMPACT_PADDING;

interface CurvedTabBannerProps {
  row1: React.ReactNode;
  row2: React.ReactNode;
  radius?: 'root' | 'inner';
  /** En modo compacto solo se muestra la Fila 2 (barra de controles). */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Banner unificado de pestañas. No anima altura ni padding en caliente:
 * el colapso con quick-return se resuelve superponiendo este banner con
 * `position: absolute` y animando únicamente `translateY`/opacidad desde la pantalla.
 */
export function CurvedTabBanner({
  row1,
  row2,
  radius = 'root',
  compact = false,
  style,
}: CurvedTabBannerProps) {
  const insets = useSafeAreaInsets();

  const headerStyle: StyleProp<ViewStyle> = [
    !compact ? { minHeight: insets.top + TAB_BANNER_MIN_HEIGHT } : null,
    compact
      ? {
          paddingTop: insets.top + TAB_BANNER_COMPACT_PADDING,
          paddingBottom: TAB_BANNER_COMPACT_PADDING,
        }
      : null,
    style,
  ];

  return (
    <CurvedHeader radius={radius} style={headerStyle}>
      <View style={styles.stack}>
        {compact ? null : (
          <View style={styles.expandedRow1}>{row1}</View>
        )}
        <View style={styles.row2}>{row2}</View>
      </View>
    </CurvedHeader>
  );
}

const styles = StyleSheet.create({
  stack: {
    width: '100%',
  },
  expandedRow1: {
    minHeight: TAB_BANNER_ROW_HEIGHT,
    marginBottom: SPACING.md,
    justifyContent: 'center',
  },
  row2: {
    minHeight: TAB_BANNER_CONTROL_MIN_HEIGHT,
    justifyContent: 'center',
  },
});
