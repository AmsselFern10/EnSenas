-- ============================================================================
-- EnSeñas — Migración consolidada 0004: RLS y privilegios (estado final).
-- Origen: 001, 006, 007, 009, 012, 013 (políticas y grants vigentes).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Denegación por defecto (001)
-- ----------------------------------------------------------------------------
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;

-- Funciones de utilería/disparadores y moderación sin EXECUTE para clientes
-- (paridad con el REVOKE global de 001). Los helpers immutable_unaccent y
-- tutor_normalize_text conservan EXECUTE público por defecto (creados en 0001
-- después del REVOKE global).
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_comentario() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validar_transicion_estado() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_votos() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validar_reporte() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aplicar_moderacion_preventiva() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validar_voto_activo() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- Habilitar RLS en todas las tablas del MVP
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- Catálogo y contenido: lectura pública solo de filas activas
-- ----------------------------------------------------------------------------
CREATE POLICY "lectura_publica" ON public.categorias           FOR SELECT TO anon, authenticated USING (activo = true);
CREATE POLICY "lectura_publica" ON public.senas                FOR SELECT TO anon, authenticated USING (activo = true);
CREATE POLICY "lectura_publica" ON public.multimedia_senas     FOR SELECT TO anon, authenticated USING (activo = true);
CREATE POLICY "lectura_publica" ON public.tipos_actividad      FOR SELECT TO anon, authenticated USING (activo = true);
CREATE POLICY "lectura_publica" ON public.versiones_modelo_ia  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "lectura_publica" ON public.articulos_culturales FOR SELECT TO anon, authenticated USING (activo = true);
CREATE POLICY "lectura_publica" ON public.directorio_apoyo     FOR SELECT TO anon, authenticated USING (activo = true);
CREATE POLICY "lectura_publica" ON public.preguntas_frecuentes FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "lectura_publica" ON public.recursos             FOR SELECT TO anon, authenticated USING (activo = true);

-- ----------------------------------------------------------------------------
-- Identidad y preferencias (012)
-- ----------------------------------------------------------------------------
CREATE POLICY "perfil_lectura_publica" ON public.perfiles FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "perfil_actualiza_propio" ON public.perfiles FOR UPDATE TO authenticated
    USING (
      (SELECT auth.uid()) = id
      AND NOT COALESCE(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
    )
    WITH CHECK (
      (SELECT auth.uid()) = id
      AND NOT COALESCE(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
    );

CREATE POLICY "preferencias_propias_select" ON public.preferencias_usuario FOR SELECT TO authenticated
    USING (
      (SELECT auth.uid()) = usuario_id
      AND NOT COALESCE(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
    );
CREATE POLICY "preferencias_propias_insert" ON public.preferencias_usuario FOR INSERT TO authenticated
    WITH CHECK (
      (SELECT auth.uid()) = usuario_id
      AND NOT COALESCE(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
    );
CREATE POLICY "preferencias_propias_update" ON public.preferencias_usuario FOR UPDATE TO authenticated
    USING (
      (SELECT auth.uid()) = usuario_id
      AND NOT COALESCE(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
    )
    WITH CHECK (
      (SELECT auth.uid()) = usuario_id
      AND NOT COALESCE(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
    );

-- ----------------------------------------------------------------------------
-- Favoritos (009: bloquea JWT anónimos)
-- ----------------------------------------------------------------------------
CREATE POLICY "favoritos_select" ON public.favoritos FOR SELECT TO authenticated
    USING (
      (SELECT auth.uid()) = usuario_id
      AND NOT coalesce(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
    );
CREATE POLICY "favoritos_insert" ON public.favoritos FOR INSERT TO authenticated
    WITH CHECK (
      (SELECT auth.uid()) = usuario_id
      AND NOT coalesce(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
    );
CREATE POLICY "favoritos_delete" ON public.favoritos FOR DELETE TO authenticated
    USING (
      (SELECT auth.uid()) = usuario_id
      AND NOT coalesce(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
    );

-- ----------------------------------------------------------------------------
-- Práctica (012: bloquea JWT anónimos)
-- ----------------------------------------------------------------------------
CREATE POLICY "sesiones_select" ON public.sesiones_practica FOR SELECT TO authenticated
    USING (
      (SELECT auth.uid()) = usuario_id
      AND NOT COALESCE(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
    );
CREATE POLICY "sesiones_insert" ON public.sesiones_practica FOR INSERT TO authenticated
    WITH CHECK (
      (SELECT auth.uid()) = usuario_id
      AND NOT COALESCE(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
    );
CREATE POLICY "intentos_select" ON public.intentos_sena FOR SELECT TO authenticated
    USING (
      (SELECT auth.uid()) = usuario_id
      AND NOT COALESCE(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
    );
CREATE POLICY "intentos_insert" ON public.intentos_sena FOR INSERT TO authenticated
    WITH CHECK (
      (SELECT auth.uid()) = usuario_id
      AND NOT COALESCE(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
    );

-- ----------------------------------------------------------------------------
-- Foro: lectura de contenido activo o propio; escritura con bloqueo anónimo (007)
-- ----------------------------------------------------------------------------
CREATE POLICY "hilos_select" ON public.hilos_foro FOR SELECT TO anon, authenticated
    USING (estado = 'ACTIVO' OR (estado = 'OCULTO_PREVENTIVO' AND (SELECT auth.uid()) = usuario_id));
CREATE POLICY "hilos_insert" ON public.hilos_foro
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = usuario_id
    AND NOT coalesce(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
  );

CREATE POLICY "comentarios_select" ON public.comentarios_foro FOR SELECT TO anon, authenticated
    USING (estado = 'ACTIVO' OR (estado = 'OCULTO_PREVENTIVO' AND (SELECT auth.uid()) = usuario_id));
CREATE POLICY "comentarios_insert" ON public.comentarios_foro
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = usuario_id
    AND NOT coalesce(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
  );

CREATE POLICY "votos_select" ON public.votos_foro FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "votos_insert" ON public.votos_foro
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = usuario_id
    AND NOT coalesce(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
  );
CREATE POLICY "votos_update" ON public.votos_foro
  FOR UPDATE TO authenticated
  USING (
    (SELECT auth.uid()) = usuario_id
    AND NOT coalesce(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
  )
  WITH CHECK (
    (SELECT auth.uid()) = usuario_id
    AND NOT coalesce(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
  );
CREATE POLICY "votos_delete" ON public.votos_foro
  FOR DELETE TO authenticated
  USING (
    (SELECT auth.uid()) = usuario_id
    AND NOT coalesce(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
  );

CREATE POLICY "reportes_select" ON public.reportes_moderacion FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_reporta_id);
CREATE POLICY "reportes_insert" ON public.reportes_moderacion
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = usuario_reporta_id
    AND NOT coalesce(((SELECT auth.jwt()) ->> 'is_anonymous')::boolean, false)
  );

-- ----------------------------------------------------------------------------
-- Privilegios por columna y objeto (estado final)
-- ----------------------------------------------------------------------------
-- Lectura pública de catálogos y contenido
GRANT SELECT ON public.categorias, public.senas, public.multimedia_senas, public.tipos_actividad,
               public.versiones_modelo_ia, public.articulos_culturales, public.directorio_apoyo,
               public.preguntas_frecuentes, public.recursos
    TO anon, authenticated;

-- Foro: lectura abierta; solo se expone id y alias del perfil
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
GRANT SELECT (detalle), INSERT (detalle) ON public.reportes_moderacion TO authenticated;

-- Funciones RPC (mínimo privilegio)
REVOKE ALL ON FUNCTION public.resumen_perfil() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resumen_perfil() TO authenticated;
REVOKE ALL ON FUNCTION public.sincronizar_sesion(jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sincronizar_sesion(jsonb, jsonb) TO authenticated;

REVOKE ALL ON FUNCTION public.buscar_contexto_tutor(text, text[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.buscar_contexto_tutor(text, text[]) FROM anon;
GRANT EXECUTE ON FUNCTION public.buscar_contexto_tutor(text, text[]) TO authenticated;

REVOKE ALL ON FUNCTION public.editar_propio_hilo(uuid, varchar, text, varchar) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.editar_propio_hilo(uuid, varchar, text, varchar) TO authenticated;

REVOKE ALL ON FUNCTION public.editar_propio_comentario(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.editar_propio_comentario(uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.eliminar_propio_hilo(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.eliminar_propio_hilo(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.eliminar_propio_comentario(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.eliminar_propio_comentario(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.votar_contenido_foro(uuid, uuid, varchar) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.votar_contenido_foro(uuid, uuid, varchar) TO authenticated;

REVOKE ALL ON FUNCTION public.reportar_contenido_foro(uuid, uuid, varchar, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reportar_contenido_foro(uuid, uuid, varchar, text) TO authenticated;

REVOKE ALL ON FUNCTION public.buscar_hilos_foro(text, varchar, boolean, boolean, boolean, timestamptz, timestamptz, varchar, timestamptz, integer, uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.buscar_hilos_foro(text, varchar, boolean, boolean, boolean, timestamptz, timestamptz, varchar, timestamptz, integer, uuid, integer) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.obtener_tombstones_catalogo(timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.obtener_tombstones_catalogo(timestamptz) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- storage.objects: solo lectura para buckets públicos
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS storage_lectura_publica_catalogo ON storage.objects;
CREATE POLICY storage_lectura_publica_catalogo ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id IN ('senas-media', 'recursos'));
