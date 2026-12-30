-- Alinea la métrica "practicada" de public.v_progreso_senas para medir
-- exclusivamente aciertos confirmados con Cámara IA (tipos_actividad.requiere_camara = true).
-- Operación no destructiva: mantiene la firma de resumen_perfil() y conserva
-- aciertos_juego, aciertos_camara y dominada para compatibilidad hacia atrás.
CREATE OR REPLACE VIEW public.v_progreso_senas
WITH (security_invoker = true) AS
SELECT i.usuario_id,
       i.sena_id,
       count(*) FILTER (WHERE i.resultado = 'ACIERTO' AND NOT t.requiere_camara) AS aciertos_juego,
       count(*) FILTER (WHERE i.resultado = 'ACIERTO' AND t.requiere_camara)     AS aciertos_camara,
       count(*) FILTER (WHERE i.resultado <> 'ACIERTO')                          AS fallos,
       max(i.ocurrio_en)                                                         AS ultima_practica_en,
       (count(*) FILTER (WHERE i.resultado = 'ACIERTO' AND t.requiere_camara) >= 1) AS practicada,
       (count(*) FILTER (WHERE i.resultado = 'ACIERTO') >= 3)                    AS dominada
  FROM public.intentos_sena i
  JOIN public.sesiones_practica s ON s.id = i.sesion_id
  JOIN public.tipos_actividad t   ON t.codigo = s.tipo_actividad
  JOIN public.senas se            ON se.id = i.sena_id AND se.activo = true
  JOIN public.categorias c        ON c.id = se.categoria_id AND c.activo = true
 GROUP BY i.usuario_id, i.sena_id;
