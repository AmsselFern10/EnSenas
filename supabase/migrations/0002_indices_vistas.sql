-- ============================================================================
-- EnSeñas — Migración consolidada 0002: Índices (conjunto final) y vistas.
-- Origen: estado final de 001, 005, 006, 007, 008, 009, 013, excluyendo los
--         índices eliminados en 008/010 (idx_directorio_activo_depto,
--         idx_intentos_sesion, idx_comentarios_hilo).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- versiones_modelo_ia
-- ----------------------------------------------------------------------------
-- Un único modelo vigente por tipo (estático y dinámico) y versionado único por tipo.
CREATE UNIQUE INDEX uq_modelo_vigente_por_tipo
  ON public.versiones_modelo_ia (tipo_modelo)
  WHERE es_vigente = true;

CREATE UNIQUE INDEX uq_modelo_version_por_tipo
  ON public.versiones_modelo_ia (tipo_modelo, version_codigo);

-- ----------------------------------------------------------------------------
-- categorias
-- ----------------------------------------------------------------------------
CREATE INDEX idx_categorias_updated_at ON public.categorias (updated_at);
CREATE INDEX idx_categorias_activo_orden ON public.categorias (orden ASC, id ASC) WHERE activo = true;

-- ----------------------------------------------------------------------------
-- senas
-- ----------------------------------------------------------------------------
CREATE INDEX idx_senas_categoria ON public.senas (categoria_id, orden_en_categoria);
CREATE INDEX idx_senas_updated_at ON public.senas (updated_at);
CREATE INDEX idx_senas_activo_categoria_orden ON public.senas (categoria_id, orden_en_categoria ASC, id ASC) WHERE activo = true;
CREATE INDEX idx_senas_activo_camara ON public.senas (categoria_id, orden_en_categoria ASC) WHERE activo = true AND soporta_camara = true;
CREATE INDEX idx_senas_tutor_trgm
  ON public.senas
  USING gin (
    public.tutor_normalize_text(
      glosa || ' ' || nombre_comun || ' ' || COALESCE(definicion, '') || ' ' || COALESCE(contexto_uso, '') || ' ' || configuracion_mano
    ) extensions.gin_trgm_ops
  )
  WHERE activo = true;

-- ----------------------------------------------------------------------------
-- multimedia_senas
-- ----------------------------------------------------------------------------
CREATE UNIQUE INDEX uq_multimedia_principal ON public.multimedia_senas (sena_id) WHERE es_principal;
CREATE INDEX idx_multimedia_senas_updated_at ON public.multimedia_senas (updated_at);
CREATE INDEX idx_multimedia_sena_activo_orden ON public.multimedia_senas (sena_id, es_principal DESC, orden ASC, id ASC) WHERE activo = true;
CREATE UNIQUE INDEX uq_multimedia_storage_path ON public.multimedia_senas (storage_path);

-- ----------------------------------------------------------------------------
-- favoritos
-- ----------------------------------------------------------------------------
CREATE INDEX idx_favoritos_sena ON public.favoritos (sena_id);

-- ----------------------------------------------------------------------------
-- sesiones_practica
-- ----------------------------------------------------------------------------
CREATE INDEX idx_sesiones_usuario_fecha ON public.sesiones_practica (usuario_id, fecha_local);
CREATE INDEX idx_sesiones_tipo ON public.sesiones_practica (tipo_actividad);
CREATE INDEX idx_sesiones_categoria ON public.sesiones_practica (categoria_id) WHERE categoria_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- intentos_sena
-- ----------------------------------------------------------------------------
CREATE INDEX idx_intentos_usuario_sena ON public.intentos_sena (usuario_id, sena_id);
CREATE INDEX idx_intentos_sesion_usuario ON public.intentos_sena (sesion_id, usuario_id);
CREATE INDEX idx_intentos_sena ON public.intentos_sena (sena_id);
CREATE INDEX idx_intentos_modelo ON public.intentos_sena (version_modelo_id) WHERE version_modelo_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- hilos_foro
-- ----------------------------------------------------------------------------
CREATE INDEX idx_hilos_feed ON public.hilos_foro (estado, created_at DESC);
CREATE INDEX idx_hilos_usuario ON public.hilos_foro (usuario_id);
CREATE INDEX idx_hilos_etiqueta_activo_created ON public.hilos_foro (etiqueta, created_at DESC) WHERE estado = 'ACTIVO';
CREATE INDEX idx_hilos_activo_recientes_keyset ON public.hilos_foro (created_at DESC, id DESC) WHERE estado = 'ACTIVO';
CREATE INDEX idx_hilos_activo_antiguos_keyset ON public.hilos_foro (created_at ASC, id ASC) WHERE estado = 'ACTIVO';
CREATE INDEX idx_hilos_activo_votos_keyset ON public.hilos_foro (votos_count DESC, created_at DESC, id DESC) WHERE estado = 'ACTIVO';
CREATE INDEX idx_hilos_activo_busqueda_trgm
  ON public.hilos_foro
  USING gin (
    public.tutor_normalize_text(titulo || ' ' || cuerpo) extensions.gin_trgm_ops
  )
  WHERE estado = 'ACTIVO';

-- ----------------------------------------------------------------------------
-- comentarios_foro
-- ----------------------------------------------------------------------------
CREATE INDEX idx_comentarios_hilo_activo_created ON public.comentarios_foro (hilo_id, created_at) WHERE estado = 'ACTIVO';
CREATE INDEX idx_comentarios_padre ON public.comentarios_foro (comentario_padre_id) WHERE comentario_padre_id IS NOT NULL;
CREATE INDEX idx_comentarios_usuario ON public.comentarios_foro (usuario_id);
CREATE INDEX idx_comentarios_hilo_created_id ON public.comentarios_foro (hilo_id, created_at ASC, id ASC);

-- ----------------------------------------------------------------------------
-- votos_foro
-- ----------------------------------------------------------------------------
CREATE INDEX idx_votos_hilo ON public.votos_foro (hilo_id) WHERE hilo_id IS NOT NULL;
CREATE INDEX idx_votos_comentario ON public.votos_foro (comentario_id) WHERE comentario_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- reportes_moderacion
-- ----------------------------------------------------------------------------
CREATE INDEX idx_reportes_hilo ON public.reportes_moderacion (hilo_id) WHERE hilo_id IS NOT NULL;
CREATE INDEX idx_reportes_comentario ON public.reportes_moderacion (comentario_id) WHERE comentario_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- articulos_culturales
-- ----------------------------------------------------------------------------
CREATE INDEX idx_articulos_culturales_updated_at ON public.articulos_culturales (updated_at);
CREATE INDEX idx_articulos_activo_tipo_orden ON public.articulos_culturales (tipo, orden, id) WHERE activo = true;
CREATE INDEX idx_articulos_activo_orden ON public.articulos_culturales (orden, id) WHERE activo = true;
CREATE INDEX idx_articulos_tutor_trgm
  ON public.articulos_culturales
  USING gin (
    public.tutor_normalize_text(
      slug || ' ' || titulo || ' ' || COALESCE(subtitulo, '') || ' ' || tipo || ' ' || cuerpo_markdown
    ) extensions.gin_trgm_ops
  )
  WHERE activo = true;

-- ----------------------------------------------------------------------------
-- directorio_apoyo
-- ----------------------------------------------------------------------------
CREATE INDEX idx_directorio_apoyo_updated_at ON public.directorio_apoyo (updated_at);
CREATE INDEX idx_directorio_activo_depto_nombre_id ON public.directorio_apoyo (departamento, nombre, id) WHERE activo = true;
CREATE INDEX idx_directorio_tutor_trgm
  ON public.directorio_apoyo
  USING gin (
    public.tutor_normalize_text(
      nombre || ' ' || departamento || ' ' || municipio || ' ' || tipo || ' ' || direccion
    ) extensions.gin_trgm_ops
  )
  WHERE activo = true;

-- ----------------------------------------------------------------------------
-- preguntas_frecuentes
-- ----------------------------------------------------------------------------
CREATE INDEX idx_faq_updated_at ON public.preguntas_frecuentes (updated_at);
CREATE INDEX idx_faq_sena ON public.preguntas_frecuentes (sena_id) WHERE sena_id IS NOT NULL;
CREATE INDEX idx_faq_articulo ON public.preguntas_frecuentes (articulo_id) WHERE articulo_id IS NOT NULL;
CREATE INDEX idx_faq_institucion ON public.preguntas_frecuentes (institucion_id) WHERE institucion_id IS NOT NULL;
CREATE INDEX idx_faq_recurso ON public.preguntas_frecuentes (recurso_id) WHERE recurso_id IS NOT NULL;
CREATE INDEX idx_faq_tutor_trgm
  ON public.preguntas_frecuentes
  USING gin (
    public.tutor_normalize_text(
      tema || ' ' || pregunta || ' ' || respuesta
    ) extensions.gin_trgm_ops
  )
  WHERE activo = true;

-- ----------------------------------------------------------------------------
-- recursos
-- ----------------------------------------------------------------------------
CREATE INDEX idx_recursos_updated_at ON public.recursos (updated_at);
CREATE INDEX idx_recursos_activo_orden ON public.recursos (orden ASC, id ASC) WHERE activo = true;
CREATE INDEX idx_recursos_tutor_trgm
  ON public.recursos
  USING gin (
    public.tutor_normalize_text(
      slug || ' ' || titulo || ' ' || COALESCE(descripcion, '') || ' ' || tipo_recurso
    ) extensions.gin_trgm_ops
  )
  WHERE activo = true;

-- ============================================================================
-- ÍNDICES ADICIONALES (endurecimiento de uploads, completitud y búsqueda admin)
-- ============================================================================

-- Huella SHA-256 para advertir duplicados binarios por seña.
CREATE INDEX idx_multimedia_sena_hash_sha256
  ON public.multimedia_senas (sena_id, hash_sha256)
  WHERE hash_sha256 IS NOT NULL;

-- Suspensión de cuentas (panel admin).
CREATE INDEX idx_perfiles_estado_cuenta ON public.perfiles (estado_cuenta);

-- Apoyo de consultas del panel administrativo (W3).
CREATE INDEX idx_reportes_created_at ON public.reportes_moderacion (created_at DESC);
CREATE INDEX idx_perfiles_created_at ON public.perfiles (created_at DESC);

-- Semáforo de completitud del catálogo.
CREATE INDEX idx_senas_sin_validar ON public.senas (id) WHERE validada_en IS NULL;
CREATE INDEX idx_senas_con_camara ON public.senas (id) WHERE soporta_camara = true;

-- Búsqueda parcial insensible a mayúsculas/tildes (admin_buscar_ids).
CREATE INDEX idx_admin_busqueda_senas_trgm
  ON public.senas USING gin (
    public.tutor_normalize_text(glosa || ' ' || nombre_comun) extensions.gin_trgm_ops
  );
CREATE INDEX idx_admin_busqueda_articulos_trgm
  ON public.articulos_culturales USING gin (
    public.tutor_normalize_text(titulo || ' ' || slug || ' ' || COALESCE(subtitulo, '')) extensions.gin_trgm_ops
  );
CREATE INDEX idx_admin_busqueda_directorio_trgm
  ON public.directorio_apoyo USING gin (
    public.tutor_normalize_text(nombre || ' ' || departamento || ' ' || municipio || ' ' || direccion) extensions.gin_trgm_ops
  );
CREATE INDEX idx_admin_busqueda_faq_trgm
  ON public.preguntas_frecuentes USING gin (
    public.tutor_normalize_text(tema || ' ' || pregunta || ' ' || respuesta) extensions.gin_trgm_ops
  );
CREATE INDEX idx_admin_busqueda_perfiles_trgm
  ON public.perfiles USING gin (
    public.tutor_normalize_text(alias) extensions.gin_trgm_ops
  );
CREATE INDEX idx_admin_busqueda_categorias_trgm
  ON public.categorias USING gin (
    public.tutor_normalize_text(nombre || ' ' || icono) extensions.gin_trgm_ops
  );
CREATE INDEX idx_admin_busqueda_modelos_trgm
  ON public.versiones_modelo_ia USING gin (
    public.tutor_normalize_text(version_codigo || ' ' || COALESCE(notas_cambio, '')) extensions.gin_trgm_ops
  );
CREATE INDEX idx_admin_busqueda_recursos_trgm
  ON public.recursos USING gin (
    public.tutor_normalize_text(titulo || ' ' || slug || ' ' || COALESCE(descripcion, '')) extensions.gin_trgm_ops
  );
CREATE INDEX idx_admin_busqueda_hilos_trgm
  ON public.hilos_foro USING gin (
    public.tutor_normalize_text(titulo || ' ' || cuerpo) extensions.gin_trgm_ops
  );
CREATE INDEX idx_admin_busqueda_comentarios_trgm
  ON public.comentarios_foro USING gin (
    public.tutor_normalize_text(contenido) extensions.gin_trgm_ops
  );

-- ============================================================================
-- VISTAS (definiciones finales)
-- ============================================================================

-- Respuestas visibles por hilo (respeta RLS de comentarios: security_invoker)
CREATE VIEW public.v_hilos_foro WITH (security_invoker = true) AS
SELECT h.*,
       (SELECT count(*) FROM public.comentarios_foro c
         WHERE c.hilo_id = h.id AND c.estado = 'ACTIVO') AS respuestas_count
  FROM public.hilos_foro h;

-- Progreso por seña derivado del registro de intentos (solo activas).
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
  JOIN public.senas se ON se.id = i.sena_id AND se.activo = true
  JOIN public.categorias c ON c.id = se.categoria_id AND c.activo = true
 GROUP BY i.usuario_id, i.sena_id;
