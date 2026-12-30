-- ============================================================================
-- EnSeñas — SEED PROVISIONAL (apartado de la estructura DDL)
-- Proyecto: hybxbsvboterhjsjxzdx
--
-- ⚠️  NO APLICAR AUTOMÁTICAMENTE. Este archivo se ejecuta únicamente de forma
--     manual tras un reinicio de entorno decidido por el desarrollador.
--
-- Alcance: equivalentes del catálogo y contenidos iniciales actuales
--   (assets/catalog/seed.json versión 1.0.3):
--   · 8 tipos de actividad
--   · 11 categorías oficiales (base + complementarias)
--   · 14 señas iniciales
--   · 0 registros multimedia ficticios (la multimedia real se sube vía Panel Admin / Cloudflare R2)
--   · 2 artículos culturales (Markdown con saltos de línea REALES)
--   · 2 entradas de directorio de apoyo
--   · 2 preguntas frecuentes
--   · 1 recurso descargable (bundle local)
--
-- Idempotencia: cada bloque usa ON CONFLICT DO UPDATE, por lo que puede
--   reejecutarse sin duplicar registros.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Tipos de actividad (6 minijuegos sin cámara + 2 prácticas de cámara)
-- ----------------------------------------------------------------------------
INSERT INTO public.tipos_actividad (codigo, nombre, requiere_camara, activo, orden) VALUES
    ('ADIVINA_SENA',         'Adivina la seña',         false, true,  1),
    ('ASOCIACION_INVERSA',   'Asociación inversa',      false, true,  2),
    ('VERDADERO_FALSO',      'Verdadero o falso',       false, true,  3),
    ('EMPAREJA_SENA',        'Encuentra el par',        false, true,  4),
    ('SELECCIONA_DIFERENTE', 'Encuentra el diferente',  false, true,  5),
    ('DACTILOLOGIA_ORDEN',   'Dactilología',            false, true,  6),
    ('CAMARA',               'Cámara guiada',           true,  true,  7),
    ('CAMARA_DELETREO',      'Deletrear con cámara',    true,  true,  8)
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
-- Señas iniciales (14)
-- ----------------------------------------------------------------------------
INSERT INTO public.senas (
    id, categoria_id, glosa, nombre_comun, tipo, definicion, contexto_uso,
    advertencia, configuracion_mano, punto_articulacion, orientacion_palma,
    movimiento_trazo, orden_en_categoria, soporta_camara, validada_en, activo
) VALUES
    ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'LETRA A', 'Letra A', 'ESTATICA', 'Primera letra del alfabeto dactilológico del LSN.', 'Se emplea al deletrear nombres propios o términos sin seña propia.', 'Mantener el pulgar pegado al costado del índice, sin cubrir los nudillos.', 'Puño cerrado con pulgar lateral extendido', 'Espacio neutro frente al hombro', 'Palma al frente', 'Postura sostenida', 1, true,  NULL, true),
    ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'LETRA B', 'Letra B', 'ESTATICA', 'Segunda letra del alfabeto dactilológico del LSN.', 'Deletreo dactilológico de nombres y siglas.', NULL, 'Cuatro dedos extendidos y juntos; pulgar doblado sobre la palma', 'Espacio neutro', 'Palma al frente', 'Postura sostenida', 2, true,  NULL, true),
    ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'LETRA C', 'Letra C', 'ESTATICA', 'Tercera letra del alfabeto dactilológico del LSN.', 'Deletreo de palabras y nombres.', 'Dejar una abertura clara entre el pulgar y el índice para distinguirla de la letra O.', 'Mano en semicírculo formando una C', 'Espacio neutro', 'Palma orientada hacia el lado contrario', 'Postura sostenida', 3, true,  NULL, true),
    ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002', 'UNO', 'Uno', 'ESTATICA', 'Representación numérica de la unidad.', 'Conteo básico, horarios o cantidades.', NULL, 'Índice extendido, resto de dedos cerrados', 'Espacio neutro', 'Palma al frente', 'Postura sostenida', 1, true,  NULL, true),
    ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000003', 'HOLA', 'Hola', 'DINAMICA', 'Saludo inicial cordial en LSN.', 'Al iniciar una conversación o saludar al llegar.', NULL, 'Mano abierta con dedos juntos', 'Lateral de la frente', 'Palma hacia afuera', 'Movimiento corto desde la sien hacia adelante', 1, true,  NULL, true),
    ('20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000003', 'GRACIAS', 'Gracias', 'DINAMICA', 'Expresión de agradecimiento y cortesía.', 'Para agradecer un favor, respuesta o ayuda.', 'Acompañar con expresión facial amable para reforzar el sentido pragmático.', 'Mano plana abierta', 'Mentón / barbilla', 'Palma hacia el rostro', 'Desplazamiento suave desde el mentón hacia adelante', 2, true,  NULL, true),
    ('20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000004', 'FELIZ', 'Feliz', 'DINAMICA', 'Estado emocional de alegría o satisfacción.', 'Expresar bienestar o entusiasmo en una conversación.', NULL, 'Mano abierta con dedos ligeramente separados', 'Centro del pecho', 'Palma hacia el pecho', 'Movimientos circulares suaves hacia arriba sobre el pecho', 1, true,  NULL, true),
    ('20000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000005', 'AZUL', 'Azul', 'DINAMICA', 'Denominación del color azul.', 'Descripción de objetos, ropa o referencias visuales.', NULL, 'Configuración manual correspondiente al color', 'Espacio neutro', 'Palma al frente', 'Oscilación breve de muñeca en el espacio neutro', 1, false, NULL, true),
    ('20000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000006', 'MANO ABIERTA', 'Mano abierta (base)', 'ESTATICA', 'Configuración manual base con los cinco dedos extendidos.', 'Forma articulatoria presente en múltiples señas cotidianas.', NULL, 'Cinco dedos extendidos', 'Espacio neutro', 'Palma al frente', 'Postura referencial', 1, false, NULL, true),
    ('20000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000007', 'FAMILIA', 'Familia', 'DINAMICA', 'Núcleo familiar o grupo de parientes.', 'Presentaciones personales y relatos cotidianos.', 'Seña bimanual; mantén ambas manos visibles frente a la cámara.', 'Ambas manos en configuración F/círculo', 'Espacio neutro', 'Palmas enfrentadas girando hacia afuera', 'Trazo circular envolvente hasta unir meñiques', 1, true,  NULL, true),
    ('20000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000008', 'CASA', 'Casa', 'ESTATICA', 'Lugar de vivienda u hogar.', 'Indicaciones de dirección o rutina diaria.', NULL, 'Ambas manos planas inclinadas formando techo', 'Espacio neutro', 'Palmas enfrentadas en ángulo', 'Contacto de yemas superiores', 1, false, NULL, true),
    ('20000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000009', 'BUS', 'Bus / Autobús', 'DINAMICA', 'Medio de transporte público colectivo.', 'Conversaciones sobre traslado o rutas.', NULL, 'Manos simulando volante', 'Espacio neutro frente al pecho', 'Palmas hacia el cuerpo', 'Movimiento alternado de giro suave', 1, false, NULL, true),
    ('20000000-0000-4000-8000-000000000013', '10000000-0000-4000-8000-000000000010', 'APRENDER', 'Aprender', 'DINAMICA', 'Acción de adquirir conocimiento o una habilidad.', 'Contextos educativos y de clase.', NULL, 'Mano recogiendo hacia la frente', 'De espacio neutro hacia la frente', 'Palma hacia la cabeza', 'Cierre progresivo de yemas acercándose a la frente', 1, false, NULL, true),
    ('20000000-0000-4000-8000-000000000014', '10000000-0000-4000-8000-000000000011', 'HOY', 'Hoy / Ahora', 'DINAMICA', 'Referencia temporal al día actual o momento presente.', 'Ubicar acciones, horarios de clase o actividades del día.', NULL, 'Ambas manos abiertas con palmas hacia arriba', 'Espacio neutro frente a la cintura', 'Palmas hacia arriba', 'Descenso breve y simultáneo de ambas manos', 1, false, NULL, true)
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
    validada_en        = EXCLUDED.validada_en,
    activo             = EXCLUDED.activo,
    updated_at         = now();

-- ----------------------------------------------------------------------------
-- Multimedia de señas (0 filas en el seed provisional)
-- Los activos multimedia reales se cargan mediante el Panel Web Admin
-- (`admin-media`) hacia el bucket `senas-media` de Cloudflare R2 bajo el
-- convenio `senas/<uuid>/<tipo>/<uuid>.<ext>`. Se omiten las 3 filas
-- ficticias previas (`alfabeto/letra-a/...`) porque no existen en R2 (404)
-- y no cumplen la convención de rutas del backend administrativo.
-- ----------------------------------------------------------------------------

-- ----------------------------------------------------------------------------
-- Artículos culturales (Markdown con saltos de línea reales)
-- ----------------------------------------------------------------------------
INSERT INTO public.articulos_culturales (
    id, slug, tipo, titulo, subtitulo, cuerpo_markdown, portada_path,
    fuente_referencia, quiz_jsonb, revisado_en, orden, activo
) VALUES
    (
        '30000000-0000-4000-8000-000000000001',
        'historia-del-lsn',
        'HISTORIA',
        'Historia del Lenguaje de Señas Nicaragüense (LSN)',
        'Nacimiento y evolución de una lengua visual nacida en Nicaragua',
        $md$## Orígenes (1977–1986)

El Lenguaje de Señas Nicaragüense (LSN) surgió de forma espontánea cuando niñas y niños Sordos se reunieron en escuelas de educación especial en Managua, construyendo una gramática visual propia y documentada por la comunidad lingüística internacional.

## Consolidación con la comunidad Sorda

Con el impulso de la Asociación Nacional de Sordos de Nicaragua (ANSNIC), el LSN se fortaleció mediante publicaciones oficiales y procesos comunitarios de enseñanza.$md$,
        NULL,
        'ANSNIC (1997); Ley N.° 675',
        $q$[
          {
            "pregunta": "¿Cuál es la denominación oficial de la lengua de señas en Nicaragua según la Ley N.° 675?",
            "opciones": ["Lenguaje de Señas Nicaragüense (LSN)", "Lenguaje universal de gestos", "Español signado"],
            "indice_correcto": 0,
            "explicacion": "La Ley N.° 675 reconoce oficialmente al Lenguaje de Señas Nicaragüense (LSN)."
          },
          {
            "pregunta": "¿Qué característica distingue el surgimiento del LSN?",
            "opciones": ["Fue copiado de un diccionario europeo", "Surgió de manera natural entre estudiantes Sordos en Nicaragua", "Es una traducción literal palabra por palabra del español"],
            "indice_correcto": 1,
            "explicacion": "El LSN nació espontáneamente de la interacción entre niñas y niños Sordos nicaragüenses."
          },
          {
            "pregunta": "¿Cómo debe escribirse el término identitario cultural de la comunidad?",
            "opciones": ["Sordomudo", "Comunidad Sorda (con S mayúscula)", "Discapacitado auditivo"],
            "indice_correcto": 1,
            "explicacion": "Se utiliza 'comunidad Sorda' o 'persona Sorda' con S mayúscula como reconocimiento cultural y lingüístico."
          }
        ]$q$::jsonb,
        NULL,
        1,
        true
    ),
    (
        '30000000-0000-4000-8000-000000000002',
        'marco-legal-ley-675-y-763',
        'MARCO_LEGAL',
        'Marco Legal: Ley N.° 675 y Ley N.° 763',
        'Reconocimiento oficial del LSN y derechos de las personas Sordas',
        $md$## Ley N.° 675 (2009)

Reconoce el Lenguaje de Señas Nicaragüense (LSN) como idioma oficial de la comunidad Sorda en Nicaragua.

## Ley N.° 763

Garantiza los derechos de las personas con discapacidad en educación, comunicación accesible y participación ciudadana.$md$,
        NULL,
        'Asamblea Nacional de Nicaragua (Ley 675 y Ley 763)',
        $q$[
          {
            "pregunta": "¿Qué establece la Ley N.° 675 en Nicaragua?",
            "opciones": ["El reconocimiento oficial del LSN", "La prohibición del alfabeto manual", "Un código de tránsito"],
            "indice_correcto": 0,
            "explicacion": "La Ley N.° 675 (2009) reconoce oficialmente al Lenguaje de Señas Nicaragüense."
          },
          {
            "pregunta": "¿Qué garantiza la Ley N.° 763?",
            "opciones": ["Solo normas deportivas", "Derechos a la educación y accesibilidad comunicativa", "Exclusivamente trámites bancarios"],
            "indice_correcto": 1,
            "explicacion": "La Ley N.° 763 respalda los derechos a la inclusión educativa y accesibilidad."
          },
          {
            "pregunta": "¿El LSN es universal para todos los países?",
            "opciones": ["Sí, es igual en todo el mundo", "No, cada país tiene su propia lengua de señas", "Solo cambia en Europa"],
            "indice_correcto": 1,
            "explicacion": "Cada país o región posee su propia lengua de señas natural."
          }
        ]$q$::jsonb,
        NULL,
        2,
        true
    )
ON CONFLICT (id) DO UPDATE SET
    slug             = EXCLUDED.slug,
    tipo             = EXCLUDED.tipo,
    titulo           = EXCLUDED.titulo,
    subtitulo        = EXCLUDED.subtitulo,
    cuerpo_markdown  = EXCLUDED.cuerpo_markdown,
    portada_path     = EXCLUDED.portada_path,
    fuente_referencia = EXCLUDED.fuente_referencia,
    quiz_jsonb       = EXCLUDED.quiz_jsonb,
    revisado_en      = EXCLUDED.revisado_en,
    orden            = EXCLUDED.orden,
    activo           = EXCLUDED.activo,
    updated_at       = now();

-- ----------------------------------------------------------------------------
-- Directorio de apoyo (2)
-- ----------------------------------------------------------------------------
INSERT INTO public.directorio_apoyo (
    id, nombre, tipo, departamento, municipio, direccion, telefono,
    latitud, longitud, verificado_en, activo
) VALUES
    (
        '40000000-0000-4000-8000-000000000001',
        'Asociación Nacional de Sordos de Nicaragua (ANSNIC)',
        'ASOCIACION_SORDOS',
        'Managua',
        'Managua',
        'Sede referencial en Managua (pendiente de verificación final de dirección exacta)',
        NULL,
        12.136389,
        -86.251389,
        NULL,
        true
    ),
    (
        '40000000-0000-4000-8000-000000000002',
        'Escuela de Educación Especial — Carazo',
        'ESCUELA_ESPECIAL',
        'Carazo',
        'Jinotepe',
        'Ubicación referencial en Carazo (pendiente de verificación final)',
        NULL,
        11.84962,
        -86.19903,
        NULL,
        true
    )
ON CONFLICT (id) DO UPDATE SET
    nombre       = EXCLUDED.nombre,
    tipo         = EXCLUDED.tipo,
    departamento = EXCLUDED.departamento,
    municipio    = EXCLUDED.municipio,
    direccion    = EXCLUDED.direccion,
    telefono     = EXCLUDED.telefono,
    latitud      = EXCLUDED.latitud,
    longitud     = EXCLUDED.longitud,
    verificado_en = EXCLUDED.verificado_en,
    activo       = EXCLUDED.activo,
    updated_at   = now();

-- ----------------------------------------------------------------------------
-- Recursos (1, bundle local)
-- ----------------------------------------------------------------------------
INSERT INTO public.recursos (
    id, slug, titulo, descripcion, tipo_recurso, storage_path, url_externa,
    es_local_bundle, tamano_bytes, orden, activo
) VALUES
    (
        '60000000-0000-4000-8000-000000000001',
        'guia-introductoria-lsn',
        'Guía introductoria al Lenguaje de Señas Nicaragüense',
        'Material referencial de apoyo sobre cultura Sorda, trato respetuoso y primeros pasos en LSN.',
        'DOCUMENTO',
        NULL,
        NULL,
        true,
        NULL,
        1,
        true
    )
ON CONFLICT (id) DO UPDATE SET
    slug            = EXCLUDED.slug,
    titulo          = EXCLUDED.titulo,
    descripcion     = EXCLUDED.descripcion,
    tipo_recurso    = EXCLUDED.tipo_recurso,
    storage_path    = EXCLUDED.storage_path,
    url_externa     = EXCLUDED.url_externa,
    es_local_bundle = EXCLUDED.es_local_bundle,
    tamano_bytes    = EXCLUDED.tamano_bytes,
    orden           = EXCLUDED.orden,
    activo          = EXCLUDED.activo,
    updated_at      = now();

-- ----------------------------------------------------------------------------
-- Preguntas frecuentes (2)
-- ----------------------------------------------------------------------------
INSERT INTO public.preguntas_frecuentes (
    id, tema, pregunta, respuesta, sena_id, articulo_id, institucion_id, recurso_id, orden, activo
) VALUES
    (
        '50000000-0000-4000-8000-000000000001',
        'Uso de la aplicación',
        '¿EnSeñas funciona sin conexión a internet?',
        'Sí. El diccionario visual, los 6 minijuegos sin cámara, la cámara didáctica IA, el lector cultural con quiz y el mapa local funcionan al 100 % sin internet. Solo el Foro en vivo, la sincronización de cuenta y el Tutor LSN requieren conexión.',
        NULL,
        NULL,
        NULL,
        '60000000-0000-4000-8000-000000000001',
        1,
        true
    ),
    (
        '50000000-0000-4000-8000-000000000002',
        'Cámara y privacidad',
        '¿La aplicación graba o sube videos cuando practico con la cámara?',
        'No. Todo el procesamiento se realiza en la memoria del teléfono mediante 21 puntos clave de la mano. Nunca grabamos, guardamos ni subimos fotos ni videos a internet.',
        NULL,
        NULL,
        NULL,
        NULL,
        2,
        true
    )
ON CONFLICT (id) DO UPDATE SET
    tema          = EXCLUDED.tema,
    pregunta      = EXCLUDED.pregunta,
    respuesta     = EXCLUDED.respuesta,
    sena_id       = EXCLUDED.sena_id,
    articulo_id   = EXCLUDED.articulo_id,
    institucion_id = EXCLUDED.institucion_id,
    recurso_id    = EXCLUDED.recurso_id,
    orden         = EXCLUDED.orden,
    activo        = EXCLUDED.activo,
    updated_at    = now();
