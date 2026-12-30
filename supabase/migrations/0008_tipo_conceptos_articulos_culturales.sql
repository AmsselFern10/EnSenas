-- ============================================================================
-- EnSeñas — Migración 0008: Amplía articulos_culturales.tipo con 'CONCEPTOS'
-- Proyecto: hybxbsvboterhjsjxzdx
-- Base: migraciones 0001–0007 vigentes en App_EnSenas/supabase/migrations/
-- Reversión manual: EnSenas_Admin/docs/sql/0008_tipo_conceptos_rollback.sql
-- ============================================================================

DO $$
DECLARE
  v_constraint_name text;
BEGIN
  -- Localiza dinámicamente el CHECK existente sobre la columna tipo.
  SELECT c.conname
    INTO v_constraint_name
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
   WHERE n.nspname = 'public'
     AND t.relname = 'articulos_culturales'
     AND c.contype = 'c'
     AND pg_get_constraintdef(c.oid) ILIKE '%tipo%'
     AND pg_get_constraintdef(c.oid) ILIKE '%MITOS_REALIDADES%'
   LIMIT 1;

  IF v_constraint_name IS NOT NULL THEN
    EXECUTE format(
      'ALTER TABLE public.articulos_culturales DROP CONSTRAINT %I',
      v_constraint_name
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
     WHERE n.nspname = 'public'
       AND t.relname = 'articulos_culturales'
       AND c.conname = 'chk_articulos_culturales_tipo'
  ) THEN
    ALTER TABLE public.articulos_culturales
      ADD CONSTRAINT chk_articulos_culturales_tipo
      CHECK (tipo IN (
        'HISTORIA',
        'MARCO_LEGAL',
        'CONCEPTOS',
        'MITOS_REALIDADES',
        'CONVIVENCIA'
      ));
  END IF;
END
$$;

COMMENT ON COLUMN public.articulos_culturales.tipo IS
  'Categoría editorial del artículo cultural: HISTORIA, MARCO_LEGAL, CONCEPTOS, MITOS_REALIDADES o CONVIVENCIA.';
