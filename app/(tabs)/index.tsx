import React from 'react';
import { Text, View } from 'react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';

export default function HomePlaceholderScreen() {
  const { colors } = useAppTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}>
      <Text style={{ color: colors.textPrimary }}>Inicio — Fase 4</Text>
    </View>
  );
}
