import { assertEquals } from 'jsr:@std/assert@1';
import {
  isAllowedMediaMimeForTipo,
  isCameraCategory,
  isOfficialBaseCategory,
  isValidSha256Hex,
  normalizeGlosa,
  parseLabelsText,
  sanitizePathSegment,
  validateSocioculturalText,
} from './catalogRules.ts';

Deno.test('catálogo: normaliza glosa en MAYÚSCULAS sostenidas y espacios', () => {
  assertEquals(normalizeGlosa('  letra   a  '), 'LETRA A');
  assertEquals(normalizeGlosa('Hoy / ahora'), 'HOY / AHORA');
});

Deno.test('categorías: clasifica oficiales base y de cámara', () => {
  assertEquals(isOfficialBaseCategory('Alfabeto'), true);
  assertEquals(isOfficialBaseCategory('colores'), false);
  assertEquals(isCameraCategory('Familia y personas'), true);
  assertEquals(isCameraCategory('Colores'), false);
});

Deno.test('léxico sociocultural: bloquea términos incorrectos y minúscula en Sorda', () => {
  const prohibited = validateSocioculturalText({
    definicion: 'Seña usada por sordomudos y personas mudas.',
  });
  assertEquals(prohibited.errors.length > 0, true);

  const lowercase = validateSocioculturalText({
    contexto_uso: 'Se usa en la comunidad sorda de Nicaragua.',
  });
  assertEquals(
    lowercase.errors.some((e) => e.includes('«comunidad Sorda»')),
    true,
  );

  const valid = validateSocioculturalText({
    definicion: 'Seña básica del Lenguaje de Señas Nicaragüense (LSN) usada por la comunidad Sorda.',
    contexto_uso: 'Ejemplo de uso en clase.',
  });
  assertEquals(valid.errors, []);
});

Deno.test('léxico sociocultural: advierte denominación genérica', () => {
  const result = validateSocioculturalText({
    definicion: 'Seña de lengua de señas para saludar.',
  });
  assertEquals(result.errors, []);
  assertEquals(result.warnings.length > 0, true);
});

Deno.test('etiquetas: valida archivo vacío, duplicados y listas válidas', () => {
  assertEquals(parseLabelsText('AZUL\nROJO\nVERDE').labels.length, 3);
  assertEquals(parseLabelsText('   ').errors.length > 0, true);
  assertEquals(parseLabelsText('HOLA\nhola').errors.length > 0, true);
});

Deno.test('multimedia: MIME por tipo, rutas y hash', () => {
  assertEquals(isAllowedMediaMimeForTipo('VIDEO', 'video/mp4'), true);
  assertEquals(isAllowedMediaMimeForTipo('VIDEO', 'image/png'), false);
  assertEquals(isAllowedMediaMimeForTipo('IMAGEN', 'image/webp'), true);
  assertEquals(isAllowedMediaMimeForTipo('IMAGEN', 'video/mp4'), false);
  assertEquals(sanitizePathSegment('Seña Nº 1 / A'), 'sena-n-1-a');
  assertEquals(isValidSha256Hex('a'.repeat(64)), true);
  assertEquals(isValidSha256Hex('A'.repeat(64)), false);
  assertEquals(isValidSha256Hex('abc'), false);
});
