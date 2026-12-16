import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { SignDetailPlaceholderScreen } from '@/features/dictionary/screens';

export default function DictionarySignRoute() {
  const { signId } = useLocalSearchParams<{ signId?: string }>();
  return (
    <SignDetailPlaceholderScreen signId={typeof signId === 'string' ? signId : ''} />
  );
}
