/**
 * Reglas puras de importación tabular masiva del catálogo LSN.
 * El servidor siempre revalida cada fila; el cliente nunca escribe directamente.
 */

import {
  isCameraCategory,
  normalizeComparableText,
  normalizeGlosa,
  validateSocioculturalText,
  type SenaTipo,
} from './catalogRules.ts';

export const MAX_SIGN_IMPORT_ROWS = 150;

export const SIGN_IMPORT_WRITE_MODES = [
  'SOLO_CREAR',
  'ACTUALIZAR_POR_GLOSA',
] as const;
export type SignImportWriteMode = (typeof SIGN_IMPORT_WRITE_MODES)[number];

export const SIGN_IMPORT_POLICIES = ['TODO_O_NADA', 'SOLO_VALIDAS'] as const;
export type SignImportPolicy = (typeof SIGN_IMPORT_POLICIES)[number];

export type SignImportColumnKey =
  | 'categoria'
  | 'glosa'
  | 'nombre_comun'
  | 'tipo'
  | 'configuracion_mano'
  | 'punto_articulacion'
  | 'orientacion_palma'
  | 'movimiento_trazo'
  | 'definicion'
  | 'contexto_uso'
  | 'advertencia'
  | 'orden_en_categoria'
  | 'soporta_camara'
  | 'validada_en'
  | 'activo';

export interface SignImportColumn {
  key: SignImportColumnKey;
  label: string;
  required: boolean;
  maxLength?: number;
  example: string;
  allowed?: string;
}

export const SENA_IMPORT_COLUMNS: readonly SignImportColumn[] = [
  {
    key: 'categoria',
    label: 'Categoría',
    required: true,
    maxLength: 60,
    example: 'Saludos y normas de cortesía',
  },
  {
    key: 'glosa',
    label: 'Glosa',
    required: true,
    maxLength: 60,
    example: 'BUENOS DIAS',
  },
  {
    key: 'nombre_comun',
    label: 'Nombre común',
    required: true,
    maxLength: 80,
    example: 'Buenos días',
  },
  {
    key: 'tipo',
    label: 'Tipo de seña',
    required: true,
    allowed: 'ESTATICA / DINAMICA',
    example: 'DINAMICA',
  },
  {
    key: 'configuracion_mano',
    label: 'Configuración de la mano',
    required: true,
    maxLength: 80,
    example: 'Mano abierta con dedos juntos, palma al frente',
  },
  {
    key: 'punto_articulacion',
    label: 'Punto de articulación',
    required: true,
    maxLength: 80,
    example: 'Frente a la boca y el mentón',
  },
  {
    key: 'orientacion_palma',
    label: 'Orientación de la palma',
    required: true,
    maxLength: 80,
    example: 'Palma hacia el frente',
  },
  {
    key: 'movimiento_trazo',
    label: 'Movimiento / trazo',
    required: true,
    maxLength: 120,
    example: 'Desplazamiento breve hacia abajo y afuera',
  },
  {
    key: 'definicion',
    label: 'Definición didáctica',
    required: false,
    maxLength: 2000,
    example: 'Saludo cotidiano del Lenguaje de Señas Nicaragüense (LSN).',
  },
  {
    key: 'contexto_uso',
    label: 'Contexto de uso',
    required: false,
    maxLength: 1000,
    example: 'Se usa al encontrarse con una persona Sorda por la mañana.',
  },
  {
    key: 'advertencia',
    label: 'Advertencia',
    required: false,
    maxLength: 500,
    example: '',
  },
  {
    key: 'orden_en_categoria',
    label: 'Orden en la categoría',
    required: false,
    allowed: 'Entero 0–32767; vacío = siguiente al final (crear) o conservar (actualizar)',
    example: '1',
  },
  {
    key: 'soporta_camara',
    label: 'Soporta cámara',
    required: false,
    allowed: 'SI / NO (vacío = NO)',
    example: 'SI',
  },
  {
    key: 'validada_en',
    label: 'Fecha de validación',
    required: false,
    allowed: 'YYYY-MM-DD o vacío',
    example: '',
  },
  {
    key: 'activo',
    label: 'Visible',
    required: false,
    allowed: 'SI / NO (vacío = SI)',
    example: 'SI',
  },
] as const;

export const SENA_IMPORT_COLUMN_KEYS: readonly SignImportColumnKey[] =
  SENA_IMPORT_COLUMNS.map((column) => column.key);

export const SENA_IMPORT_REQUIRED_KEYS: readonly SignImportColumnKey[] =
  SENA_IMPORT_COLUMNS.filter((column) => column.required).map(
    (column) => column.key,
  );

export interface ImportCategoria {
  id: string;
  nombre: string;
  activo: boolean;
}

export interface ExistingSena {
  id: string;
  categoria_id: string;
  glosa: string;
  nombre_comun: string;
  tipo: string;
  definicion: string | null;
  contexto_uso: string | null;
  advertencia: string | null;
  configuracion_mano: string;
  punto_articulacion: string;
  orientacion_palma: string;
  movimiento_trazo: string;
  orden_en_categoria: number;
  soporta_camara: boolean;
  validada_en: string | null;
  activo: boolean;
}

export interface SignImportRowInput {
  fila: number;
  valores: Record<string, string>;
}

export interface SignImportIncident {
  columna: string;
  motivo: string;
  severidad: 'error' | 'advertencia';
}

export type SignImportRowState = 'valida' | 'advertencia' | 'error';
export type SignImportRowAction =
  | 'crear'
  | 'actualizar'
  | 'sin_cambios'
  | 'error';

export interface SignImportRowResult {
  fila: number;
  glosa: string;
  categoria: string | null;
  estado: SignImportRowState;
  accion: SignImportRowAction;
  campos_actualizar: string[];
  incidencias: SignImportIncident[];
}

export interface SignImportOperation {
  fila: number;
  accion: 'crear' | 'actualizar';
  sena_id: string | null;
  categoria_id: string;
  glosa: string;
  nombre_comun: string;
  tipo: SenaTipo;
  definicion: string | null;
  contexto_uso: string | null;
  advertencia: string | null;
  configuracion_mano: string;
  punto_articulacion: string;
  orientacion_palma: string;
  movimiento_trazo: string;
  orden_en_categoria: number;
  soporta_camara: boolean;
  validada_en: string | null;
  activo: boolean;
}

export interface SignImportSummary {
  total: number;
  validas: number;
  conAdvertencias: number;
  conErrores: number;
  aCrear: number;
  aActualizar: number;
  sinCambios: number;
  aplicables: number;
  camposActualizados: Record<string, number>;
}

export interface SignImportValidationResult {
  resumen: SignImportSummary;
  filas: SignImportRowResult[];
  operaciones: SignImportOperation[];
}

interface ParsedRow {
  fila: number;
  glosa: string;
  matchedExisting: ExistingSena | null;
  categoria: ImportCategoria | null;
  nombreComun: string;
  tipo: SenaTipo | null;
  definicion: string | null;
  contextoUso: string | null;
  advertencia: string | null;
  configuracionMano: string;
  puntoArticulacion: string;
  orientacionPalma: string;
  movimientoTrazo: string;
  ordenRaw: number | null;
  orden: number;
  soportaCamara: boolean;
  validadaEn: string | null;
  activo: boolean;
  incidencias: SignImportIncident[];
}

export function isValidIsoDateStrict(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function parseBooleanSiNo(
  raw: string,
): { ok: true; value: boolean } | { ok: false } {
  const normalized = normalizeComparableText(raw);
  if (normalized === 'si' || normalized === 'true' || normalized === '1') {
    return { ok: true, value: true };
  }
  if (normalized === 'no' || normalized === 'false' || normalized === '0') {
    return { ok: true, value: false };
  }
  return { ok: false };
}

function addIncident(
  row: ParsedRow,
  columna: string,
  motivo: string,
  severidad: SignImportIncident['severidad'],
): void {
  const exists = row.incidencias.some(
    (item) =>
      item.columna === columna &&
      item.motivo === motivo &&
      item.severidad === severidad,
  );
  if (!exists) {
    row.incidencias.push({ columna, motivo, severidad });
  }
}

function compareField(
  label: string,
  before: unknown,
  after: unknown,
): string | null {
  const left = before === undefined ? null : before;
  const right = after === undefined ? null : after;
  if (left === right) return null;
  return label;
}

export function validateSignImportBatch(input: {
  filas: SignImportRowInput[];
  columnasPresentes: string[];
  categorias: ImportCategoria[];
  existentes: ExistingSena[];
  modoEscritura: SignImportWriteMode;
}): SignImportValidationResult {
  const columnas = new Set(input.columnasPresentes);
  const hasColumn = (key: SignImportColumnKey): boolean =>
    columnas.has(key);

  const categoriasPorNombre = new Map<string, ImportCategoria>();
  for (const categoria of input.categorias) {
    categoriasPorNombre.set(
      normalizeComparableText(categoria.nombre),
      categoria,
    );
  }

  const existentesPorGlosa = new Map<string, ExistingSena>();
  const existentesPorCategoriaNombre = new Map<string, ExistingSena[]>();
  const maxOrderByCategory = new Map<string, number>();
  for (const sena of input.existentes) {
    existentesPorGlosa.set(normalizeGlosa(sena.glosa), sena);
    const nombreKey = `${sena.categoria_id}|${normalizeComparableText(sena.nombre_comun)}`;
    const bucket = existentesPorCategoriaNombre.get(nombreKey) ?? [];
    bucket.push(sena);
    existentesPorCategoriaNombre.set(nombreKey, bucket);
    const maxOrder = maxOrderByCategory.get(sena.categoria_id) ?? 0;
    if (sena.orden_en_categoria > maxOrder) {
      maxOrderByCategory.set(sena.categoria_id, sena.orden_en_categoria);
    }
  }

  const parsedRows: ParsedRow[] = [];
  const seenGlosa = new Map<string, number>();
  const seenCategoryName = new Map<string, number>();

  for (const rawRow of input.filas) {
    const valueOf = (key: SignImportColumnKey): string =>
      rawRow.valores[key] ?? '';

    const parsed: ParsedRow = {
      fila: rawRow.fila,
      glosa: '',
      matchedExisting: null,
      categoria: null,
      nombreComun: '',
      tipo: null,
      definicion: null,
      contextoUso: null,
      advertencia: null,
      configuracionMano: '',
      puntoArticulacion: '',
      orientacionPalma: '',
      movimientoTrazo: '',
      ordenRaw: null,
      orden: 0,
      soportaCamara: false,
      validadaEn: null,
      activo: true,
      incidencias: [],
    };

    // --- Categoría ---
    const categoriaRaw = valueOf('categoria').trim();
    if (!categoriaRaw) {
      addIncident(parsed, 'categoria', 'La categoría es obligatoria.', 'error');
    } else {
      const categoria = categoriasPorNombre.get(normalizeComparableText(categoriaRaw)) ?? null;
      if (!categoria) {
        addIncident(
          parsed,
          'categoria',
          `La categoría «${categoriaRaw}» no existe. Usa los nombres exactos de la hoja «Referencia» de la plantilla.`,
          'error',
        );
      } else {
        parsed.categoria = categoria;
        if (!categoria.activo) {
          addIncident(
            parsed,
            'categoria',
            `La categoría «${categoria.nombre}» está inactiva; la seña quedará oculta en la app móvil hasta reactivarla.`,
            'advertencia',
          );
        }
      }
    }

    // --- Glosa ---
    const glosa = normalizeGlosa(valueOf('glosa'));
    parsed.glosa = glosa;
    if (!glosa) {
      addIncident(parsed, 'glosa', 'La glosa es obligatoria.', 'error');
    } else if (glosa.length > 60) {
      addIncident(
        parsed,
        'glosa',
        'La glosa normalizada supera 60 caracteres.',
        'error',
      );
    } else {
      const firstRow = seenGlosa.get(glosa);
      if (firstRow !== undefined) {
        addIncident(
          parsed,
          'glosa',
          `Glosa duplicada dentro del archivo: ya aparece en la fila ${firstRow}.`,
          'error',
        );
      } else {
        seenGlosa.set(glosa, parsed.fila);
      }
      const matched = existentesPorGlosa.get(glosa) ?? null;
      parsed.matchedExisting = matched;
      if (matched && input.modoEscritura === 'SOLO_CREAR') {
        addIncident(
          parsed,
          'glosa',
          `Ya existe la seña «${glosa}» en el catálogo. En modo «Solo crear nuevas» no se puede importar; usa «Crear nuevas y actualizar existentes por glosa».`,
          'error',
        );
      }
    }

    // --- Nombre común ---
    const nombreComun = valueOf('nombre_comun').trim();
    parsed.nombreComun = nombreComun;
    if (nombreComun.length < 2 || nombreComun.length > 80) {
      addIncident(
        parsed,
        'nombre_comun',
        'El nombre común debe tener entre 2 y 80 caracteres.',
        'error',
      );
    } else {
      const nombreKey = normalizeComparableText(nombreComun);
      if (parsed.categoria) {
        const batchKey = `${parsed.categoria.id}|${nombreKey}`;
        const firstRow = seenCategoryName.get(batchKey);
        if (firstRow !== undefined) {
          addIncident(
            parsed,
            'nombre_comun',
            `Nombre común duplicado dentro del archivo para la categoría «${parsed.categoria.nombre}» (fila ${firstRow}).`,
            'error',
          );
        } else {
          seenCategoryName.set(batchKey, parsed.fila);
        }
        const conflictos =
          existentesPorCategoriaNombre.get(batchKey)?.filter(
            (item) => item.id !== parsed.matchedExisting?.id,
          ) ?? [];
        const firstConflict = conflictos[0];
        if (firstConflict) {
          addIncident(
            parsed,
            'nombre_comun',
            `Ya existe en la categoría «${parsed.categoria.nombre}» la seña «${firstConflict.glosa}» con ese nombre común.`,
            'error',
          );
        }
      }
    }

    // --- Tipo ---
    const tipoRaw = valueOf('tipo').trim();
    const tipoNorm = normalizeComparableText(tipoRaw);
    if (tipoNorm === 'estatica') {
      parsed.tipo = 'ESTATICA';
    } else if (tipoNorm === 'dinamica') {
      parsed.tipo = 'DINAMICA';
    } else {
      addIncident(
        parsed,
        'tipo',
        'Usa ESTATICA o DINAMICA (sin espacios ni otros valores).',
        'error',
      );
    }

    // --- 4 parámetros de Stokoe ---
    const stokoeFields: Array<{
      key: SignImportColumnKey;
      min: number;
      max: number;
      label: string;
    }> = [
      {
        key: 'configuracion_mano',
        min: 2,
        max: 80,
        label: 'La configuración de la mano',
      },
      {
        key: 'punto_articulacion',
        min: 2,
        max: 80,
        label: 'El punto de articulación',
      },
      {
        key: 'orientacion_palma',
        min: 2,
        max: 80,
        label: 'La orientación de la palma',
      },
      {
        key: 'movimiento_trazo',
        min: 2,
        max: 120,
        label: 'El movimiento / trazo',
      },
    ];
    const stokoeValues: Record<string, string> = {};
    for (const field of stokoeFields) {
      const value = valueOf(field.key).trim();
      stokoeValues[field.key] = value;
      if (!value) {
        addIncident(
          parsed,
          field.key,
          'Obligatorio: completa los 4 parámetros de Stokoe.',
          'error',
        );
      } else if (value.length < field.min || value.length > field.max) {
        addIncident(
          parsed,
          field.key,
          `${field.label} debe tener entre ${field.min} y ${field.max} caracteres.`,
          'error',
        );
      }
    }
    parsed.configuracionMano = stokoeValues.configuracion_mano ?? '';
    parsed.puntoArticulacion = stokoeValues.punto_articulacion ?? '';
    parsed.orientacionPalma = stokoeValues.orientacion_palma ?? '';
    parsed.movimientoTrazo = stokoeValues.movimiento_trazo ?? '';

    // --- Textos opcionales ---
    const optionalText = (
      key: 'definicion' | 'contexto_uso' | 'advertencia',
      label: string,
      maxLength: number,
      fallback: string | null,
    ): string | null => {
      if (!hasColumn(key)) return fallback;
      const raw = valueOf(key).trim();
      if (!raw) return null;
      if (raw.length > maxLength) {
        addIncident(
          parsed,
          key,
          `${label} admite como máximo ${maxLength} caracteres.`,
          'error',
        );
      }
      return raw;
    };

    const existing = parsed.matchedExisting;
    parsed.definicion = optionalText(
      'definicion',
      'La definición',
      2000,
      existing?.definicion ?? null,
    );
    parsed.contextoUso = optionalText(
      'contexto_uso',
      'El contexto de uso',
      1000,
      existing?.contexto_uso ?? null,
    );
    parsed.advertencia = optionalText(
      'advertencia',
      'La advertencia',
      500,
      existing?.advertencia ?? null,
    );

    // --- Orden ---
    if (hasColumn('orden_en_categoria')) {
      const ordenRaw = valueOf('orden_en_categoria').trim();
      if (ordenRaw) {
        const parsedOrder = Number(ordenRaw);
        if (
          !Number.isFinite(parsedOrder) ||
          !Number.isInteger(parsedOrder) ||
          parsedOrder < 0 ||
          parsedOrder > 32767
        ) {
          addIncident(
            parsed,
            'orden_en_categoria',
            'El orden debe ser un número entero entre 0 y 32767.',
            'error',
          );
        } else {
          parsed.ordenRaw = parsedOrder;
          parsed.orden = parsedOrder;
        }
      }
    } else if (existing) {
      parsed.ordenRaw = existing.orden_en_categoria;
      parsed.orden = existing.orden_en_categoria;
    }

    // --- Cámara ---
    if (!hasColumn('soporta_camara')) {
      parsed.soportaCamara = existing?.soporta_camara ?? false;
    } else {
      const raw = valueOf('soporta_camara').trim();
      if (!raw) {
        parsed.soportaCamara = false;
      } else {
        const bool = parseBooleanSiNo(raw);
        if (!bool.ok) {
          addIncident(
            parsed,
            'soporta_camara',
            'Usa SI o NO para indicar si la seña soporta cámara.',
            'error',
          );
        } else {
          parsed.soportaCamara = bool.value;
        }
      }
    }

    // --- Fecha de validación ---
    if (!hasColumn('validada_en')) {
      parsed.validadaEn = existing?.validada_en
        ? existing.validada_en.slice(0, 10)
        : null;
    } else {
      const rawFecha = valueOf('validada_en').trim();
      if (!rawFecha) {
        parsed.validadaEn = null;
      } else if (!isValidIsoDateStrict(rawFecha)) {
        addIncident(
          parsed,
          'validada_en',
          'La fecha de validación no es válida. Usa el formato YYYY-MM-DD (por ejemplo, 2026-12-22).',
          'error',
        );
      } else {
        parsed.validadaEn = rawFecha;
      }
    }

    // --- Visible ---
    if (!hasColumn('activo')) {
      parsed.activo = existing?.activo ?? true;
    } else {
      const rawActivo = valueOf('activo').trim();
      if (!rawActivo) {
        parsed.activo = true;
      } else {
        const bool = parseBooleanSiNo(rawActivo);
        if (!bool.ok) {
          addIncident(
            parsed,
            'activo',
            'Usa SI o NO para indicar si la seña queda visible.',
            'error',
          );
        } else {
          parsed.activo = bool.value;
        }
      }
    }

    // --- Validación sociocultural estricta por campo ---
    const socialFields: Array<{
      key: 'definicion' | 'contexto_uso' | 'advertencia';
      value: string | null;
    }> = [
      { key: 'definicion', value: parsed.definicion },
      { key: 'contexto_uso', value: parsed.contextoUso },
      { key: 'advertencia', value: parsed.advertencia },
    ];
    for (const field of socialFields) {
      if (!field.value) continue;
      const social = validateSocioculturalText({ [field.key]: field.value });
      for (const error of social.errors) {
        addIncident(parsed, field.key, error, 'error');
      }
      for (const warning of social.warnings) {
        addIncident(parsed, field.key, warning, 'advertencia');
      }
    }

    // --- Cámara fuera de categorías oficiales ---
    if (
      parsed.soportaCamara &&
      parsed.categoria &&
      !isCameraCategory(parsed.categoria.nombre)
    ) {
      addIncident(
        parsed,
        'soporta_camara',
        'La categoría no pertenece a las 5 categorías habilitadas para práctica con cámara IA. La seña quedará visible, pero la cámara no podrá verificar esta categoría.',
        'advertencia',
      );
    }

    parsedRows.push(parsed);
  }

  // --- Asignación determinista de orden para creaciones sin orden explícito ---
  for (const row of parsedRows) {
    if (row.categoria && row.ordenRaw !== null) {
      const currentMax = maxOrderByCategory.get(row.categoria.id) ?? 0;
      if (row.ordenRaw > currentMax) {
        maxOrderByCategory.set(row.categoria.id, row.ordenRaw);
      }
    }
  }
  for (const row of parsedRows) {
    if (row.categoria && row.ordenRaw === null) {
      if (row.matchedExisting && input.modoEscritura === 'ACTUALIZAR_POR_GLOSA') {
        row.orden = row.matchedExisting.orden_en_categoria;
      } else if (row.orden === 0) {
        const next = (maxOrderByCategory.get(row.categoria.id) ?? 0) + 1;
        row.orden = next;
        maxOrderByCategory.set(row.categoria.id, next);
      }
    }
  }

  const results: SignImportRowResult[] = [];
  const operations: SignImportOperation[] = [];
  const summary: SignImportSummary = {
    total: parsedRows.length,
    validas: 0,
    conAdvertencias: 0,
    conErrores: 0,
    aCrear: 0,
    aActualizar: 0,
    sinCambios: 0,
    aplicables: 0,
    camposActualizados: {},
  };

  for (const row of parsedRows) {
    const errors = row.incidencias.filter((item) => item.severidad === 'error');
    const warnings = row.incidencias.filter(
      (item) => item.severidad === 'advertencia',
    );
    const estado: SignImportRowState =
      errors.length > 0 ? 'error' : warnings.length > 0 ? 'advertencia' : 'valida';

    if (estado === 'valida') summary.validas += 1;
    else if (estado === 'advertencia') summary.conAdvertencias += 1;
    else summary.conErrores += 1;

    const existing = row.matchedExisting;
    let accion: SignImportRowAction = 'error';
    let changedFields: string[] = [];

    if (errors.length === 0) {
      if (!existing) {
        accion = 'crear';
        summary.aCrear += 1;
        summary.aplicables += 1;
      } else if (input.modoEscritura === 'ACTUALIZAR_POR_GLOSA') {
        const comparisons: Array<[string, unknown, unknown]> = [
          [
            'categoria',
            existing.categoria_id,
            row.categoria?.id ?? existing.categoria_id,
          ],
          ['nombre_comun', existing.nombre_comun, row.nombreComun],
          ['tipo', existing.tipo, row.tipo],
          ['definicion', existing.definicion, row.definicion],
          ['contexto_uso', existing.contexto_uso, row.contextoUso],
          ['advertencia', existing.advertencia, row.advertencia],
          [
            'configuracion_mano',
            existing.configuracion_mano,
            row.configuracionMano,
          ],
          [
            'punto_articulacion',
            existing.punto_articulacion,
            row.puntoArticulacion,
          ],
          [
            'orientacion_palma',
            existing.orientacion_palma,
            row.orientacionPalma,
          ],
          ['movimiento_trazo', existing.movimiento_trazo, row.movimientoTrazo],
          [
            'orden_en_categoria',
            existing.orden_en_categoria,
            row.orden,
          ],
          ['soporta_camara', existing.soporta_camara, row.soportaCamara],
          [
            'validada_en',
            existing.validada_en ? existing.validada_en.slice(0, 10) : null,
            row.validadaEn,
          ],
          ['activo', existing.activo, row.activo],
        ];
        changedFields = comparisons
          .map(([label, before, after]) => compareField(label, before, after))
          .filter((value): value is string => value !== null);

        if (changedFields.length === 0) {
          accion = 'sin_cambios';
          summary.sinCambios += 1;
        } else {
          accion = 'actualizar';
          summary.aActualizar += 1;
          summary.aplicables += 1;
          for (const field of changedFields) {
            summary.camposActualizados[field] =
              (summary.camposActualizados[field] ?? 0) + 1;
          }
        }
      }
    }

    results.push({
      fila: row.fila,
      glosa: row.glosa,
      categoria: row.categoria?.nombre ?? null,
      estado,
      accion,
      campos_actualizar: changedFields,
      incidencias: row.incidencias,
    });

    if (errors.length === 0 && (accion === 'crear' || accion === 'actualizar')) {
      if (!row.categoria || !row.tipo) continue;
      operations.push({
        fila: row.fila,
        accion,
        sena_id: accion === 'actualizar' ? (existing?.id ?? null) : null,
        categoria_id: row.categoria.id,
        glosa: row.glosa,
        nombre_comun: row.nombreComun,
        tipo: row.tipo,
        definicion: row.definicion,
        contexto_uso: row.contextoUso,
        advertencia: row.advertencia,
        configuracion_mano: row.configuracionMano,
        punto_articulacion: row.puntoArticulacion,
        orientacion_palma: row.orientacionPalma,
        movimiento_trazo: row.movimientoTrazo,
        orden_en_categoria: row.orden,
        soporta_camara: row.soportaCamara,
        validada_en: row.validadaEn,
        activo: row.activo,
      });
    }
  }

  return {
    resumen: summary,
    filas: results,
    operaciones: operations,
  };
}

export function senaRowToImportValues(
  row: ExistingSena,
  categoriaNombre: string,
): Record<SignImportColumnKey, string> {
  return {
    categoria: categoriaNombre,
    glosa: row.glosa,
    nombre_comun: row.nombre_comun,
    tipo: row.tipo,
    configuracion_mano: row.configuracion_mano,
    punto_articulacion: row.punto_articulacion,
    orientacion_palma: row.orientacion_palma,
    movimiento_trazo: row.movimiento_trazo,
    definicion: row.definicion ?? '',
    contexto_uso: row.contexto_uso ?? '',
    advertencia: row.advertencia ?? '',
    orden_en_categoria: String(row.orden_en_categoria),
    soporta_camara: row.soporta_camara ? 'SI' : 'NO',
    validada_en: row.validada_en ? row.validada_en.slice(0, 10) : '',
    activo: row.activo ? 'SI' : 'NO',
  };
}
