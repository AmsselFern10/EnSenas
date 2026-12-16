/**
 * Normaliza cadenas para búsqueda local instantánea (< 100 ms), insensible a tildes y mayúsculas.
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
