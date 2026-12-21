# Supabase — Funciones y Ubicación Oficial de Migraciones

Este directorio contiene la configuración local del CLI (`config.toml`) y las Edge Functions desplegadas (`functions/tutor-lsn/`).

## Fuente oficial de migraciones SQL

Las migraciones SQL **no** se duplican en `supabase/migrations/`. La fuente canónica oficial y ordenada del esquema MVP es:

`../01_Base_de_Datos/v002_Auditoria_MVP/`

Secuencia vigente:

- `001_esquema_mvp_up.sql` / `001_esquema_mvp_down.sql`
- `002_seed_demo_multimedia_letra_a.sql`
- `003_seed_categorias_base_y_complementarias.sql`
- `004_migrar_camara_5_categorias_sin_colores.sql`
- `005_indices_rendimiento.sql`
- `006_tutor_busqueda_trgm.sql`
- `007_foro_blindaje_y_busqueda.sql`
- `008_mapa_cultura_integridad_indices.sql`
- `009_diccionario_recursos_blindaje.sql`
- `010_limpieza_indices_redundantes.sql`
- `011_progreso_resumen_integridad.sql`
- `012_auth_rls_endurecimiento.sql`
- `013_multimedia_integridad_y_sync_limites.sql`

> **Nota:** `01_Base_de_Datos/` está ignorada por `.gitignore` (documentación y scripts locales de referencia). No mover ni duplicar migraciones sin actualizar el flujo de despliegue y auditoría.
