import React from 'react';
import { Stack } from 'expo-router';
import { useAppTheme } from '@/ui/theme/ThemeProvider';

export default function AuthLayout() {
  const { colors, reducedMotion } = useAppTheme();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: reducedMotion ? 'none' : 'default',
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
