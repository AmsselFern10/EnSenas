-- ============================================================================
-- EnSeñas — Migración consolidada 0005: Storage (buckets) y datos de referencia.
-- Origen: 001 (buckets + tipos_actividad), 003 (categorias + seña HOY), 009
--         (MIME ampliados de `recursos`).
-- NOTA: se excluyen 002 (demo multimedia LETRA A con FK a seña del cliente,
--       nunca aplicada) y 004 (UPDATE de datos de señas cuyo origen es el
--       seed.json del cliente, no las migraciones). Véase matriz de trazabilidad.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Buckets con cuota y tipos MIME (la subida es solo por service_role)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES
    ('senas-media', 'senas-media', true, 15728640, ARRAY['video/mp4', 'image/webp', 'image/png']),
    ('modelos-ia',  'modelos-ia',  true, 10485760, ARRAY['application/octet-stream', 'text/plain']),
    ('recursos',    'recursos',    true, 15728640, ARRAY['application/pdf', 'image/webp', 'image/png', 'image/jpeg', 'video/mp4', 'text/plain'])
ON CONFLICT (id) DO UPDATE SET file_size_limit = EXCLUDED.file_size_limit,
                               allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ----------------------------------------------------------------------------
-- Tipos de actividad (8: 6 minijuegos sin cámara + 2 prácticas de cámara)
-- ----------------------------------------------------------------------------
INSERT INTO public.tipos_actividad (codigo, nombre, requiere_camara, activo, orden) VALUES
    ('ADIVINA_SENA',         'Adivina la seña',         false, true,  1),
    ('ASOCIACION_INVERSA',   'Asociación inversa',      false, true,  2),
    ('VERDADERO_FALSO',      'Verdadero o falso',       false, true,  3),
    ('EMPAREJA_SENA',        'Encuentra el par',        false, true,  4),
    ('SELECCIONA_DIFERENTE', 'Encuentra el diferente',  false, true,  5),
    ('DACTILOLOGIA_ORDEN',   'Dactilología',            false, true,  6),
    ('CAMARA',               'Cámara guiada',           true,  true, 10),
    ('CAMARA_DELETREO',      'Deletrear con cámara',    true,  true, 11)
ON CONFLICT (codigo) DO UPDATE SET
    nombre          = EXCLUDED.nombre,
    requiere_camara = EXCLUDED.requiere_camara,
    activo          = EXCLUDED.activo,
    orden           = EXCLUDED.orden;

-- ----------------------------------------------------------------------------
-- Categorías oficiales (11)
-- ----------------------------------------------------------------------------
INSERT INTO public.categorias (id, nombre, grupo, icono, orden, activo)
VALUES
    ('10000000-0000-4000-8000-000000000006', 'Configuración de la mano',    'BASICAS',     'HandPalm',          1,  true),
    ('10000000-0000-4000-8000-000000000001', 'Alfabeto',                   'BASICAS',     'TextAa',            2,  true),
    ('10000000-0000-4000-8000-000000000002', 'Números',                    'BASICAS',     'Hash',              3,  true),
    ('10000000-0000-4000-8000-000000000003', 'Saludos y normas de cortesía', 'INTERACCION', 'Handshake',         4,  true),
    ('10000000-0000-4000-8000-000000000007', 'Familia y personas',         'INTERACCION', 'UsersThree',        5,  true),
    ('10000000-0000-4000-8000-000000000004', 'Estados de ánimo',           'INTERACCION', 'Smiley',            6,  true),
    ('10000000-0000-4000-8000-000000000011', 'Tiempo y días',              'BASICAS',     'Clock',             7,  true),
    ('10000000-0000-4000-8000-000000000008', 'Lugares',                    'ENTORNO',     'MapPin',            8,  true),
    ('10000000-0000-4000-8000-000000000005', 'Colores',                    'BASICAS',     'Palette',           9,  true),
    ('10000000-0000-4000-8000-000000000009', 'Transporte',                 'ENTORNO',     'Bus',               10, true),
    ('10000000-0000-4000-8000-000000000010', 'Aula',                       'ENTORNO',     'ChalkboardTeacher', 11, true)
ON CONFLICT (id) DO UPDATE SET
    nombre     = EXCLUDED.nombre,
    grupo      = EXCLUDED.grupo,
    icono      = EXCLUDED.icono,
    orden      = EXCLUDED.orden,
    activo     = EXCLUDED.activo,
    updated_at = now();

-- ----------------------------------------------------------------------------
-- Seña base de la categoría «Tiempo y días»
-- ----------------------------------------------------------------------------
INSERT INTO public.senas (
    id,
    categoria_id,
    glosa,
    nombre_comun,
    tipo,
    definicion,
    contexto_uso,
    advertencia,
    configuracion_mano,
    punto_articulacion,
    orientacion_palma,
    movimiento_trazo,
    orden_en_categoria,
    soporta_camara,
    activo
)
VALUES
    (
        '20000000-0000-4000-8000-000000000014',
        '10000000-0000-4000-8000-000000000011',
        'HOY',
        'Hoy / Ahora',
        'DINAMICA',
        'Referencia temporal al día actual o momento presente.',
        'Ubicar acciones, horarios de clase o actividades del día.',
        NULL,
        'Ambas manos abiertas con palmas hacia arriba',
        'Espacio neutro frente a la cintura',
        'Palmas hacia arriba',
        'Descenso breve y simultáneo de ambas manos',
        1,
        false,
        true
    )
ON CONFLICT (id) DO UPDATE SET
    categoria_id       = EXCLUDED.categoria_id,
    glosa              = EXCLUDED.glosa,
    nombre_comun       = EXCLUDED.nombre_comun,
    tipo               = EXCLUDED.tipo,
    definicion         = EXCLUDED.definicion,
    contexto_uso       = EXCLUDED.contexto_uso,
    advertencia        = EXCLUDED.advertencia,
    configuracion_mano = EXCLUDED.configuracion_mano,
    punto_articulacion = EXCLUDED.punto_articulacion,
    orientacion_palma  = EXCLUDED.orientacion_palma,
    movimiento_trazo   = EXCLUDED.movimiento_trazo,
    orden_en_categoria = EXCLUDED.orden_en_categoria,
    soporta_camara     = EXCLUDED.soporta_camara,
    activo             = EXCLUDED.activo,
    updated_at         = now();
