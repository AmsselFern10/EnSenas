import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { SignDetailScreen } from '@/features/dictionary/screens';

export default function DictionarySignRoute() {
  const { signId } = useLocalSearchParams<{ signId?: string }>();
  return <SignDetailScreen signId={typeof signId === 'string' ? signId : ''} />;
}
