/**
 * Reglas puras de validación para el Hito W3:
 *  - Contenidos y recursos: slugs, URLs HTTPS, quiz cultural, archivos R2.
 *  - Moderación del foro: máquina de estados (ELIMINADO terminal).
 *  - Usuarios: estados de cuenta.
 *
 * Se mantienen espejadas en el cliente React
 * (`ensenas-admin/src/features/contents/utils/contentRules.ts`) para
 * validación isomórfica; el servidor siempre revalida.
 */

export const ARTICULO_TIPOS = [
  'HISTORIA',
  'MARCO_LEGAL',
  'CONCEPTOS',
  'MITOS_REALIDADES',
  'CONVIVENCIA',
] as const;
export type ArticuloTipo = (typeof ARTICULO_TIPOS)[number];

export const INSTITUCION_TIPOS = [
  'ASOCIACION_SORDOS',
  'ESCUELA_ESPECIAL',
  'INSTITUCION_APOYO',
] as const;
export type InstitucionTipo = (typeof INSTITUCION_TIPOS)[number];

export const RECURSO_TIPOS = ['DOCUMENTO', 'IMAGEN', 'VIDEO', 'ENLACE'] as const;
export type RecursoTipo = (typeof RECURSO_TIPOS)[number];

export const MOTIVOS_REPORTE = [
  'LENGUAJE_OFENSIVO',
  'SPAM',
  'DESINFORMACION_LSN',
  'OTRO',
] as const;
export type MotivoReporte = (typeof MOTIVOS_REPORTE)[number];

export const FORO_ESTADOS = ['ACTIVO', 'OCULTO_PREVENTIVO', 'ELIMINADO'] as const;
export type ForoEstado = (typeof FORO_ESTADOS)[number];

export const ESTADOS_CUENTA = ['ACTIVO', 'SUSPENDIDO'] as const;
export type EstadoCuenta = (typeof ESTADOS_CUENTA)[number];

export const SLUG_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const RESOURCES_MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  'application/pdf': 'pdf',
  'image/webp': 'webp',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'video/mp4': 'mp4',
  'text/plain': 'txt',
};

export const RESOURCE_EXTENSIONS = ['pdf', 'webp', 'png', 'jpg', 'jpeg', 'mp4', 'txt'] as const;

export const MAX_QUIZ_QUESTIONS = 10;
export const MAX_QUIZ_OPTIONS = 6;

export function isValidSlug(value: string): boolean {
  return value.length >= 3 && value.length <= 60 && SLUG_REGEX.test(value);
}

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function isSafeHttpsUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || /[\s\u0000-\u001F]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      Boolean(parsed.hostname) &&
      parsed.hostname.includes('.')
    );
  } catch {
    return false;
  }
}

export function isSafeRelativeObjectPath(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('/')) return false;
  if (trimmed.includes('\\')) return false;
  if (/(^|\/)\.\.(\/|$)/.test(trimmed)) return false;
  if (/[\u0000-\u001F]/.test(trimmed)) return false;
  return true;
}

export function isValidResourceStoragePath(value: string): boolean {
  if (!isSafeRelativeObjectPath(value)) return false;
  return /^recursos\/[A-Za-z0-9-]+\.(pdf|webp|png|jpg|jpeg|mp4|txt)$/.test(value);
}

export interface QuizQuestion {
  pregunta: string;
  opciones: string[];
  indice_correcto: number;
  explicacion: string;
}

export interface QuizValidationResult {
  questions: QuizQuestion[] | null;
  errors: string[];
}

/**
 * Valida y normaliza el quiz cultural publicado en `articulos_culturales.quiz_jsonb`.
 * Formato móvil: `{ pregunta, opciones, indice_correcto, explicacion }`.
 */
export function validateQuizJsonb(raw: unknown): QuizValidationResult {
  if (raw === null || raw === undefined) {
    return { questions: null, errors: [] };
  }
  if (!Array.isArray(raw)) {
    return { questions: null, errors: ['El quiz debe ser un arreglo JSON o null.'] };
  }
  if (raw.length > MAX_QUIZ_QUESTIONS) {
    return {
      questions: null,
      errors: [`El quiz admite como máximo ${MAX_QUIZ_QUESTIONS} preguntas.`],
    };
  }

  const errors: string[] = [];
  const questions: QuizQuestion[] = [];

  raw.forEach((item, index) => {
    const number = index + 1;
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      errors.push(`Pregunta ${number}: debe ser un objeto JSON.`);
      return;
    }
    const record = item as Record<string, unknown>;
    const pregunta = typeof record.pregunta === 'string' ? record.pregunta.trim() : '';
    if (pregunta.length < 3 || pregunta.length > 300) {
      errors.push(`Pregunta ${number}: el texto debe tener entre 3 y 300 caracteres.`);
    }

    if (!Array.isArray(record.opciones)) {
      errors.push(`Pregunta ${number}: "opciones" debe ser un arreglo de textos.`);
      return;
    }
    const opciones = record.opciones.map((option) =>
      typeof option === 'string' ? option.trim() : '',
    );
    if (opciones.length < 2 || opciones.length > MAX_QUIZ_OPTIONS) {
      errors.push(`Pregunta ${number}: debe tener entre 2 y ${MAX_QUIZ_OPTIONS} opciones.`);
    }
    if (opciones.some((option) => option.length === 0 || option.length > 160)) {
      errors.push(`Pregunta ${number}: cada opción debe tener entre 1 y 160 caracteres.`);
    }
    const normalized = opciones.map((option) => option.toLowerCase());
    if (new Set(normalized).size !== normalized.length) {
      errors.push(`Pregunta ${number}: no se permiten opciones duplicadas.`);
    }

    const indice = record.indice_correcto;
    if (
      typeof indice !== 'number' ||
      !Number.isInteger(indice) ||
      indice < 0 ||
      indice >= opciones.length
    ) {
      errors.push(`Pregunta ${number}: "indice_correcto" debe apuntar a una opción válida.`);
    }

    const explicacion =
      typeof record.explicacion === 'string' ? record.explicacion.trim() : '';
    if (explicacion.length > 500) {
      errors.push(`Pregunta ${number}: la explicación supera 500 caracteres.`);
    }

    if (typeof indice === 'number' && Number.isInteger(indice) && explicacion.length >= 0) {
      questions.push({
        pregunta,
        opciones,
        indice_correcto: indice,
        explicacion,
      });
    }
  });

  if (errors.length > 0) {
    return { questions: null, errors };
  }
  return { questions: questions.length > 0 ? questions : null, errors: [] };
}

export function assertFaqSingleTarget(input: {
  sena_id?: string | null;
  articulo_id?: string | null;
  institucion_id?: string | null;
  recurso_id?: string | null;
}): boolean {
  const count = [
    input.sena_id,
    input.articulo_id,
    input.institucion_id,
    input.recurso_id,
  ].filter((value) => typeof value === 'string' && value.trim().length > 0).length;
  return count <= 1;
}

export function areCoordinatesValid(
  latitud: number | null | undefined,
  longitud: number | null | undefined,
): boolean {
  const hasLat = typeof latitud === 'number' && Number.isFinite(latitud);
  const hasLon = typeof longitud === 'number' && Number.isFinite(longitud);
  if (hasLat !== hasLon) return false;
  if (!hasLat && !hasLon) return true;
  if (latitud! < -90 || latitud! > 90 || longitud! < -180 || longitud! > 180) {
    return false;
  }
  // Rechaza "null island" (0,0) como en el CHECK de PostgreSQL.
  if (Math.abs(latitud!) < 0.000001 && Math.abs(longitud!) < 0.000001) {
    return false;
  }
  return true;
}

export function isAllowedModerationTransition(
  from: ForoEstado,
  to: ForoEstado,
): boolean {
  if (from === to) return false;
  if (from === 'ACTIVO') {
    return to === 'OCULTO_PREVENTIVO' || to === 'ELIMINADO';
  }
  if (from === 'OCULTO_PREVENTIVO') {
    return to === 'ACTIVO' || to === 'ELIMINADO';
  }
  // ELIMINADO es terminal.
  return false;
}

export function moderationActionsFor(state: ForoEstado): ForoEstado[] {
  switch (state) {
    case 'ACTIVO':
      return ['OCULTO_PREVENTIVO', 'ELIMINADO'];
    case 'OCULTO_PREVENTIVO':
      return ['ACTIVO', 'ELIMINADO'];
    case 'ELIMINADO':
      return [];
  }
}

/**
 * Normaliza saltos de línea doblemente escapados (`\\r\\n` o `\\n` literales)
 * a saltos de línea reales `\n` sin alterar otros caracteres de Markdown.
 */
export function unescapeLiteralNewlines(input: string): string {
  if (!input.includes('\\n') && !input.includes('\\r')) {
    return input.replace(/\r\n/g, '\n');
  }
  return input
    .replace(/\r\n/g, '\n')
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n');
}
