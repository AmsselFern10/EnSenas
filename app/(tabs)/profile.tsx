import React from 'react';
import { Redirect, useLocalSearchParams, type Href } from 'expo-router';
import { ProfileScreen } from '@/features/profile';

export default function ProfileRoute() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  if (typeof section === 'string' && section.trim().length > 0) {
    const clean = section.trim().toLowerCase();
    const target =
      clean === 'videos' ? '/settings?section=videos' : '/settings';
    return <Redirect href={target as Href} />;
  }
  return <ProfileScreen />;
}
