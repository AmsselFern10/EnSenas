import type { PreguntaFrecuente } from '@/data/supabase/types';
import { normalizeSearchText } from '@/utils/text';

export type FaqSectionKey =
  | 'APP_PRIVACY'
  | 'CAMERA_PRACTICE'
  | 'LSN_DICTIONARY'
  | 'OTHER';

export interface FaqSectionGroup {
  key: FaqSectionKey;
  title: string;
  data: PreguntaFrecuente[];
}

const FAQ_SECTION_META: ReadonlyArray<{ key: FaqSectionKey; title: string }> = [
  { key: 'APP_PRIVACY', title: 'Uso de la app y privacidad' },
  { key: 'CAMERA_PRACTICE', title: 'Práctica con cámara' },
  { key: 'LSN_DICTIONARY', title: 'Sobre el LSN y el diccionario' },
  { key: 'OTHER', title: 'Otras preguntas' },
];

function classifyFaqSection(item: PreguntaFrecuente): FaqSectionKey {
  const tema = normalizeSearchText(item.tema ?? '');
  const pregunta = normalizeSearchText(item.pregunta ?? '');

  if (
    tema.includes('uso de la aplicacion') ||
    tema.includes('aplicacion') ||
    tema.includes('privacidad')
  ) {
    if (
      tema.includes('camara') &&
      !pregunta.includes('graba') &&
      !pregunta.includes('sube') &&
      !pregunta.includes('privacidad')
    ) {
      return 'CAMERA_PRACTICE';
    }
    return 'APP_PRIVACY';
  }

  if (tema.includes('camara')) {
    if (
      pregunta.includes('graba') ||
      pregunta.includes('sube') ||
      pregunta.includes('privacidad')
    ) {
      return 'APP_PRIVACY';
    }
    return 'CAMERA_PRACTICE';
  }

  if (
    tema.includes('aprender') ||
    tema.includes('lsn') ||
    tema.includes('cultura') ||
    tema.includes('convivencia') ||
    tema.includes('curso') ||
    tema.includes('ley') ||
    tema.includes('apoyo') ||
    tema.includes('diccionario')
  ) {
    return 'LSN_DICTIONARY';
  }

  return 'OTHER';
}

/**
 * Agrupa las preguntas frecuentes en 3 bloques temáticos (más un bloque de
 * respaldo `Otras preguntas` para cualquier tema nuevo creado desde Admin),
 * preservando el orden configurado en catálogo.
 */
export function groupFaqSections(
  items: readonly PreguntaFrecuente[],
): FaqSectionGroup[] {
  const buckets: Record<FaqSectionKey, PreguntaFrecuente[]> = {
    APP_PRIVACY: [],
    CAMERA_PRACTICE: [],
    LSN_DICTIONARY: [],
    OTHER: [],
  };

  const sorted = items
    .filter((item) => item && item.activo !== false)
    .slice()
    .sort((a, b) => {
      if (a.orden !== b.orden) return a.orden - b.orden;
      return a.id.localeCompare(b.id);
    });

  for (const item of sorted) {
    buckets[classifyFaqSection(item)].push(item);
  }

  return FAQ_SECTION_META.filter((meta) => buckets[meta.key].length > 0).map(
    (meta) => ({
      key: meta.key,
      title: meta.title,
      data: buckets[meta.key],
    }),
  );
}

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
