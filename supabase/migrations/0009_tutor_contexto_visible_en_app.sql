-- ============================================================================
-- Migración incremental 0009: Incluir visible_en_app en buscar_contexto_tutor
-- ============================================================================
-- Corrige la omisión de `a.visible_en_app` en el CTE `articulos_cand` de
-- `public.buscar_contexto_tutor`, permitiendo que la lista blanca pos-LLM de
-- `tutor-lsn` identifique correctamente artículos `solo_tutor` incluso si su
-- `slug` no empieza por `tutor-`.
--
-- Mantiene intactas las firmas, permisos (`REVOKE` a `PUBLIC, anon` y `GRANT`
-- solo a `authenticated, service_role`), `SECURITY DEFINER` y `SET search_path`.
--
-- Plan de reversión:
--   Re-aplicar la definición de `public.buscar_contexto_tutor` desde
--   `0007_eliminacion_segura_tombstones_y_tutor_contexto.sql`.
-- ============================================================================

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
      a.visible_en_app,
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
