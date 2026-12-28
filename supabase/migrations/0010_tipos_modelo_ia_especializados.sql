-- ============================================================================
-- Migración incremental 0010: Tipos de modelo IA especializados (Fase 9.1)
-- ============================================================================
-- Permite publicar y revertir simultáneamente modelos especializados en
-- `public.versiones_modelo_ia` sin colisionar entre sí:
--   - ESTATICO_ALFABETO  (cabeza estática de Alfabeto, float32[1, 100])
--   - ESTATICO_NUMEROS   (cabeza estática de Números 0–5, float32[1, 100])
--   - DINAMICO           (modelo secuencial de Alfabeto y Números, [1, 30, 112])
--   - CORTESIA_CUERPO    (reservado para reconocimiento de cuerpo/cortesía)
--   - ESTATICO           (conservado solo por compatibilidad con filas históricas)
--
-- Los índices únicos `uq_modelo_vigente_por_tipo (tipo_modelo) WHERE es_vigente = true`
-- y `uq_modelo_version_por_tipo (tipo_modelo, version_codigo)`, así como la RPC
-- `public.admin_activar_modelo(p_modelo_id)` y
-- `public.admin_confirmar_modelo_ia_idempotente(...)`, ya particionan por
-- `tipo_modelo` y no requieren cambios de firma ni de lógica transaccional.
--
-- Además actualiza `public.admin_dashboard_metricas()` para reportar los 4
-- tipos especializados vigentes (conservando `estatico` y `dinamico` por
-- compatibilidad temporal con consumidores anteriores).
--
-- Idempotente y no destructiva. No modifica migraciones 0001–0009.
--
-- Plan de reversión (solo si no existen filas con los nuevos valores):
--   DELETE o migrar filas cuyo tipo_modelo NOT IN ('ESTATICO', 'DINAMICO');
--   ALTER TABLE public.versiones_modelo_ia
--     DROP CONSTRAINT IF EXISTS versiones_modelo_ia_tipo_modelo_check;
--   ALTER TABLE public.versiones_modelo_ia
--     ALTER COLUMN tipo_modelo TYPE varchar(10);
--   ALTER TABLE public.versiones_modelo_ia
--     ADD CONSTRAINT versiones_modelo_ia_tipo_modelo_check
--     CHECK (tipo_modelo IN ('ESTATICO', 'DINAMICO'));
--   Re-aplicar `public.admin_dashboard_metricas()` desde `0005_gobernanza_admin.sql`.
-- ============================================================================

ALTER TABLE public.versiones_modelo_ia
  DROP CONSTRAINT IF EXISTS versiones_modelo_ia_tipo_modelo_check;

ALTER TABLE public.versiones_modelo_ia
  ALTER COLUMN tipo_modelo TYPE varchar(30);

ALTER TABLE public.versiones_modelo_ia
  ADD CONSTRAINT versiones_modelo_ia_tipo_modelo_check
  CHECK (
    tipo_modelo IN (
      'ESTATICO',
      'ESTATICO_ALFABETO',
      'ESTATICO_NUMEROS',
      'DINAMICO',
      'CORTESIA_CUERPO'
    )
  );

COMMENT ON COLUMN public.versiones_modelo_ia.tipo_modelo IS
  'ESTATICO_ALFABETO | ESTATICO_NUMEROS | DINAMICO | CORTESIA_CUERPO (ESTATICO conservado por compatibilidad histórica). Un modelo vigente independiente por tipo (índice único parcial en 0002).';

CREATE OR REPLACE FUNCTION public.admin_dashboard_metricas()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      'estatico_alfabeto', (
        SELECT jsonb_build_object(
          'versionCodigo', m.version_codigo,
          'sha256', m.modelo_sha256,
          'numClases', m.num_clases,
          'tamanoBytes', m.tamano_bytes,
          'actualizadoEn', to_char(m.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
        )
          FROM public.versiones_modelo_ia m
         WHERE m.es_vigente = true AND m.tipo_modelo = 'ESTATICO_ALFABETO'
         LIMIT 1
      ),
      'estatico_numeros', (
        SELECT jsonb_build_object(
          'versionCodigo', m.version_codigo,
          'sha256', m.modelo_sha256,
          'numClases', m.num_clases,
          'tamanoBytes', m.tamano_bytes,
          'actualizadoEn', to_char(m.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
        )
          FROM public.versiones_modelo_ia m
         WHERE m.es_vigente = true AND m.tipo_modelo = 'ESTATICO_NUMEROS'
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
      ),
      'cortesia_cuerpo', (
        SELECT jsonb_build_object(
          'versionCodigo', m.version_codigo,
          'sha256', m.modelo_sha256,
          'numClases', m.num_clases,
          'tamanoBytes', m.tamano_bytes,
          'actualizadoEn', to_char(m.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
        )
          FROM public.versiones_modelo_ia m
         WHERE m.es_vigente = true AND m.tipo_modelo = 'CORTESIA_CUERPO'
         LIMIT 1
      ),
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
      )
    ),
    'storage', '[]'::jsonb
  );
$function$;
