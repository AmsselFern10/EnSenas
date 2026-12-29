-- Amplía la restricción CHECK de camera_hold_time_ms para admitir la opción
-- "Ágil" (350 ms) además de 1000, 1500 (default) y 2000 ms.
-- Operación no destructiva: no modifica filas existentes.
DO $$
DECLARE
  v_conname text;
BEGIN
  FOR v_conname IN
    SELECT conname
      FROM pg_constraint
     WHERE conrelid = 'public.preferencias_usuario'::regclass
       AND contype = 'c'
       AND pg_get_constraintdef(oid) ILIKE '%camera_hold_time_ms%'
  LOOP
    EXECUTE format('ALTER TABLE public.preferencias_usuario DROP CONSTRAINT %I', v_conname);
  END LOOP;
END $$;

ALTER TABLE public.preferencias_usuario
  ADD CONSTRAINT preferencias_usuario_camera_hold_time_ms_check
  CHECK (camera_hold_time_ms IN (350, 1000, 1500, 2000));
