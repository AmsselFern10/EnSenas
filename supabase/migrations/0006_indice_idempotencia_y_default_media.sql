-- ============================================================================
-- Migración 0006: Índice de FK en admin_idempotencia y default seguro de
-- p_es_referencial en admin_registrar_multimedia y
-- admin_confirmar_multimedia_idempotente.
--
-- Hallazgos cerrados (Auditoría Técnica de Cierre):
--   1. Advisor `unindexed_foreign_keys`: `admin_idempotencia_admin_id_fkey`
--      no tenía índice de cobertura en `public.admin_idempotencia (admin_id)`.
--   2. Consistencia de contrato: `p_es_referencial` en
--      `admin_registrar_multimedia` y `admin_confirmar_multimedia_idempotente`
--      tenía `DEFAULT true` (y `coalesce(p_es_referencial, true)` en la
--      primera), lo cual podía marcar videos/avatares oficiales como
--      referenciales si un cliente omitía el parámetro. Se actualiza a
--      `DEFAULT false` y `coalesce(p_es_referencial, false)`.
--
-- Nota: esta migración es aditiva/idempotente y NO modifica la línea base
-- consolidada v2 (0001–0005).
--
-- Plan de reversión (manual si se requiere):
--   DROP INDEX IF EXISTS public.idx_admin_idempotencia_admin_id;
--   (Y restaurar DEFAULT true en p_es_referencial si fuera necesario.)
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_admin_idempotencia_admin_id
  ON public.admin_idempotencia (admin_id);

CREATE OR REPLACE FUNCTION public.admin_registrar_multimedia(
  p_sena_id uuid,
  p_tipo_recurso varchar,
  p_etiqueta varchar,
  p_storage_path text,
  p_poster_path text DEFAULT NULL,
  p_mime_type varchar DEFAULT NULL,
  p_duracion_ms integer DEFAULT NULL,
  p_tamano_bytes integer DEFAULT 0,
  p_es_referencial boolean DEFAULT false,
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
    p_mime_type, p_duracion_ms, p_tamano_bytes, coalesce(p_es_referencial, false),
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

REVOKE ALL ON FUNCTION public.admin_registrar_multimedia(uuid, varchar, varchar, text, text, varchar, integer, integer, boolean, boolean, smallint, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_registrar_multimedia(uuid, varchar, varchar, text, text, varchar, integer, integer, boolean, boolean, smallint, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_confirmar_multimedia_idempotente(
  p_idempotency_key text,
  p_admin_id uuid,
  p_sena_id uuid,
  p_tipo_recurso character varying,
  p_etiqueta character varying,
  p_storage_path text,
  p_poster_path text DEFAULT NULL::text,
  p_mime_type character varying DEFAULT NULL::character varying,
  p_duracion_ms integer DEFAULT NULL::integer,
  p_tamano_bytes integer DEFAULT 0,
  p_hash_sha256 character DEFAULT NULL::bpchar,
  p_es_referencial boolean DEFAULT false,
  p_es_principal boolean DEFAULT false,
  p_orden smallint DEFAULT 0,
  p_reemplaza_a_id uuid DEFAULT NULL::uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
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
    p_sena_id, p_tipo_recurso, p_etiqueta, p_storage_path, p_poster_path,
    p_mime_type, p_duracion_ms, p_tamano_bytes, p_es_referencial, p_es_principal,
    p_orden, p_reemplaza_a_id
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
$function$;

REVOKE ALL ON FUNCTION public.admin_confirmar_multimedia_idempotente(
  text, uuid, uuid, character varying, character varying, text, text,
  character varying, integer, integer, character, boolean, boolean, smallint, uuid
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.admin_confirmar_multimedia_idempotente(
  text, uuid, uuid, character varying, character varying, text, text,
  character varying, integer, integer, character, boolean, boolean, smallint, uuid
) TO service_role;
