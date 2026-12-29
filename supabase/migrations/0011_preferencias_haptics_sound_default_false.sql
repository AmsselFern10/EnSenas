-- Cambia el valor por defecto de vibración y sonido a `false` únicamente
-- para cuentas nuevas. Las filas existentes de usuarios no se modifican.
ALTER TABLE public.preferencias_usuario
  ALTER COLUMN haptics_enabled SET DEFAULT false,
  ALTER COLUMN sound_effects_enabled SET DEFAULT false;
