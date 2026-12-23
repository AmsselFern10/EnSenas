-- ============================================================================
-- EnSeñas — Migración consolidada 0003: Funciones, RPCs y disparadores.
-- Origen: definiciones finales de 001, 006, 007, 011, 012, 013, 014.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Alta automática de perfil y preferencias al registrarse (correo o Google).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_alias text;
BEGIN
    v_alias := btrim(left(btrim(coalesce(
        NEW.raw_user_meta_data ->> 'alias',
        NEW.raw_user_meta_data ->> 'nombre_completo',
        NEW.raw_user_meta_data ->> 'full_name',
        '')), 40));
    IF char_length(v_alias) < 2 THEN
        v_alias := 'Aprendiz EnSeñas';
    END IF;
    INSERT INTO public.perfiles (id, alias) VALUES (NEW.id, v_alias);
    INSERT INTO public.preferencias_usuario (usuario_id) VALUES (NEW.id);
    RETURN NEW;
END;
$$;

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

-- Reportes: no se reporta contenido propio y solo contenido ACTIVO (BEFORE)
CREATE OR REPLACE FUNCTION public.validar_reporte()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_autor uuid;
    v_estado varchar(20);
BEGIN
    IF NEW.hilo_id IS NOT NULL THEN
        SELECT usuario_id, estado INTO v_autor, v_estado
          FROM public.hilos_foro
         WHERE id = NEW.hilo_id;
    ELSE
        SELECT usuario_id, estado INTO v_autor, v_estado
          FROM public.comentarios_foro
         WHERE id = NEW.comentario_id;
    END IF;

    IF v_autor IS NULL OR v_estado <> 'ACTIVO' THEN
        RAISE EXCEPTION 'Este contenido ya no está disponible para reportes.';
    END IF;
    IF v_autor = NEW.usuario_reporta_id THEN
        RAISE EXCEPTION 'No se puede reportar contenido propio.';
    END IF;
    RETURN NEW;
END;
$$;

-- Moderación preventiva: 3 reportes independientes ocultan (AFTER)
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

-- Blindaje de votos: solo contenido ACTIVO (007)
CREATE OR REPLACE FUNCTION public.validar_voto_activo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.hilo_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.hilos_foro WHERE id = NEW.hilo_id AND estado = 'ACTIVO'
    ) THEN
      RAISE EXCEPTION 'No se puede votar en una publicación oculta o eliminada.';
    END IF;
  ELSE
    IF NOT EXISTS (
      SELECT 1 FROM public.comentarios_foro WHERE id = NEW.comentario_id AND estado = 'ACTIVO'
    ) THEN
      RAISE EXCEPTION 'No se puede votar en un comentario oculto o eliminado.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- Métricas de la pantalla 5.0 (011)
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- Sincronización atómica e idempotente (013)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sincronizar_sesion(
  p_sesion jsonb,
  p_intentos jsonb DEFAULT '[]'::jsonb
)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_uid uuid := (SELECT auth.uid());
    v_is_anon boolean := COALESCE(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false);
    v_sesion_id uuid := NULLIF(p_sesion ->> 'id', '')::uuid;
BEGIN
    IF v_uid IS NULL OR v_is_anon THEN
        RAISE EXCEPTION 'Se requiere una cuenta autenticada.' USING ERRCODE = '42501';
    END IF;

    IF v_sesion_id IS NULL THEN
        RAISE EXCEPTION 'La sesión debe incluir un identificador.' USING ERRCODE = '22004';
    END IF;

    IF jsonb_typeof(p_intentos) <> 'array' THEN
        RAISE EXCEPTION 'p_intentos debe ser un arreglo JSON.' USING ERRCODE = '22023';
    END IF;

    IF jsonb_array_length(p_intentos) > 200 THEN
        RAISE EXCEPTION 'La sesión supera el máximo de 200 intentos.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.sesiones_practica
        (id, usuario_id, tipo_actividad, categoria_id, ocurrio_en, duracion_segundos, con_temporizador, dispositivo_modelo)
    VALUES (
        v_sesion_id,
        v_uid,
        p_sesion ->> 'tipo_actividad',
        NULLIF(p_sesion ->> 'categoria_id', '')::uuid,
        (p_sesion ->> 'ocurrio_en')::timestamptz,
        LEAST(7200, GREATEST(0, COALESCE((p_sesion ->> 'duracion_segundos')::integer, 0))),
        COALESCE((p_sesion ->> 'con_temporizador')::boolean, false),
        p_sesion ->> 'dispositivo_modelo'
    )
    ON CONFLICT (id) DO NOTHING;

    IF NOT EXISTS (
        SELECT 1
          FROM public.sesiones_practica s
         WHERE s.id = v_sesion_id
           AND s.usuario_id = v_uid
    ) THEN
        RAISE EXCEPTION 'La sesión no pertenece al usuario autenticado.' USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.intentos_sena
        (id, sesion_id, usuario_id, sena_id, resultado, tiempo_ms, confianza_ia, version_modelo_id, ocurrio_en)
    SELECT (e ->> 'id')::uuid,
           v_sesion_id,
           v_uid,
           (e ->> 'sena_id')::uuid,
           e ->> 'resultado',
           (e ->> 'tiempo_ms')::integer,
           (e ->> 'confianza_ia')::real,
           NULLIF(e ->> 'version_modelo_id', '')::uuid,
           (e ->> 'ocurrio_en')::timestamptz
      FROM jsonb_array_elements(p_intentos) AS e
    ON CONFLICT (id) DO NOTHING;
END;
$$;

-- ----------------------------------------------------------------------------
-- Borrado lógico por el autor con retorno boolean y cascada a respuestas hijas
-- ----------------------------------------------------------------------------
CREATE FUNCTION public.eliminar_propio_hilo(p_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_is_anon boolean := coalesce(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false);
BEGIN
  IF v_uid IS NULL OR v_is_anon THEN
    RAISE EXCEPTION 'Inicia sesión con tu cuenta para eliminar publicaciones.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.hilos_foro
     SET estado = 'ELIMINADO'
   WHERE id = p_id
     AND usuario_id = v_uid
     AND estado <> 'ELIMINADO';

  RETURN FOUND;
END;
$$;

CREATE FUNCTION public.eliminar_propio_comentario(p_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_is_anon boolean := coalesce(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false);
BEGIN
  IF v_uid IS NULL OR v_is_anon THEN
    RAISE EXCEPTION 'Inicia sesión con tu cuenta para eliminar comentarios.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.comentarios_foro
     SET estado = 'ELIMINADO'
   WHERE id = p_id
     AND usuario_id = v_uid
     AND estado <> 'ELIMINADO';

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Cascada lógica: evita respuestas huérfanas y mantiene sincronizado respuestas_count
  UPDATE public.comentarios_foro
     SET estado = 'ELIMINADO'
   WHERE comentario_padre_id = p_id
     AND estado <> 'ELIMINADO';

  RETURN true;
END;
$$;

-- ----------------------------------------------------------------------------
-- Edición con ventana estricta de 15 minutos (007)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.editar_propio_hilo(
  p_id uuid,
  p_titulo varchar(150),
  p_cuerpo text,
  p_etiqueta varchar(20)
)
RETURNS public.hilos_foro
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_is_anon boolean := coalesce(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false);
  v_titulo varchar(150) := btrim(coalesce(p_titulo, ''));
  v_cuerpo text := btrim(coalesce(p_cuerpo, ''));
  v_existing public.hilos_foro;
  v_updated public.hilos_foro;
BEGIN
  IF v_uid IS NULL OR v_is_anon THEN
    RAISE EXCEPTION 'Inicia sesión con tu cuenta para editar publicaciones.'
      USING ERRCODE = '42501';
  END IF;

  IF char_length(v_titulo) < 5 OR char_length(v_titulo) > 150 THEN
    RAISE EXCEPTION 'Escribe un título claro de entre 5 y 150 caracteres.'
      USING ERRCODE = '22023';
  END IF;

  IF char_length(v_cuerpo) < 1 OR char_length(v_cuerpo) > 5000 THEN
    RAISE EXCEPTION 'Escribe un mensaje de entre 1 y 5000 caracteres.'
      USING ERRCODE = '22023';
  END IF;

  IF p_etiqueta NOT IN ('COMUNIDAD', 'DUDAS_SENAS', 'CONSEJOS', 'EXPERIENCIAS') THEN
    RAISE EXCEPTION 'Elige una temática válida para tu publicación.'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_existing
    FROM public.hilos_foro
   WHERE id = p_id
   FOR UPDATE;

  IF NOT FOUND OR v_existing.estado = 'ELIMINADO' THEN
    RAISE EXCEPTION 'La publicación ya no está disponible para editar.'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_existing.usuario_id <> v_uid THEN
    RAISE EXCEPTION 'Solo puedes editar publicaciones creadas por ti.'
      USING ERRCODE = '42501';
  END IF;

  IF v_existing.estado <> 'ACTIVO' THEN
    RAISE EXCEPTION 'Esta publicación está en revisión y no se puede editar.'
      USING ERRCODE = '22023';
  END IF;

  IF now() - v_existing.created_at > interval '15 minutes' THEN
    RAISE EXCEPTION 'El tiempo límite de 15 minutos para editar ya venció.'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.hilos_foro
     SET titulo = v_titulo,
         cuerpo = v_cuerpo,
         etiqueta = p_etiqueta
   WHERE id = p_id
   RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.editar_propio_comentario(
  p_id uuid,
  p_contenido text
)
RETURNS public.comentarios_foro
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_is_anon boolean := coalesce(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false);
  v_contenido text := btrim(coalesce(p_contenido, ''));
  v_existing public.comentarios_foro;
  v_updated public.comentarios_foro;
BEGIN
  IF v_uid IS NULL OR v_is_anon THEN
    RAISE EXCEPTION 'Inicia sesión con tu cuenta para editar comentarios.'
      USING ERRCODE = '42501';
  END IF;

  IF char_length(v_contenido) < 1 OR char_length(v_contenido) > 2000 THEN
    RAISE EXCEPTION 'Escribe un comentario de entre 1 y 2000 caracteres.'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_existing
    FROM public.comentarios_foro
   WHERE id = p_id
   FOR UPDATE;

  IF NOT FOUND OR v_existing.estado = 'ELIMINADO' THEN
    RAISE EXCEPTION 'El comentario ya no está disponible para editar.'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_existing.usuario_id <> v_uid THEN
    RAISE EXCEPTION 'Solo puedes editar comentarios creados por ti.'
      USING ERRCODE = '42501';
  END IF;

  IF v_existing.estado <> 'ACTIVO' THEN
    RAISE EXCEPTION 'Este comentario está en revisión y no se puede editar.'
      USING ERRCODE = '22023';
  END IF;

  IF now() - v_existing.created_at > interval '15 minutes' THEN
    RAISE EXCEPTION 'El tiempo límite de 15 minutos para editar ya venció.'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.comentarios_foro
     SET contenido = v_contenido
   WHERE id = p_id
   RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

-- ----------------------------------------------------------------------------
-- Voto atómico (007)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.votar_contenido_foro(
  p_hilo_id uuid DEFAULT NULL,
  p_comentario_id uuid DEFAULT NULL,
  p_tipo_voto varchar(4) DEFAULT 'UP'
)
RETURNS TABLE (next_vote varchar(4), votos_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_is_anon boolean := coalesce(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false);
  v_existing_id uuid;
  v_existing_vote varchar(4);
  v_next_vote varchar(4);
  v_count integer;
BEGIN
  IF v_uid IS NULL OR v_is_anon THEN
    RAISE EXCEPTION 'Inicia sesión con tu cuenta para reaccionar en el foro.'
      USING ERRCODE = '42501';
  END IF;

  IF (p_hilo_id IS NULL) = (p_comentario_id IS NULL) THEN
    RAISE EXCEPTION 'Indica una publicación o un comentario para reaccionar.'
      USING ERRCODE = '22023';
  END IF;

  IF p_tipo_voto NOT IN ('UP', 'DOWN') THEN
    RAISE EXCEPTION 'Tipo de reacción no válido.'
      USING ERRCODE = '22023';
  END IF;

  IF p_hilo_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.hilos_foro WHERE id = p_hilo_id AND estado = 'ACTIVO'
    ) THEN
      RAISE EXCEPTION 'No se puede votar en una publicación oculta o eliminada.'
        USING ERRCODE = '22023';
    END IF;

    SELECT id, tipo_voto INTO v_existing_id, v_existing_vote
      FROM public.votos_foro
     WHERE usuario_id = v_uid AND hilo_id = p_hilo_id
     FOR UPDATE;

    IF NOT FOUND THEN
      INSERT INTO public.votos_foro (usuario_id, hilo_id, tipo_voto)
      VALUES (v_uid, p_hilo_id, p_tipo_voto);
      v_next_vote := p_tipo_voto;
    ELSIF v_existing_vote = p_tipo_voto THEN
      DELETE FROM public.votos_foro WHERE id = v_existing_id;
      v_next_vote := NULL;
    ELSE
      UPDATE public.votos_foro SET tipo_voto = p_tipo_voto WHERE id = v_existing_id;
      v_next_vote := p_tipo_voto;
    END IF;

    SELECT h.votos_count INTO v_count
      FROM public.hilos_foro h
     WHERE h.id = p_hilo_id;
  ELSE
    IF NOT EXISTS (
      SELECT 1 FROM public.comentarios_foro WHERE id = p_comentario_id AND estado = 'ACTIVO'
    ) THEN
      RAISE EXCEPTION 'No se puede votar en un comentario oculto o eliminado.'
        USING ERRCODE = '22023';
    END IF;

    SELECT id, tipo_voto INTO v_existing_id, v_existing_vote
      FROM public.votos_foro
     WHERE usuario_id = v_uid AND comentario_id = p_comentario_id
     FOR UPDATE;

    IF NOT FOUND THEN
      INSERT INTO public.votos_foro (usuario_id, comentario_id, tipo_voto)
      VALUES (v_uid, p_comentario_id, p_tipo_voto);
      v_next_vote := p_tipo_voto;
    ELSIF v_existing_vote = p_tipo_voto THEN
      DELETE FROM public.votos_foro WHERE id = v_existing_id;
      v_next_vote := NULL;
    ELSE
      UPDATE public.votos_foro SET tipo_voto = p_tipo_voto WHERE id = v_existing_id;
      v_next_vote := p_tipo_voto;
    END IF;

    SELECT c.votos_count INTO v_count
      FROM public.comentarios_foro c
     WHERE c.id = p_comentario_id;
  END IF;

  RETURN QUERY SELECT v_next_vote, coalesce(v_count, 0);
END;
$$;

-- ----------------------------------------------------------------------------
-- Reporte con estado resultante (007)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reportar_contenido_foro(
  p_hilo_id uuid DEFAULT NULL,
  p_comentario_id uuid DEFAULT NULL,
  p_motivo varchar(20) DEFAULT 'OTRO',
  p_detalle text DEFAULT NULL
)
RETURNS TABLE (ocultado_preventivo boolean, estado_actual varchar(20))
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_is_anon boolean := coalesce(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false);
  v_detalle varchar(300);
  v_estado varchar(20);
BEGIN
  IF v_uid IS NULL OR v_is_anon THEN
    RAISE EXCEPTION 'Inicia sesión con tu cuenta para reportar contenido.'
      USING ERRCODE = '42501';
  END IF;

  IF (p_hilo_id IS NULL) = (p_comentario_id IS NULL) THEN
    RAISE EXCEPTION 'Indica una publicación o un comentario para reportar.'
      USING ERRCODE = '22023';
  END IF;

  IF p_motivo NOT IN ('LENGUAJE_OFENSIVO', 'SPAM', 'DESINFORMACION_LSN', 'OTRO') THEN
    RAISE EXCEPTION 'Elige un motivo de reporte válido.'
      USING ERRCODE = '22023';
  END IF;

  v_detalle := nullif(btrim(coalesce(p_detalle, '')), '');
  IF p_motivo = 'OTRO' AND (v_detalle IS NULL OR char_length(v_detalle) < 5) THEN
    RAISE EXCEPTION 'Describe brevemente el motivo (al menos 5 caracteres).'
      USING ERRCODE = '22023';
  END IF;
  IF v_detalle IS NOT NULL AND char_length(v_detalle) < 5 THEN
    RAISE EXCEPTION 'Si agregas un detalle, escribe al menos 5 caracteres.'
      USING ERRCODE = '22023';
  END IF;

  IF v_detalle IS NOT NULL AND char_length(v_detalle) > 300 THEN
    v_detalle := left(v_detalle, 300);
  END IF;

  INSERT INTO public.reportes_moderacion (
    usuario_reporta_id,
    hilo_id,
    comentario_id,
    motivo,
    detalle
  ) VALUES (
    v_uid,
    p_hilo_id,
    p_comentario_id,
    p_motivo,
    v_detalle
  );

  IF p_hilo_id IS NOT NULL THEN
    SELECT h.estado INTO v_estado FROM public.hilos_foro h WHERE h.id = p_hilo_id;
  ELSE
    SELECT c.estado INTO v_estado FROM public.comentarios_foro c WHERE c.id = p_comentario_id;
  END IF;

  RETURN QUERY SELECT (v_estado = 'OCULTO_PREVENTIVO'), coalesce(v_estado, 'ACTIVO');
END;
$$;

-- ----------------------------------------------------------------------------
-- Búsqueda y paginación keyset del foro (007)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.buscar_hilos_foro(
  p_query text DEFAULT NULL,
  p_etiqueta varchar(20) DEFAULT NULL,
  p_solo_mis_hilos boolean DEFAULT false,
  p_solo_me_gusta boolean DEFAULT false,
  p_con_votos_positivos boolean DEFAULT false,
  p_fecha_desde timestamptz DEFAULT NULL,
  p_fecha_hasta timestamptz DEFAULT NULL,
  p_orden varchar(20) DEFAULT 'RECIENTES',
  p_cursor_created_at timestamptz DEFAULT NULL,
  p_cursor_votos integer DEFAULT NULL,
  p_cursor_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 20
)
RETURNS TABLE (
  id uuid,
  usuario_id uuid,
  autor_alias text,
  titulo varchar(150),
  extracto text,
  etiqueta varchar(20),
  votos_count integer,
  respuestas_count bigint,
  estado varchar(20),
  created_at timestamptz,
  updated_at timestamptz,
  mi_voto varchar(4),
  ya_reporte boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH params AS (
    SELECT
      (SELECT auth.uid()) AS uid,
      public.tutor_normalize_text(left(coalesce(p_query, ''), 100)) AS q,
      CASE
        WHEN p_etiqueta IN ('COMUNIDAD', 'DUDAS_SENAS', 'CONSEJOS', 'EXPERIENCIAS')
        THEN p_etiqueta
        ELSE NULL
      END AS etiqueta,
      CASE
        WHEN p_orden IN ('RECIENTES', 'ANTIGUOS', 'MAS_VOTADOS')
        THEN p_orden
        ELSE 'RECIENTES'
      END AS orden,
      LEAST(GREATEST(coalesce(p_limit, 20), 1), 50) AS lim
  )
  SELECT
    h.id,
    h.usuario_id,
    coalesce(p.alias, 'Aprendiz EnSeñas')::text AS autor_alias,
    h.titulo,
    left(h.cuerpo, 280) AS extracto,
    h.etiqueta,
    h.votos_count,
    (
      SELECT count(*)
      FROM public.comentarios_foro c
      WHERE c.hilo_id = h.id AND c.estado = 'ACTIVO'
    ) AS respuestas_count,
    h.estado,
    h.created_at,
    h.updated_at,
    v.tipo_voto AS mi_voto,
    (r.id IS NOT NULL) AS ya_reporte
  FROM public.hilos_foro h
  CROSS JOIN params prm
  LEFT JOIN public.perfiles p
    ON p.id = h.usuario_id
  LEFT JOIN public.votos_foro v
    ON v.hilo_id = h.id AND prm.uid IS NOT NULL AND v.usuario_id = prm.uid
  LEFT JOIN public.reportes_moderacion r
    ON r.hilo_id = h.id AND prm.uid IS NOT NULL AND r.usuario_reporta_id = prm.uid
  WHERE
    (
      h.estado = 'ACTIVO'
      OR (h.estado = 'OCULTO_PREVENTIVO' AND prm.uid IS NOT NULL AND h.usuario_id = prm.uid)
    )
    AND (prm.etiqueta IS NULL OR h.etiqueta = prm.etiqueta)
    AND (NOT coalesce(p_solo_mis_hilos, false) OR (prm.uid IS NOT NULL AND h.usuario_id = prm.uid))
    AND (NOT coalesce(p_solo_me_gusta, false) OR (prm.uid IS NOT NULL AND v.tipo_voto = 'UP'))
    AND (NOT coalesce(p_con_votos_positivos, false) OR h.votos_count > 0)
    AND (p_fecha_desde IS NULL OR h.created_at >= p_fecha_desde)
    AND (p_fecha_hasta IS NULL OR h.created_at <= p_fecha_hasta)
    AND (
      length(prm.q) < 2
      OR strpos(public.tutor_normalize_text(h.titulo || ' ' || h.cuerpo || ' ' || coalesce(p.alias, '')), prm.q) > 0
      OR (
        length(prm.q) >= 3
        AND extensions.similarity(public.tutor_normalize_text(h.titulo || ' ' || h.cuerpo), prm.q) >= 0.25
      )
    )
    AND (
      p_cursor_id IS NULL
      OR (
        prm.orden = 'RECIENTES'
        AND p_cursor_created_at IS NOT NULL
        AND (h.created_at, h.id) < (p_cursor_created_at, p_cursor_id)
      )
      OR (
        prm.orden = 'ANTIGUOS'
        AND p_cursor_created_at IS NOT NULL
        AND (h.created_at, h.id) > (p_cursor_created_at, p_cursor_id)
      )
      OR (
        prm.orden = 'MAS_VOTADOS'
        AND p_cursor_votos IS NOT NULL
        AND p_cursor_created_at IS NOT NULL
        AND (h.votos_count, h.created_at, h.id) < (p_cursor_votos, p_cursor_created_at, p_cursor_id)
      )
    )
  ORDER BY
    CASE WHEN prm.orden = 'MAS_VOTADOS' THEN h.votos_count END DESC NULLS LAST,
    CASE WHEN prm.orden IN ('RECIENTES', 'MAS_VOTADOS') THEN h.created_at END DESC NULLS LAST,
    CASE WHEN prm.orden = 'ANTIGUOS' THEN h.created_at END ASC NULLS LAST,
    CASE WHEN prm.orden IN ('RECIENTES', 'MAS_VOTADOS') THEN h.id END DESC NULLS LAST,
    CASE WHEN prm.orden = 'ANTIGUOS' THEN h.id END ASC NULLS LAST
  LIMIT (SELECT lim FROM params);
$$;

-- ----------------------------------------------------------------------------
-- Búsqueda difusa del Tutor LSN (006)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.buscar_contexto_tutor(
  p_query text,
  p_tokens text[] DEFAULT ARRAY[]::text[]
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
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
$$;

-- ----------------------------------------------------------------------------
-- Tombstones del catálogo (014: incluye preguntas_frecuentes)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.obtener_tombstones_catalogo(
  p_desde timestamp with time zone
)
RETURNS TABLE(tabla text, id uuid, updated_at timestamp with time zone)
LANGUAGE sql
STABLE SECURITY DEFINER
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
   WHERE a.activo = false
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
     AND f.updated_at > COALESCE(p_desde, '1970-01-01T00:00:00Z'::timestamptz);
$function$;

COMMENT ON FUNCTION public.obtener_tombstones_catalogo(timestamp with time zone) IS
  'Devuelve bajas lógicas (activo = false) del catálogo público desde p_desde, incluidas preguntas_frecuentes.';

-- ============================================================================
-- DISPARADORES
-- ============================================================================

-- updated_at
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

-- ocurrio_en
CREATE TRIGGER trg_sesiones_fecha    BEFORE INSERT ON public.sesiones_practica FOR EACH ROW EXECUTE FUNCTION public.validar_ocurrio_en();
CREATE TRIGGER trg_intentos_fecha    BEFORE INSERT ON public.intentos_sena     FOR EACH ROW EXECUTE FUNCTION public.validar_ocurrio_en();

-- alta automática de perfil y preferencias
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- moderación
CREATE TRIGGER trg_check_comentario BEFORE INSERT ON public.comentarios_foro
    FOR EACH ROW EXECUTE FUNCTION public.check_comentario();

CREATE TRIGGER trg_hilos_estado       BEFORE UPDATE OF estado ON public.hilos_foro
    FOR EACH ROW EXECUTE FUNCTION public.validar_transicion_estado();
CREATE TRIGGER trg_comentarios_estado BEFORE UPDATE OF estado ON public.comentarios_foro
    FOR EACH ROW EXECUTE FUNCTION public.validar_transicion_estado();

CREATE TRIGGER trg_sync_votos AFTER INSERT OR DELETE OR UPDATE OF tipo_voto ON public.votos_foro
    FOR EACH ROW EXECUTE FUNCTION public.sync_votos();

CREATE TRIGGER trg_validar_reporte BEFORE INSERT ON public.reportes_moderacion
    FOR EACH ROW EXECUTE FUNCTION public.validar_reporte();

CREATE TRIGGER trg_moderacion_preventiva AFTER INSERT ON public.reportes_moderacion
    FOR EACH ROW EXECUTE FUNCTION public.aplicar_moderacion_preventiva();

CREATE TRIGGER trg_validar_voto_activo
  BEFORE INSERT OR UPDATE ON public.votos_foro
  FOR EACH ROW
  EXECUTE FUNCTION public.validar_voto_activo();
