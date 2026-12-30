import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { CulturalQuizScreen } from '@/features/community';

export default function CommunityQuizRoute() {
  const { slug } = useLocalSearchParams<{ slug?: string }>();
  return <CulturalQuizScreen slug={typeof slug === 'string' ? slug : ''} />;
}
