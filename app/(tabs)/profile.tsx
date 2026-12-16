import React from 'react';
import { Text, View } from 'react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';

export default function ProfilePlaceholderScreen() {
  const { colors } = useAppTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}>
      <Text style={{ color: colors.textPrimary }}>Perfil — Fase 8</Text>
    </View>
  );
}
