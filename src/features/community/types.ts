import type { TipoArticuloCultural } from '@/data/supabase/types';

export type CulturalQuizQuestionType =
  | 'multiple_choice'
  | 'true_false'
  | 'fill_blank';

export interface CulturalQuizQuestion {
  id: string;
  type?: CulturalQuizQuestionType;
  prompt: string;
  options: readonly string[];
  correctIndex: number;
  explanation: string;
}

export interface CultureKeyPoint {
  id: string;
  title: string;
  body: string;
}

export type CultureSectionIconKey = 'history' | 'laws' | 'community' | 'myths';

export interface CultureSectionDefinition {
  slug: string;
  tipo: TipoArticuloCultural;
  title: string;
  subtitle: string;
  intro: string;
  catalogSlugs: readonly string[];
  catalogTipos: readonly TipoArticuloCultural[];
  keyPoints: readonly CultureKeyPoint[];
  quizBank: readonly CulturalQuizQuestion[];
  baseNote: string;
  iconKey: CultureSectionIconKey;
}

export interface CultureArticleBlock {
  id: string;
  kind: 'heading' | 'paragraph' | 'bullets';
  text?: string;
  items?: readonly string[];
}
