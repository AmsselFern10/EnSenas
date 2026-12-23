import { assertEquals } from 'jsr:@std/assert@1';
import {
  SENA_IMPORT_COLUMN_KEYS,
  validateSignImportBatch,
  type ExistingSena,
  type ImportCategoria,
  type SignImportRowInput,
} from './tabularImport.ts';

const CATEGORIAS: ImportCategoria[] = [
  { id: '11111111-1111-1111-1111-111111111111', nombre: 'Saludos y normas de cortesía', activo: true },
  { id: '22222222-2222-2222-2222-222222222222', nombre: 'Alfabeto', activo: true },
  { id: '33333333-3333-3333-3333-333333333333', nombre: 'Categoría oculta', activo: false },
];

function makeRow(
  fila: number,
  overrides: Record<string, string> = {},
): SignImportRowInput {
  const base: Record<string, string> = {
    categoria: 'Saludos y normas de cortesía',
    glosa: 'BUENOS DIAS',
    nombre_comun: 'Buenos días',
    tipo: 'DINAMICA',
    configuracion_mano: 'Mano abierta con dedos juntos, palma al frente',
    punto_articulacion: 'Frente a la boca y el mentón',
    orientacion_palma: 'Palma hacia el frente',
    movimiento_trazo: 'Desplazamiento breve hacia abajo y afuera',
    definicion: 'Saludo cotidiano del Lenguaje de Señas Nicaragüense (LSN).',
    contexto_uso: 'Se usa al encontrarse con una persona Sorda por la mañana.',
    advertencia: '',
    orden_en_categoria: '',
    soporta_camara: 'SI',
    validada_en: '',
    activo: 'SI',
  };
  return { fila, valores: { ...base, ...overrides } };
}

function makeExisting(overrides: Partial<ExistingSena> = {}): ExistingSena {
  return {
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    categoria_id: CATEGORIAS[0]!.id,
    glosa: 'BUENOS DIAS',
    nombre_comun: 'Buenos días',
    tipo: 'DINAMICA',
    definicion: 'Definición anterior.',
    contexto_uso: 'Contexto anterior.',
    advertencia: null,
    configuracion_mano: 'Mano abierta con dedos juntos, palma al frente',
    punto_articulacion: 'Frente a la boca y el mentón',
    orientacion_palma: 'Palma hacia el frente',
    movimiento_trazo: 'Desplazamiento breve hacia abajo y afuera',
    orden_en_categoria: 1,
    soporta_camara: true,
    validada_en: null,
    activo: true,
    ...overrides,
  };
}

const TODAS_COLUMNAS = [...SENA_IMPORT_COLUMN_KEYS];

Deno.test('importación: rechaza términos socioculturales prohibidos en lote y no genera operación', () => {
  const result = validateSignImportBatch({
    filas: [
      makeRow(2, { definicion: 'Seña usada por sordomudos en el aula.' }),
      makeRow(3, {
        glosa: 'LETRA A',
        nombre_comun: 'Letra A',
        categoria: 'Alfabeto',
        tipo: 'ESTATICA',
      }),
    ],
    columnasPresentes: TODAS_COLUMNAS,
    categorias: CATEGORIAS,
    existentes: [],
    modoEscritura: 'SOLO_CREAR',
  });

  const first = result.filas[0]!;
  assertEquals(first.estado, 'error');
  assertEquals(first.accion, 'error');
  assertEquals(
    first.incidencias.some(
      (incident) =>
        incident.columna === 'definicion' && incident.motivo.includes('sordomudo'),
    ),
    true,
  );
  assertEquals(result.resumen.conErrores, 1);
  assertEquals(result.resumen.aCrear, 1);
  assertEquals(result.operaciones.length, 1);
  assertEquals(result.operaciones[0]!.glosa, 'LETRA A');
});

Deno.test('importación: exige «Sorda» con mayúscula y fechas reales', () => {
  const result = validateSignImportBatch({
    filas: [
      makeRow(2, {
        contexto_uso: 'Se usa en la comunidad sorda.',
        validada_en: '2026-02-31',
      }),
    ],
    columnasPresentes: TODAS_COLUMNAS,
    categorias: CATEGORIAS,
    existentes: [],
    modoEscritura: 'SOLO_CREAR',
  });
  const row = result.filas[0]!;
  assertEquals(row.estado, 'error');
  assertEquals(
    row.incidencias.some((i) => i.motivo.includes('«comunidad Sorda»')),
    true,
  );
  assertEquals(
    row.incidencias.some((i) => i.columna === 'validada_en'),
    true,
  );
});

Deno.test('importación: solo crear rechaza glosa existente; actualizar por glosa genera cambios', () => {
  const existing = makeExisting({
    contexto_uso: 'Se usa al encontrarse con una persona Sorda por la mañana.',
  });

  const createOnly = validateSignImportBatch({
    filas: [makeRow(2, { definicion: 'Definición nueva.' })],
    columnasPresentes: TODAS_COLUMNAS,
    categorias: CATEGORIAS,
    existentes: [existing],
    modoEscritura: 'SOLO_CREAR',
  });
  assertEquals(createOnly.filas[0]!.estado, 'error');
  assertEquals(createOnly.resumen.aActualizar, 0);
  assertEquals(createOnly.operaciones.length, 0);

  const updateMode = validateSignImportBatch({
    filas: [makeRow(2, { definicion: 'Definición nueva.' })],
    columnasPresentes: TODAS_COLUMNAS,
    categorias: CATEGORIAS,
    existentes: [existing],
    modoEscritura: 'ACTUALIZAR_POR_GLOSA',
  });
  assertEquals(updateMode.filas[0]!.estado, 'valida');
  assertEquals(updateMode.filas[0]!.accion, 'actualizar');
  assertEquals(updateMode.filas[0]!.campos_actualizar, ['definicion']);
  assertEquals(updateMode.resumen.aActualizar, 1);
  assertEquals(updateMode.resumen.camposActualizados.definicion, 1);
  assertEquals(updateMode.operaciones.length, 1);
  assertEquals(updateMode.operaciones[0]!.accion, 'actualizar');
  assertEquals(updateMode.operaciones[0]!.sena_id, existing.id);
  assertEquals(updateMode.operaciones[0]!.definicion, 'Definición nueva.');
});

Deno.test('importación: actualizar sin cambios no genera operación y columnas opcionales ausentes conservan valores', () => {
  const existing = makeExisting({
    definicion: 'Saludo cotidiano del Lenguaje de Señas Nicaragüense (LSN).',
    contexto_uso: 'Se usa al encontrarse con una persona Sorda por la mañana.',
  });
  const same = validateSignImportBatch({
    filas: [makeRow(2)],
    columnasPresentes: TODAS_COLUMNAS,
    categorias: CATEGORIAS,
    existentes: [existing],
    modoEscritura: 'ACTUALIZAR_POR_GLOSA',
  });
  assertEquals(same.filas[0]!.accion, 'sin_cambios');
  assertEquals(same.resumen.sinCambios, 1);
  assertEquals(same.resumen.aplicables, 0);
  assertEquals(same.operaciones.length, 0);

  const requiredOnly = TODAS_COLUMNAS.filter(
    (key) =>
      !['definicion', 'contexto_uso', 'advertencia', 'orden_en_categoria', 'soporta_camara', 'validada_en', 'activo'].includes(
        key,
      ),
  );
  const partial = validateSignImportBatch({
    filas: [
      {
        fila: 2,
        valores: {
          categoria: 'Saludos y normas de cortesía',
          glosa: 'BUENOS DIAS',
          nombre_comun: 'Buenos días',
          tipo: 'DINAMICA',
          configuracion_mano: 'Mano abierta con dedos juntos, palma al frente',
          punto_articulacion: 'Frente a la boca y el mentón',
          orientacion_palma: 'Palma hacia el frente',
          movimiento_trazo: 'Desplazamiento breve hacia abajo y afuera',
        },
      },
    ],
    columnasPresentes: requiredOnly,
    categorias: CATEGORIAS,
    existentes: [existing],
    modoEscritura: 'ACTUALIZAR_POR_GLOSA',
  });
  assertEquals(partial.filas[0]!.accion, 'sin_cambios');
  assertEquals(partial.filas[0]!.estado, 'valida');
});

Deno.test('importación: detecta duplicados de glosa/nombre dentro del lote y contra PostgreSQL', () => {
  const existing = makeExisting();
  const result = validateSignImportBatch({
    filas: [
      makeRow(2),
      makeRow(3),
      makeRow(4, {
        glosa: 'OTRA GLOSA',
        nombre_comun: 'Buenos días',
        categoria: 'Alfabeto',
      }),
    ],
    columnasPresentes: TODAS_COLUMNAS,
    categorias: CATEGORIAS,
    existentes: [
      existing,
      makeExisting({
        id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        categoria_id: CATEGORIAS[1]!.id,
        glosa: 'LETRA B',
        nombre_comun: 'Letra B',
      }),
    ],
    modoEscritura: 'SOLO_CREAR',
  });
  assertEquals(result.filas[0]!.estado, 'error'); // glosa ya existe en BD
  assertEquals(result.filas[1]!.estado, 'error'); // glosa repetida en archivo
  assertEquals(result.filas[2]!.estado, 'valida');
});

Deno.test('importación: asigna orden automático al final de la categoría y completa Stokoe', () => {
  const categoryId = CATEGORIAS[1]!.id;
  const result = validateSignImportBatch({
    filas: [
      makeRow(2, {
        categoria: 'Alfabeto',
        glosa: 'LETRA A',
        nombre_comun: 'Letra A',
        tipo: 'ESTATICA',
      }),
      makeRow(3, {
        categoria: 'Alfabeto',
        glosa: 'LETRA B',
        nombre_comun: 'Letra B',
        tipo: 'ESTATICA',
        configuracion_mano: '',
      }),
    ],
    columnasPresentes: TODAS_COLUMNAS,
    categorias: CATEGORIAS,
    existentes: [
      makeExisting({
        id: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
        categoria_id: categoryId,
        glosa: 'LETRA C',
        nombre_comun: 'Letra C',
        orden_en_categoria: 5,
      }),
    ],
    modoEscritura: 'SOLO_CREAR',
  });
  assertEquals(result.filas[0]!.estado, 'valida');
  assertEquals(result.operaciones[0]!.orden_en_categoria, 6);
  assertEquals(result.filas[1]!.estado, 'error');
  assertEquals(
    result.filas[1]!.incidencias.some((i) => i.columna === 'configuracion_mano'),
    true,
  );
});

Deno.test('importación: advierte categoría inactiva y cámara fuera de categorías oficiales', () => {
  const result = validateSignImportBatch({
    filas: [
      makeRow(2, {
        categoria: 'Categoría oculta',
        glosa: 'PRUEBA',
        nombre_comun: 'Prueba',
        soporta_camara: 'SI',
      }),
    ],
    columnasPresentes: TODAS_COLUMNAS,
    categorias: CATEGORIAS,
    existentes: [],
    modoEscritura: 'SOLO_CREAR',
  });
  const row = result.filas[0]!;
  assertEquals(row.estado, 'advertencia');
  assertEquals(row.accion, 'crear');
  assertEquals(
    row.incidencias.filter((i) => i.severidad === 'advertencia').length >= 2,
    true,
  );
});
