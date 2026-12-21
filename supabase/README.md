# Supabase — Funciones, Migraciones y Configuración

Este directorio contiene la configuración local del CLI (`config.toml`), las Edge Functions desplegadas (`functions/tutor-lsn/`) y la **fuente canónica de migraciones** (`migrations/`).

## Fuente canónica de migraciones SQL

Las migraciones viven en `supabase/migrations/` (versión consolidada, controlada por Git):

| Archivo | Responsabilidad |
|---|---|
| `0001_extensiones_y_esquema_base.sql` | Extensiones (`pg_trgm`, `unaccent`), privilegios por defecto y 18 tablas base en su forma final. |
| `0002_indices_y_vistas.sql` | Conjunto final de índices (incluye GIN trigram) y vistas `v_hilos_foro`, `v_progreso_senas`. |
| `0003_funciones_y_triggers.sql` | Funciones, RPCs y disparadores en sus definiciones vigentes. |
| `0004_rls_y_privilegios.sql` | RLS (políticas finales) y GRANT/REVOKE por objeto/columna. |
| `0005_storage_y_semillas.sql` | Buckets de storage y datos de referencia (tipos de actividad, categorías, seña base). |

Estas 5 migraciones consolidan el estado final del esquema MVP y **sustituyen** a la secuencia histórica fragmentada que residía en `../Diseños/01_Base_de_Datos/v002_Auditoria_MVP/` (001–014). Los archivos históricos se conservan en ese directorio como referencia/documentación y **no** deben volver a aplicarse.

### Historial consolidado vs. histórico

| Histórica | Destino en consolidada |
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

> **Nota de transición:** para adoptar el conjunto consolidado en un entorno ya inicializado, sigue el plan de la Fase 6 del informe `CONSOLIDACION_MIGRACIONES.md` (no ejecutar `db reset` sobre la base remota con datos).
