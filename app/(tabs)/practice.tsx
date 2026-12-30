import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useParamIntent } from '@/core/navigation/useParamIntent';
import { PracticeHubScreen } from '@/features/practice';

export default function PracticeTabRoute() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const rawMode = typeof params.mode === 'string' ? params.mode : undefined;
  const intent = useParamIntent({
    signature: rawMode ?? '',
    clearParams: { mode: undefined },
    resolveValue: () => ({ initialMode: rawMode }),
  });

  return (
    <PracticeHubScreen key={intent.key} initialMode={intent.value.initialMode} />
  );
}
