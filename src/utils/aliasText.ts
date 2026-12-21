import { AUTH_LIMITS } from '@/core/constants';

const CONTROL_OR_ZERO_WIDTH_PATTERN = /[\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g;

/**
 * Limpia caracteres de control e invisibles (zero-width) y normaliza espacios
 * para evitar alias visualmente vacíos o con caracteres no imprimibles.
 */
export function normalizeAliasText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(CONTROL_OR_ZERO_WIDTH_PATTERN, '')
    .trim()
    .replace(/\s+/g, ' ');
}

export function normalizeAlias(alias: string): string {
  return normalizeAliasText(alias);
}

/**
 * Valida longitud del alias contra los límites oficiales de `AUTH_LIMITS`.
 */
export function validateAlias(alias: string): string | null {
  const clean = normalizeAlias(alias);
  if (!clean) {
    return 'Escribe tu nombre o alias para identificarte.';
  }
  if (clean.length < AUTH_LIMITS.aliasMinLength) {
    return `Tu nombre o alias debe tener al menos ${AUTH_LIMITS.aliasMinLength} caracteres.`;
  }
  if (clean.length > AUTH_LIMITS.aliasMaxLength) {
    return `Tu nombre o alias no puede superar los ${AUTH_LIMITS.aliasMaxLength} caracteres.`;
  }
  return null;
}
