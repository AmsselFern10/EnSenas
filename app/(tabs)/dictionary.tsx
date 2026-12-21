import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useParamIntent } from '@/core/navigation/useParamIntent';
import { DictionaryScreen } from '@/features/dictionary/screens';

export default function DictionaryRoute() {
  const params = useLocalSearchParams<{ group?: string; q?: string }>();
  const rawGroup = typeof params.group === 'string' ? params.group : undefined;
  const rawQuery = typeof params.q === 'string' ? params.q : undefined;
  const signature =
    rawGroup !== undefined || rawQuery !== undefined
      ? `${rawGroup ?? ''}|${rawQuery ?? ''}`
      : '';

  const intent = useParamIntent({
    signature,
    clearParams: { group: undefined, q: undefined },
    resolveValue: () => ({
      initialGroup: rawGroup,
      initialQuery: rawQuery,
    }),
  });

  return (
    <DictionaryScreen
      key={intent.key}
      initialGroup={intent.value.initialGroup}
      initialQuery={intent.value.initialQuery}
    />
  );
}
