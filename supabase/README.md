# Supabase — Funciones, Migraciones y Configuración

Este directorio contiene la configuración local del CLI (`config.toml`), las Edge Functions desplegadas (`functions/tutor-lsn/`) y la **fuente canónica de migraciones** (`migrations/`).

## Fuente canónica de migraciones SQL

Las migraciones viven en `supabase/migrations/` (línea base consolidada v2 de 6 bloques `0001`–`0006`, controlada por Git):

| Archivo | Responsabilidad |
|---|---|
| `0001_extensiones_tipos_tablas.sql` | Extensiones (`pg_trgm`, `unaccent`), helpers normalizadores (`immutable_unaccent`, `tutor_normalize_text` con `EXECUTE` explícito a `PUBLIC`), privilegios por defecto y 18 tablas base en su forma final (incluye `hash_sha256` en multimedia y columnas IA duales). |
| `0002_indices_vistas.sql` | Conjunto final de índices (incluye GIN trigram e índice único dual para modelos IA vigentes por `tipo_modelo`) y vistas `v_hilos_foro`, `v_progreso_senas`. |
| `0003_funciones_triggers.sql` | Funciones, RPCs y disparadores vigentes del dominio móvil (sincronización idempotente, foro con `buscar_hilos_foro` seguro para `anon`/`authenticated`, Tutor LSN y `obtener_tombstones_catalogo`). |
| `0004_rls_privilegios.sql` | RLS (políticas finales, incluyendo `preguntas_frecuentes` solo `activo = true`) y `GRANT`/`REVOKE` por objeto/columna. Sin Supabase Storage. |
| `0005_gobernanza_admin.sql` | Gobernanza del Panel Web Admin: `admin_usuarios`, `bitacora_admin` inmutable, `admin_idempotencia`, columnas de suspensión en `perfiles`, RPCs administrativas (métricas duales IA, búsquedas insensibles a tildes, importación/acciones masivas, reordenamiento y completitud). |
| `0006_indice_idempotencia_y_default_media.sql` | Índice FK `idx_admin_idempotencia_admin_id` y default seguro `p_es_referencial DEFAULT false` en `admin_registrar_multimedia` y `admin_confirmar_multimedia_idempotente`. |

### Seed provisional y re-aprovisionamiento

- `supabase/seed/provisional_seed.sql` — Datos provisionales idempotentes (`tipos_actividad`, `categorias`, `senas`, `articulos_culturales` con saltos de línea reales, `directorio_apoyo`, `preguntas_frecuentes`, `recursos`). `[db.seed].enabled = false` evita ejecuciones automáticas accidentales.
- `supabase/scripts/reaprovisionar_superadmin.sql` — Script idempotente para re-aprovisionar `fernandoamssel@gmail.com` como `SUPER_ADMIN` tras un reset de `public` sin alterar `auth.users` ni sus factores MFA.

Las 13 migraciones anteriores (`0001`–`0013`) quedaron respaldadas y verificadas con SHA-256 fuera del conjunto activo; el detalle completo está en `supabase/docs/AUDITORIA_CONSOLIDACION_V2.md`.

### Historial consolidado v1 (histórico) vs. línea base vigente v2 (`0001`–`0006`)

> **Nota:** La siguiente tabla registra la primera consolidación histórica (`001`–`014` → `0001`–`0005` v1, cuando existían buckets en Supabase Storage y semillas dentro de `0005`). En la **línea base vigente v2 (`0001`–`0006`)**, descrita en la tabla superior, Supabase Storage fue retirado hacia **Cloudflare R2**, las semillas viven en `supabase/seed/provisional_seed.sql` y `0005` contiene exclusivamente la gobernanza administrativa (`admin_usuarios`, `bitacora_admin`, `admin_idempotencia` y RPCs `admin_*`).

| Histórica | Destino en consolidada v1 *(reemplazada por v2)* |
|---|---|
| `001_esquema_mvp_up.sql` | `0001` (tablas) + `0002` (índices/vistas) + `0003` (funciones/triggers) + `0004` (RLS/privilegios) + `0005` (buckets/tipos_actividad) |
| `003_seed_categorias_base_y_complementarias.sql` | `0005` |
| `004_migrar_camara_5_categorias_sin_colores.sql` | COMMENT absorbido en `0001`; los `UPDATE` de datos quedan fuera (los datos de señas provienen del `seed.json` del cliente, no de migraciones). |
| `005_indices_rendimiento.sql` | `0002` |
| `006_tutor_busqueda_trgm.sql` | `0001` (extensiones/helpers) + `0002` (GIN) + `0003` (RPC) |
| `007_foro_blindaje_y_busqueda.sql` | `0001` (columna `detalle`) + `0002` (índices) + `0003` (funciones/triggers) + `0004` (RLS/grants) |
| `008_mapa_cultura_integridad_indices.sql` | `0001` (CHECK) + `0002` (índices) + `0004` (RLS) |
| `009_diccionario_recursos_blindaje.sql` | `0001` (columnas) + `0002` (índices) + `0003` (RPC tombstones) + `0004` (RLS/storage) + `0005` (MIME bucket) |
| `010_limpieza_indices_redundantes.sql` | resuelto por precedencia (los índices redundantes se omiten en `0002`). |
| `011_progreso_resumen_integridad.sql` | `0002` (vista) + `0003` (funciones) |
| `012_auth_rls_endurecimiento.sql` | `0003` (handle_new_user) + `0004` (RLS) |
| `013_multimedia_integridad_y_sync_limites.sql` | `0001` (CHECK) + `0002` (unique index) + `0003` (sincronizar_sesion) + `0004` (RLS tipos_actividad) |
| `014_tombstones_preguntas_frecuentes.sql` | `0003` (función final) |
| `002_seed_demo_multimedia_letra_a.sql` | **Descartada**: seed demo con FK huérfana a una seña del cliente; nunca aplicada en ningún entorno. |
| `001_esquema_mvp_down.sql` | Se mantiene solo en el directorio histórico (no se consolida). |

## Edge Functions

- `functions/tutor-lsn/` — Asistente «Tutor LSN» (verifica JWT y consume `buscar_contexto_tutor`).
- `functions/admin-dashboard/` — Monitoreo agregado del Panel Web Admin (Hito W1). Requiere `verify_jwt = true`, secretos `ADMIN_APP_ORIGIN` y `ADMIN_ENV_LABEL`, y guard RBAC en `functions/_shared/admin/` (JWT + MFA `aal2` + `app_metadata.admin_role` + `admin_usuarios.activo` en vivo). CORS restringido al origen exacto configurado.
- `functions/admin-catalog/` — Hito W2: CRUD con baja lógica de categorías y señas, validación léxica/Stokoe y auditoría.
- `functions/admin-media/` — Hito W2: subida en dos fases a Cloudflare R2 (`senas-media`, URL prefirmada SigV4 + confirmación `HEAD` con tamaño/MIME reales), reemplazo atómico y limpieza de huérfanos.
- `functions/admin-ai-models/` — Hito W2: registro verificado en Cloudflare R2 (`modelos-ia`) con SHA-256 calculado en servidor, etiquetas validadas, activación atómica por tipo y rollback en un paso (solo `SUPER_ADMIN` para escritura).
- `functions/admin-contents/` — Hito W3: CRUD con baja lógica de artículos culturales, directorio de apoyo, preguntas frecuentes y recursos descargables; subida de recursos a Cloudflare R2 (`recursos`) por URL prefirmada SigV4 + verificación `HEAD`.
- `functions/admin-moderation/` — Hito W3: listado de reportes, hilos y comentarios del foro y moderación respetando la máquina de estados (`ELIMINADO` terminal).
- `functions/admin-users/` — Hito W3: consulta mínima de perfiles (sin correo ni datos privados) y suspensión/activación de cuentas con motivo y auditoría.
- `functions/_shared/r2.ts` — Cliente S3-compatible mínimo con firma AWS SigV4. Requiere los secretos `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_URL_MEDIA`, `R2_PUBLIC_URL_MODELS` y `R2_PUBLIC_URL_RESOURCES`.
- `functions/_shared/admin/contentRules.ts` — Reglas puras W3 (slugs, URLs HTTPS, quiz cultural, coordenadas, MIME de recursos y transiciones de moderación), con pruebas Deno.

> **Nota de transición:** para adoptar el conjunto consolidado en un entorno ya inicializado, sigue el plan de la Fase 6 del informe `CONSOLIDACION_MIGRACIONES.md` (no ejecutar `db reset` sobre la base remota con datos).
