import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { DictionaryScreen } from '@/features/dictionary/screens';

export default function DictionaryRoute() {
  const params = useLocalSearchParams<{ group?: string; q?: string }>();
  const initialGroup = typeof params.group === 'string' ? params.group : undefined;
  const initialQuery = typeof params.q === 'string' ? params.q : undefined;
  return <DictionaryScreen initialGroup={initialGroup} initialQuery={initialQuery} />;
}
