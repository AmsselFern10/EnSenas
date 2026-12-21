import type { PreguntaFrecuente } from '@/data/supabase/types';

export type TutorFaqLinkKind =
  | 'sena'
  | 'articulo'
  | 'institucion'
  | 'recurso';

export interface TutorFaqLinkTarget {
  kind: TutorFaqLinkKind;
  id: string;
  label: string;
  href: string;
}

/**
 * Consume los campos de vínculo de una FAQ (`sena_id`, `articulo_id`,
 * `institucion_id`, `recurso_id`) para ofrecer una acción concreta coherente
 * con el módulo correspondiente.
 */
export function resolveTutorFaqLink(
  item: PreguntaFrecuente,
  articleSlugById?: Readonly<Record<string, string>>,
): TutorFaqLinkTarget | null {
  if (!item) return null;

  if (typeof item.sena_id === 'string' && item.sena_id.trim().length > 0) {
    const id = item.sena_id.trim();
    return {
      kind: 'sena',
      id,
      label: 'Ver seña en el Diccionario',
      href: `/dictionary/sign/${encodeURIComponent(id)}`,
    };
  }

  if (typeof item.articulo_id === 'string' && item.articulo_id.trim().length > 0) {
    const id = item.articulo_id.trim();
    const slug = articleSlugById?.[id]?.trim();
    return {
      kind: 'articulo',
      id,
      label: 'Leer artículo relacionado',
      href: slug
        ? `/community/article/${encodeURIComponent(slug)}`
        : '/(tabs)/community?section=cultura',
    };
  }

  if (
    typeof item.institucion_id === 'string' &&
    item.institucion_id.trim().length > 0
  ) {
    const id = item.institucion_id.trim();
    return {
      kind: 'institucion',
      id,
      label: 'Ver institución en el Mapa',
      href: `/(tabs)/community?section=mapa&institucionId=${encodeURIComponent(id)}`,
    };
  }

  if (typeof item.recurso_id === 'string' && item.recurso_id.trim().length > 0) {
    const id = item.recurso_id.trim();
    return {
      kind: 'recurso',
      id,
      label: 'Ver recurso en Recursos',
      href: `/(tabs)/community?section=tutor&subtab=RECURSOS&resourceId=${encodeURIComponent(id)}`,
    };
  }

  return null;
}
