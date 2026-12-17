import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { PracticeHubScreen } from '@/features/practice';

export default function PracticeTabRoute() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const initialMode = typeof params.mode === 'string' ? params.mode : undefined;
  return <PracticeHubScreen initialMode={initialMode} />;
}
