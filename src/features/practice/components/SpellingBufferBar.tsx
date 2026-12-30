import React, { useEffect, useRef } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { Backspace, Trash } from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';

export interface SpellingBufferBarProps {
  text: string;
  disabled?: boolean;
  onSpace: () => void;
  onBackspace: () => void;
  onClear: () => void;
}

/**
 * Barra de texto acumulado para Modo Deletreo con botones táctiles >= 48 dp.
 */
export function SpellingBufferBar({
  text,
  disabled = false,
  onSpace,
  onBackspace,
  onClear,
}: SpellingBufferBarProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const hasText = text.length > 0;
  const actionsEnabled = hasText && !disabled;
  const scrollRef = useRef<ScrollViewInstance>(null);

  // Mantener siempre visible la última letra deletreada.
  useEffect(() => {
    const timer = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 0);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.cameraOverlay,
          borderColor: colors.headerGlassBorder,
          borderWidth,
        },
      ]}
    >
      <View style={styles.textRow}>
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.textScrollContent}
        >
          <Text
            numberOfLines={1}
            accessibilityLabel={hasText ? `Texto deletreado: ${text}` : 'Sin letras aún'}
            style={[
              styles.wordText,
              {
                color: hasText ? colors.onHeader : colors.headerSubtleText,
                fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
              },
            ]}
          >
            {hasText ? text : 'Tus letras aparecerán aquí'}
          </Text>
        </ScrollView>
      </View>

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Agregar espacio"
          disabled={!actionsEnabled}
          onPress={onSpace}
          style={({ pressed }) => [
            styles.actionBtn,
            {
              backgroundColor: colors.headerGlassBg,
              borderColor: colors.headerGlassBorder,
              borderWidth,
              opacity: !actionsEnabled ? 0.45 : pressed ? 0.8 : 1,
            },
          ]}
        >
          <Text
            style={[
              styles.actionLabel,
              {
                color: colors.onHeader,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            Espacio
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Borrar última letra"
          disabled={!actionsEnabled}
          onPress={onBackspace}
          style={({ pressed }) => [
            styles.iconActionBtn,
            {
              backgroundColor: colors.headerGlassBg,
              borderColor: colors.headerGlassBorder,
              borderWidth,
              opacity: !actionsEnabled ? 0.45 : pressed ? 0.8 : 1,
            },
          ]}
        >
          <Backspace size={20} color={colors.onHeader} weight="regular" />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Limpiar texto"
          disabled={!actionsEnabled}
          onPress={onClear}
          style={({ pressed }) => [
            styles.iconActionBtn,
            {
              backgroundColor: colors.headerGlassBg,
              borderColor: colors.headerGlassBorder,
              borderWidth,
              opacity: !actionsEnabled ? 0.45 : pressed ? 0.8 : 1,
            },
          ]}
        >
          <Trash size={20} color={colors.onHeader} weight="regular" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    gap: SPACING.xs + 2,
  },
  textRow: {
    minHeight: 22,
    justifyContent: 'center',
  },
  textScrollContent: {
    alignItems: 'center',
    paddingRight: SPACING.sm,
  },
  wordText: {
    fontFamily: FONT_FAMILY.bold,
    letterSpacing: 1.2,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  actionBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  actionLabel: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  iconActionBtn: {
    width: TOUCH_TARGET.minSize,
    height: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
