import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { CulturalSectionScreen } from '@/features/community';

export default function CommunityArticleRoute() {
  const { slug } = useLocalSearchParams<{ slug?: string }>();
  return (
    <CulturalSectionScreen slug={typeof slug === 'string' ? slug : ''} />
  );
}
