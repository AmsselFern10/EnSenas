export type CommunityPortalSectionKey =
  | 'CULTURA'
  | 'FORO'
  | 'MAPA'
  | 'TUTOR_RECURSOS';

export interface CommunityPortalSectionDefinition {
  key: CommunityPortalSectionKey;
  label: string;
  title: string;
  message: string;
  bullets: readonly string[];
}

export function resolveCommunitySectionParam(
  raw?: string | null,
): CommunityPortalSectionKey {
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  switch (normalized) {
    case 'foro':
      return 'FORO';
    case 'mapa':
      return 'MAPA';
    case 'ayuda':
    case 'tutor':
    case 'tutor_recursos':
    case 'recursos':
      return 'TUTOR_RECURSOS';
    case 'cultura':
    default:
      return 'CULTURA';
  }
}

/**
 * Los 4 bloques oficiales del Portal de Comunidad (4.0):
 * Cultura, Foro, Mapa y Ayuda (Tutor LSN + Preguntas + Recursos).
 */
export const COMMUNITY_PORTAL_SECTIONS: readonly CommunityPortalSectionDefinition[] = [
  {
    key: 'CULTURA',
    label: 'Cultura',
    title: 'Explora Cultura',
    message: 'Historia, leyes y convivencia para comunicarnos con respeto.',
    bullets: [],
  },
  {
    key: 'FORO',
    label: 'Foro',
    title: 'Foro comunitario',
    message:
      'Comparte dudas de señas, consejos de estudio y experiencias con otros estudiantes de la comunidad.',
    bullets: [
      'Publicaciones y respuestas organizadas por tema',
      'Reacciones y reportes para cuidar la convivencia',
      'Lectura disponible incluso sin conexión',
    ],
  },
  {
    key: 'MAPA',
    label: 'Mapa',
    title: 'Mapa de apoyo',
    message:
      'Explora asociaciones de personas Sordas, escuelas y centros de apoyo en todo el país, incluso sin conexión.',
    bullets: [
      'Escuelas de LSN e instituciones de apoyo',
      'Ubicación y canales digitales oficiales',
      'Acceso directo a Google Maps desde cada ficha',
    ],
  },
  {
    key: 'TUTOR_RECURSOS',
    label: 'Ayuda',
    title: 'Ayuda',
    message:
      'El Tutor LSN está disponible en línea para tu cuenta. Preguntas frecuentes y Recursos funcionan también sin conexión.',
    bullets: [
      'Preguntas frecuentes y guías en PDF',
      'Tarjetas tocables hacia el Diccionario y Cultura',
      'Aviso claro cuando no haya conexión',
    ],
  },
];

export function getCommunityPortalSection(
  key: CommunityPortalSectionKey,
): CommunityPortalSectionDefinition {
  return (
    COMMUNITY_PORTAL_SECTIONS.find((section) => section.key === key) ??
    COMMUNITY_PORTAL_SECTIONS[0]
  );
}
