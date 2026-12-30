import React, { useId, useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { WarningCircle } from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';

export interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightAccessory?: React.ReactNode;
  inputRef?: React.Ref<React.ComponentRef<typeof TextInput>>;
}

/**
 * Campo accesible compartido para formularios con etiqueta explícita,
 * tamaño mínimo de 16 px (previene zoom no deseado) y alerta inline role="alert".
 */
export function TextField({
  label,
  error,
  leftIcon,
  rightAccessory,
  inputRef,
  editable = true,
  ...inputProps
}: TextFieldProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const [focused, setFocused] = useState(false);
  const labelId = useId();

  const borderColor = error
    ? colors.error
    : focused
      ? colors.primary
      : colors.border;

  const activeBorderWidth =
    focused || Boolean(error) ? Math.max(borderWidth, 2) : borderWidth;

  return (
    <View style={styles.fieldGroup}>
      <Text
        nativeID={labelId}
        maxFontSizeMultiplier={1.35}
        style={[
          styles.label,
          {
            color: colors.textPrimary,
            fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
          },
        ]}
      >
        {label}
      </Text>

      <View
        style={[
          styles.inputShell,
          {
            backgroundColor: colors.surface,
            borderColor,
            borderWidth: activeBorderWidth,
            opacity: editable ? 1 : 0.65,
          },
        ]}
      >
        {leftIcon ? <View style={styles.leftIconWrap}>{leftIcon}</View> : null}

        <TextInput
          ref={inputRef}
          {...inputProps}
          editable={editable}
          maxFontSizeMultiplier={1.35}
          accessibilityLabel={inputProps.accessibilityLabel ?? label}
          placeholderTextColor={colors.textSecondary}
          onFocus={(e) => {
            setFocused(true);
            inputProps.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            inputProps.onBlur?.(e);
          }}
          style={[
            styles.input,
            {
              color: colors.textPrimary,
            },
          ]}
        />

        {rightAccessory ? (
          <View style={styles.rightAccessoryWrap}>{rightAccessory}</View>
        ) : null}
      </View>

      {error ? (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={styles.errorRow}
        >
          <WarningCircle size={16} color={colors.error} weight="fill" />
          <Text
            maxFontSizeMultiplier={1.35}
            style={[
              styles.errorText,
              {
                color: colors.error,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            {error}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fieldGroup: {
    gap: SPACING.xs + 2,
  },
  label: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  inputShell: {
    minHeight: TOUCH_TARGET.minSize + 2,
    borderRadius: RADII.button,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: SPACING.md,
    paddingRight: SPACING.xs,
  },
  leftIconWrap: {
    marginRight: SPACING.sm,
  },
  input: {
    flex: 1,
    minHeight: TOUCH_TARGET.minSize,
    fontFamily: FONT_FAMILY.regular,
    fontSize: BASE_FONT_SIZES.inputMin,
    paddingVertical: SPACING.sm,
    paddingRight: SPACING.sm,
  },
  rightAccessoryWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
    paddingTop: 2,
  },
  errorText: {
    fontFamily: FONT_FAMILY.medium,
    flex: 1,
    lineHeight: LINE_HEIGHTS.tight,
  },
});
