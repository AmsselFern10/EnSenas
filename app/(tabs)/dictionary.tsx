import React from 'react';
import { Text, View } from 'react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';

export default function DictionaryPlaceholderScreen() {
  const { colors } = useAppTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}>
      <Text style={{ color: colors.textPrimary }}>Diccionario — Fase 5</Text>
    </View>
  );
}
