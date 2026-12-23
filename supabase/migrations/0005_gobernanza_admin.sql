-- ============================================================================
-- EnSeñas — Migración consolidada 0005: Gobernanza administrativa definitiva
--   (tablas de control y bitácora, RPCs privilegiadas, disparadores y RLS).
-- Proyecto: hybxbsvboterhjsjxzdx
--
-- VERDAD ACUMULADA FOLDADA (cada objeto nace UNA sola vez con su definición
-- definitiva; cero sobreescrituras internas):
--   · admin_usuarios, bitacora_admin y su trigger/función de inmutabilidad,
--     columnas de suspensión de perfiles (foldadas en 0001) e índices de
--     métricas/auditoría → origen 0006.
--   · admin_activar_modelo / admin_registrar_multimedia y unicidad dual de
--     modelos vigentes (índices foldados en 0002) → origen 0007.
--   · admin_dashboard_metricas (versión final con modelosIA dual) y
--     admin_cambiar_estado_cuenta / admin_buscar_ids / admin_siguiente_orden_sena
--     → origen 0010 (sustituye a las versiones previas de 0006/0008).
--   · admin_idempotencia y admin_confirmar_*_idempotente → origen 0011.
--   · admin_importar_senas_lote → origen 0012.
--   · admin_actualizar_senas_masivo, admin_reordenar_categoria_senas,
--     admin_resumen_completitud_senas y admin_senas_completitud_ids → origen 0013.
--   · Desacople a Cloudflare R2 (sin storage.objects) → origen 0008 (sin buckets).
--
-- Convención: sin BEGIN/COMMIT; el gestor de migraciones aplica cada archivo en
-- una transacción atómica. Las tablas de la app móvil (18) viven en 0001 y las
-- RPCs del cliente móvil en 0003.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tabla de control administrativo (allowlist de roles)
-- ----------------------------------------------------------------------------
CREATE TABLE public.admin_usuarios (
  usuario_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  rol varchar(20) NOT NULL CHECK (rol IN ('SUPER_ADMIN', 'EDITOR', 'MODERADOR')),
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.admin_usuarios IS 'Allowlist de administradores del panel web. Fuente de verdad del rol activo; se consulta en vivo en cada Edge Function administrativa.';
COMMENT ON COLUMN public.admin_usuarios.rol IS 'SUPER_ADMIN > EDITOR > MODERADOR (jerarquía de privilegio mínimo).';

CREATE TRIGGER trg_admin_usuarios_upd
  BEFORE UPDATE ON public.admin_usuarios
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_admin_usuarios_activo_rol
  ON public.admin_usuarios (activo, rol);

ALTER TABLE public.admin_usuarios ENABLE ROW LEVEL SECURITY;
-- Sin políticas: ningún rol público/autenticado puede leer ni escribir.
-- Solo service_role (usado exclusivamente en Edge Functions) accede.
REVOKE ALL ON TABLE public.admin_usuarios FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.admin_usuarios FROM service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admin_usuarios TO service_role;

-- service_role necesita leer/actualizar perfiles para suspensión de cuentas y
-- para el listado administrativo de usuarios (las columnas administrativas no
-- son legibles por anon/authenticated).
GRANT SELECT, UPDATE ON TABLE public.perfiles TO service_role;

-- ----------------------------------------------------------------------------
-- 2. Bitácora de auditoría inmutable (solo inserción)
-- ----------------------------------------------------------------------------
CREATE TABLE public.bitacora_admin (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  accion varchar(80) NOT NULL CHECK (char_length(btrim(accion)) BETWEEN 2 AND 80),
  entidad varchar(80) NOT NULL CHECK (char_length(btrim(entidad)) BETWEEN 2 AND 80),
  entidad_id text,
  resumen_anterior jsonb,
  resumen_nuevo jsonb,
  motivo text,
  creado_en timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.bitacora_admin IS 'Bitácora administrativa inmutable (solo inserción). UPDATE/DELETE/TRUNCATE bloqueados por trigger y privilegios.';

CREATE OR REPLACE FUNCTION public.bitacora_admin_bloquear_mutacion()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'La bitácora administrativa es inmutable (solo inserción).'
    USING ERRCODE = '42501';
END;
$$;

CREATE TRIGGER trg_bitacora_admin_inmutable
  BEFORE UPDATE OR DELETE ON public.bitacora_admin
  FOR EACH STATEMENT EXECUTE FUNCTION public.bitacora_admin_bloquear_mutacion();

CREATE TRIGGER trg_bitacora_admin_sin_truncate
  BEFORE TRUNCATE ON public.bitacora_admin
  FOR EACH STATEMENT EXECUTE FUNCTION public.bitacora_admin_bloquear_mutacion();

CREATE INDEX idx_bitacora_admin_admin_fecha
  ON public.bitacora_admin (admin_id, creado_en DESC);
CREATE INDEX idx_bitacora_admin_entidad
  ON public.bitacora_admin (entidad, entidad_id);
CREATE INDEX idx_bitacora_admin_fecha
  ON public.bitacora_admin (creado_en DESC);
CREATE INDEX idx_bitacora_admin_accion
  ON public.bitacora_admin (entidad, accion, creado_en DESC);

ALTER TABLE public.bitacora_admin ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.bitacora_admin FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.bitacora_admin FROM service_role;
GRANT SELECT, INSERT ON TABLE public.bitacora_admin TO service_role;
REVOKE ALL ON FUNCTION public.bitacora_admin_bloquear_mutacion() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. Tabla de idempotencia para confirmaciones de upload e importación
-- ----------------------------------------------------------------------------
CREATE TABLE public.admin_idempotencia (
  clave       text PRIMARY KEY CHECK (char_length(btrim(clave)) BETWEEN 8 AND 120),
  admin_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  operacion   text NOT NULL,
  entidad     text NOT NULL,
  entidad_id  uuid,
  respuesta   jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.admin_idempotencia IS
  'Registro de claves de idempotencia por confirmación administrativa (multimedia, modelos IA e importación de señas). Evita duplicados y borrados compensatorios en reintentos. Solo service_role.';

ALTER TABLE public.admin_idempotencia ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_idempotencia FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.admin_idempotencia FROM service_role;
GRANT SELECT, INSERT, DELETE ON TABLE public.admin_idempotencia TO service_role;

CREATE INDEX idx_admin_idempotencia_created_at
  ON public.admin_idempotencia (created_at DESC);

-- ----------------------------------------------------------------------------
-- 4. Métricas agregadas del dashboard (solo service_role)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_dashboard_metricas()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'generadoEn', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'catalogo', jsonb_build_object(
      'categoriasActivas', (SELECT count(*)::int FROM public.categorias WHERE activo = true),
      'categoriasTotal', (SELECT count(*)::int FROM public.categorias),
      'senasActivas', (SELECT count(*)::int FROM public.senas WHERE activo = true),
      'senasInactivas', (SELECT count(*)::int FROM public.senas WHERE activo = false),
      'senasConCamara', (SELECT count(*)::int FROM public.senas WHERE activo = true AND soporta_camara = true),
      'senasConMultimedia', (
        SELECT count(DISTINCT s.id)::int
          FROM public.senas s
         WHERE s.activo = true
           AND EXISTS (
             SELECT 1 FROM public.multimedia_senas m
              WHERE m.sena_id = s.id AND m.activo = true
           )
      ),
      'multimediaActiva', (SELECT count(*)::int FROM public.multimedia_senas WHERE activo = true)
    ),
    'moderacion', jsonb_build_object(
      'reportesPendientes', (
        SELECT count(*)::int
          FROM public.reportes_moderacion r
         WHERE (
           r.hilo_id IS NOT NULL AND EXISTS (
             SELECT 1 FROM public.hilos_foro h
              WHERE h.id = r.hilo_id AND h.estado = 'ACTIVO'
           )
         ) OR (
           r.comentario_id IS NOT NULL AND EXISTS (
             SELECT 1 FROM public.comentarios_foro c
              WHERE c.id = r.comentario_id AND c.estado = 'ACTIVO'
           )
         )
      ),
      'hilosOcultos', (
        SELECT count(*)::int FROM public.hilos_foro WHERE estado = 'OCULTO_PREVENTIVO'
      ),
      'comentariosOcultos', (
        SELECT count(*)::int FROM public.comentarios_foro WHERE estado = 'OCULTO_PREVENTIVO'
      )
    ),
    'cuentas', jsonb_build_object(
      'activas', (SELECT count(*)::int FROM public.perfiles WHERE estado_cuenta = 'ACTIVO'),
      'suspendidas', (SELECT count(*)::int FROM public.perfiles WHERE estado_cuenta = 'SUSPENDIDO')
    ),
    'modelosIa', jsonb_build_object(
      'estatico', (
        SELECT jsonb_build_object(
          'versionCodigo', m.version_codigo,
          'sha256', m.modelo_sha256,
          'numClases', m.num_clases,
          'tamanoBytes', m.tamano_bytes,
          'actualizadoEn', to_char(m.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
        )
          FROM public.versiones_modelo_ia m
         WHERE m.es_vigente = true AND m.tipo_modelo = 'ESTATICO'
         LIMIT 1
      ),
      'dinamico', (
        SELECT jsonb_build_object(
          'versionCodigo', m.version_codigo,
          'sha256', m.modelo_sha256,
          'numClases', m.num_clases,
          'tamanoBytes', m.tamano_bytes,
          'actualizadoEn', to_char(m.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
        )
          FROM public.versiones_modelo_ia m
         WHERE m.es_vigente = true AND m.tipo_modelo = 'DINAMICO'
         LIMIT 1
      )
    ),
    'storage', '[]'::jsonb
  );
$$;

COMMENT ON FUNCTION public.admin_dashboard_metricas() IS 'Métricas agregadas del panel admin (catálogo, moderación, cuentas y modelos IA estático/dinámico). Las cuotas y uso real de buckets R2 las adjunta la Edge Function admin-dashboard. Solo ejecutable por service_role.';

REVOKE ALL ON FUNCTION public.admin_dashboard_metricas() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_dashboard_metricas() TO service_role;

-- ----------------------------------------------------------------------------
-- 5. RPC atómica para suspender/reactivar cuentas (candado último SUPER_ADMIN)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_cambiar_estado_cuenta(
  p_usuario_id uuid,
  p_estado_cuenta varchar,
  p_motivo text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_existing public.perfiles%ROWTYPE;
  v_updated public.perfiles%ROWTYPE;
  v_admin public.admin_usuarios%ROWTYPE;
  v_has_admin boolean := false;
  v_admin_desactivado boolean := false;
  v_super_admins_activos integer := 0;
  v_motivo text := NULLIF(btrim(COALESCE(p_motivo, '')), '');
BEGIN
  IF p_estado_cuenta NOT IN ('ACTIVO', 'SUSPENDIDO') THEN
    RAISE EXCEPTION 'Estado de cuenta inválido.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_existing
    FROM public.perfiles
   WHERE id = p_usuario_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El perfil no existe.' USING ERRCODE = 'P0002';
  END IF;

  IF v_existing.estado_cuenta = p_estado_cuenta THEN
    RAISE EXCEPTION 'ALREADY_IN_STATE' USING ERRCODE = 'P0003';
  END IF;

  SELECT * INTO v_admin
    FROM public.admin_usuarios
   WHERE usuario_id = p_usuario_id
   FOR UPDATE;
  v_has_admin := FOUND;

  IF p_estado_cuenta = 'SUSPENDIDO' THEN
    IF v_motivo IS NULL OR char_length(v_motivo) < 5 OR char_length(v_motivo) > 500 THEN
      RAISE EXCEPTION 'REASON_REQUIRED' USING ERRCODE = '22023';
    END IF;

    IF v_has_admin AND v_admin.activo AND v_admin.rol = 'SUPER_ADMIN' THEN
      PERFORM 1
        FROM public.admin_usuarios
       WHERE rol = 'SUPER_ADMIN' AND activo = true
       FOR UPDATE;

      SELECT count(*)::int INTO v_super_admins_activos
        FROM public.admin_usuarios
       WHERE rol = 'SUPER_ADMIN' AND activo = true;

      IF v_super_admins_activos <= 1 THEN
        RAISE EXCEPTION 'LAST_SUPER_ADMIN' USING ERRCODE = 'P0004';
      END IF;
    END IF;

    UPDATE public.perfiles
       SET estado_cuenta = 'SUSPENDIDO',
           motivo_suspension = v_motivo,
           suspendido_en = now()
     WHERE id = p_usuario_id
     RETURNING * INTO v_updated;

    IF v_has_admin AND v_admin.activo THEN
      UPDATE public.admin_usuarios
         SET activo = false
       WHERE usuario_id = p_usuario_id;
      v_admin_desactivado := true;
    END IF;
  ELSE
    UPDATE public.perfiles
       SET estado_cuenta = 'ACTIVO',
           motivo_suspension = NULL,
           suspendido_en = NULL
     WHERE id = p_usuario_id
     RETURNING * INTO v_updated;
  END IF;

  RETURN jsonb_build_object(
    'anterior', jsonb_build_object(
      'id', v_existing.id,
      'alias', v_existing.alias,
      'estado_cuenta', v_existing.estado_cuenta,
      'motivo_suspension', v_existing.motivo_suspension,
      'suspendido_en', v_existing.suspendido_en,
      'created_at', v_existing.created_at,
      'updated_at', v_existing.updated_at
    ),
    'item', jsonb_build_object(
      'id', v_updated.id,
      'alias', v_updated.alias,
      'estado_cuenta', v_updated.estado_cuenta,
      'motivo_suspension', v_updated.motivo_suspension,
      'suspendido_en', v_updated.suspendido_en,
      'created_at', v_updated.created_at,
      'updated_at', v_updated.updated_at
    ),
    'adminDesactivado', v_admin_desactivado,
    'rolAdminAnterior', CASE WHEN v_has_admin THEN v_admin.rol ELSE NULL END
  );
END;
$$;

COMMENT ON FUNCTION public.admin_cambiar_estado_cuenta(uuid, varchar, text) IS 'Actualiza estado de cuenta de forma atómica, impide suspender al último SUPER_ADMIN activo y sincroniza la baja administrativa en admin_usuarios. Solo service_role.';

REVOKE ALL ON FUNCTION public.admin_cambiar_estado_cuenta(uuid, varchar, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_cambiar_estado_cuenta(uuid, varchar, text) TO service_role;

-- ----------------------------------------------------------------------------
-- 6. Búsqueda insensible a mayúsculas y tildes para el panel administrativo
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_buscar_ids(
  p_recurso text,
  p_q text,
  p_limit integer DEFAULT 500
)
RETURNS uuid[]
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_norm text := public.tutor_normalize_text(p_q);
  v_pattern text;
  v_limit integer := GREATEST(1, LEAST(COALESCE(p_limit, 500), 1000));
  v_ids uuid[] := '{}'::uuid[];
BEGIN
  IF v_norm = '' THEN
    RETURN NULL;
  END IF;
  v_pattern := '%' || v_norm || '%';

  CASE p_recurso
    WHEN 'categorias' THEN
      SELECT COALESCE(array_agg(id), '{}'::uuid[]) INTO v_ids
        FROM (
          SELECT id FROM public.categorias
           WHERE public.tutor_normalize_text(nombre || ' ' || icono) LIKE v_pattern
           ORDER BY orden ASC, id ASC
           LIMIT v_limit
        ) t;
    WHEN 'senas' THEN
      SELECT COALESCE(array_agg(id), '{}'::uuid[]) INTO v_ids
        FROM (
          SELECT id FROM public.senas
           WHERE public.tutor_normalize_text(glosa || ' ' || nombre_comun) LIKE v_pattern
           ORDER BY categoria_id ASC, orden_en_categoria ASC, glosa ASC
           LIMIT v_limit
        ) t;
    WHEN 'modelos' THEN
      SELECT COALESCE(array_agg(id), '{}'::uuid[]) INTO v_ids
        FROM (
          SELECT id FROM public.versiones_modelo_ia
           WHERE public.tutor_normalize_text(version_codigo || ' ' || COALESCE(notas_cambio, '')) LIKE v_pattern
           ORDER BY created_at DESC
           LIMIT v_limit
        ) t;
    WHEN 'articulos' THEN
      SELECT COALESCE(array_agg(id), '{}'::uuid[]) INTO v_ids
        FROM (
          SELECT id FROM public.articulos_culturales
           WHERE public.tutor_normalize_text(titulo || ' ' || slug || ' ' || COALESCE(subtitulo, '')) LIKE v_pattern
           ORDER BY orden ASC, created_at DESC
           LIMIT v_limit
        ) t;
    WHEN 'directorio' THEN
      SELECT COALESCE(array_agg(id), '{}'::uuid[]) INTO v_ids
        FROM (
          SELECT id FROM public.directorio_apoyo
           WHERE public.tutor_normalize_text(nombre || ' ' || departamento || ' ' || municipio || ' ' || direccion) LIKE v_pattern
           ORDER BY departamento ASC, nombre ASC
           LIMIT v_limit
        ) t;
    WHEN 'faq' THEN
      SELECT COALESCE(array_agg(id), '{}'::uuid[]) INTO v_ids
        FROM (
          SELECT id FROM public.preguntas_frecuentes
           WHERE public.tutor_normalize_text(tema || ' ' || pregunta || ' ' || respuesta) LIKE v_pattern
           ORDER BY orden ASC, created_at DESC
           LIMIT v_limit
        ) t;
    WHEN 'recursos' THEN
      SELECT COALESCE(array_agg(id), '{}'::uuid[]) INTO v_ids
        FROM (
          SELECT id FROM public.recursos
           WHERE public.tutor_normalize_text(titulo || ' ' || slug || ' ' || COALESCE(descripcion, '')) LIKE v_pattern
           ORDER BY orden ASC, created_at DESC
           LIMIT v_limit
        ) t;
    WHEN 'hilos' THEN
      SELECT COALESCE(array_agg(id), '{}'::uuid[]) INTO v_ids
        FROM (
          SELECT id FROM public.hilos_foro
           WHERE public.tutor_normalize_text(titulo || ' ' || cuerpo) LIKE v_pattern
           ORDER BY created_at DESC
           LIMIT v_limit
        ) t;
    WHEN 'comentarios' THEN
      SELECT COALESCE(array_agg(id), '{}'::uuid[]) INTO v_ids
        FROM (
          SELECT id FROM public.comentarios_foro
           WHERE public.tutor_normalize_text(contenido) LIKE v_pattern
           ORDER BY created_at DESC
           LIMIT v_limit
        ) t;
    WHEN 'usuarios' THEN
      SELECT COALESCE(array_agg(id), '{}'::uuid[]) INTO v_ids
        FROM (
          SELECT id FROM public.perfiles
           WHERE public.tutor_normalize_text(alias) LIKE v_pattern
           ORDER BY created_at DESC
           LIMIT v_limit
        ) t;
    ELSE
      RAISE EXCEPTION 'Recurso de búsqueda inválido: %', p_recurso USING ERRCODE = '22023';
  END CASE;

  RETURN v_ids;
END;
$$;

COMMENT ON FUNCTION public.admin_buscar_ids(text, text, integer) IS 'Devuelve IDs coincidentes sin distinción de mayúsculas ni tildes usando tutor_normalize_text(). Allowlist estricta de recursos. Solo service_role.';

REVOKE ALL ON FUNCTION public.admin_buscar_ids(text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_buscar_ids(text, text, integer) TO service_role;

-- ----------------------------------------------------------------------------
-- 7. Siguiente orden disponible dentro de una categoría
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_siguiente_orden_sena(p_categoria_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(MAX(orden_en_categoria), 0)::int + 1
    FROM public.senas
   WHERE categoria_id = p_categoria_id;
$$;

COMMENT ON FUNCTION public.admin_siguiente_orden_sena(uuid) IS 'Sugiere el siguiente orden_en_categoria disponible para crear una seña. Solo service_role.';

REVOKE ALL ON FUNCTION public.admin_siguiente_orden_sena(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_siguiente_orden_sena(uuid) TO service_role;

-- ----------------------------------------------------------------------------
-- 8. RPC atómica: activar modelo vigente (por tipo)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_activar_modelo(p_modelo_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_target public.versiones_modelo_ia%ROWTYPE;
  v_anterior_id uuid;
BEGIN
  SELECT * INTO v_target
    FROM public.versiones_modelo_ia
   WHERE id = p_modelo_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El modelo de IA no existe.' USING ERRCODE = 'P0002';
  END IF;

  IF v_target.modelo_path IS NULL OR btrim(v_target.modelo_path) = ''
     OR v_target.labels_path IS NULL OR btrim(v_target.labels_path) = ''
     OR v_target.num_clases IS NULL OR v_target.num_clases <= 0 THEN
    RAISE EXCEPTION 'El modelo no tiene artefacto o etiquetas válidas.' USING ERRCODE = '22023';
  END IF;

  IF v_target.modelo_sha256 IS NULL OR v_target.modelo_sha256 !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'El hash SHA-256 del modelo no es válido.' USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_anterior_id
    FROM public.versiones_modelo_ia
   WHERE tipo_modelo = v_target.tipo_modelo
     AND es_vigente = true
     AND id <> p_modelo_id
   ORDER BY updated_at DESC
   LIMIT 1;

  UPDATE public.versiones_modelo_ia
     SET es_vigente = false
   WHERE tipo_modelo = v_target.tipo_modelo
     AND es_vigente = true
     AND id <> p_modelo_id;

  UPDATE public.versiones_modelo_ia
     SET es_vigente = true
   WHERE id = p_modelo_id;

  RETURN jsonb_build_object(
    'modeloId', p_modelo_id,
    'versionCodigo', v_target.version_codigo,
    'tipoModelo', v_target.tipo_modelo,
    'anteriorId', v_anterior_id
  );
END;
$$;

COMMENT ON FUNCTION public.admin_activar_modelo(uuid) IS 'Activa un modelo como vigente de su tipo en una transacción; devuelve el id del vigente anterior. Solo service_role.';

REVOKE ALL ON FUNCTION public.admin_activar_modelo(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_activar_modelo(uuid) TO service_role;

-- ----------------------------------------------------------------------------
-- 9. RPC atómica: registrar/confirmar multimedia (y reemplazo seguro)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_registrar_multimedia(
  p_sena_id uuid,
  p_tipo_recurso varchar,
  p_etiqueta varchar,
  p_storage_path text,
  p_poster_path text DEFAULT NULL,
  p_mime_type varchar DEFAULT NULL,
  p_duracion_ms integer DEFAULT NULL,
  p_tamano_bytes integer DEFAULT 0,
  p_es_referencial boolean DEFAULT true,
  p_es_principal boolean DEFAULT false,
  p_orden smallint DEFAULT 0,
  p_reemplaza_a_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id uuid := gen_random_uuid();
  v_row public.multimedia_senas%ROWTYPE;
  v_reemplazada public.multimedia_senas%ROWTYPE;
  v_sena_existe boolean;
BEGIN
  SELECT EXISTS (SELECT 1 FROM public.senas WHERE id = p_sena_id) INTO v_sena_existe;
  IF NOT v_sena_existe THEN
    RAISE EXCEPTION 'La seña no existe.' USING ERRCODE = 'P0002';
  END IF;

  IF p_reemplaza_a_id IS NOT NULL THEN
    SELECT * INTO v_reemplazada
      FROM public.multimedia_senas
     WHERE id = p_reemplaza_a_id AND sena_id = p_sena_id
     FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'El activo a reemplazar no pertenece a la seña indicada.' USING ERRCODE = '22023';
    END IF;
    IF v_reemplazada.orden = COALESCE(p_orden, 0) THEN
      UPDATE public.multimedia_senas
         SET orden = (
           SELECT COALESCE(MAX(orden), 0) + 1
             FROM public.multimedia_senas
            WHERE sena_id = p_sena_id
         )
       WHERE id = p_reemplaza_a_id;
    END IF;
    UPDATE public.multimedia_senas
       SET activo = false,
           es_principal = false
     WHERE id = p_reemplaza_a_id;
  END IF;

  IF coalesce(p_es_principal, false) THEN
    UPDATE public.multimedia_senas
       SET es_principal = false
     WHERE sena_id = p_sena_id
       AND es_principal = true;
  END IF;

  INSERT INTO public.multimedia_senas (
    id, sena_id, tipo_recurso, etiqueta, storage_path, poster_path, mime_type,
    duracion_ms, tamano_bytes, es_referencial, es_principal, orden, activo
  ) VALUES (
    v_id, p_sena_id, p_tipo_recurso, btrim(p_etiqueta), p_storage_path, p_poster_path,
    p_mime_type, p_duracion_ms, p_tamano_bytes, coalesce(p_es_referencial, true),
    coalesce(p_es_principal, false), coalesce(p_orden, 0), true
  )
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'sena_id', v_row.sena_id,
    'tipo_recurso', v_row.tipo_recurso,
    'etiqueta', v_row.etiqueta,
    'storage_path', v_row.storage_path,
    'poster_path', v_row.poster_path,
    'mime_type', v_row.mime_type,
    'duracion_ms', v_row.duracion_ms,
    'tamano_bytes', v_row.tamano_bytes,
    'es_referencial', v_row.es_referencial,
    'es_principal', v_row.es_principal,
    'orden', v_row.orden,
    'activo', v_row.activo,
    'created_at', v_row.created_at,
    'updated_at', v_row.updated_at,
    'reemplazadoId', p_reemplaza_a_id
  );
END;
$$;

COMMENT ON FUNCTION public.admin_registrar_multimedia(uuid, varchar, varchar, text, text, varchar, integer, integer, boolean, boolean, smallint, uuid) IS 'Inserta multimedia confirmada en una transacción, desactiva el activo reemplazado y mantiene un solo principal por seña. Solo service_role.';

REVOKE ALL ON FUNCTION public.admin_registrar_multimedia(uuid, varchar, varchar, text, text, varchar, integer, integer, boolean, boolean, smallint, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_registrar_multimedia(uuid, varchar, varchar, text, text, varchar, integer, integer, boolean, boolean, smallint, uuid) TO service_role;

-- ----------------------------------------------------------------------------
-- 10. Confirmación idempotente de multimedia (advisory lock + hash)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_confirmar_multimedia_idempotente(
  p_idempotency_key text,
  p_admin_id uuid,
  p_sena_id uuid,
  p_tipo_recurso varchar,
  p_etiqueta varchar,
  p_storage_path text,
  p_poster_path text DEFAULT NULL,
  p_mime_type varchar DEFAULT NULL,
  p_duracion_ms integer DEFAULT NULL,
  p_tamano_bytes integer DEFAULT 0,
  p_hash_sha256 char(64) DEFAULT NULL,
  p_es_referencial boolean DEFAULT true,
  p_es_principal boolean DEFAULT false,
  p_orden smallint DEFAULT 0,
  p_reemplaza_a_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clave text := btrim(COALESCE(p_idempotency_key, ''));
  v_existing public.admin_idempotencia%ROWTYPE;
  v_base jsonb;
  v_media public.multimedia_senas%ROWTYPE;
  v_row jsonb;
BEGIN
  IF char_length(v_clave) < 8 THEN
    RAISE EXCEPTION 'IDEMPOTENCY_KEY_REQUIRED' USING ERRCODE = '22023';
  END IF;
  IF p_hash_sha256 IS NOT NULL AND p_hash_sha256 !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'INVALID_HASH' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('admin-media:' || v_clave));

  SELECT * INTO v_existing
    FROM public.admin_idempotencia
   WHERE clave = v_clave
   FOR UPDATE;

  IF FOUND THEN
    IF v_existing.admin_id <> p_admin_id OR v_existing.operacion <> 'confirm-media' THEN
      RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT' USING ERRCODE = 'P0005';
    END IF;
    RETURN COALESCE(v_existing.respuesta, '{}'::jsonb);
  END IF;

  v_base := public.admin_registrar_multimedia(
    p_sena_id,
    p_tipo_recurso,
    p_etiqueta,
    p_storage_path,
    p_poster_path,
    p_mime_type,
    p_duracion_ms,
    p_tamano_bytes,
    p_es_referencial,
    p_es_principal,
    p_orden,
    p_reemplaza_a_id
  );

  UPDATE public.multimedia_senas
     SET hash_sha256 = p_hash_sha256
   WHERE id = (v_base ->> 'id')::uuid
   RETURNING * INTO v_media;

  v_row := to_jsonb(v_media) || jsonb_build_object('reemplazadoId', p_reemplaza_a_id);

  INSERT INTO public.admin_idempotencia (
    clave, admin_id, operacion, entidad, entidad_id, respuesta
  ) VALUES (
    v_clave, p_admin_id, 'confirm-media', 'multimedia_senas', v_media.id, v_row
  );

  RETURN v_row;
END;
$$;

COMMENT ON FUNCTION public.admin_confirmar_multimedia_idempotente(text, uuid, uuid, varchar, varchar, text, text, varchar, integer, integer, char(64), boolean, boolean, smallint, uuid) IS
  'Confirma multimedia con idempotencia atómica por clave y guarda hash SHA-256 en la misma transacción. Solo service_role.';

REVOKE ALL ON FUNCTION public.admin_confirmar_multimedia_idempotente(text, uuid, uuid, varchar, varchar, text, text, varchar, integer, integer, char(64), boolean, boolean, smallint, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_confirmar_multimedia_idempotente(text, uuid, uuid, varchar, varchar, text, text, varchar, integer, integer, char(64), boolean, boolean, smallint, uuid) TO service_role;

-- ----------------------------------------------------------------------------
-- 11. Confirmación idempotente de modelo IA
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_confirmar_modelo_ia_idempotente(
  p_idempotency_key text,
  p_admin_id uuid,
  p_version_codigo varchar,
  p_tipo_modelo varchar,
  p_modelo_path text,
  p_modelo_sha256 char(64),
  p_labels_path text,
  p_num_clases smallint,
  p_tamano_bytes integer,
  p_notas_cambio text DEFAULT NULL,
  p_categorias_cubiertas uuid[] DEFAULT ARRAY[]::uuid[],
  p_exactitud double precision DEFAULT NULL,
  p_macro_f1 double precision DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clave text := btrim(COALESCE(p_idempotency_key, ''));
  v_existing public.admin_idempotencia%ROWTYPE;
  v_row public.versiones_modelo_ia%ROWTYPE;
  v_json jsonb;
BEGIN
  IF char_length(v_clave) < 8 THEN
    RAISE EXCEPTION 'IDEMPOTENCY_KEY_REQUIRED' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('admin-ai-model:' || v_clave));

  SELECT * INTO v_existing
    FROM public.admin_idempotencia
   WHERE clave = v_clave
   FOR UPDATE;

  IF FOUND THEN
    IF v_existing.admin_id <> p_admin_id OR v_existing.operacion <> 'confirm-model' THEN
      RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT' USING ERRCODE = 'P0005';
    END IF;
    RETURN COALESCE(v_existing.respuesta, '{}'::jsonb);
  END IF;

  INSERT INTO public.versiones_modelo_ia (
    version_codigo, tipo_modelo, modelo_path, modelo_sha256, labels_path,
    num_clases, tamano_bytes, es_vigente, notas_cambio,
    categorias_cubiertas, exactitud, macro_f1
  ) VALUES (
    p_version_codigo, p_tipo_modelo, p_modelo_path, p_modelo_sha256, p_labels_path,
    p_num_clases, p_tamano_bytes, false, p_notas_cambio,
    COALESCE(p_categorias_cubiertas, ARRAY[]::uuid[]), p_exactitud, p_macro_f1
  )
  RETURNING * INTO v_row;

  v_json := to_jsonb(v_row);

  INSERT INTO public.admin_idempotencia (
    clave, admin_id, operacion, entidad, entidad_id, respuesta
  ) VALUES (
    v_clave, p_admin_id, 'confirm-model', 'versiones_modelo_ia', v_row.id, v_json
  );

  RETURN v_json;
END;
$$;

COMMENT ON FUNCTION public.admin_confirmar_modelo_ia_idempotente(text, uuid, varchar, varchar, text, char(64), text, smallint, integer, text, uuid[], double precision, double precision) IS
  'Registra un modelo IA con idempotencia atómica por clave. Solo service_role.';

REVOKE ALL ON FUNCTION public.admin_confirmar_modelo_ia_idempotente(text, uuid, varchar, varchar, text, char(64), text, smallint, integer, text, uuid[], double precision, double precision) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_confirmar_modelo_ia_idempotente(text, uuid, varchar, varchar, text, char(64), text, smallint, integer, text, uuid[], double precision, double precision) TO service_role;

-- ----------------------------------------------------------------------------
-- 12. Importación masiva transaccional del catálogo
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_importar_senas_lote(
  p_admin_id uuid,
  p_idempotency_key text,
  p_modo_escritura varchar,
  p_politica_errores varchar,
  p_operaciones jsonb,
  p_meta jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clave text := btrim(COALESCE(p_idempotency_key, ''));
  v_existing public.admin_idempotencia%ROWTYPE;
  v_op jsonb;
  v_accion text;
  v_fila integer;
  v_glosa text;
  v_id uuid;
  v_row_error text;
  v_creadas integer := 0;
  v_actualizadas integer := 0;
  v_omitidas_bd integer := 0;
  v_resultados jsonb := '[]'::jsonb;
  v_omitidas_detalle jsonb := COALESCE(p_meta->'omitidasDetalle', '[]'::jsonb);
  v_omitidas_base integer := COALESCE((p_meta->>'omitidas')::integer, 0);
  v_sin_cambios integer := COALESCE((p_meta->>'sinCambios')::integer, 0);
  v_total integer := COALESCE((p_meta->>'total')::integer, 0);
  v_resumen jsonb;
  v_respuesta jsonb;
  v_bitacora_id uuid;
BEGIN
  IF char_length(v_clave) < 8 THEN
    RAISE EXCEPTION 'IDEMPOTENCY_KEY_REQUIRED' USING ERRCODE = '22023';
  END IF;

  IF p_modo_escritura NOT IN ('SOLO_CREAR', 'ACTUALIZAR_POR_GLOSA') THEN
    RAISE EXCEPTION 'MODO_ESCRITURA_INVALIDO' USING ERRCODE = '22023';
  END IF;

  IF p_politica_errores NOT IN ('TODO_O_NADA', 'SOLO_VALIDAS') THEN
    RAISE EXCEPTION 'POLITICA_ERRORES_INVALIDA' USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(COALESCE(p_operaciones, '[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION 'OPERACIONES_INVALIDAS' USING ERRCODE = '22023';
  END IF;

  IF jsonb_array_length(COALESCE(p_operaciones, '[]'::jsonb)) > 150 THEN
    RAISE EXCEPTION 'BATCH_TOO_LARGE' USING ERRCODE = '54000';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('admin-import-senas:' || v_clave));

  SELECT * INTO v_existing
    FROM public.admin_idempotencia
   WHERE clave = v_clave
   FOR UPDATE;

  IF FOUND THEN
    IF v_existing.admin_id <> p_admin_id OR v_existing.operacion <> 'import-senas' THEN
      RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT' USING ERRCODE = 'P0005';
    END IF;
    RETURN COALESCE(v_existing.respuesta, '{}'::jsonb);
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('admin-import-senas-global'));

  FOR v_op IN
    SELECT value FROM jsonb_array_elements(COALESCE(p_operaciones, '[]'::jsonb))
  LOOP
    v_accion := v_op->>'accion';
    v_fila := COALESCE((v_op->>'fila')::integer, 0);
    v_glosa := v_op->>'glosa';
    v_id := NULL;
    v_row_error := NULL;

    BEGIN
      IF v_accion = 'crear' THEN
        INSERT INTO public.senas (
          categoria_id, glosa, nombre_comun, tipo, definicion, contexto_uso,
          advertencia, configuracion_mano, punto_articulacion, orientacion_palma,
          movimiento_trazo, orden_en_categoria, soporta_camara, validada_en, activo
        ) VALUES (
          (v_op->>'categoria_id')::uuid,
          v_glosa,
          v_op->>'nombre_comun',
          v_op->>'tipo',
          v_op->>'definicion',
          v_op->>'contexto_uso',
          v_op->>'advertencia',
          v_op->>'configuracion_mano',
          v_op->>'punto_articulacion',
          v_op->>'orientacion_palma',
          v_op->>'movimiento_trazo',
          (v_op->>'orden_en_categoria')::smallint,
          COALESCE((v_op->>'soporta_camara')::boolean, false),
          NULLIF(v_op->>'validada_en', '')::date,
          COALESCE((v_op->>'activo')::boolean, true)
        )
        RETURNING id INTO v_id;

        v_creadas := v_creadas + 1;
      ELSIF v_accion = 'actualizar' THEN
        UPDATE public.senas
           SET categoria_id       = (v_op->>'categoria_id')::uuid,
               nombre_comun       = v_op->>'nombre_comun',
               tipo               = v_op->>'tipo',
               definicion         = v_op->>'definicion',
               contexto_uso       = v_op->>'contexto_uso',
               advertencia        = v_op->>'advertencia',
               configuracion_mano = v_op->>'configuracion_mano',
               punto_articulacion = v_op->>'punto_articulacion',
               orientacion_palma  = v_op->>'orientacion_palma',
               movimiento_trazo   = v_op->>'movimiento_trazo',
               orden_en_categoria = (v_op->>'orden_en_categoria')::smallint,
               soporta_camara     = COALESCE((v_op->>'soporta_camara')::boolean, false),
               validada_en        = NULLIF(v_op->>'validada_en', '')::date,
               activo             = COALESCE((v_op->>'activo')::boolean, true)
         WHERE id = NULLIF(v_op->>'sena_id', '')::uuid
           AND glosa = v_glosa
        RETURNING id INTO v_id;

        IF v_id IS NULL THEN
          RAISE EXCEPTION 'La seña «%» ya no existe o cambió durante la importación.', v_glosa
            USING ERRCODE = 'P0002';
        END IF;

        v_actualizadas := v_actualizadas + 1;
      ELSE
        RAISE EXCEPTION 'Acción de importación no válida: %', COALESCE(v_accion, '(vacía)')
          USING ERRCODE = '22023';
      END IF;
    EXCEPTION WHEN OTHERS THEN
      IF p_politica_errores = 'TODO_O_NADA' THEN
        RAISE;
      END IF;
      v_omitidas_bd := v_omitidas_bd + 1;
      v_omitidas_detalle := v_omitidas_detalle || jsonb_build_array(
        jsonb_build_object(
          'fila', v_fila,
          'glosa', COALESCE(v_glosa, ''),
          'motivos', jsonb_build_array(SQLERRM)
        )
      );
      v_row_error := SQLERRM;
    END;

    IF v_row_error IS NULL THEN
      v_resultados := v_resultados || jsonb_build_array(
        jsonb_build_object(
          'fila', v_fila,
          'glosa', COALESCE(v_glosa, ''),
          'accion', v_accion,
          'senaId', v_id
        )
      );
    ELSE
      v_resultados := v_resultados || jsonb_build_array(
        jsonb_build_object(
          'fila', v_fila,
          'glosa', COALESCE(v_glosa, ''),
          'accion', 'omitida',
          'motivo', v_row_error
        )
      );
    END IF;
  END LOOP;

  v_resumen := COALESCE(p_meta, '{}'::jsonb) || jsonb_build_object(
    'modoEscritura', p_modo_escritura,
    'politicaErrores', p_politica_errores,
    'total', v_total,
    'creadas', v_creadas,
    'actualizadas', v_actualizadas,
    'sinCambios', v_sin_cambios,
    'omitidas', v_omitidas_base + v_omitidas_bd,
    'omitidasBaseDatos', v_omitidas_bd,
    'omitidasDetalle', v_omitidas_detalle
  );

  INSERT INTO public.bitacora_admin (
    admin_id, accion, entidad, entidad_id, resumen_nuevo, motivo
  ) VALUES (
    p_admin_id,
    'IMPORTAR_SENAS_MASIVO',
    'senas',
    NULL,
    v_resumen,
    NULLIF(btrim(COALESCE(p_meta->>'motivo', '')), '')
  )
  RETURNING id INTO v_bitacora_id;

  v_respuesta := jsonb_build_object(
    'creadas', v_creadas,
    'actualizadas', v_actualizadas,
    'sinCambios', v_sin_cambios,
    'omitidas', v_omitidas_base + v_omitidas_bd,
    'total', v_total,
    'filas', v_resultados,
    'bitacoraId', v_bitacora_id,
    'resumen', v_resumen
  );

  INSERT INTO public.admin_idempotencia (
    clave, admin_id, operacion, entidad, entidad_id, respuesta
  ) VALUES (
    v_clave, p_admin_id, 'import-senas', 'senas', NULL, v_respuesta
  );

  RETURN v_respuesta;
END;
$$;

COMMENT ON FUNCTION public.admin_importar_senas_lote(uuid, text, varchar, varchar, jsonb, jsonb) IS
  'Aplica un lote de señas ya revalidado por admin-catalog en una transacción, con política todo-o-nada o solo-válidas, auditoría consolidada e idempotencia. Solo service_role.';

REVOKE ALL ON FUNCTION public.admin_importar_senas_lote(uuid, text, varchar, varchar, jsonb, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_importar_senas_lote(uuid, text, varchar, varchar, jsonb, jsonb)
  TO service_role;

-- ----------------------------------------------------------------------------
-- 13. Acciones masivas auditadas sobre señas (límite duro: 500)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_actualizar_senas_masivo(
  p_admin_id uuid,
  p_operacion varchar,
  p_ids uuid[],
  p_valor_boolean boolean DEFAULT NULL,
  p_fecha date DEFAULT NULL,
  p_categoria_destino uuid DEFAULT NULL,
  p_motivo text DEFAULT NULL,
  p_contexto jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ids uuid[];
  v_total integer;
  v_existentes integer;
  v_actualizadas integer := 0;
  v_accion varchar(80);
  v_bitacora_id uuid;
  v_max_orden integer;
  v_offset integer := 0;
  v_id uuid;
  v_dup text;
  v_categoria_nombre text;
  v_resumen jsonb;
BEGIN
  IF p_admin_id IS NULL THEN
    RAISE EXCEPTION 'ADMIN_REQUERIDO' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.admin_usuarios
     WHERE usuario_id = p_admin_id AND activo = true
  ) THEN
    RAISE EXCEPTION 'ADMIN_NO_AUTORIZADO' USING ERRCODE = '42501';
  END IF;

  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'SENAS_REQUERIDAS' USING ERRCODE = '22023';
  END IF;
  SELECT COALESCE(array_agg(DISTINCT x), '{}'::uuid[]) INTO v_ids
    FROM unnest(p_ids) AS x;
  v_total := COALESCE(array_length(v_ids, 1), 0);
  IF v_total = 0 THEN
    RAISE EXCEPTION 'SENAS_REQUERIDAS' USING ERRCODE = '22023';
  END IF;
  IF v_total > 500 THEN
    RAISE EXCEPTION 'BULK_LIMIT_EXCEEDED' USING ERRCODE = '54000';
  END IF;

  IF p_operacion IS NULL OR p_operacion NOT IN (
    'SOPORTA_CAMARA', 'VALIDADA_EN', 'REASIGNAR_CATEGORIA', 'ACTIVO'
  ) THEN
    RAISE EXCEPTION 'OPERACION_MASIVA_INVALIDA' USING ERRCODE = '22023';
  END IF;

  IF p_operacion = 'ACTIVO'
     AND char_length(btrim(COALESCE(p_motivo, ''))) < 3 THEN
    RAISE EXCEPTION 'MOTIVO_REQUERIDO' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('admin-senas-orden-global'));

  PERFORM 1 FROM public.senas WHERE id = ANY(v_ids) FOR UPDATE;
  SELECT count(*) INTO v_existentes FROM public.senas WHERE id = ANY(v_ids);
  IF v_existentes <> v_total THEN
    RAISE EXCEPTION 'SENAS_NO_ENCONTRADAS' USING ERRCODE = 'P0002';
  END IF;

  IF p_operacion = 'SOPORTA_CAMARA' THEN
    IF p_valor_boolean IS NULL THEN
      RAISE EXCEPTION 'VALOR_BOOLEANO_REQUERIDO' USING ERRCODE = '22023';
    END IF;
    UPDATE public.senas
       SET soporta_camara = p_valor_boolean
     WHERE id = ANY(v_ids);
    GET DIAGNOSTICS v_actualizadas = ROW_COUNT;
    v_accion := CASE
      WHEN p_valor_boolean THEN 'ACTIVAR_CAMARA_MASIVO'
      ELSE 'DESACTIVAR_CAMARA_MASIVO'
    END;

  ELSIF p_operacion = 'VALIDADA_EN' THEN
    IF p_fecha IS NULL THEN
      RAISE EXCEPTION 'FECHA_REQUERIDA' USING ERRCODE = '22023';
    END IF;
    UPDATE public.senas
       SET validada_en = p_fecha
     WHERE id = ANY(v_ids);
    GET DIAGNOSTICS v_actualizadas = ROW_COUNT;
    v_accion := 'VALIDAR_SENAS_MASIVO';

  ELSIF p_operacion = 'ACTIVO' THEN
    IF p_valor_boolean IS NULL THEN
      RAISE EXCEPTION 'VALOR_BOOLEANO_REQUERIDO' USING ERRCODE = '22023';
    END IF;
    UPDATE public.senas
       SET activo = p_valor_boolean
     WHERE id = ANY(v_ids);
    GET DIAGNOSTICS v_actualizadas = ROW_COUNT;
    v_accion := CASE
      WHEN p_valor_boolean THEN 'MOSTRAR_SENAS_MASIVO'
      ELSE 'OCULTAR_SENAS_MASIVO'
    END;

  ELSIF p_operacion = 'REASIGNAR_CATEGORIA' THEN
    IF p_categoria_destino IS NULL THEN
      RAISE EXCEPTION 'CATEGORIA_DESTINO_REQUERIDA' USING ERRCODE = '22023';
    END IF;
    SELECT nombre INTO v_categoria_nombre
      FROM public.categorias
     WHERE id = p_categoria_destino;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'CATEGORIA_DESTINO_NO_EXISTE' USING ERRCODE = 'P0002';
    END IF;

    SELECT regexp_replace(public.tutor_normalize_text(s.nombre_comun), '\s+', ' ', 'g') INTO v_dup
      FROM public.senas s
     WHERE s.id = ANY(v_ids)
     GROUP BY regexp_replace(public.tutor_normalize_text(s.nombre_comun), '\s+', ' ', 'g')
    HAVING count(*) > 1
     LIMIT 1;
    IF v_dup IS NOT NULL THEN
      RAISE EXCEPTION 'DUPLICATE_SIGN_NAME' USING ERRCODE = '23505';
    END IF;

    SELECT s.nombre_comun INTO v_dup
      FROM public.senas s
     WHERE s.categoria_id = p_categoria_destino
       AND NOT (s.id = ANY(v_ids))
       AND regexp_replace(public.tutor_normalize_text(s.nombre_comun), '\s+', ' ', 'g') IN (
         SELECT regexp_replace(public.tutor_normalize_text(s2.nombre_comun), '\s+', ' ', 'g')
           FROM public.senas s2
          WHERE s2.id = ANY(v_ids)
       )
     LIMIT 1;
    IF v_dup IS NOT NULL THEN
      RAISE EXCEPTION 'DUPLICATE_SIGN_NAME' USING ERRCODE = '23505';
    END IF;

    SELECT COALESCE(MAX(orden_en_categoria), 0) INTO v_max_orden
      FROM public.senas
     WHERE categoria_id = p_categoria_destino
       AND NOT (id = ANY(v_ids));
    IF v_max_orden + v_total > 32767 THEN
      RAISE EXCEPTION 'ORDER_OVERFLOW' USING ERRCODE = '54000';
    END IF;

    FOR v_id IN
      SELECT id FROM public.senas
       WHERE id = ANY(v_ids)
       ORDER BY orden_en_categoria ASC, glosa ASC, id ASC
    LOOP
      v_offset := v_offset + 1;
      UPDATE public.senas
         SET categoria_id = p_categoria_destino,
             orden_en_categoria = (v_max_orden + v_offset)::smallint
       WHERE id = v_id;
    END LOOP;
    v_actualizadas := v_offset;
    v_accion := 'REASIGNAR_CATEGORIA_MASIVO';
  END IF;

  v_resumen := COALESCE(p_contexto, '{}'::jsonb) || jsonb_build_object(
    'operacion', p_operacion,
    'ids', to_jsonb(v_ids),
    'totalSolicitadas', v_total,
    'actualizadas', v_actualizadas,
    'valorBoolean', p_valor_boolean,
    'fecha', p_fecha,
    'categoriaDestinoId', p_categoria_destino,
    'categoriaDestinoNombre', v_categoria_nombre
  );

  INSERT INTO public.bitacora_admin (
    admin_id, accion, entidad, entidad_id, resumen_nuevo, motivo
  ) VALUES (
    p_admin_id,
    v_accion,
    'senas',
    NULL,
    v_resumen,
    NULLIF(btrim(COALESCE(p_motivo, '')), '')
  )
  RETURNING id INTO v_bitacora_id;

  RETURN jsonb_build_object(
    'operacion', p_operacion,
    'actualizadas', v_actualizadas,
    'totalSolicitadas', v_total,
    'bitacoraId', v_bitacora_id
  );
END;
$$;

COMMENT ON FUNCTION public.admin_actualizar_senas_masivo(uuid, varchar, uuid[], boolean, date, uuid, text, jsonb) IS
  'Aplica actualizaciones masivas auditadas sobre señas (cámara, validación, reasignación con orden consecutivo o baja/alta lógica). Límite 500, sin DELETE físico. Solo service_role.';

REVOKE ALL ON FUNCTION public.admin_actualizar_senas_masivo(uuid, varchar, uuid[], boolean, date, uuid, text, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_actualizar_senas_masivo(uuid, varchar, uuid[], boolean, date, uuid, text, jsonb)
  TO service_role;

-- ----------------------------------------------------------------------------
-- 14. Reordenamiento visual atómico por categoría
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_reordenar_categoria_senas(
  p_admin_id uuid,
  p_categoria_id uuid,
  p_ordered_ids uuid[],
  p_motivo text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ids uuid[];
  v_total integer;
  v_existentes uuid[];
  v_categoria_nombre text;
  v_actualizadas integer := 0;
  v_bitacora_id uuid;
BEGIN
  IF p_admin_id IS NULL OR p_categoria_id IS NULL THEN
    RAISE EXCEPTION 'PARAMETROS_REQUERIDOS' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.admin_usuarios
     WHERE usuario_id = p_admin_id AND activo = true
  ) THEN
    RAISE EXCEPTION 'ADMIN_NO_AUTORIZADO' USING ERRCODE = '42501';
  END IF;

  IF p_ordered_ids IS NULL OR array_length(p_ordered_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'SECUENCIA_REQUERIDA' USING ERRCODE = '22023';
  END IF;
  SELECT COALESCE(array_agg(DISTINCT x), '{}'::uuid[]) INTO v_ids
    FROM unnest(p_ordered_ids) AS x;
  v_total := COALESCE(array_length(v_ids, 1), 0);
  IF v_total = 0 THEN
    RAISE EXCEPTION 'SECUENCIA_REQUERIDA' USING ERRCODE = '22023';
  END IF;
  IF v_total <> array_length(p_ordered_ids, 1) THEN
    RAISE EXCEPTION 'SECUENCIA_DUPLICADA' USING ERRCODE = '22023';
  END IF;
  IF v_total > 500 THEN
    RAISE EXCEPTION 'BULK_LIMIT_EXCEEDED' USING ERRCODE = '54000';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('admin-senas-orden-global'));

  SELECT nombre INTO v_categoria_nombre
    FROM public.categorias
   WHERE id = p_categoria_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CATEGORIA_NO_EXISTE' USING ERRCODE = 'P0002';
  END IF;

  PERFORM 1 FROM public.senas WHERE categoria_id = p_categoria_id FOR UPDATE;
  SELECT COALESCE(array_agg(id ORDER BY id), '{}'::uuid[]) INTO v_existentes
    FROM public.senas
   WHERE categoria_id = p_categoria_id;

  IF COALESCE(array_length(v_existentes, 1), 0) <> v_total
     OR EXISTS (
       SELECT 1 FROM unnest(p_ordered_ids) AS x
        WHERE NOT (x = ANY(v_existentes))
     ) THEN
    RAISE EXCEPTION 'CATEGORY_SEQUENCE_STALE' USING ERRCODE = '40001';
  END IF;

  -- Fase 1: posiciones temporales negativas únicas dentro de la transacción.
  UPDATE public.senas s
     SET orden_en_categoria = (-u.ord)::smallint
    FROM unnest(p_ordered_ids) WITH ORDINALITY AS u(id, ord)
   WHERE s.id = u.id
     AND s.categoria_id = p_categoria_id;

  -- Fase 2: secuencia final positiva consecutiva 1..N.
  UPDATE public.senas s
     SET orden_en_categoria = u.ord::smallint
    FROM unnest(p_ordered_ids) WITH ORDINALITY AS u(id, ord)
   WHERE s.id = u.id
     AND s.categoria_id = p_categoria_id;
  GET DIAGNOSTICS v_actualizadas = ROW_COUNT;

  IF v_actualizadas <> v_total THEN
    RAISE EXCEPTION 'CATEGORY_SEQUENCE_STALE' USING ERRCODE = '40001';
  END IF;

  INSERT INTO public.bitacora_admin (
    admin_id, accion, entidad, entidad_id, resumen_nuevo, motivo
  ) VALUES (
    p_admin_id,
    'REORDENAR_CATEGORIA_SENAS',
    'categorias',
    p_categoria_id::text,
    jsonb_build_object(
      'categoriaId', p_categoria_id,
      'categoriaNombre', v_categoria_nombre,
      'total', v_total,
      'secuencia', to_jsonb(p_ordered_ids)
    ),
    NULLIF(btrim(COALESCE(p_motivo, '')), '')
  )
  RETURNING id INTO v_bitacora_id;

  RETURN jsonb_build_object(
    'categoriaId', p_categoria_id,
    'total', v_actualizadas,
    'secuencia', to_jsonb(p_ordered_ids),
    'bitacoraId', v_bitacora_id
  );
END;
$$;

COMMENT ON FUNCTION public.admin_reordenar_categoria_senas(uuid, uuid, uuid[], text) IS
  'Persiste la secuencia completa de orden_en_categoria de una categoría en una transacción (fase temporal + fase final), actualiza updated_at por trigger y audita REORDENAR_CATEGORIA_SENAS. Solo service_role.';

REVOKE ALL ON FUNCTION public.admin_reordenar_categoria_senas(uuid, uuid, uuid[], text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reordenar_categoria_senas(uuid, uuid, uuid[], text)
  TO service_role;

-- ----------------------------------------------------------------------------
-- 15. Semáforo de completitud: contadores reales e IDs filtrables
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_resumen_completitud_senas()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'sinMultimedia', (
      SELECT count(*)::int
        FROM public.senas s
       WHERE s.activo = true
         AND NOT EXISTS (
           SELECT 1 FROM public.multimedia_senas m
            WHERE m.sena_id = s.id AND m.activo = true
         )
    ),
    'sinValidar', (
      SELECT count(*)::int
        FROM public.senas s
       WHERE s.validada_en IS NULL
    ),
    'camaraSinModelo', (
      SELECT count(*)::int
        FROM public.senas s
       WHERE s.soporta_camara = true
         AND NOT EXISTS (
           SELECT 1
             FROM public.versiones_modelo_ia v
            WHERE v.es_vigente = true
              AND s.categoria_id = ANY(COALESCE(v.categorias_cubiertas, '{}'::uuid[]))
         )
    )
  );
$$;

COMMENT ON FUNCTION public.admin_resumen_completitud_senas() IS
  'Contadores reales del semáforo de completitud del catálogo (sin multimedia activa, sin validar y cámara sin modelo IA vigente). Solo service_role.';

REVOKE ALL ON FUNCTION public.admin_resumen_completitud_senas() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_resumen_completitud_senas() TO service_role;

CREATE OR REPLACE FUNCTION public.admin_senas_completitud_ids(p_tipo text)
RETURNS uuid[]
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ids uuid[];
BEGIN
  CASE p_tipo
    WHEN 'sin_multimedia' THEN
      SELECT COALESCE(array_agg(s.id), '{}'::uuid[]) INTO v_ids
        FROM public.senas s
       WHERE s.activo = true
         AND NOT EXISTS (
           SELECT 1 FROM public.multimedia_senas m
            WHERE m.sena_id = s.id AND m.activo = true
         );
    WHEN 'sin_validar' THEN
      SELECT COALESCE(array_agg(s.id), '{}'::uuid[]) INTO v_ids
        FROM public.senas s
       WHERE s.validada_en IS NULL;
    WHEN 'camara_sin_modelo' THEN
      SELECT COALESCE(array_agg(s.id), '{}'::uuid[]) INTO v_ids
        FROM public.senas s
       WHERE s.soporta_camara = true
         AND NOT EXISTS (
           SELECT 1
             FROM public.versiones_modelo_ia v
            WHERE v.es_vigente = true
              AND s.categoria_id = ANY(COALESCE(v.categorias_cubiertas, '{}'::uuid[]))
         );
    ELSE
      RAISE EXCEPTION 'Tipo de completitud inválido: %', COALESCE(p_tipo, '(vacío)')
        USING ERRCODE = '22023';
  END CASE;
  RETURN v_ids;
END;
$$;

COMMENT ON FUNCTION public.admin_senas_completitud_ids(text) IS
  'IDs de señas que cumplen un filtro de completitud (sin_multimedia, sin_validar, camara_sin_modelo). Solo service_role.';

REVOKE ALL ON FUNCTION public.admin_senas_completitud_ids(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_senas_completitud_ids(text) TO service_role;
