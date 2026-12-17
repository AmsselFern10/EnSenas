import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { GamePlaceholderScreen } from '@/features/practice';

export default function PracticeGameRoute() {
  const params = useLocalSearchParams<{
    gameMode?: string;
    filterScope?: string;
    categoryId?: string;
    questionCount?: string;
    difficulty?: string;
    withTimer?: string;
    fillWithAll?: string;
  }>();

  return (
    <GamePlaceholderScreen
      rawParams={{
        gameMode: typeof params.gameMode === 'string' ? params.gameMode : undefined,
        filterScope:
          typeof params.filterScope === 'string' ? params.filterScope : undefined,
        categoryId:
          typeof params.categoryId === 'string' ? params.categoryId : undefined,
        questionCount:
          typeof params.questionCount === 'string' ? params.questionCount : undefined,
        difficulty:
          typeof params.difficulty === 'string' ? params.difficulty : undefined,
        withTimer:
          typeof params.withTimer === 'string' ? params.withTimer : undefined,
        fillWithAll:
          typeof params.fillWithAll === 'string' ? params.fillWithAll : undefined,
      }}
    />
  );
}
