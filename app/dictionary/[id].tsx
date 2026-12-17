import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { CategoryDetailScreen } from '@/features/dictionary/screens';

export default function DictionaryCategoryRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <CategoryDetailScreen categoryId={typeof id === 'string' ? id : ''} />;
}
