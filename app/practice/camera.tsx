import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { CameraPracticePlaceholderScreen } from '@/features/practice';

export default function PracticeCameraRoute() {
  const params = useLocalSearchParams<{
    mode?: string;
    categoryId?: string;
    senaId?: string;
    glosa?: string;
  }>();

  return (
    <CameraPracticePlaceholderScreen
      mode={typeof params.mode === 'string' ? params.mode : undefined}
      categoryId={typeof params.categoryId === 'string' ? params.categoryId : undefined}
      senaId={typeof params.senaId === 'string' ? params.senaId : undefined}
      glosa={typeof params.glosa === 'string' ? params.glosa : undefined}
    />
  );
}
