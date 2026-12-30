-- ============================================================================
-- EnSeñas — Migración 0007: Eliminación segura con tombstones persistentes,
-- ocultamiento en cascada de categorías y artículos exclusivos para Tutor LSN.
-- Proyecto: hybxbsvboterhjsjxzdx
-- Base: migraciones 0001–0006 vigentes en App_EnSenas/supabase/migrations/
-- Reversión manual: EnSenas_Admin/docs/sql/0007_eliminacion_segura_rollback.sql
--
-- Contenido:
--   1. public.articulos_culturales.visible_en_app (default true) + índice + RLS.
--   2. public.buscar_contexto_tutor -> SECURITY DEFINER (lee activo = true sin
--      filtrar visible_en_app para que artículos «Solo Tutor LSN» alimenten al Tutor).
--   3. public.catalogo_tombstones_eliminados + ampliación de
--      public.obtener_tombstones_catalogo(timestamptz).
--   4. RPCs atómicas administrativas (solo service_role):
--      - public.admin_cambiar_visibilidad_categoria
--      - public.admin_eliminar_sena
--      - public.admin_eliminar_categoria
--      - public.admin_eliminar_multimedia
--      - public.admin_eliminar_contenido
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Columna visible_en_app y RLS en public.articulos_culturales
-- ----------------------------------------------------------------------------
ALTER TABLE public.articulos_culturales
  ADD COLUMN IF NOT EXISTS visible_en_app boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.articulos_culturales.visible_en_app IS
  'Si es true (y activo = true) se muestra en la app móvil y lo lee el Tutor LSN. Si es false (y activo = true) solo lo consulta el Tutor LSN.';

CREATE INDEX IF NOT EXISTS idx_articulos_app_activos
  ON public.articulos_culturales (orden)
  WHERE activo = true AND visible_en_app = true;

DROP POLICY IF EXISTS "lectura_publica" ON public.articulos_culturales;
CREATE POLICY "lectura_publica"
  ON public.articulos_culturales
  FOR SELECT TO anon, authenticated
  USING (activo = true AND visible_en_app = true);

-- ----------------------------------------------------------------------------
-- 2. public.buscar_contexto_tutor -> SECURITY DEFINER (search_path = '')
--    Mantiene WHERE a.activo = true sin filtrar visible_en_app.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.buscar_contexto_tutor(
  p_query text,
  p_tokens text[] DEFAULT ARRAY[]::text[]
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  WITH norm AS (
    SELECT
      public.tutor_normalize_text(p_query) AS q,
      COALESCE(
        ARRAY(
          SELECT DISTINCT public.tutor_normalize_text(t)
          FROM unnest(COALESCE(p_tokens, ARRAY[]::text[])) AS t
          WHERE length(public.tutor_normalize_text(t)) >= 2
          LIMIT 12
        ),
        ARRAY[]::text[]
      ) AS tokens
  ),
  senas_cand AS (
    SELECT
      s.id,
      s.glosa,
      s.nombre_comun,
      s.tipo,
      s.definicion,
      s.contexto_uso,
      s.advertencia,
      s.configuracion_mano,
      s.punto_articulacion,
      s.orientacion_palma,
      s.movimiento_trazo,
      s.soporta_camara,
      (
        CASE WHEN norm.q <> '' THEN
          extensions.word_similarity(norm.q, public.tutor_normalize_text(s.glosa || ' ' || s.nombre_comun)) * 6.0
          + extensions.word_similarity(norm.q, public.tutor_normalize_text(COALESCE(s.definicion, ''))) * 2.0
        ELSE 0 END
        + COALESCE((
          SELECT SUM(
            CASE
              WHEN public.tutor_normalize_text(s.glosa) = tok THEN 10.0
              WHEN public.tutor_normalize_text(s.nombre_comun) = tok THEN 8.0
              WHEN public.tutor_normalize_text(s.glosa || ' ' || s.nombre_comun) ~ ('(^| )' || tok || '( |$)') THEN 6.0
              WHEN length(tok) >= 4 AND extensions.word_similarity(tok, public.tutor_normalize_text(s.glosa || ' ' || s.nombre_comun)) >= 0.45 THEN 4.0
              WHEN public.tutor_normalize_text(COALESCE(s.definicion, '') || ' ' || COALESCE(s.contexto_uso, '') || ' ' || s.configuracion_mano) ~ ('(^| )' || tok || '( |$)') THEN 2.0
              ELSE 0.0
            END
          )
          FROM unnest(norm.tokens) AS tok
        ), 0.0)
      ) AS score
    FROM public.senas s
    CROSS JOIN norm
    WHERE s.activo = true
      AND (
        EXISTS (
          SELECT 1 FROM unnest(norm.tokens) AS tok
          WHERE public.tutor_normalize_text(
            s.glosa || ' ' || s.nombre_comun || ' ' || COALESCE(s.definicion, '') || ' ' || COALESCE(s.contexto_uso, '') || ' ' || s.configuracion_mano
          ) ~ ('(^| )' || tok || '( |$)')
          OR (
            length(tok) >= 4
            AND extensions.word_similarity(
              tok,
              public.tutor_normalize_text(s.glosa || ' ' || s.nombre_comun || ' ' || COALESCE(s.definicion, ''))
            ) >= 0.42
          )
        )
        OR (
          length(norm.q) >= 3
          AND extensions.word_similarity(
            norm.q,
            public.tutor_normalize_text(s.glosa || ' ' || s.nombre_comun)
          ) >= 0.42
        )
      )
    ORDER BY score DESC, s.glosa ASC
    LIMIT 10
  ),
  articulos_cand AS (
    SELECT
      a.id,
      a.slug,
      a.tipo,
      a.titulo,
      a.subtitulo,
      a.cuerpo_markdown,
      (
        CASE WHEN norm.q <> '' THEN
          extensions.word_similarity(norm.q, public.tutor_normalize_text(a.titulo || ' ' || COALESCE(a.subtitulo, '') || ' ' || replace(a.slug, '-', ' '))) * 6.0
          + extensions.word_similarity(norm.q, public.tutor_normalize_text(a.cuerpo_markdown)) * 2.0
        ELSE 0 END
        + COALESCE((
          SELECT SUM(
            CASE
              WHEN public.tutor_normalize_text(a.titulo || ' ' || replace(a.slug, '-', ' ')) ~ ('(^| )' || tok || '( |$)') THEN 7.0
              WHEN public.tutor_normalize_text(COALESCE(a.subtitulo, '') || ' ' || a.tipo) ~ ('(^| )' || tok || '( |$)') THEN 4.0
              WHEN length(tok) >= 4 AND extensions.word_similarity(tok, public.tutor_normalize_text(a.titulo || ' ' || COALESCE(a.subtitulo, '') || ' ' || replace(a.slug, '-', ' '))) >= 0.45 THEN 4.5
              WHEN public.tutor_normalize_text(a.cuerpo_markdown) ~ ('(^| )' || tok || '( |$)') THEN 2.0
              ELSE 0.0
            END
          )
          FROM unnest(norm.tokens) AS tok
        ), 0.0)
      ) AS score
    FROM public.articulos_culturales a
    CROSS JOIN norm
    WHERE a.activo = true
      AND (
        EXISTS (
          SELECT 1 FROM unnest(norm.tokens) AS tok
          WHERE public.tutor_normalize_text(
            replace(a.slug, '-', ' ') || ' ' || a.titulo || ' ' || COALESCE(a.subtitulo, '') || ' ' || a.tipo || ' ' || a.cuerpo_markdown
          ) ~ ('(^| )' || tok || '( |$)')
          OR (
            length(tok) >= 4
            AND extensions.word_similarity(
              tok,
              public.tutor_normalize_text(replace(a.slug, '-', ' ') || ' ' || a.titulo || ' ' || COALESCE(a.subtitulo, '') || ' ' || a.cuerpo_markdown)
            ) >= 0.42
          )
        )
        OR (
          length(norm.q) >= 4
          AND extensions.word_similarity(
            norm.q,
            public.tutor_normalize_text(a.titulo || ' ' || COALESCE(a.subtitulo, ''))
          ) >= 0.42
        )
      )
    ORDER BY score DESC, a.titulo ASC
    LIMIT 5
  ),
  directorio_cand AS (
    SELECT
      d.id,
      d.nombre,
      d.tipo,
      d.departamento,
      d.municipio,
      d.direccion,
      d.telefono,
      (
        CASE WHEN norm.q <> '' THEN
          extensions.word_similarity(norm.q, public.tutor_normalize_text(d.nombre || ' ' || d.municipio || ' ' || d.departamento)) * 6.0
        ELSE 0 END
        + COALESCE((
          SELECT SUM(
            CASE
              WHEN public.tutor_normalize_text(d.nombre) ~ ('(^| )' || tok || '( |$)') THEN 8.0
              WHEN public.tutor_normalize_text(d.departamento || ' ' || d.municipio) ~ ('(^| )' || tok || '( |$)') THEN 5.0
              WHEN public.tutor_normalize_text(d.tipo || ' ' || d.direccion) ~ ('(^| )' || tok || '( |$)') THEN 3.0
              WHEN length(tok) >= 4 AND extensions.word_similarity(tok, public.tutor_normalize_text(d.nombre || ' ' || d.municipio || ' ' || d.departamento)) >= 0.45 THEN 4.0
              ELSE 0.0
            END
          )
          FROM unnest(norm.tokens) AS tok
        ), 0.0)
      ) AS score
    FROM public.directorio_apoyo d
    CROSS JOIN norm
    WHERE d.activo = true
      AND (
        EXISTS (
          SELECT 1 FROM unnest(norm.tokens) AS tok
          WHERE public.tutor_normalize_text(
            d.nombre || ' ' || d.departamento || ' ' || d.municipio || ' ' || d.tipo || ' ' || d.direccion
          ) ~ ('(^| )' || tok || '( |$)')
          OR (
            length(tok) >= 4
            AND extensions.word_similarity(
              tok,
              public.tutor_normalize_text(d.nombre || ' ' || d.departamento || ' ' || d.municipio)
            ) >= 0.42
          )
        )
      )
    ORDER BY score DESC, d.nombre ASC
    LIMIT 5
  ),
  faq_cand AS (
    SELECT
      f.id,
      f.tema,
      f.pregunta,
      f.respuesta,
      f.sena_id,
      f.articulo_id,
      f.institucion_id,
      f.recurso_id,
      (
        CASE WHEN norm.q <> '' THEN
          extensions.word_similarity(norm.q, public.tutor_normalize_text(f.pregunta || ' ' || f.tema)) * 5.0
        ELSE 0 END
        + COALESCE((
          SELECT SUM(
            CASE
              WHEN public.tutor_normalize_text(f.pregunta || ' ' || f.tema) ~ ('(^| )' || tok || '( |$)') THEN 5.0
              WHEN public.tutor_normalize_text(f.respuesta) ~ ('(^| )' || tok || '( |$)') THEN 2.0
              WHEN length(tok) >= 4 AND extensions.word_similarity(tok, public.tutor_normalize_text(f.pregunta || ' ' || f.tema)) >= 0.45 THEN 3.5
              ELSE 0.0
            END
          )
          FROM unnest(norm.tokens) AS tok
        ), 0.0)
      ) AS score
    FROM public.preguntas_frecuentes f
    CROSS JOIN norm
    WHERE f.activo = true
      AND (
        EXISTS (
          SELECT 1 FROM unnest(norm.tokens) AS tok
          WHERE public.tutor_normalize_text(f.tema || ' ' || f.pregunta || ' ' || f.respuesta) ~ ('(^| )' || tok || '( |$)')
          OR (
            length(tok) >= 4
            AND extensions.word_similarity(tok, public.tutor_normalize_text(f.tema || ' ' || f.pregunta)) >= 0.42
          )
        )
      )
    ORDER BY score DESC, f.orden ASC
    LIMIT 6
  ),
  recursos_cand AS (
    SELECT
      r.id,
      r.slug,
      r.titulo,
      r.descripcion,
      r.tipo_recurso,
      (
        CASE WHEN norm.q <> '' THEN
          extensions.word_similarity(norm.q, public.tutor_normalize_text(r.titulo || ' ' || replace(r.slug, '-', ' '))) * 5.0
        ELSE 0 END
        + COALESCE((
          SELECT SUM(
            CASE
              WHEN public.tutor_normalize_text(r.titulo || ' ' || replace(r.slug, '-', ' ')) ~ ('(^| )' || tok || '( |$)') THEN 6.0
              WHEN public.tutor_normalize_text(COALESCE(r.descripcion, '') || ' ' || r.tipo_recurso) ~ ('(^| )' || tok || '( |$)') THEN 2.5
              WHEN length(tok) >= 4 AND extensions.word_similarity(tok, public.tutor_normalize_text(r.titulo || ' ' || COALESCE(r.descripcion, ''))) >= 0.45 THEN 3.5
              ELSE 0.0
            END
          )
          FROM unnest(norm.tokens) AS tok
        ), 0.0)
      ) AS score
    FROM public.recursos r
    CROSS JOIN norm
    WHERE r.activo = true
      AND (
        EXISTS (
          SELECT 1 FROM unnest(norm.tokens) AS tok
          WHERE public.tutor_normalize_text(
            replace(r.slug, '-', ' ') || ' ' || r.titulo || ' ' || COALESCE(r.descripcion, '') || ' ' || r.tipo_recurso
          ) ~ ('(^| )' || tok || '( |$)')
          OR (
            length(tok) >= 4
            AND extensions.word_similarity(tok, public.tutor_normalize_text(r.titulo || ' ' || COALESCE(r.descripcion, ''))) >= 0.42
          )
        )
      )
    ORDER BY score DESC, r.orden ASC
    LIMIT 4
  )
  SELECT jsonb_build_object(
    'senas', COALESCE((SELECT jsonb_agg(to_jsonb(s) - 'score') FROM senas_cand s), '[]'::jsonb),
    'articulos', COALESCE((SELECT jsonb_agg(to_jsonb(a) - 'score') FROM articulos_cand a), '[]'::jsonb),
    'directorio', COALESCE((SELECT jsonb_agg(to_jsonb(d) - 'score') FROM directorio_cand d), '[]'::jsonb),
    'faq', COALESCE((SELECT jsonb_agg(to_jsonb(f) - 'score') FROM faq_cand f), '[]'::jsonb),
    'recursos', COALESCE((SELECT jsonb_agg(to_jsonb(r) - 'score') FROM recursos_cand r), '[]'::jsonb)
  );
$function$;

REVOKE ALL ON FUNCTION public.buscar_contexto_tutor(text, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.buscar_contexto_tutor(text, text[]) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. Tabla persistente de tombstones para eliminaciones definitivas
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.catalogo_tombstones_eliminados (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tabla text NOT NULL CHECK (tabla IN (
    'categorias',
    'senas',
    'multimedia_senas',
    'recursos',
    'articulos_culturales',
    'directorio_apoyo',
    'preguntas_frecuentes'
  )),
  registro_id uuid NOT NULL,
  eliminado_en timestamptz NOT NULL DEFAULT now(),
  eliminado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  motivo text NOT NULL CHECK (char_length(btrim(motivo)) BETWEEN 5 AND 300)
);

COMMENT ON TABLE public.catalogo_tombstones_eliminados IS
  'Registro persistente de bajas definitivas del catálogo y contenidos para propagar tombstones a clientes offline-first. Solo service_role / SECURITY DEFINER.';

CREATE INDEX IF NOT EXISTS idx_catalogo_tombstones_eliminado_en
  ON public.catalogo_tombstones_eliminados (eliminado_en DESC);

CREATE INDEX IF NOT EXISTS idx_catalogo_tombstones_eliminado_por
  ON public.catalogo_tombstones_eliminados (eliminado_por);

ALTER TABLE public.catalogo_tombstones_eliminados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.catalogo_tombstones_eliminados FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.catalogo_tombstones_eliminados FROM service_role;
GRANT SELECT, INSERT ON TABLE public.catalogo_tombstones_eliminados TO service_role;

CREATE OR REPLACE FUNCTION public.obtener_tombstones_catalogo(
  p_desde timestamp with time zone
)
RETURNS TABLE(tabla text, id uuid, updated_at timestamp with time zone)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT 'categorias'::text AS tabla, c.id, c.updated_at
    FROM public.categorias c
   WHERE c.activo = false
     AND c.updated_at > COALESCE(p_desde, '1970-01-01T00:00:00Z'::timestamptz)
  UNION ALL
  SELECT 'senas'::text, s.id, s.updated_at
    FROM public.senas s
   WHERE s.activo = false
     AND s.updated_at > COALESCE(p_desde, '1970-01-01T00:00:00Z'::timestamptz)
  UNION ALL
  SELECT 'multimedia_senas'::text, m.id, m.updated_at
    FROM public.multimedia_senas m
   WHERE m.activo = false
     AND m.updated_at > COALESCE(p_desde, '1970-01-01T00:00:00Z'::timestamptz)
  UNION ALL
  SELECT 'recursos'::text, r.id, r.updated_at
    FROM public.recursos r
   WHERE r.activo = false
     AND r.updated_at > COALESCE(p_desde, '1970-01-01T00:00:00Z'::timestamptz)
  UNION ALL
  SELECT 'articulos_culturales'::text, a.id, a.updated_at
    FROM public.articulos_culturales a
   WHERE (a.activo = false OR a.visible_en_app = false)
     AND a.updated_at > COALESCE(p_desde, '1970-01-01T00:00:00Z'::timestamptz)
  UNION ALL
  SELECT 'directorio_apoyo'::text, d.id, d.updated_at
    FROM public.directorio_apoyo d
   WHERE d.activo = false
     AND d.updated_at > COALESCE(p_desde, '1970-01-01T00:00:00Z'::timestamptz)
  UNION ALL
  SELECT 'preguntas_frecuentes'::text, f.id, f.updated_at
    FROM public.preguntas_frecuentes f
   WHERE f.activo = false
     AND f.updated_at > COALESCE(p_desde, '1970-01-01T00:00:00Z'::timestamptz)
  UNION ALL
  SELECT t.tabla, t.registro_id AS id, t.eliminado_en AS updated_at
    FROM public.catalogo_tombstones_eliminados t
   WHERE t.eliminado_en > COALESCE(p_desde, '1970-01-01T00:00:00Z'::timestamptz);
$function$;

REVOKE ALL ON FUNCTION public.obtener_tombstones_catalogo(timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.obtener_tombstones_catalogo(timestamptz) TO anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 4.1 RPC: admin_cambiar_visibilidad_categoria (cascada atómica de señas)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_cambiar_visibilidad_categoria(
  p_admin_id uuid,
  p_categoria_id uuid,
  p_activo boolean,
  p_ocultar_senas boolean DEFAULT true,
  p_motivo text DEFAULT NULL,
  p_expected_updated_at timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_existing public.categorias%ROWTYPE;
  v_updated public.categorias%ROWTYPE;
  v_motivo text := NULLIF(btrim(COALESCE(p_motivo, '')), '');
  v_senas_ocultadas integer := 0;
  v_senas_ocultas_actuales integer := 0;
  v_accion text;
BEGIN
  IF v_motivo IS NOT NULL AND char_length(v_motivo) > 300 THEN
    RAISE EXCEPTION 'El motivo no puede superar 300 caracteres.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_existing
    FROM public.categorias
   WHERE id = p_categoria_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La categoría no existe.' USING ERRCODE = 'P0002';
  END IF;

  IF p_expected_updated_at IS NOT NULL AND v_existing.updated_at <> p_expected_updated_at THEN
    RAISE EXCEPTION 'STALE_UPDATE' USING ERRCODE = 'P0013';
  END IF;

  UPDATE public.categorias
     SET activo = p_activo
   WHERE id = p_categoria_id
   RETURNING * INTO v_updated;

  IF p_activo = false AND COALESCE(p_ocultar_senas, true) THEN
    WITH affected AS (
      UPDATE public.senas
         SET activo = false
       WHERE categoria_id = p_categoria_id
         AND activo = true
       RETURNING id
    )
    SELECT count(*)::int INTO v_senas_ocultadas FROM affected;
  END IF;

  IF p_activo = true THEN
    SELECT count(*)::int INTO v_senas_ocultas_actuales
      FROM public.senas
     WHERE categoria_id = p_categoria_id
       AND activo = false;
  END IF;

  IF v_existing.activo IS DISTINCT FROM p_activo THEN
    v_accion := CASE WHEN p_activo THEN 'REACTIVAR_CATEGORIA' ELSE 'DESACTIVAR_CATEGORIA' END;
  ELSE
    v_accion := 'EDITAR_CATEGORIA';
  END IF;

  INSERT INTO public.bitacora_admin (
    admin_id, accion, entidad, entidad_id, resumen_anterior, resumen_nuevo, motivo
  ) VALUES (
    p_admin_id,
    v_accion,
    'categorias',
    v_updated.id::text,
    to_jsonb(v_existing),
    to_jsonb(v_updated) || jsonb_build_object(
      'senas_ocultadas', v_senas_ocultadas,
      'senas_ocultas_actuales', v_senas_ocultas_actuales
    ),
    v_motivo
  );

  RETURN jsonb_build_object(
    'item', to_jsonb(v_updated),
    'senasOcultadas', v_senas_ocultadas,
    'senasOcultasActuales', v_senas_ocultas_actuales
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_cambiar_visibilidad_categoria(uuid, uuid, boolean, boolean, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_cambiar_visibilidad_categoria(uuid, uuid, boolean, boolean, text, timestamptz) TO service_role;

-- ----------------------------------------------------------------------------
-- 4.2 RPC: admin_eliminar_sena (bloqueo si hay intentos_sena + tombstones)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_eliminar_sena(
  p_admin_id uuid,
  p_sena_id uuid,
  p_motivo text,
  p_expected_updated_at timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_sena public.senas%ROWTYPE;
  v_motivo text := btrim(COALESCE(p_motivo, ''));
  v_intentos integer := 0;
  v_media_ids uuid[] := '{}'::uuid[];
  v_candidate_paths text[] := '{}'::text[];
  v_orphan_paths text[] := '{}'::text[];
  v_media_count integer := 0;
BEGIN
  IF char_length(v_motivo) < 5 OR char_length(v_motivo) > 300 THEN
    RAISE EXCEPTION 'El motivo debe tener entre 5 y 300 caracteres.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_sena
    FROM public.senas
   WHERE id = p_sena_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La seña no existe.' USING ERRCODE = 'P0002';
  END IF;

  IF p_expected_updated_at IS NOT NULL AND v_sena.updated_at <> p_expected_updated_at THEN
    RAISE EXCEPTION 'STALE_UPDATE' USING ERRCODE = 'P0013';
  END IF;

  SELECT count(*)::int INTO v_intentos
    FROM public.intentos_sena
   WHERE sena_id = p_sena_id;

  IF v_intentos > 0 THEN
    RAISE EXCEPTION 'HAS_PRACTICE_HISTORY' USING ERRCODE = 'P0010';
  END IF;

  SELECT
    COALESCE(array_agg(DISTINCT m.id), '{}'::uuid[]),
    COALESCE(
      array_agg(DISTINCT p) FILTER (WHERE p IS NOT NULL AND btrim(p) <> ''),
      '{}'::text[]
    )
    INTO v_media_ids, v_candidate_paths
    FROM public.multimedia_senas m
    LEFT JOIN LATERAL unnest(ARRAY[m.storage_path, m.poster_path]) AS p ON true
   WHERE m.sena_id = p_sena_id;

  v_media_count := COALESCE(array_length(v_media_ids, 1), 0);

  IF v_media_count > 0 THEN
    INSERT INTO public.catalogo_tombstones_eliminados (tabla, registro_id, eliminado_por, motivo)
    SELECT 'multimedia_senas', mid, p_admin_id, v_motivo
      FROM unnest(v_media_ids) AS mid;
  END IF;

  INSERT INTO public.catalogo_tombstones_eliminados (tabla, registro_id, eliminado_por, motivo)
  VALUES ('senas', p_sena_id, p_admin_id, v_motivo);

  DELETE FROM public.senas WHERE id = p_sena_id;

  IF COALESCE(array_length(v_candidate_paths, 1), 0) > 0 THEN
    SELECT COALESCE(array_agg(DISTINCT p), '{}'::text[])
      INTO v_orphan_paths
      FROM unnest(v_candidate_paths) AS p
     WHERE NOT EXISTS (
       SELECT 1 FROM public.multimedia_senas m
        WHERE m.storage_path = p OR m.poster_path = p
     );
  END IF;

  INSERT INTO public.bitacora_admin (
    admin_id, accion, entidad, entidad_id, resumen_anterior, resumen_nuevo, motivo
  ) VALUES (
    p_admin_id,
    'ELIMINAR_SENA',
    'senas',
    p_sena_id::text,
    to_jsonb(v_sena),
    jsonb_build_object(
      'eliminada', true,
      'multimediaEliminada', v_media_count,
      'rutasR2', to_jsonb(v_orphan_paths)
    ),
    v_motivo
  );

  RETURN jsonb_build_object(
    'eliminadaId', p_sena_id,
    'glosa', v_sena.glosa,
    'multimediaEliminada', v_media_count,
    'rutasR2', to_jsonb(v_orphan_paths)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_eliminar_sena(uuid, uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_eliminar_sena(uuid, uuid, text, timestamptz) TO service_role;

-- ----------------------------------------------------------------------------
-- 4.3 RPC: admin_eliminar_categoria (protege base oficiales y no vacías)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_eliminar_categoria(
  p_admin_id uuid,
  p_categoria_id uuid,
  p_motivo text,
  p_expected_updated_at timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_cat public.categorias%ROWTYPE;
  v_motivo text := btrim(COALESCE(p_motivo, ''));
  v_senas_count integer := 0;
  v_norm text;
BEGIN
  IF char_length(v_motivo) < 5 OR char_length(v_motivo) > 300 THEN
    RAISE EXCEPTION 'El motivo debe tener entre 5 y 300 caracteres.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_cat
    FROM public.categorias
   WHERE id = p_categoria_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La categoría no existe.' USING ERRCODE = 'P0002';
  END IF;

  IF p_expected_updated_at IS NOT NULL AND v_cat.updated_at <> p_expected_updated_at THEN
    RAISE EXCEPTION 'STALE_UPDATE' USING ERRCODE = 'P0013';
  END IF;

  v_norm := public.tutor_normalize_text(v_cat.nombre);
  IF v_norm IN (
    'configuracion de la mano',
    'alfabeto',
    'numeros',
    'saludos y normas de cortesia',
    'familia y personas',
    'estados de animo',
    'tiempo y dias'
  ) THEN
    RAISE EXCEPTION 'BASE_CATEGORY_PROTECTED' USING ERRCODE = 'P0012';
  END IF;

  SELECT count(*)::int INTO v_senas_count
    FROM public.senas
   WHERE categoria_id = p_categoria_id;

  IF v_senas_count > 0 THEN
    RAISE EXCEPTION 'CATEGORY_NOT_EMPTY' USING ERRCODE = 'P0011';
  END IF;

  INSERT INTO public.catalogo_tombstones_eliminados (tabla, registro_id, eliminado_por, motivo)
  VALUES ('categorias', p_categoria_id, p_admin_id, v_motivo);

  DELETE FROM public.categorias WHERE id = p_categoria_id;

  INSERT INTO public.bitacora_admin (
    admin_id, accion, entidad, entidad_id, resumen_anterior, resumen_nuevo, motivo
  ) VALUES (
    p_admin_id,
    'ELIMINAR_CATEGORIA',
    'categorias',
    p_categoria_id::text,
    to_jsonb(v_cat),
    jsonb_build_object('eliminada', true),
    v_motivo
  );

  RETURN jsonb_build_object(
    'eliminadaId', p_categoria_id,
    'nombre', v_cat.nombre
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_eliminar_categoria(uuid, uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_eliminar_categoria(uuid, uuid, text, timestamptz) TO service_role;

-- ----------------------------------------------------------------------------
-- 4.4 RPC: admin_eliminar_multimedia (promueve principal + devuelve rutas R2)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_eliminar_multimedia(
  p_admin_id uuid,
  p_media_id uuid,
  p_motivo text,
  p_expected_updated_at timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_media public.multimedia_senas%ROWTYPE;
  v_motivo text := btrim(COALESCE(p_motivo, ''));
  v_promoted_id uuid := NULL;
  v_candidate_paths text[] := '{}'::text[];
  v_orphan_paths text[] := '{}'::text[];
BEGIN
  IF char_length(v_motivo) < 5 OR char_length(v_motivo) > 300 THEN
    RAISE EXCEPTION 'El motivo debe tener entre 5 y 300 caracteres.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_media
    FROM public.multimedia_senas
   WHERE id = p_media_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El activo multimedia no existe.' USING ERRCODE = 'P0002';
  END IF;

  IF p_expected_updated_at IS NOT NULL AND v_media.updated_at <> p_expected_updated_at THEN
    RAISE EXCEPTION 'STALE_UPDATE' USING ERRCODE = 'P0013';
  END IF;

  v_candidate_paths := ARRAY(
    SELECT p FROM unnest(ARRAY[v_media.storage_path, v_media.poster_path]) AS p
     WHERE p IS NOT NULL AND btrim(p) <> ''
  );

  INSERT INTO public.catalogo_tombstones_eliminados (tabla, registro_id, eliminado_por, motivo)
  VALUES ('multimedia_senas', p_media_id, p_admin_id, v_motivo);

  DELETE FROM public.multimedia_senas WHERE id = p_media_id;

  IF v_media.es_principal THEN
    SELECT id INTO v_promoted_id
      FROM public.multimedia_senas
     WHERE sena_id = v_media.sena_id
       AND activo = true
     ORDER BY orden ASC, created_at ASC
     LIMIT 1
     FOR UPDATE;

    IF v_promoted_id IS NOT NULL THEN
      UPDATE public.multimedia_senas
         SET es_principal = true
       WHERE id = v_promoted_id;
    END IF;
  END IF;

  IF COALESCE(array_length(v_candidate_paths, 1), 0) > 0 THEN
    SELECT COALESCE(array_agg(DISTINCT p), '{}'::text[])
      INTO v_orphan_paths
      FROM unnest(v_candidate_paths) AS p
     WHERE NOT EXISTS (
       SELECT 1 FROM public.multimedia_senas m
        WHERE m.storage_path = p OR m.poster_path = p
     );
  END IF;

  INSERT INTO public.bitacora_admin (
    admin_id, accion, entidad, entidad_id, resumen_anterior, resumen_nuevo, motivo
  ) VALUES (
    p_admin_id,
    'ELIMINAR_MULTIMEDIA',
    'multimedia_senas',
    p_media_id::text,
    to_jsonb(v_media),
    jsonb_build_object(
      'eliminada', true,
      'promovidoPrincipalId', v_promoted_id,
      'rutasR2', to_jsonb(v_orphan_paths)
    ),
    v_motivo
  );

  RETURN jsonb_build_object(
    'eliminadaId', p_media_id,
    'senaId', v_media.sena_id,
    'promovidoPrincipalId', v_promoted_id,
    'rutasR2', to_jsonb(v_orphan_paths)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_eliminar_multimedia(uuid, uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_eliminar_multimedia(uuid, uuid, text, timestamptz) TO service_role;

-- ----------------------------------------------------------------------------
-- 4.5 RPC: admin_eliminar_contenido (allowlist estricta + limpieza R2)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_eliminar_contenido(
  p_admin_id uuid,
  p_tabla text,
  p_id uuid,
  p_motivo text,
  p_expected_updated_at timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_motivo text := btrim(COALESCE(p_motivo, ''));
  v_anterior jsonb;
  v_updated_at timestamptz;
  v_storage_path text := NULL;
  v_orphan_paths text[] := '{}'::text[];
  v_accion text;
BEGIN
  IF char_length(v_motivo) < 5 OR char_length(v_motivo) > 300 THEN
    RAISE EXCEPTION 'El motivo debe tener entre 5 y 300 caracteres.' USING ERRCODE = '22023';
  END IF;

  IF p_tabla = 'articulos_culturales' THEN
    SELECT to_jsonb(a), a.updated_at INTO v_anterior, v_updated_at
      FROM public.articulos_culturales a
     WHERE a.id = p_id
     FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'El artículo no existe.' USING ERRCODE = 'P0002';
    END IF;
    IF p_expected_updated_at IS NOT NULL AND v_updated_at <> p_expected_updated_at THEN
      RAISE EXCEPTION 'STALE_UPDATE' USING ERRCODE = 'P0013';
    END IF;
    INSERT INTO public.catalogo_tombstones_eliminados (tabla, registro_id, eliminado_por, motivo)
    VALUES ('articulos_culturales', p_id, p_admin_id, v_motivo);
    DELETE FROM public.articulos_culturales WHERE id = p_id;
    v_accion := 'ELIMINAR_ARTICULO';

  ELSIF p_tabla = 'preguntas_frecuentes' THEN
    SELECT to_jsonb(f), f.updated_at INTO v_anterior, v_updated_at
      FROM public.preguntas_frecuentes f
     WHERE f.id = p_id
     FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'La pregunta frecuente no existe.' USING ERRCODE = 'P0002';
    END IF;
    IF p_expected_updated_at IS NOT NULL AND v_updated_at <> p_expected_updated_at THEN
      RAISE EXCEPTION 'STALE_UPDATE' USING ERRCODE = 'P0013';
    END IF;
    INSERT INTO public.catalogo_tombstones_eliminados (tabla, registro_id, eliminado_por, motivo)
    VALUES ('preguntas_frecuentes', p_id, p_admin_id, v_motivo);
    DELETE FROM public.preguntas_frecuentes WHERE id = p_id;
    v_accion := 'ELIMINAR_FAQ';

  ELSIF p_tabla = 'directorio_apoyo' THEN
    SELECT to_jsonb(d), d.updated_at INTO v_anterior, v_updated_at
      FROM public.directorio_apoyo d
     WHERE d.id = p_id
     FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'La institución no existe.' USING ERRCODE = 'P0002';
    END IF;
    IF p_expected_updated_at IS NOT NULL AND v_updated_at <> p_expected_updated_at THEN
      RAISE EXCEPTION 'STALE_UPDATE' USING ERRCODE = 'P0013';
    END IF;
    INSERT INTO public.catalogo_tombstones_eliminados (tabla, registro_id, eliminado_por, motivo)
    VALUES ('directorio_apoyo', p_id, p_admin_id, v_motivo);
    DELETE FROM public.directorio_apoyo WHERE id = p_id;
    v_accion := 'ELIMINAR_INSTITUCION';

  ELSIF p_tabla = 'recursos' THEN
    SELECT to_jsonb(r), r.updated_at, r.storage_path INTO v_anterior, v_updated_at, v_storage_path
      FROM public.recursos r
     WHERE r.id = p_id
     FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'El recurso no existe.' USING ERRCODE = 'P0002';
    END IF;
    IF p_expected_updated_at IS NOT NULL AND v_updated_at <> p_expected_updated_at THEN
      RAISE EXCEPTION 'STALE_UPDATE' USING ERRCODE = 'P0013';
    END IF;
    INSERT INTO public.catalogo_tombstones_eliminados (tabla, registro_id, eliminado_por, motivo)
    VALUES ('recursos', p_id, p_admin_id, v_motivo);
    DELETE FROM public.recursos WHERE id = p_id;
    IF v_storage_path IS NOT NULL AND btrim(v_storage_path) <> '' THEN
      IF NOT EXISTS (SELECT 1 FROM public.recursos WHERE storage_path = v_storage_path) THEN
        v_orphan_paths := ARRAY[v_storage_path];
      END IF;
    END IF;
    v_accion := 'ELIMINAR_RECURSO';

  ELSE
    RAISE EXCEPTION 'Tabla de contenido inválida: %', p_tabla USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.bitacora_admin (
    admin_id, accion, entidad, entidad_id, resumen_anterior, resumen_nuevo, motivo
  ) VALUES (
    p_admin_id,
    v_accion,
    p_tabla,
    p_id::text,
    v_anterior,
    jsonb_build_object('eliminada', true, 'rutasR2', to_jsonb(v_orphan_paths)),
    v_motivo
  );

  RETURN jsonb_build_object(
    'eliminadaId', p_id,
    'tabla', p_tabla,
    'rutasR2', to_jsonb(v_orphan_paths)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_eliminar_contenido(uuid, text, uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_eliminar_contenido(uuid, text, uuid, text, timestamptz) TO service_role;
