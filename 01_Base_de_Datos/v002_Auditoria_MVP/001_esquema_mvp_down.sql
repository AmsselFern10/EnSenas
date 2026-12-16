-- EnSeñas — Migración 001 DOWN (revierte 001_esquema_mvp_up.sql)
-- Úsese solo en entornos de desarrollo: elimina todos los datos de las tablas del MVP.
BEGIN;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

DROP FUNCTION IF EXISTS public.eliminar_propio_comentario(uuid);
DROP FUNCTION IF EXISTS public.eliminar_propio_hilo(uuid);
DROP FUNCTION IF EXISTS public.sincronizar_sesion(jsonb, jsonb);
DROP FUNCTION IF EXISTS public.resumen_perfil();

DROP VIEW IF EXISTS public.v_progreso_senas;
DROP VIEW IF EXISTS public.v_hilos_foro;

DROP TABLE IF EXISTS public.recursos               CASCADE;
DROP TABLE IF EXISTS public.preguntas_frecuentes   CASCADE;
DROP TABLE IF EXISTS public.directorio_apoyo       CASCADE;
DROP TABLE IF EXISTS public.articulos_culturales   CASCADE;
DROP TABLE IF EXISTS public.reportes_moderacion    CASCADE;
DROP TABLE IF EXISTS public.votos_foro             CASCADE;
DROP TABLE IF EXISTS public.comentarios_foro       CASCADE;
DROP TABLE IF EXISTS public.hilos_foro             CASCADE;
DROP TABLE IF EXISTS public.intentos_sena          CASCADE;
DROP TABLE IF EXISTS public.sesiones_practica      CASCADE;
DROP TABLE IF EXISTS public.favoritos              CASCADE;
DROP TABLE IF EXISTS public.versiones_modelo_ia    CASCADE;
DROP TABLE IF EXISTS public.tipos_actividad        CASCADE;
DROP TABLE IF EXISTS public.multimedia_senas       CASCADE;
DROP TABLE IF EXISTS public.senas                  CASCADE;
DROP TABLE IF EXISTS public.categorias             CASCADE;
DROP TABLE IF EXISTS public.preferencias_usuario   CASCADE;
DROP TABLE IF EXISTS public.perfiles               CASCADE;

DROP FUNCTION IF EXISTS public.aplicar_moderacion_preventiva();
DROP FUNCTION IF EXISTS public.validar_reporte();
DROP FUNCTION IF EXISTS public.sync_votos();
DROP FUNCTION IF EXISTS public.validar_transicion_estado();
DROP FUNCTION IF EXISTS public.check_comentario();
DROP FUNCTION IF EXISTS public.handle_new_user();
DROP FUNCTION IF EXISTS public.validar_ocurrio_en();
DROP FUNCTION IF EXISTS public.set_updated_at();

DELETE FROM storage.buckets WHERE id IN ('senas-media', 'modelos-ia', 'recursos');

COMMIT;
