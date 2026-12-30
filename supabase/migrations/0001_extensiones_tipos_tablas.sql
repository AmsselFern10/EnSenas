-- ============================================================================
-- EnSeñas — Migración consolidada 0001: Extensiones, privilegios por defecto
--   y esquema base (18 tablas en su forma final).
-- Proyecto: hybxbsvboterhjsjxzdx
--
-- Origen: consolida el estado final de las migraciones 001, 004, 006, 007,
--         008, 009 y 013 (columnas aditivas y CHECK foldados en el CREATE; los
--         comentarios de columna reflejan la versión vigente).
-- Convención: sin BEGIN/COMMIT; el gestor de migraciones aplica cada archivo
--         en una transacción atómica.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. Extensiones (006)
-- ----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;

-- ----------------------------------------------------------------------------
-- 0.1 Privilegios por defecto (aplica también a tablas futuras)
-- ----------------------------------------------------------------------------
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;

-- ----------------------------------------------------------------------------
-- 1. Funciones utilitarias sin dependencia de tablas
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

-- Rechaza fechas de evento imposibles (reloj del teléfono desfasado)
CREATE OR REPLACE FUNCTION public.validar_ocurrio_en()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    IF NEW.ocurrio_en > now() + interval '10 minutes' THEN
        RAISE EXCEPTION 'ocurrio_en no puede situarse en el futuro (reloj del dispositivo desfasado).'
            USING ERRCODE = '22008';
    END IF;
    IF NEW.ocurrio_en < timestamptz '2026-01-01 00:00:00-06' THEN
        RAISE EXCEPTION 'ocurrio_en es anterior al inicio del proyecto.' USING ERRCODE = '22008';
    END IF;
    RETURN NEW;
END;
$$;

-- Denegación por defecto para las funciones de utilería ya creadas (001:638).
-- immutable_unaccent y tutor_normalize_text se crean DESPUÉS y reciben
-- GRANT EXECUTE ... TO PUBLIC explícito (lo requieren las RPC SECURITY INVOKER
-- e índices GIN con independencia de los privilegios por defecto).
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;

-- Helpers de normalización de búsqueda difusa (006) — requeridos por índices GIN.
CREATE OR REPLACE FUNCTION public.immutable_unaccent(p_input text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT extensions.unaccent('extensions.unaccent'::regdictionary, COALESCE(p_input, ''));
$$;

CREATE OR REPLACE FUNCTION public.tutor_normalize_text(p_input text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT trim(
    regexp_replace(
      translate(
        lower(extensions.unaccent('extensions.unaccent'::regdictionary, COALESCE(p_input, ''))),
        'ñ',
        'n'
      ),
      '[^a-z0-9\s]+',
      ' ',
      'g'
    )
  );
$$;

GRANT EXECUTE ON FUNCTION public.immutable_unaccent(text) TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.tutor_normalize_text(text) TO PUBLIC;

-- ============================================================================
-- DOMINIO 1 — IDENTIDAD Y PREFERENCIAS
-- ============================================================================
CREATE TABLE public.perfiles (
    id                      uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    alias                   varchar(40) NOT NULL
                            CHECK (char_length(btrim(alias)) BETWEEN 2 AND 40),
    consentimiento_datos_en timestamptz,
    estado_cuenta           varchar(12) NOT NULL DEFAULT 'ACTIVO'
                            CHECK (estado_cuenta IN ('ACTIVO', 'SUSPENDIDO')),
    motivo_suspension       text,
    suspendido_en           timestamptz,
    created_at              timestamptz NOT NULL DEFAULT now(),
    updated_at              timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chk_perfil_suspension_coherente CHECK (
        (estado_cuenta = 'ACTIVO' AND motivo_suspension IS NULL AND suspendido_en IS NULL)
        OR (
          estado_cuenta = 'SUSPENDIDO'
          AND motivo_suspension IS NOT NULL
          AND char_length(btrim(motivo_suspension)) BETWEEN 5 AND 500
          AND suspendido_en IS NOT NULL
        )
    )
);
COMMENT ON TABLE public.perfiles IS 'Identidad pública mínima (id, alias). Correo y credenciales viven solo en auth.users. Las columnas estado_cuenta/motivo_suspension/suspendido_en son administrativas (service_role) y el móvil no las lee ni escribe.';
COMMENT ON COLUMN public.perfiles.estado_cuenta IS 'ACTIVO | SUSPENDIDO. Gestionado por administradores (service_role).';
COMMENT ON COLUMN public.perfiles.motivo_suspension IS 'Motivo obligatorio cuando estado_cuenta = SUSPENDIDO.';
COMMENT ON COLUMN public.perfiles.suspendido_en IS 'Marca temporal de la suspensión; obligatoria cuando estado_cuenta = SUSPENDIDO.';

CREATE TABLE public.preferencias_usuario (
    usuario_id            uuid PRIMARY KEY REFERENCES public.perfiles(id) ON DELETE CASCADE,
    tema                  varchar(10) NOT NULL DEFAULT 'SISTEMA' CHECK (tema IN ('SISTEMA', 'CLARO', 'OSCURO')),
    camera_mirror_mode    boolean     NOT NULL DEFAULT true,
    camera_ghost_overlay  boolean     NOT NULL DEFAULT true,
    camera_show_landmarks boolean     NOT NULL DEFAULT true,
    camera_hold_time_ms   smallint    NOT NULL DEFAULT 1500 CHECK (camera_hold_time_ms IN (1000, 1500, 2000)),
    text_scale            varchar(12) NOT NULL DEFAULT 'NORMAL' CHECK (text_scale IN ('NORMAL', 'GRANDE', 'EXTRA_GRANDE')),
    high_contrast         boolean     NOT NULL DEFAULT false,
    haptics_enabled       boolean     NOT NULL DEFAULT true,
    sound_effects_enabled boolean     NOT NULL DEFAULT true,
    recordatorio_racha    boolean     NOT NULL DEFAULT true,
    updated_at            timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.preferencias_usuario IS 'Respaldo en nube de @app_preferences (pantalla 5.1). Separada de perfiles por frecuencia de cambio y permisos distintos.';

-- ============================================================================
-- DOMINIO 2 — CATÁLOGO LÉXICO DEL LSN (solo lectura para el cliente)
-- ============================================================================
CREATE TABLE public.categorias (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre     varchar(60) NOT NULL UNIQUE,
    grupo      varchar(12) NOT NULL CHECK (grupo IN ('BASICAS', 'INTERACCION', 'ENTORNO')),
    icono      varchar(50) NOT NULL,
    orden      smallint    NOT NULL DEFAULT 0,
    activo     boolean     NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON COLUMN public.categorias.grupo IS 'Píldoras de filtro de la vista 1.1: Básicas / Interacción / Entorno.';

CREATE TABLE public.senas (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    categoria_id       uuid        NOT NULL REFERENCES public.categorias(id) ON DELETE RESTRICT,
    glosa              varchar(60) NOT NULL UNIQUE CHECK (glosa = upper(glosa)),
    nombre_comun       varchar(80) NOT NULL,
    tipo               varchar(10) NOT NULL CHECK (tipo IN ('ESTATICA', 'DINAMICA')),
    definicion         text,
    contexto_uso       text,
    advertencia        text,
    configuracion_mano varchar(80)  NOT NULL,
    punto_articulacion varchar(80)  NOT NULL,
    orientacion_palma  varchar(80)  NOT NULL,
    movimiento_trazo   varchar(120) NOT NULL,
    orden_en_categoria smallint    NOT NULL,
    soporta_camara     boolean     NOT NULL DEFAULT false,
    validada_en        date,
    activo             boolean     NOT NULL DEFAULT true,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now()
);
COMMENT ON COLUMN public.senas.advertencia    IS 'Nota preventiva opcional cuando aplique (confusiones frecuentes, matices regionales o de ejecución).';
COMMENT ON COLUMN public.senas.soporta_camara IS 'true solo si la seña está en el subconjunto con cámara del MVP (Alfabeto, Números, Familia y personas, Estados de ánimo, Saludos y normas de cortesía) y en la versión vigente del modelo TFLite.';
COMMENT ON COLUMN public.senas.validada_en     IS 'Fecha de validación con especialista; NULL = pendiente. Respalda la etiqueta "Repertorio LSN validado con especialista".';

CREATE TABLE public.multimedia_senas (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    sena_id       uuid         NOT NULL REFERENCES public.senas(id) ON DELETE CASCADE,
    tipo_recurso  varchar(10)  NOT NULL CHECK (tipo_recurso IN ('VIDEO', 'AVATAR', 'IMAGEN')),
    etiqueta      varchar(40)  NOT NULL,
    storage_path  text         NOT NULL,
    duracion_ms   integer      CHECK (duracion_ms > 0),
    tamano_bytes  integer      NOT NULL CHECK (tamano_bytes > 0),
    es_referencial boolean     NOT NULL DEFAULT true,
    es_principal  boolean      NOT NULL DEFAULT false,
    orden         smallint     NOT NULL DEFAULT 0,
    activo        boolean      NOT NULL DEFAULT true,
    created_at    timestamptz  NOT NULL DEFAULT now(),
    updated_at    timestamptz  NOT NULL DEFAULT now(),
    poster_path   text,
    mime_type     varchar(80),
    CONSTRAINT uq_multimedia_orden UNIQUE (sena_id, orden),
    CONSTRAINT chk_multimedia_duracion CHECK (tipo_recurso <> 'IMAGEN' OR duracion_ms IS NULL),
    CONSTRAINT chk_multimedia_tamano_bucket CHECK (tamano_bytes > 0 AND tamano_bytes <= 15728640),
    CONSTRAINT chk_multimedia_mime_coherente CHECK (
        mime_type IS NULL
        OR (tipo_recurso = 'IMAGEN' AND mime_type IN ('image/webp', 'image/png'))
        OR (tipo_recurso IN ('VIDEO', 'AVATAR') AND mime_type = 'video/mp4')
    ),
    CONSTRAINT chk_multimedia_storage_path CHECK (
        storage_path !~ '(^|/)\.\.(/|$)'
        AND storage_path !~ '\\'
        AND storage_path !~ '^/'
        AND storage_path ~* '\.(mp4|webp|png)$'
    ),
    CONSTRAINT chk_multimedia_poster_path CHECK (
        poster_path IS NULL
        OR (
          poster_path !~ '(^|/)\.\.(/|$)'
          AND poster_path !~ '\\'
          AND poster_path !~ '^/'
          AND poster_path ~* '\.(webp|png)$'
        )
    ),
    CONSTRAINT chk_multimedia_etiqueta_no_vacia CHECK (btrim(etiqueta) <> ''),
    hash_sha256              char(64)
                             CHECK (hash_sha256 IS NULL OR hash_sha256 ~ '^[a-f0-9]{64}$')
);
COMMENT ON COLUMN public.multimedia_senas.hash_sha256 IS 'SHA-256 hexadecimal del binario subido (calculado en servidor durante confirm); permite advertir duplicados en la misma seña.';
COMMENT ON COLUMN public.multimedia_senas.storage_path   IS 'Ruta relativa neutra dentro del bucket R2 senas-media (sin dominio; la URL base proviene de la configuración de entorno).';
COMMENT ON COLUMN public.multimedia_senas.es_referencial IS 'true = se rotula "Ilustración referencial" (no es grabación del corpus validado).';
COMMENT ON COLUMN public.multimedia_senas.tamano_bytes   IS 'Permite estimar la descarga completa (~35 MB) y respetar la cuota LRU de 80 MB.';

-- ============================================================================
-- DOMINIO 3 — PRÁCTICA, PROGRESO E INFERENCIA LOCAL
-- ============================================================================
CREATE TABLE public.tipos_actividad (
    codigo          varchar(30) PRIMARY KEY,
    nombre          varchar(60) NOT NULL,
    requiere_camara boolean     NOT NULL,
    activo          boolean     NOT NULL DEFAULT true,
    orden           smallint    NOT NULL DEFAULT 0
);
COMMENT ON TABLE public.tipos_actividad IS 'Tabla de referencia: agregar un minijuego o la lección guiada de Fase 2 es un INSERT, no un ALTER.';

CREATE TABLE public.versiones_modelo_ia (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    version_codigo       varchar(20) NOT NULL,
    tipo_modelo          varchar(10) NOT NULL DEFAULT 'ESTATICO'
                         CHECK (tipo_modelo IN ('ESTATICO', 'DINAMICO')),
    modelo_path          text        NOT NULL,
    modelo_sha256        char(64)    NOT NULL CHECK (modelo_sha256 ~ '^[a-f0-9]{64}$'),
    labels_path          text        NOT NULL,
    num_clases           smallint    NOT NULL CHECK (num_clases > 0),
    tamano_bytes         integer     NOT NULL CHECK (tamano_bytes > 0),
    es_vigente           boolean     NOT NULL DEFAULT false,
    notas_cambio         text,
    categorias_cubiertas uuid[]      NOT NULL DEFAULT '{}'::uuid[],
    exactitud            numeric(5,4) CHECK (exactitud IS NULL OR exactitud BETWEEN 0 AND 1),
    macro_f1             numeric(5,4) CHECK (macro_f1 IS NULL OR macro_f1 BETWEEN 0 AND 1),
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now()
);
COMMENT ON COLUMN public.versiones_modelo_ia.tipo_modelo IS 'ESTATICO | DINAMICO. Un modelo vigente por tipo (índice único parcial en 0002).';
COMMENT ON COLUMN public.versiones_modelo_ia.notas_cambio IS 'Notas de versión/changelog para operadores del panel.';
COMMENT ON COLUMN public.versiones_modelo_ia.categorias_cubiertas IS 'IDs de categorías del catálogo cubiertas por el modelo.';
COMMENT ON COLUMN public.versiones_modelo_ia.exactitud IS 'Métrica de evaluación de referencia (0..1).';
COMMENT ON COLUMN public.versiones_modelo_ia.macro_f1 IS 'Macro-F1 de evaluación de referencia (0..1).';

CREATE TABLE public.favoritos (
    usuario_id uuid        NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    sena_id    uuid        NOT NULL REFERENCES public.senas(id)    ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (usuario_id, sena_id)
);

CREATE TABLE public.sesiones_practica (
    id                uuid PRIMARY KEY,
    usuario_id        uuid        NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    tipo_actividad    varchar(30) NOT NULL REFERENCES public.tipos_actividad(codigo),
    categoria_id      uuid        REFERENCES public.categorias(id) ON DELETE SET NULL,
    ocurrio_en        timestamptz NOT NULL,
    duracion_segundos integer     NOT NULL CHECK (duracion_segundos BETWEEN 0 AND 7200),
    con_temporizador  boolean     NOT NULL DEFAULT false,
    dispositivo_modelo varchar(80),
    fecha_local       date GENERATED ALWAYS AS ((ocurrio_en AT TIME ZONE 'America/Managua')::date) STORED,
    created_at        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_sesion_propietario UNIQUE (id, usuario_id)
);
COMMENT ON COLUMN public.sesiones_practica.id          IS 'UUID v4 del cliente; reintentos con el mismo id no duplican (ON CONFLICT DO NOTHING).';
COMMENT ON COLUMN public.sesiones_practica.fecha_local IS 'Día calendario en hora de Nicaragua (UTC-6, sin horario de verano). Base del cálculo de racha.';

CREATE TABLE public.intentos_sena (
    id                uuid PRIMARY KEY,
    sesion_id         uuid        NOT NULL,
    usuario_id        uuid        NOT NULL,
    sena_id           uuid        NOT NULL REFERENCES public.senas(id) ON DELETE RESTRICT,
    resultado         varchar(10) NOT NULL CHECK (resultado IN ('ACIERTO', 'FALLO', 'TIMEOUT')),
    tiempo_ms         integer     NOT NULL CHECK (tiempo_ms >= 0),
    confianza_ia      real        CHECK (confianza_ia BETWEEN 0 AND 1),
    version_modelo_id uuid        REFERENCES public.versiones_modelo_ia(id) ON DELETE RESTRICT,
    ocurrio_en        timestamptz NOT NULL,
    created_at        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_intento_sesion FOREIGN KEY (sesion_id, usuario_id)
        REFERENCES public.sesiones_practica (id, usuario_id) ON DELETE CASCADE,
    CONSTRAINT chk_intento_ia CHECK (version_modelo_id IS NULL OR confianza_ia IS NOT NULL)
);
COMMENT ON TABLE public.intentos_sena IS 'Hecho atómico: una respuesta o verificación sobre una seña. Fuente única de "señas practicadas" y "señas dominadas". No almacena imágenes ni video ni landmarks.';

-- ============================================================================
-- DOMINIO 4 — COMUNIDAD Y MODERACIÓN
-- ============================================================================
CREATE TABLE public.hilos_foro (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id  uuid         NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    titulo      varchar(150) NOT NULL CHECK (char_length(btrim(titulo)) >= 5),
    cuerpo      text         NOT NULL CHECK (char_length(btrim(cuerpo)) BETWEEN 1 AND 5000),
    etiqueta    varchar(20)  NOT NULL CHECK (etiqueta IN ('COMUNIDAD', 'DUDAS_SENAS', 'CONSEJOS', 'EXPERIENCIAS')),
    votos_count integer      NOT NULL DEFAULT 0,
    estado      varchar(20)  NOT NULL DEFAULT 'ACTIVO' CHECK (estado IN ('ACTIVO', 'OCULTO_PREVENTIVO', 'ELIMINADO')),
    created_at  timestamptz  NOT NULL DEFAULT now(),
    updated_at  timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE public.comentarios_foro (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    hilo_id             uuid        NOT NULL REFERENCES public.hilos_foro(id)       ON DELETE CASCADE,
    comentario_padre_id uuid        REFERENCES public.comentarios_foro(id)          ON DELETE CASCADE,
    usuario_id          uuid        NOT NULL REFERENCES public.perfiles(id)         ON DELETE CASCADE,
    contenido           text        NOT NULL CHECK (char_length(btrim(contenido)) BETWEEN 1 AND 2000),
    votos_count         integer     NOT NULL DEFAULT 0,
    estado              varchar(20) NOT NULL DEFAULT 'ACTIVO' CHECK (estado IN ('ACTIVO', 'OCULTO_PREVENTIVO', 'ELIMINADO')),
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.votos_foro (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id    uuid        NOT NULL REFERENCES public.perfiles(id)        ON DELETE CASCADE,
    hilo_id       uuid        REFERENCES public.hilos_foro(id)               ON DELETE CASCADE,
    comentario_id uuid        REFERENCES public.comentarios_foro(id)         ON DELETE CASCADE,
    tipo_voto     varchar(4)  NOT NULL CHECK (tipo_voto IN ('UP', 'DOWN')),
    created_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_voto_hilo       UNIQUE (usuario_id, hilo_id),
    CONSTRAINT uq_voto_comentario UNIQUE (usuario_id, comentario_id),
    CONSTRAINT chk_voto_destino   CHECK ((hilo_id IS NULL) <> (comentario_id IS NULL))
);

CREATE TABLE public.reportes_moderacion (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_reporta_id uuid        NOT NULL REFERENCES public.perfiles(id)        ON DELETE CASCADE,
    hilo_id            uuid        REFERENCES public.hilos_foro(id)               ON DELETE CASCADE,
    comentario_id      uuid        REFERENCES public.comentarios_foro(id)         ON DELETE CASCADE,
    motivo             varchar(20) NOT NULL CHECK (motivo IN ('LENGUAJE_OFENSIVO', 'SPAM', 'DESINFORMACION_LSN', 'OTRO')),
    created_at         timestamptz NOT NULL DEFAULT now(),
    detalle            varchar(300),
    CONSTRAINT uq_reporte_hilo       UNIQUE (usuario_reporta_id, hilo_id),
    CONSTRAINT uq_reporte_comentario UNIQUE (usuario_reporta_id, comentario_id),
    CONSTRAINT chk_reporte_destino   CHECK ((hilo_id IS NULL) <> (comentario_id IS NULL)),
    CONSTRAINT chk_reporte_detalle_len CHECK (detalle IS NULL OR char_length(btrim(detalle)) >= 5)
);

-- ============================================================================
-- DOMINIO 5 — CULTURA E INFORMACIÓN (solo lectura para el cliente)
-- ============================================================================
CREATE TABLE public.articulos_culturales (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug              varchar(60)  NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    tipo              varchar(20)  NOT NULL CHECK (tipo IN ('HISTORIA', 'MARCO_LEGAL', 'MITOS_REALIDADES', 'CONVIVENCIA')),
    titulo            varchar(150) NOT NULL,
    subtitulo         varchar(200),
    cuerpo_markdown   text         NOT NULL,
    portada_path      text,
    fuente_referencia text,
    quiz_jsonb        jsonb       CHECK (quiz_jsonb IS NULL OR jsonb_typeof(quiz_jsonb) = 'array'),
    revisado_en       date,
    orden             smallint     NOT NULL DEFAULT 0,
    activo            boolean      NOT NULL DEFAULT true,
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT chk_articulos_textos_no_vacios CHECK (btrim(titulo) <> '' AND btrim(cuerpo_markdown) <> ''),
    CONSTRAINT chk_articulos_orden_no_negativo CHECK (orden >= 0)
);
COMMENT ON COLUMN public.articulos_culturales.quiz_jsonb  IS 'Opcional (Opción A): arreglo de 3 a 5 preguntas de quiz cultural; el progreso del usuario se guarda solo en local (AsyncStorage) y no se mezcla con intentos_sena.';
COMMENT ON COLUMN public.articulos_culturales.revisado_en IS 'Revisión editorial con asesores de la comunidad Sorda; NULL = pendiente.';

CREATE TABLE public.directorio_apoyo (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre       varchar(120) NOT NULL,
    tipo         varchar(20)  NOT NULL CHECK (tipo IN ('ASOCIACION_SORDOS', 'ESCUELA_ESPECIAL', 'INSTITUCION_APOYO')),
    departamento varchar(40)  NOT NULL,
    municipio    varchar(60)  NOT NULL,
    direccion    text         NOT NULL,
    telefono     varchar(30),
    latitud      numeric(9,6) CHECK (latitud  BETWEEN -90  AND 90),
    longitud     numeric(9,6) CHECK (longitud BETWEEN -180 AND 180),
    verificado_en date,
    activo       boolean      NOT NULL DEFAULT true,
    created_at   timestamptz  NOT NULL DEFAULT now(),
    updated_at   timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT chk_directorio_coordenadas CHECK ((latitud IS NULL) = (longitud IS NULL)),
    CONSTRAINT chk_directorio_not_null_island CHECK (latitud IS NULL OR NOT (abs(latitud) < 0.000001 AND abs(longitud) < 0.000001)),
    CONSTRAINT chk_directorio_textos_no_vacios CHECK (
        btrim(nombre) <> ''
        AND btrim(departamento) <> ''
        AND btrim(municipio) <> ''
        AND btrim(direccion) <> ''
    )
);
COMMENT ON COLUMN public.directorio_apoyo.verificado_en IS 'Verificación de teléfono y dirección; NULL = pendiente (activo pendiente en 8.5).';

CREATE TABLE public.recursos (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug            varchar(60)  NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    titulo          varchar(150) NOT NULL,
    descripcion     text,
    tipo_recurso    varchar(20)  NOT NULL DEFAULT 'DOCUMENTO',
    storage_path    text,
    url_externa     text,
    es_local_bundle boolean      NOT NULL DEFAULT false,
    tamano_bytes    integer      CHECK (tamano_bytes IS NULL OR tamano_bytes > 0),
    orden           smallint     NOT NULL DEFAULT 0,
    activo          boolean      NOT NULL DEFAULT true,
    created_at      timestamptz  NOT NULL DEFAULT now(),
    updated_at      timestamptz  NOT NULL DEFAULT now(),
    mime_type       varchar(80),
    thumbnail_path  text,
    CONSTRAINT chk_recurso_origen CHECK (storage_path IS NOT NULL OR url_externa IS NOT NULL OR es_local_bundle)
);
COMMENT ON TABLE public.recursos IS 'Materiales de apoyo (documentos, guías, infografías, enlaces) para la sección Tutor y Recursos del Módulo 4. El Tutor LSN es sin estado y no persiste historial de chat.';

CREATE TABLE public.preguntas_frecuentes (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tema           varchar(40) NOT NULL,
    pregunta       text        NOT NULL,
    respuesta      text        NOT NULL,
    sena_id        uuid        REFERENCES public.senas(id)                ON DELETE SET NULL,
    articulo_id    uuid        REFERENCES public.articulos_culturales(id) ON DELETE SET NULL,
    institucion_id uuid        REFERENCES public.directorio_apoyo(id)     ON DELETE SET NULL,
    recurso_id     uuid        REFERENCES public.recursos(id)             ON DELETE SET NULL,
    orden          smallint    NOT NULL DEFAULT 0,
    activo         boolean     NOT NULL DEFAULT true,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chk_faq_un_destino CHECK (
        (sena_id IS NOT NULL)::int + (articulo_id IS NOT NULL)::int + (institucion_id IS NOT NULL)::int + (recurso_id IS NOT NULL)::int <= 1)
);
