import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useParamIntent } from '@/core/navigation/useParamIntent';
import {
  CommunityScreen,
  resolveCommunitySectionParam,
  resolveTutorSubtabParam,
} from '@/features/community';

export default function CommunityRoute() {
  const { section, subtab, institucionId } = useLocalSearchParams<{
    section?: string;
    subtab?: string;
    institucionId?: string;
  }>();
  const rawSection = typeof section === 'string' ? section : undefined;
  const rawSubtab = typeof subtab === 'string' ? subtab : undefined;
  const rawInstitutionId =
    typeof institucionId === 'string'
      ? institucionId.trim() || undefined
      : undefined;
  const signature =
    rawSection !== undefined ||
    rawSubtab !== undefined ||
    rawInstitutionId !== undefined
      ? `${rawSection ?? ''}|${rawSubtab ?? ''}|${rawInstitutionId ?? ''}`
      : '';

  const intent = useParamIntent({
    signature,
    clearParams: {
      section: undefined,
      subtab: undefined,
      institucionId: undefined,
    },
    resolveValue: () => ({
      initialSection: resolveCommunitySectionParam(rawSection),
      initialTutorSubtab: resolveTutorSubtabParam(rawSubtab),
      initialInstitutionId: rawInstitutionId,
    }),
  });

  return (
    <CommunityScreen
      key={intent.key}
      initialSection={intent.value.initialSection}
      initialTutorSubtab={intent.value.initialTutorSubtab}
      initialInstitutionId={intent.value.initialInstitutionId}
    />
  );
}
