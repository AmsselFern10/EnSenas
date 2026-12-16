-- ============================================================================
-- EnSeñas — Esquema depurado v3.1 (Primer MVP) — Supabase / PostgreSQL 15+
-- Migración 001 UP  ·  18 tablas  ·  5 dominios  ·  RLS en todas las tablas
--
-- Estado: PROPUESTA de la auditoría del 2026-12-10. No sustituye a
--         ../Diseno_Base_de_Datos_Relacional_Supabase.md (v2.6, intacto).
-- Alcance: solo los seis módulos del Primer MVP (proyecto-clasificacion-alcance.md §3.1).
--
-- Principios de diseño (para minimizar modificaciones futuras):
--  P1. Claves UUID en todas las tablas de entidad. Los eventos creados sin
--      conexión usan el UUID generado en el cliente como PK (idempotencia).
--  P2. Los hechos se guardan como eventos inmutables (sesiones_practica,
--      intentos_sena). Racha, señas practicadas y señas dominadas se DERIVAN
--      (vistas/RPC): cambiar una definición no exige migrar ni rellenar datos.
--  P3. Los conjuntos de valores que crecerán (tipos de actividad) son una tabla
--      de referencia, no un CHECK: agregar un valor es un INSERT.
--  P4. Fase 2 se agrega SOLO con tablas nuevas que apuntan a tablas del MVP.
--      Ninguna tabla del MVP guarda columnas de Fase 2 (XP, lecciones, medallas).
--  P5. Catálogos con borrado lógico (activo) y SELECT público de TODAS las filas
--      (tombstones): la sincronización incremental por updated_at detecta bajas.
--  P6. Denegación por defecto: se revoca todo a anon/authenticated y se concede
--      explícitamente tabla por tabla o columna por columna.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 0. Privilegios por defecto (aplica también a las tablas de Fase 2)
-- ----------------------------------------------------------------------------
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;

-- ----------------------------------------------------------------------------
-- 1. Funciones utilitarias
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

-- ============================================================================
-- DOMINIO 1 — IDENTIDAD Y PREFERENCIAS (cuenta registrada; el invitado NO existe en la nube)
-- ============================================================================
CREATE TABLE public.perfiles (
    id                      uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    alias                   varchar(40) NOT NULL
                            CHECK (char_length(btrim(alias)) BETWEEN 2 AND 40),
    -- Decisión pendiente del investigador (consentimiento informado de telemetría).
    consentimiento_datos_en timestamptz,
    created_at              timestamptz NOT NULL DEFAULT now(),
    updated_at              timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.perfiles IS 'Identidad pública mínima (id, alias). Correo y credenciales viven solo en auth.users.';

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
COMMENT ON COLUMN public.senas.soporta_camara IS 'true solo si la seña está en el subconjunto con cámara del MVP (Alfabeto, Números, Saludos y normas de cortesía, Estados y emociones, Colores) y en la versión vigente del modelo TFLite.';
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
    CONSTRAINT uq_multimedia_orden UNIQUE (sena_id, orden),
    CONSTRAINT chk_multimedia_duracion CHECK (tipo_recurso <> 'IMAGEN' OR duracion_ms IS NULL)
);
COMMENT ON COLUMN public.multimedia_senas.storage_path   IS 'Ruta dentro del bucket senas-media (no URL completa: la URL depende del entorno).';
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
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    version_codigo varchar(20) NOT NULL UNIQUE,
    modelo_path    text        NOT NULL,
    modelo_sha256  char(64)    NOT NULL CHECK (modelo_sha256 ~ '^[a-f0-9]{64}$'),
    labels_path    text        NOT NULL,
    num_clases     smallint    NOT NULL CHECK (num_clases > 0),
    tamano_bytes   integer     NOT NULL CHECK (tamano_bytes > 0),
    es_vigente     boolean     NOT NULL DEFAULT false,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_modelo_vigente ON public.versiones_modelo_ia ((true)) WHERE es_vigente;

CREATE TABLE public.favoritos (
    usuario_id uuid        NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    sena_id    uuid        NOT NULL REFERENCES public.senas(id)    ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (usuario_id, sena_id)
);

CREATE TABLE public.sesiones_practica (
    id                uuid PRIMARY KEY,   -- generado en el cliente: idempotencia offline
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
    id                uuid PRIMARY KEY,   -- generado en el cliente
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
-- DOMINIO 4 — COMUNIDAD Y MODERACIÓN (requiere cuenta para participar; lectura abierta)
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
    CONSTRAINT uq_reporte_hilo       UNIQUE (usuario_reporta_id, hilo_id),
    CONSTRAINT uq_reporte_comentario UNIQUE (usuario_reporta_id, comentario_id),
    CONSTRAINT chk_reporte_destino   CHECK ((hilo_id IS NULL) <> (comentario_id IS NULL))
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
    updated_at        timestamptz  NOT NULL DEFAULT now()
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
    CONSTRAINT chk_directorio_coordenadas CHECK ((latitud IS NULL) = (longitud IS NULL))
);
COMMENT ON COLUMN public.directorio_apoyo.verificado_en IS 'Verificación de teléfono y dirección; NULL = pendiente (activo pendiente en 8.5).';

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
    CONSTRAINT chk_recurso_origen CHECK (storage_path IS NOT NULL OR url_externa IS NOT NULL OR es_local_bundle)
);
COMMENT ON TABLE public.recursos IS 'Materiales de apoyo (documentos, guías, infografías, enlaces) para la sección Tutor y Recursos del Módulo 4. El Tutor LSN es sin estado y no persiste historial de chat.';

-- ============================================================================
-- ÍNDICES (cobertura de claves foráneas + consultas frecuentes)
-- ============================================================================
CREATE INDEX idx_senas_categoria        ON public.senas (categoria_id, orden_en_categoria);
CREATE UNIQUE INDEX uq_multimedia_principal ON public.multimedia_senas (sena_id) WHERE es_principal;
CREATE INDEX idx_favoritos_sena         ON public.favoritos (sena_id);

CREATE INDEX idx_sesiones_usuario_fecha ON public.sesiones_practica (usuario_id, fecha_local);
CREATE INDEX idx_sesiones_tipo          ON public.sesiones_practica (tipo_actividad);
CREATE INDEX idx_sesiones_categoria     ON public.sesiones_practica (categoria_id) WHERE categoria_id IS NOT NULL;
CREATE INDEX idx_intentos_usuario_sena  ON public.intentos_sena (usuario_id, sena_id);
CREATE INDEX idx_intentos_sesion        ON public.intentos_sena (sesion_id);
CREATE INDEX idx_intentos_sena          ON public.intentos_sena (sena_id);
CREATE INDEX idx_intentos_modelo        ON public.intentos_sena (version_modelo_id) WHERE version_modelo_id IS NOT NULL;

CREATE INDEX idx_hilos_feed             ON public.hilos_foro (estado, created_at DESC);
CREATE INDEX idx_hilos_usuario          ON public.hilos_foro (usuario_id);
CREATE INDEX idx_comentarios_hilo       ON public.comentarios_foro (hilo_id, created_at);
CREATE INDEX idx_comentarios_padre      ON public.comentarios_foro (comentario_padre_id) WHERE comentario_padre_id IS NOT NULL;
CREATE INDEX idx_comentarios_usuario    ON public.comentarios_foro (usuario_id);
CREATE INDEX idx_votos_hilo             ON public.votos_foro (hilo_id)       WHERE hilo_id IS NOT NULL;
CREATE INDEX idx_votos_comentario       ON public.votos_foro (comentario_id) WHERE comentario_id IS NOT NULL;
CREATE INDEX idx_reportes_hilo          ON public.reportes_moderacion (hilo_id)       WHERE hilo_id IS NOT NULL;
CREATE INDEX idx_reportes_comentario    ON public.reportes_moderacion (comentario_id) WHERE comentario_id IS NOT NULL;

CREATE INDEX idx_faq_sena               ON public.preguntas_frecuentes (sena_id)        WHERE sena_id IS NOT NULL;
CREATE INDEX idx_faq_articulo           ON public.preguntas_frecuentes (articulo_id)    WHERE articulo_id IS NOT NULL;
CREATE INDEX idx_faq_institucion        ON public.preguntas_frecuentes (institucion_id) WHERE institucion_id IS NOT NULL;
CREATE INDEX idx_faq_recurso            ON public.preguntas_frecuentes (recurso_id)     WHERE recurso_id IS NOT NULL;

-- ============================================================================
-- TRIGGERS
-- ============================================================================
CREATE TRIGGER trg_perfiles_upd      BEFORE UPDATE ON public.perfiles              FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_preferencias_upd  BEFORE UPDATE ON public.preferencias_usuario  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_categorias_upd    BEFORE UPDATE ON public.categorias            FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_senas_upd         BEFORE UPDATE ON public.senas                 FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_multimedia_upd    BEFORE UPDATE ON public.multimedia_senas      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_modelos_upd       BEFORE UPDATE ON public.versiones_modelo_ia   FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_hilos_upd         BEFORE UPDATE ON public.hilos_foro            FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_comentarios_upd   BEFORE UPDATE ON public.comentarios_foro      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_articulos_upd     BEFORE UPDATE ON public.articulos_culturales  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_directorio_upd    BEFORE UPDATE ON public.directorio_apoyo      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_faq_upd           BEFORE UPDATE ON public.preguntas_frecuentes  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_recursos_upd      BEFORE UPDATE ON public.recursos              FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_sesiones_fecha    BEFORE INSERT ON public.sesiones_practica FOR EACH ROW EXECUTE FUNCTION public.validar_ocurrio_en();
CREATE TRIGGER trg_intentos_fecha    BEFORE INSERT ON public.intentos_sena     FOR EACH ROW EXECUTE FUNCTION public.validar_ocurrio_en();

-- Alta automática de perfil y preferencias al registrarse (correo o Google).
-- El alias se sanea: el metadato lo controla el cliente.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_alias text;
BEGIN
    v_alias := left(btrim(coalesce(
        NEW.raw_user_meta_data ->> 'alias',
        NEW.raw_user_meta_data ->> 'nombre_completo',
        NEW.raw_user_meta_data ->> 'full_name',
        '')), 40);
    IF char_length(v_alias) < 2 THEN
        v_alias := 'Aprendiz EnSeñas';
    END IF;
    INSERT INTO public.perfiles (id, alias) VALUES (NEW.id, v_alias);
    INSERT INTO public.preferencias_usuario (usuario_id) VALUES (NEW.id);
    RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Comentarios: mismo hilo, máximo 2 niveles, hilo y padre visibles (no ocultos/eliminados)
CREATE OR REPLACE FUNCTION public.check_comentario()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_padre public.comentarios_foro%ROWTYPE;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.hilos_foro WHERE id = NEW.hilo_id AND estado = 'ACTIVO') THEN
        RAISE EXCEPTION 'El hilo no admite nuevos comentarios.';
    END IF;
    IF NEW.comentario_padre_id IS NOT NULL THEN
        SELECT * INTO v_padre FROM public.comentarios_foro WHERE id = NEW.comentario_padre_id;
        IF NOT FOUND OR v_padre.hilo_id <> NEW.hilo_id THEN
            RAISE EXCEPTION 'El comentario padre no pertenece al mismo hilo.';
        END IF;
        IF v_padre.comentario_padre_id IS NOT NULL THEN
            RAISE EXCEPTION 'Máximo 2 niveles de anidación en comentarios.';
        END IF;
        IF v_padre.estado <> 'ACTIVO' THEN
            RAISE EXCEPTION 'No se puede responder a un comentario oculto o eliminado.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_check_comentario BEFORE INSERT ON public.comentarios_foro
    FOR EACH ROW EXECUTE FUNCTION public.check_comentario();

-- Máquina de estados de moderación (ELIMINADO es terminal)
CREATE OR REPLACE FUNCTION public.validar_transicion_estado()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    IF NEW.estado = OLD.estado THEN
        RETURN NEW;
    END IF;
    IF (OLD.estado = 'ACTIVO'            AND NEW.estado IN ('OCULTO_PREVENTIVO', 'ELIMINADO'))
    OR (OLD.estado = 'OCULTO_PREVENTIVO' AND NEW.estado IN ('ACTIVO', 'ELIMINADO')) THEN
        RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Transición de estado no permitida: % -> %', OLD.estado, NEW.estado;
END;
$$;
CREATE TRIGGER trg_hilos_estado       BEFORE UPDATE OF estado ON public.hilos_foro
    FOR EACH ROW EXECUTE FUNCTION public.validar_transicion_estado();
CREATE TRIGGER trg_comentarios_estado BEFORE UPDATE OF estado ON public.comentarios_foro
    FOR EACH ROW EXECUTE FUNCTION public.validar_transicion_estado();

-- Contador de votos (INSERT, DELETE y cambio UP <-> DOWN) para hilos y comentarios
CREATE OR REPLACE FUNCTION public.sync_votos()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_fila  public.votos_foro%ROWTYPE;
    v_delta integer;
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_fila := NEW;
        v_delta := CASE WHEN NEW.tipo_voto = 'UP' THEN 1 ELSE -1 END;
    ELSIF TG_OP = 'DELETE' THEN
        v_fila := OLD;
        v_delta := CASE WHEN OLD.tipo_voto = 'UP' THEN -1 ELSE 1 END;
    ELSE
        IF OLD.tipo_voto = NEW.tipo_voto THEN RETURN NULL; END IF;
        v_fila := NEW;
        v_delta := CASE WHEN NEW.tipo_voto = 'UP' THEN 2 ELSE -2 END;
    END IF;

    IF v_fila.hilo_id IS NOT NULL THEN
        UPDATE public.hilos_foro SET votos_count = votos_count + v_delta WHERE id = v_fila.hilo_id;
    ELSE
        UPDATE public.comentarios_foro SET votos_count = votos_count + v_delta WHERE id = v_fila.comentario_id;
    END IF;
    RETURN NULL;
END;
$$;
CREATE TRIGGER trg_sync_votos AFTER INSERT OR DELETE OR UPDATE OF tipo_voto ON public.votos_foro
    FOR EACH ROW EXECUTE FUNCTION public.sync_votos();

-- Reportes: no se reporta contenido propio (BEFORE) y 3 reportes independientes ocultan (AFTER)
CREATE OR REPLACE FUNCTION public.validar_reporte()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_autor uuid;
BEGIN
    IF NEW.hilo_id IS NOT NULL THEN
        SELECT usuario_id INTO v_autor FROM public.hilos_foro WHERE id = NEW.hilo_id;
    ELSE
        SELECT usuario_id INTO v_autor FROM public.comentarios_foro WHERE id = NEW.comentario_id;
    END IF;
    IF v_autor = NEW.usuario_reporta_id THEN
        RAISE EXCEPTION 'No se puede reportar contenido propio.';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_validar_reporte BEFORE INSERT ON public.reportes_moderacion
    FOR EACH ROW EXECUTE FUNCTION public.validar_reporte();

CREATE OR REPLACE FUNCTION public.aplicar_moderacion_preventiva()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    c_umbral CONSTANT integer := 3;
BEGIN
    IF NEW.hilo_id IS NOT NULL THEN
        IF (SELECT count(*) FROM public.reportes_moderacion WHERE hilo_id = NEW.hilo_id) >= c_umbral THEN
            UPDATE public.hilos_foro SET estado = 'OCULTO_PREVENTIVO'
             WHERE id = NEW.hilo_id AND estado = 'ACTIVO';
        END IF;
    ELSE
        IF (SELECT count(*) FROM public.reportes_moderacion WHERE comentario_id = NEW.comentario_id) >= c_umbral THEN
            UPDATE public.comentarios_foro SET estado = 'OCULTO_PREVENTIVO'
             WHERE id = NEW.comentario_id AND estado = 'ACTIVO';
        END IF;
    END IF;
    RETURN NULL;
END;
$$;
CREATE TRIGGER trg_moderacion_preventiva AFTER INSERT ON public.reportes_moderacion
    FOR EACH ROW EXECUTE FUNCTION public.aplicar_moderacion_preventiva();

-- ============================================================================
-- VISTAS Y FUNCIONES DE LECTURA (valores derivados, nunca almacenados)
-- ============================================================================
-- Respuestas visibles por hilo (respeta RLS de comentarios: security_invoker)
CREATE VIEW public.v_hilos_foro WITH (security_invoker = true) AS
SELECT h.*,
       (SELECT count(*) FROM public.comentarios_foro c
         WHERE c.hilo_id = h.id AND c.estado = 'ACTIVO') AS respuestas_count
  FROM public.hilos_foro h;

-- Progreso por seña derivado del registro de intentos.
-- "dominada" = 3 o más aciertos acumulados (UMBRAL PROVISIONAL: definir con el asesor).
CREATE VIEW public.v_progreso_senas WITH (security_invoker = true) AS
SELECT i.usuario_id,
       i.sena_id,
       count(*) FILTER (WHERE i.resultado = 'ACIERTO' AND NOT t.requiere_camara) AS aciertos_juego,
       count(*) FILTER (WHERE i.resultado = 'ACIERTO' AND t.requiere_camara)     AS aciertos_camara,
       count(*) FILTER (WHERE i.resultado <> 'ACIERTO')                          AS fallos,
       max(i.ocurrio_en)                                                         AS ultima_practica_en,
       count(*) FILTER (WHERE i.resultado = 'ACIERTO') >= 1                      AS practicada,
       count(*) FILTER (WHERE i.resultado = 'ACIERTO') >= 3                      AS dominada
  FROM public.intentos_sena i
  JOIN public.sesiones_practica s ON s.id = i.sesion_id
  JOIN public.tipos_actividad  t ON t.codigo = s.tipo_actividad
 GROUP BY i.usuario_id, i.sena_id;

-- Métricas de la pantalla 5.0 para el usuario autenticado
CREATE OR REPLACE FUNCTION public.resumen_perfil()
RETURNS TABLE (senas_practicadas integer, senas_dominadas integer,
               racha_actual integer, tiempo_total_segundos bigint)
LANGUAGE sql STABLE SET search_path = '' AS $$
WITH uid AS (SELECT (SELECT auth.uid()) AS id),
progreso AS (
    SELECT count(*) FILTER (WHERE practicada)::int AS practicadas,
           count(*) FILTER (WHERE dominada)::int   AS dominadas
      FROM public.v_progreso_senas, uid WHERE usuario_id = uid.id
),
dias AS (
    SELECT DISTINCT fecha_local FROM public.sesiones_practica, uid WHERE usuario_id = uid.id
),
islas AS (
    SELECT fecha_local - (row_number() OVER (ORDER BY fecha_local))::int AS grupo, fecha_local FROM dias
),
rachas AS (
    SELECT max(fecha_local) AS fin, count(*)::int AS largo FROM islas GROUP BY grupo
),
racha AS (
    -- Racha vigente: termina hoy o ayer (hora de Nicaragua)
    SELECT coalesce((SELECT largo FROM rachas
                      WHERE fin >= ((now() AT TIME ZONE 'America/Managua')::date - 1)
                      ORDER BY fin DESC LIMIT 1), 0) AS dias
),
tiempo AS (
    SELECT coalesce(sum(duracion_segundos), 0)::bigint AS segundos
      FROM public.sesiones_practica, uid WHERE usuario_id = uid.id
)
SELECT progreso.practicadas, progreso.dominadas, racha.dias, tiempo.segundos
  FROM progreso, racha, tiempo;
$$;

-- Sincronización atómica e idempotente de una sesión con sus intentos (el cliente reintenta sin riesgo)
CREATE OR REPLACE FUNCTION public.sincronizar_sesion(p_sesion jsonb, p_intentos jsonb DEFAULT '[]'::jsonb)
RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    v_uid uuid := (SELECT auth.uid());
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Se requiere una cuenta autenticada.' USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.sesiones_practica
        (id, usuario_id, tipo_actividad, categoria_id, ocurrio_en, duracion_segundos, con_temporizador, dispositivo_modelo)
    VALUES ((p_sesion ->> 'id')::uuid, v_uid, p_sesion ->> 'tipo_actividad',
            NULLIF(p_sesion ->> 'categoria_id', '')::uuid,
            (p_sesion ->> 'ocurrio_en')::timestamptz,
            (p_sesion ->> 'duracion_segundos')::integer,
            coalesce((p_sesion ->> 'con_temporizador')::boolean, false),
            p_sesion ->> 'dispositivo_modelo')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.intentos_sena
        (id, sesion_id, usuario_id, sena_id, resultado, tiempo_ms, confianza_ia, version_modelo_id, ocurrio_en)
    SELECT (e ->> 'id')::uuid, (p_sesion ->> 'id')::uuid, v_uid, (e ->> 'sena_id')::uuid,
           e ->> 'resultado', (e ->> 'tiempo_ms')::integer, (e ->> 'confianza_ia')::real,
           NULLIF(e ->> 'version_modelo_id', '')::uuid, (e ->> 'ocurrio_en')::timestamptz
      FROM jsonb_array_elements(p_intentos) AS e
    ON CONFLICT (id) DO NOTHING;
END;
$$;

-- Borrado lógico por el autor (el cliente no tiene UPDATE sobre foro)
CREATE OR REPLACE FUNCTION public.eliminar_propio_hilo(p_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
    UPDATE public.hilos_foro SET estado = 'ELIMINADO'
     WHERE id = p_id AND usuario_id = (SELECT auth.uid()) AND estado <> 'ELIMINADO';
$$;
CREATE OR REPLACE FUNCTION public.eliminar_propio_comentario(p_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
    UPDATE public.comentarios_foro SET estado = 'ELIMINADO'
     WHERE id = p_id AND usuario_id = (SELECT auth.uid()) AND estado <> 'ELIMINADO';
$$;

-- ============================================================================
-- PRIVILEGIOS (denegar por defecto, conceder lo mínimo)
-- ============================================================================
REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;

-- Lectura pública de catálogos y contenido (incluye filas inactivas: tombstones)
GRANT SELECT ON public.categorias, public.senas, public.multimedia_senas, public.tipos_actividad,
               public.versiones_modelo_ia, public.articulos_culturales, public.directorio_apoyo,
               public.preguntas_frecuentes, public.recursos
    TO anon, authenticated;
-- Foro: lectura abierta (invitados incluidos); solo se expone id y alias del perfil
GRANT SELECT (id, alias) ON public.perfiles TO anon, authenticated;
GRANT SELECT ON public.hilos_foro, public.comentarios_foro, public.v_hilos_foro TO anon, authenticated;

-- Escrituras del usuario autenticado, por columna
GRANT UPDATE (alias, consentimiento_datos_en) ON public.perfiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.preferencias_usuario TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.favoritos TO authenticated;
GRANT SELECT, INSERT ON public.sesiones_practica, public.intentos_sena TO authenticated;
GRANT SELECT ON public.v_progreso_senas TO authenticated;
GRANT INSERT (usuario_id, titulo, cuerpo, etiqueta)                 ON public.hilos_foro      TO authenticated;
GRANT INSERT (hilo_id, comentario_padre_id, usuario_id, contenido)  ON public.comentarios_foro TO authenticated;
GRANT SELECT, DELETE ON public.votos_foro TO authenticated;
GRANT INSERT (usuario_id, hilo_id, comentario_id, tipo_voto) ON public.votos_foro TO authenticated;
GRANT UPDATE (tipo_voto) ON public.votos_foro TO authenticated;
GRANT SELECT ON public.reportes_moderacion TO authenticated;
GRANT INSERT (usuario_reporta_id, hilo_id, comentario_id, motivo) ON public.reportes_moderacion TO authenticated;

GRANT EXECUTE ON FUNCTION public.resumen_perfil(), public.sincronizar_sesion(jsonb, jsonb),
                          public.eliminar_propio_hilo(uuid), public.eliminar_propio_comentario(uuid)
    TO authenticated;

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================
ALTER TABLE public.perfiles              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.preferencias_usuario  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categorias            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.senas                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.multimedia_senas      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tipos_actividad       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.versiones_modelo_ia   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favoritos             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sesiones_practica     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intentos_sena         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hilos_foro            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comentarios_foro      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votos_foro            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reportes_moderacion   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.articulos_culturales  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.directorio_apoyo      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.preguntas_frecuentes  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recursos              ENABLE ROW LEVEL SECURITY;

-- Catálogos y contenido: lectura pública (el cliente filtra activo = true; las bajas viajan como tombstones)
CREATE POLICY "lectura_publica" ON public.categorias           FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "lectura_publica" ON public.senas                FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "lectura_publica" ON public.multimedia_senas     FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "lectura_publica" ON public.tipos_actividad      FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "lectura_publica" ON public.versiones_modelo_ia  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "lectura_publica" ON public.articulos_culturales FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "lectura_publica" ON public.directorio_apoyo     FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "lectura_publica" ON public.preguntas_frecuentes FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "lectura_publica" ON public.recursos             FOR SELECT TO anon, authenticated USING (true);

-- Identidad y preferencias
CREATE POLICY "perfil_lectura_publica" ON public.perfiles FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "perfil_actualiza_propio" ON public.perfiles FOR UPDATE TO authenticated
    USING ((SELECT auth.uid()) = id) WITH CHECK ((SELECT auth.uid()) = id);

CREATE POLICY "preferencias_propias_select" ON public.preferencias_usuario FOR SELECT TO authenticated
    USING ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "preferencias_propias_insert" ON public.preferencias_usuario FOR INSERT TO authenticated
    WITH CHECK ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "preferencias_propias_update" ON public.preferencias_usuario FOR UPDATE TO authenticated
    USING ((SELECT auth.uid()) = usuario_id) WITH CHECK ((SELECT auth.uid()) = usuario_id);

-- Favoritos
CREATE POLICY "favoritos_select" ON public.favoritos FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "favoritos_insert" ON public.favoritos FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "favoritos_delete" ON public.favoritos FOR DELETE TO authenticated USING ((SELECT auth.uid()) = usuario_id);

-- Registro inmutable de práctica: solo INSERT y SELECT propios
CREATE POLICY "sesiones_select" ON public.sesiones_practica FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "sesiones_insert" ON public.sesiones_practica FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "intentos_select" ON public.intentos_sena     FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "intentos_insert" ON public.intentos_sena     FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = usuario_id);

-- Foro: lectura de contenido activo o propio (no eliminado)
CREATE POLICY "hilos_select" ON public.hilos_foro FOR SELECT TO anon, authenticated
    USING (estado = 'ACTIVO' OR (estado = 'OCULTO_PREVENTIVO' AND (SELECT auth.uid()) = usuario_id));
CREATE POLICY "hilos_insert" ON public.hilos_foro FOR INSERT TO authenticated
    WITH CHECK ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "comentarios_select" ON public.comentarios_foro FOR SELECT TO anon, authenticated
    USING (estado = 'ACTIVO' OR (estado = 'OCULTO_PREVENTIVO' AND (SELECT auth.uid()) = usuario_id));
CREATE POLICY "comentarios_insert" ON public.comentarios_foro FOR INSERT TO authenticated
    WITH CHECK ((SELECT auth.uid()) = usuario_id);

CREATE POLICY "votos_select" ON public.votos_foro FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "votos_insert" ON public.votos_foro FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "votos_update" ON public.votos_foro FOR UPDATE TO authenticated
    USING ((SELECT auth.uid()) = usuario_id) WITH CHECK ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "votos_delete" ON public.votos_foro FOR DELETE TO authenticated USING ((SELECT auth.uid()) = usuario_id);

CREATE POLICY "reportes_select" ON public.reportes_moderacion FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_reporta_id);
CREATE POLICY "reportes_insert" ON public.reportes_moderacion FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = usuario_reporta_id);

-- ============================================================================
-- DATOS DE REFERENCIA (tipos de actividad)
-- ============================================================================
INSERT INTO public.tipos_actividad (codigo, nombre, requiere_camara, activo, orden) VALUES
    -- 6 minijuegos sin cámara del Primer MVP (proyecto-clasificacion-alcance.md §3.1, todos con temporizador opcional)
    ('ADIVINA_SENA',         'Adivina la seña',         false, true,  1),
    ('ASOCIACION_INVERSA',   'Asociación inversa',      false, true,  2),
    ('VERDADERO_FALSO',      'Verdadero o falso',       false, true,  3),
    ('EMPAREJA_SENA',        'Encuentra el par',        false, true,  4),
    ('SELECCIONA_DIFERENTE', 'Encuentra el diferente',  false, true,  5),
    ('DACTILOLOGIA_ORDEN',   'Dactilología',            false, true,  6),
    -- Práctica motriz con verificación local (sin Modo Libre en MVP 1: guiada por categoría/ficha y deletreo)
    ('CAMARA',               'Cámara guiada',           true,  true, 10),
    ('CAMARA_DELETREO',      'Deletrear con cámara',    true,  true, 11);

-- ============================================================================
-- STORAGE (buckets con cuota y tipos MIME; la subida es solo por service_role)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES
    ('senas-media', 'senas-media', true, 15728640, ARRAY['video/mp4', 'image/webp', 'image/png']),
    ('modelos-ia',  'modelos-ia',  true, 10485760, ARRAY['application/octet-stream', 'text/plain']),
    ('recursos',    'recursos',    true, 15728640, ARRAY['application/pdf', 'image/webp', 'image/png', 'text/plain'])
ON CONFLICT (id) DO UPDATE SET file_size_limit = EXCLUDED.file_size_limit,
                               allowed_mime_types = EXCLUDED.allowed_mime_types;

COMMIT;
