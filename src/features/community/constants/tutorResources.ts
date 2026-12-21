import type { TutorCardLink } from '@/data/repositories/communityRepository';
import type { PreguntaFrecuente, Recurso } from '@/data/supabase/types';

export type TutorResourcesTab = 'TUTOR' | 'PREGUNTAS' | 'RECURSOS';

export interface TutorResourcesTabOption {
  value: TutorResourcesTab;
  label: string;
}

export const TUTOR_RESOURCES_TABS: readonly TutorResourcesTabOption[] = [
  { value: 'TUTOR', label: 'Tutor' },
  { value: 'PREGUNTAS', label: 'Preguntas' },
  { value: 'RECURSOS', label: 'Recursos' },
];

export type TutorReferenceKind = 'dictionary' | 'culture' | 'camera';

export interface TutorReferenceCard {
  id: string;
  kind: TutorReferenceKind;
  title: string;
  subtitle: string;
  href: string;
}

export interface TutorDemoReply {
  text: string;
  references: readonly TutorReferenceCard[];
}

export interface TutorSuggestion {
  id: string;
  question: string;
  reply: TutorDemoReply;
}

export const TUTOR_UNAVAILABLE_REPLY =
  'El Tutor LSN no está disponible en este momento. Intenta más tarde o revisa Preguntas y Recursos.';

export const TUTOR_SUPPORT_LINE =
  'Resuelve dudas sobre señas, cultura e instituciones. No guarda tus conversaciones.';

export const TUTOR_OFFLINE_LINE = 'Necesitas internet para usar el Tutor';

export const TUTOR_OFFLINE_REPLY =
  'No tienes conexión a internet en este momento. Puedes consultar Preguntas y Recursos sin conexión.';

export const TUTOR_GUEST_LINE =
  'Inicia sesión con tu cuenta para preguntar al Tutor. Preguntas y Recursos siguen disponibles.';

export const TUTOR_GUEST_REPLY =
  'El Tutor en línea está disponible para usuarios con cuenta. Inicia sesión o revisa Preguntas y Recursos.';

export const TUTOR_RATE_LIMIT_REPLY =
  'El Tutor alcanzó el límite temporal de consultas. Intenta en unos minutos o revisa Preguntas.';

export const TUTOR_LOADING_LINE = 'Consultando fuentes verificadas de EnSeñas...';

export const TUTOR_PRIVACY_LINE = 'Evita escribir datos personales.';

export const TUTOR_INPUT_PLACEHOLDER = 'Escribe tu duda sobre LSN...';

export const TUTOR_INPUT_MAX_LENGTH = 500;
export const TUTOR_INPUT_COUNTER_THRESHOLD = 400;

export const TUTOR_RESOURCE_UNAVAILABLE_MESSAGE =
  'Este recurso estará disponible próximamente.';

const HOLA_SIGN_ID = '20000000-0000-4000-8000-000000000005';
const SALUDOS_CATEGORY_ID = '10000000-0000-4000-8000-000000000003';

export const TUTOR_SUGGESTIONS: readonly TutorSuggestion[] = [
  {
    id: 'sugerencia-hola',
    question: '¿Cómo se dice HOLA?',
    reply: {
      text: 'En LSN, HOLA se forma con la mano abierta y los dedos juntos cerca de la sien, con un movimiento corto hacia adelante. Revisa la ficha para ver la configuración completa y practica frente a la cámara.',
      references: [
        {
          id: 'ref-hola-diccionario',
          kind: 'dictionary',
          title: 'Diccionario: HOLA',
          subtitle: 'Configuración de mano y demostración',
          href: `/dictionary/sign/${HOLA_SIGN_ID}`,
        },
        {
          id: 'ref-hola-camara',
          kind: 'camera',
          title: 'Practicar con cámara',
          subtitle: 'Práctica guiada de HOLA',
          href: `/practice/camera?mode=sign&senaId=${HOLA_SIGN_ID}&categoryId=${SALUDOS_CATEGORY_ID}&glosa=HOLA`,
        },
      ],
    },
  },
  {
    id: 'sugerencia-ley-675',
    question: '¿Qué es la Ley 675?',
    reply: {
      text: 'La Ley N.° 675 reconoce el Lenguaje de Señas Nicaragüense como idioma oficial de la comunidad Sorda y promueve su enseñanza y difusión.',
      references: [
        {
          id: 'ref-leyes-cultura',
          kind: 'culture',
          title: 'Cultura: Leyes',
          subtitle: 'Ley N.° 675 y Ley N.° 763',
          href: '/community/article/leyes',
        },
      ],
    },
  },
  {
    id: 'sugerencia-aprender-lsn',
    question: '¿Dónde puedo estudiar LSN?',
    reply: {
      text: 'Puedes empezar en la app con el Diccionario y las prácticas guiadas. También puedes revisar el Mapa para conocer asociaciones y escuelas de apoyo.',
      references: [
        {
          id: 'ref-aprender-camara',
          kind: 'camera',
          title: 'Practicar con cámara',
          subtitle: 'Empieza con saludos básicos',
          href: `/practice/camera?mode=category&categoryId=${SALUDOS_CATEGORY_ID}`,
        },
        {
          id: 'ref-aprender-cultura',
          kind: 'culture',
          title: 'Cultura: Historia del LSN',
          subtitle: 'Conoce cómo nació el LSN',
          href: '/community/article/historia-del-lsn',
        },
      ],
    },
  },
];

export const FALLBACK_FAQ: readonly PreguntaFrecuente[] = [
  {
    id: '50000000-0000-4000-8000-000000000001',
    tema: 'Uso de la aplicación',
    pregunta: '¿EnSeñas funciona sin conexión a internet?',
    respuesta:
      'Sí. El diccionario visual, los 6 minijuegos sin cámara, la cámara didáctica IA, el lector cultural con quiz y el mapa local funcionan al 100 % sin internet. Solo el Foro en vivo, la sincronización de cuenta y el Tutor LSN requieren conexión.',
    sena_id: null,
    articulo_id: null,
    institucion_id: null,
    recurso_id: '60000000-0000-4000-8000-000000000001',
    orden: 1,
    activo: true,
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
  },
  {
    id: '50000000-0000-4000-8000-000000000002',
    tema: 'Cámara y privacidad',
    pregunta: '¿La aplicación graba o sube videos cuando practico con la cámara?',
    respuesta:
      'No. Todo el procesamiento se realiza en la memoria del teléfono mediante 21 puntos clave de la mano. Nunca grabamos, guardamos ni subimos fotos ni videos a internet.',
    sena_id: null,
    articulo_id: null,
    institucion_id: null,
    recurso_id: null,
    orden: 2,
    activo: true,
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
  },
];

export const FALLBACK_RESOURCES: readonly Recurso[] = [
  {
    id: '60000000-0000-4000-8000-000000000001',
    slug: 'guia-introductoria-lsn',
    titulo: 'Guía introductoria al Lenguaje de Señas Nicaragüense',
    descripcion:
      'Material referencial de apoyo sobre cultura Sorda, trato respetuoso y primeros pasos en LSN.',
    tipo_recurso: 'DOCUMENTO',
    storage_path: null,
    url_externa: null,
    es_local_bundle: true,
    tamano_bytes: null,
    orden: 1,
    activo: true,
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
  },
];

const RESOURCE_SHORT_SUBTITLES: Readonly<Record<string, string>> = {
  'guia-introductoria-lsn': 'Guía básica de apoyo · PDF',
};

function getRealResourceFormatLabel(resource: Recurso): string {
  const mime =
    typeof resource.mime_type === 'string'
      ? resource.mime_type.split(';')[0]?.trim().toLowerCase() ?? ''
      : '';
  if (mime === 'application/pdf') return 'PDF';
  if (mime.startsWith('image/')) return 'Imagen';
  if (mime.startsWith('video/')) return 'Video';
  if (mime === 'text/plain') return 'Texto';

  const source = (resource.storage_path ?? resource.url_externa ?? '')
    .trim()
    .toLowerCase()
    .split('?')[0] ?? '';
  if (source.endsWith('.pdf')) return 'PDF';
  if (source.endsWith('.webp') || source.endsWith('.png') || source.endsWith('.jpg') || source.endsWith('.jpeg')) {
    return 'Imagen';
  }
  if (source.endsWith('.mp4')) return 'Video';
  if (source.endsWith('.txt')) return 'Texto';

  switch (resource.tipo_recurso) {
    case 'IMAGEN':
      return 'Imagen';
    case 'VIDEO':
      return 'Video';
    case 'ENLACE':
      return 'Enlace web';
    case 'DOCUMENTO':
      return 'Documento';
    default:
      return 'Material';
  }
}

export function getTutorResourceSubtitle(resource: Recurso): string {
  const custom = RESOURCE_SHORT_SUBTITLES[resource.slug];
  if (custom) return custom;
  const formatLabel = getRealResourceFormatLabel(resource);
  const rawDescription =
    typeof resource.descripcion === 'string' ? resource.descripcion.trim() : '';
  const shortDescription = rawDescription
    .split('.')
    .map((part) => part.trim())
    .find((part) => part.length > 0);
  if (shortDescription) {
    return `${shortDescription} · ${formatLabel}`;
  }
  return `Material de apoyo · ${formatLabel}`;
}

export function resolveTutorSubtabParam(
  raw: string | undefined,
): TutorResourcesTab {
  if (!raw) return 'TUTOR';
  const upper = raw.trim().toUpperCase();
  if (upper === 'PREGUNTAS' || upper === 'FAQ') return 'PREGUNTAS';
  if (upper === 'RECURSOS' || upper === 'RESOURCES') return 'RECURSOS';
  return 'TUTOR';
}

export function mapTutorCardsToReferences(
  cards: readonly TutorCardLink[],
): TutorReferenceCard[] {
  const mapped: TutorReferenceCard[] = [];

  for (const card of cards) {
    if (mapped.length >= 2) break;
    if (!card || !card.id || !card.label) continue;

    if (card.type === 'camara' && card.soportaCamara !== false) {
      mapped.push({
        id: `tutor-camara-${card.id}`,
        kind: 'camera',
        title: card.label,
        subtitle: card.subtitle ?? 'Práctica guiada con cámara',
        href: `/practice/camera?mode=sign&senaId=${encodeURIComponent(card.id)}`,
      });
      continue;
    }

    if (card.type === 'sena' || card.type === 'camara') {
      mapped.push({
        id: `tutor-sena-${card.id}`,
        kind: 'dictionary',
        title: card.label,
        subtitle: card.subtitle ?? 'Ver ficha completa en Diccionario',
        href: `/dictionary/sign/${encodeURIComponent(card.id)}`,
      });
      continue;
    }

    if (card.type === 'articulo') {
      mapped.push({
        id: `tutor-articulo-${card.id}`,
        kind: 'culture',
        title: card.label,
        subtitle: card.subtitle ?? 'Lectura en Cultura',
        href: `/community/article/${encodeURIComponent(card.id)}`,
      });
      continue;
    }

    if (card.type === 'institucion') {
      mapped.push({
        id: `tutor-institucion-${card.id}`,
        kind: 'culture',
        title: card.label,
        subtitle: card.subtitle ?? 'Ver en Mapa y directorio',
        href: '/(tabs)/community?section=mapa',
      });
      continue;
    }

    if (card.type === 'recurso') {
      mapped.push({
        id: `tutor-recurso-${card.id}`,
        kind: 'culture',
        title: card.label,
        subtitle: card.subtitle ?? 'Ver en Recursos',
        href: '/(tabs)/community?section=tutor&subtab=RECURSOS',
      });
    }
  }

  return mapped;
}

export function isTutorResourceAvailableLocally(resource: Recurso): boolean {
  const storagePath =
    typeof resource.storage_path === 'string' ? resource.storage_path.trim() : '';
  return Boolean(resource.es_local_bundle && storagePath.length > 0);
}
