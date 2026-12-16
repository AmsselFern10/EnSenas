import React from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { MagnifyingGlass, X } from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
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
  const { colors, borderWidth } = useAppTheme();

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
      <MagnifyingGlass size={20} color={colors.textSecondary} weight="regular" />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        accessibilityLabel={placeholder}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        style={[
          styles.input,
          {
            color: colors.textPrimary,
          },
        ]}
      />
      {value.length > 0 ? (
        <IconButton
          accessibilityLabel="Limpiar búsqueda"
          onPress={() => onChangeText('')}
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
    borderRadius: RADII.button,
    paddingLeft: SPACING.md,
    paddingRight: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  input: {
    flex: 1,
    fontFamily: FONT_FAMILY.regular,
    fontSize: BASE_FONT_SIZES.inputMin,
    paddingVertical: SPACING.sm,
  },
});
