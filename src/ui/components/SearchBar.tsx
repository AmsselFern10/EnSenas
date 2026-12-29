import React, { useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { MagnifyingGlass, X } from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import { TAB_BANNER_CONTROL_RADIUS } from './CurvedTabBanner';
import { IconButton } from './IconButton';

interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
}

export function SearchBar({
  value,
  onChangeText,
  placeholder = 'Buscar seña o glosa...',
}: SearchBarProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.surface,
          borderColor: focused ? colors.primary : colors.border,
          borderWidth: focused ? Math.max(borderWidth, 2) : borderWidth,
        },
      ]}
    >
      <MagnifyingGlass
        size={20}
        color={focused ? colors.primary : colors.textSecondary}
        weight={focused ? 'bold' : 'regular'}
      />
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        accessibilityLabel={placeholder}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        maxFontSizeMultiplier={1.35}
        style={[
          styles.input,
          {
            color: colors.textPrimary,
            fontSize: scaleFont(BASE_FONT_SIZES.inputMin, 'body'),
          },
        ]}
      />
      {value.length > 0 ? (
        <IconButton
          accessibilityLabel="Limpiar búsqueda"
          onPress={() => {
            triggerSelectionHaptic();
            onChangeText('');
            inputRef.current?.focus();
          }}
        >
          <X size={18} color={colors.textSecondary} weight="bold" />
        </IconButton>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: TOUCH_TARGET.secondaryButtonHeight,
    borderRadius: TAB_BANNER_CONTROL_RADIUS,
    paddingLeft: SPACING.md,
    paddingRight: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONT_FAMILY.regular,
    paddingVertical: SPACING.sm,
  },
});
