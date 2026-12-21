import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { SignDetailScreen } from '@/features/dictionary/screens';

export default function DictionarySignRoute() {
  const { signId, group, q, categoryId } = useLocalSearchParams<{
    signId?: string;
    group?: string;
    q?: string;
    categoryId?: string;
  }>();
  return (
    <SignDetailScreen
      signId={typeof signId === 'string' ? signId : ''}
      contextGroup={typeof group === 'string' ? group : undefined}
      contextQuery={typeof q === 'string' ? q : undefined}
      contextCategoryId={typeof categoryId === 'string' ? categoryId : undefined}
    />
  );
}
