import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ForumThreadDetailScreen } from '@/features/community';

export default function CommunityThreadRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <ForumThreadDetailScreen threadId={typeof id === 'string' ? id : ''} />;
}
