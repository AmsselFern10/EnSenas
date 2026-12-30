import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { LessonRunnerScreen } from '@/features/practice/screens/LessonRunnerScreen';

export default function LessonRunnerRoute() {
  const params = useLocalSearchParams<{ lessonId?: string }>();
  const lessonId =
    typeof params.lessonId === 'string' ? params.lessonId : '';
  return <LessonRunnerScreen lessonId={lessonId} />;
}
