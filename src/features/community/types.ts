import type {
  ArticuloCultural,
  DirectorioApoyo,
  EstadoContenidoForo,
  EtiquetaForo,
  MotivoReporte,
  PreguntaFrecuente,
  Recurso,
  TipoArticuloCultural,
  TipoInstitucionApoyo,
  TipoVoto,
} from '@/data/supabase/types';

export type TipoRecurso = Recurso['tipo_recurso'];

export type {
  ArticuloCultural,
  DirectorioApoyo,
  EstadoContenidoForo,
  EtiquetaForo,
  MotivoReporte,
  PreguntaFrecuente,
  Recurso,
  TipoArticuloCultural,
  TipoInstitucionApoyo,
  TipoVoto,
};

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

export type CultureSectionIconKey =
  | 'history'
  | 'laws'
  | 'concepts'
  | 'linguistics'
  | 'community'
  | 'myths';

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

export interface CultureInlineSpan {
  text: string;
  bold?: boolean;
  italic?: boolean;
}

export interface CultureArticleBlock {
  id: string;
  kind: 'heading' | 'paragraph' | 'bullets' | 'quote' | 'table';
  level?: 2 | 3;
  text?: string;
  spans?: readonly CultureInlineSpan[];
  items?: readonly string[];
  itemSpans?: readonly (readonly CultureInlineSpan[])[];
  headers?: readonly string[];
  rows?: readonly (readonly string[])[];
}
