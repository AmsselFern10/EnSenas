import { assertEquals } from 'jsr:@std/assert@1';
import {
  normalizeMediaGlosaKey,
  resolveGlosaMatches,
  type SenaGlosaOption,
} from './mediaBatchRules.ts';

Deno.test('multimedia: normaliza glosa de archivo ignorando tildes, espacios y guiones bajos', () => {
  assertEquals(normalizeMediaGlosaKey('  buenos_días  '), 'BUENOS DIAS');
  assertEquals(normalizeMediaGlosaKey('letra-a'), 'LETRA A');
  assertEquals(normalizeMediaGlosaKey('AÑOS'), 'ANOS');
  assertEquals(normalizeMediaGlosaKey('buenos__dias'), 'BUENOS DIAS');
});

Deno.test('multimedia: empareja glosas existentes y devuelve null explícito para archivos sin coincidencia', () => {
  const senas: SenaGlosaOption[] = [
    {
      id: '11111111-1111-1111-1111-111111111111',
      glosa: 'BUENOS DIAS',
      nombre_comun: 'Buenos días',
      categoria_id: 'cat-1',
      activo: true,
    },
    {
      id: '22222222-2222-2222-2222-222222222222',
      glosa: 'LETRA A',
      nombre_comun: 'Letra A',
      categoria_id: 'cat-2',
      activo: true,
    },
  ];
  const categories = new Map([
    ['cat-1', 'Saludos y normas de cortesía'],
    ['cat-2', 'Alfabeto'],
  ]);
  const result = resolveGlosaMatches(
    ['buenos_dias', 'LETRA_A', 'GLOSA INEXISTENTE'],
    senas,
    categories,
  );
  assertEquals(result.coincidencias['BUENOS DIAS']?.sena_id, senas[0]!.id);
  assertEquals(
    result.coincidencias['BUENOS DIAS']?.categoria_nombre,
    'Saludos y normas de cortesía',
  );
  assertEquals(result.coincidencias['LETRA A']?.sena_id, senas[1]!.id);
  assertEquals(result.coincidencias['GLOSA INEXISTENTE'], null);
  assertEquals(result.ambiguos, []);
});

Deno.test('multimedia: marca como ambiguas las claves normalizadas que chocan entre dos señas', () => {
  const senas: SenaGlosaOption[] = [
    {
      id: '11111111-1111-1111-1111-111111111111',
      glosa: 'PAPA',
      nombre_comun: 'Papá',
      categoria_id: 'cat-1',
      activo: true,
    },
    {
      id: '22222222-2222-2222-2222-222222222222',
      glosa: 'PAPÁ',
      nombre_comun: 'Papa',
      categoria_id: 'cat-2',
      activo: true,
    },
  ];
  const result = resolveGlosaMatches(['papa'], senas, new Map());
  assertEquals(result.coincidencias.PAPA, null);
  assertEquals(result.ambiguos, ['PAPA']);
});
