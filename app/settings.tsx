import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { SettingsScreen } from '@/features/profile';

export default function SettingsRoute() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  return (
    <SettingsScreen
      initialSection={typeof section === 'string' ? section : undefined}
    />
  );
}
