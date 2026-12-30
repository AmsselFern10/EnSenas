/**
 * Reglas puras de validación del catálogo léxico, multimedia y modelos IA (W2).
 * Se mantienen espejadas en el cliente React
 * (`ensenas-admin/src/features/catalog/utils/catalogRules.ts`) para validación
 * isomórfica; el servidor siempre revalida.
 */

export const BASE_CATEGORY_NAMES = [
  'Configuración de la mano',
  'Alfabeto',
  'Números',
  'Saludos y normas de cortesía',
  'Familia y personas',
  'Estados de ánimo',
  'Tiempo y días',
] as const;

export const COMPLEMENTARY_CATEGORY_NAMES = [
  'Lugares',
  'Colores',
  'Transporte',
  'Aula',
] as const;

export const CAMERA_CATEGORY_NAMES = [
  'Alfabeto',
  'Números',
  'Familia y personas',
  'Estados de ánimo',
  'Saludos y normas de cortesía',
] as const;

export const CATEGORIA_GRUPOS = ['BASICAS', 'INTERACCION', 'ENTORNO'] as const;
export type CategoriaGrupo = (typeof CATEGORIA_GRUPOS)[number];
export const SENA_TIPOS = ['ESTATICA', 'DINAMICA'] as const;
export type SenaTipo = (typeof SENA_TIPOS)[number];
export const MEDIA_TIPOS = ['VIDEO', 'AVATAR', 'IMAGEN'] as const;
export type MediaTipo = (typeof MEDIA_TIPOS)[number];
export const MODELO_TIPOS_ESPECIALIZADOS = [
  'ESTATICO_ALFABETO',
  'ESTATICO_NUMEROS',
  'DINAMICO',
  'CORTESIA_CUERPO',
] as const;
export const MODELO_TIPOS = [
  ...MODELO_TIPOS_ESPECIALIZADOS,
  'ESTATICO',
] as const;
export type ModeloTipoEspecializado =
  (typeof MODELO_TIPOS_ESPECIALIZADOS)[number];
export type ModeloTipo = (typeof MODELO_TIPOS)[number];

export const MAX_MEDIA_BYTES = 15_728_640;
export const MAX_MODEL_BYTES = 10_485_760;
export const MAX_RESOURCES_BYTES = 15_728_640;
export const MAX_LABELS_BYTES = 1_048_576;
/** Cuota gratuita compartida de Cloudflare R2 (10 GiB). */
export const R2_FREE_TIER_QUOTA_BYTES = 10 * 1024 * 1024 * 1024;
export const MEDIA_BUCKET = 'senas-media';
export const MODEL_BUCKET = 'modelos-ia';
export const RESOURCES_BUCKET = 'recursos';

export const MEDIA_MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  'video/mp4': 'mp4',
  'image/webp': 'webp',
  'image/png': 'png',
};

export const MODEL_MIME_ALLOWED: readonly string[] = [
  'application/octet-stream',
  'application/x-tflite',
  'text/plain',
];

export const LABELS_MIME_ALLOWED: readonly string[] = [
  'text/plain',
  'application/octet-stream',
];

export const MODEL_VERSION_REGEX = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
export const SHA256_HEX_REGEX = /^[a-f0-9]{64}$/;

export function normalizeComparableText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function isOfficialBaseCategory(nombre: string): boolean {
  const target = normalizeComparableText(nombre);
  return BASE_CATEGORY_NAMES.some(
    (base) => normalizeComparableText(base) === target,
  );
}

export function isComplementaryCategory(nombre: string): boolean {
  const target = normalizeComparableText(nombre);
  return COMPLEMENTARY_CATEGORY_NAMES.some(
    (comp) => normalizeComparableText(comp) === target,
  );
}

export function isCameraCategory(nombre: string): boolean {
  const target = normalizeComparableText(nombre);
  return CAMERA_CATEGORY_NAMES.some(
    (camera) => normalizeComparableText(camera) === target,
  );
}

export function normalizeGlosa(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toUpperCase();
}

export function isAllowedMediaMimeForTipo(
  tipo: MediaTipo,
  mimeType: string,
): boolean {
  const mime = mimeType.trim().toLowerCase();
  if (tipo === 'IMAGEN') return mime === 'image/webp' || mime === 'image/png';
  return mime === 'video/mp4';
}

export function isAllowedPosterMime(mimeType: string): boolean {
  const mime = mimeType.trim().toLowerCase();
  return mime === 'image/webp' || mime === 'image/png';
}

export function sanitizePathSegment(value: string): string {
  return (
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'item'
  );
}

export function isValidSha256Hex(value: string): boolean {
  return SHA256_HEX_REGEX.test(value);
}

export interface SocioculturalValidation {
  errors: string[];
  warnings: string[];
}

interface ProhibitedTerm {
  pattern: RegExp;
  label: string;
}

const PROHIBITED_TERMS: readonly ProhibitedTerm[] = [
  { pattern: /\bsordomud[oa]s?\b/i, label: '«sordomudo/a»' },
  { pattern: /\bmud[oa]s?\b/i, label: '«mudo/a»' },
  {
    pattern: /\bdiscapacitad[oa]s?\s+auditiv[oa]s?\b/i,
    label: '«discapacitado/a auditivo/a»',
  },
  { pattern: /\blengua\s+universal\b/i, label: '«lengua universal»' },
];

const LOWERCASE_SORDA_PATTERNS: readonly RegExp[] = [
  /\bcomunidad\s+sorda\b/,
  /\bComunidad\s+sorda\b/,
  /\bpersonas?\s+sorda(?:s)?\b/,
  /\bPersonas?\s+sorda(?:s)?\b/,
];

export interface SocioculturalFields {
  definicion?: string | null;
  contexto_uso?: string | null;
  advertencia?: string | null;
}

export function validateSocioculturalText(
  input: SocioculturalFields,
): SocioculturalValidation {
  const errors: string[] = [];
  const warnings: string[] = [];

  const fields: Array<[string, string | null | undefined]> = [
    ['definición', input.definicion],
    ['ejemplo de uso', input.contexto_uso],
    ['advertencia', input.advertencia],
  ];

  for (const [label, raw] of fields) {
    const text = (raw ?? '').trim();
    if (!text) continue;

    for (const term of PROHIBITED_TERMS) {
      if (term.pattern.test(text)) {
        errors.push(
          `El campo ${label} contiene un término no permitido (${term.label}). Usa «persona Sorda», «comunidad Sorda» y «Lenguaje de Señas Nicaragüense (LSN)».`,
        );
      }
    }

    for (const pattern of LOWERCASE_SORDA_PATTERNS) {
      if (pattern.test(text)) {
        errors.push(
          `En ${label}, escribe «comunidad Sorda» y «persona Sorda» con «S» mayúscula.`,
        );
        break;
      }
    }

    if (
      /\blengua\s+de\s+señas\b/i.test(text) &&
      !/\bLSN\b/.test(text) &&
      !/\bLenguaje de Señas Nicaragüense\b/.test(text)
    ) {
      warnings.push(
        `En ${label}, considera usar la denominación oficial «Lenguaje de Señas Nicaragüense (LSN)».`,
      );
    }

    if (/\bminusval[ií]a\b|\binv[aá]lid[oa]s?\b/i.test(text)) {
      warnings.push(
        `En ${label}, evita términos peyorativos; usa «persona con discapacidad» o «persona Sorda».`,
      );
    }
  }

  return {
    errors: Array.from(new Set(errors)),
    warnings: Array.from(new Set(warnings)),
  };
}

export interface LabelsParseResult {
  labels: string[];
  errors: string[];
}

export function parseLabelsText(text: string): LabelsParseResult {
  const errors: string[] = [];
  const labels = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (labels.length === 0) {
    errors.push('El archivo de etiquetas está vacío.');
  }
  if (labels.length > 500) {
    errors.push('El archivo de etiquetas supera el máximo de 500 clases.');
  }
  const seen = new Set<string>();
  for (const label of labels) {
    if (label.length > 80) {
      errors.push('Cada etiqueta debe tener como máximo 80 caracteres.');
      break;
    }
    const key = normalizeComparableText(label);
    if (seen.has(key)) {
      errors.push(`Etiqueta duplicada en el archivo: «${label}».`);
      break;
    }
    seen.add(key);
  }
  return { labels, errors };
}
