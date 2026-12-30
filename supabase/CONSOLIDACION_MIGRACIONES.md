# Consolidación y Auditoría del Conjunto de Migraciones SQL — Proyecto «EnSeñas»

**Proyecto Supabase:** `hybxbsvboterhjsjxzdx` · **Repositorio:** `C:\EnSenas\App_EnSenas` · **Fecha:** 2026-12-21

Este informe documenta la consolidación de las ~14 migraciones históricas fragmentadas (ubicadas en `Diseños/01_Base_de_Datos/v002_Auditoria_MVP/`) hacia un conjunto limpio de 5 migraciones en `supabase/migrations/`, junto con la verificación de equivalencia y la auditoría técnica independiente.

---

## 1. Confirmación de respaldo e inventario original

### 1.1 Respaldo íntegro (previo a cualquier cambio)

Se creó un respaldo completo, intacto y verificable **antes** de mover, crear o editar cualquier elemento:

- **Ubicación:** `C:\EnSenas\_backup_migraciones_20261221_111513\`
- **Conteo:** 15 archivos `.sql`
- **Integridad:** manifiesto `MANIFEST.txt` con nombre, tamaño en bytes y **SHA-256** de cada archivo.
- **Estado:** el directorio histórico `Diseños/01_Base_de_Datos/v002_Auditoria_MVP/` **no fue modificado ni eliminado**; permanece como referencia.

### 1.2 Inventario numerado (orden cronológico y precedencias)

| # | Archivo | Propósito | Precedencias detectadas |
|---|---|---|---|
| 1 | `001_esquema_mvp_up.sql` | Esquema base: 18 tablas, RLS, triggers, funciones, buckets, semilla `tipos_actividad`. | **Referencia adelantada** a `recursos` (ver A1). |
| 2 | `001_esquema_mvp_down.sql` | Rollback de 001 (solo dev). | — |
| 3 | `002_seed_demo_multimedia_letra_a.sql` | Demo multimedia LETRA A. | **FK huérfana** a seña del cliente; nunca aplicada (A4). |
| 4 | `003_seed_categorias_base_y_complementarias.sql` | 11 categorías + seña `HOY`. | — |
| 5 | `004_migrar_camara_5_categorias_sin_colores.sql` | `COMMENT` de `soporta_camara` + `UPDATE` de datos. | Datos provienen de `seed.json` del cliente, no de migraciones. |
| 6 | `005_indices_rendimiento.sql` | Índices de FK, feed y deltas `updated_at`. | — |
| 7 | `006_tutor_busqueda_trgm.sql` | Extensiones `pg_trgm`/`unaccent`, helpers, GIN, RPC `buscar_contexto_tutor`. | Depende de `extensions` schema. |
| 8 | `007_foro_blindaje_y_busqueda.sql` | Columna `detalle`, RLS anti-anónimo, triggers, RPCs de foro. | **Redefine** `validar_reporte`, `eliminar_propio_*` (cambio de firma `void`→`boolean`). |
| 9 | `008_mapa_cultura_integridad_indices.sql` | Índices + CHECK + RLS activo-only de cultura/directorio. | **Drop** `idx_directorio_activo_depto`. |
| 10 | `009_diccionario_recursos_blindaje.sql` | Columnas `poster_path`/`mime_type`/`thumbnail_path`, RPC `obtener_tombstones_catalogo`, RLS activo-only, storage.objects. | **Drop** de RLS previa de catálogo. |
| 11 | `010_limpieza_indices_redundantes.sql` | **Drop** 3 índices redundantes. | Resuelve por precedencia. |
| 12 | `011_progreso_resumen_integridad.sql` | `v_progreso_senas` con filtro activo, `resumen_perfil`, `sincronizar_sesion` con verificación de propiedad. | Redefine 001. |
| 13 | `012_auth_rls_endurecimiento.sql` | `handle_new_user` final + RLS anti-anónimo identidad/práctica. | Redefine 001. |
| 14 | `013_multimedia_integridad_y_sync_limites.sql` | CHECK de `multimedia_senas`, unique `storage_path`, RLS `tipos_actividad`, `sincronizar_sesion` endurecida. | Redefine 011. |
| 15 | `014_tombstones_preguntas_frecuentes.sql` | Amplía `obtener_tombstones_catalogo` a `preguntas_frecuentes`. | Redefine 009. |

### 1.3 Historial de migraciones ya aplicado (remoto)

`list_migrations` remoto devuelve 11 entradas. Detección de inconsistencias (ver A3):

- `001` → `20261216020011 esquema_mvp_v3_1`
- `003` → `20261217170950 seed_categorias_base_y_complementarias`
- `004` → `20261217171004 migrar_camara_5_categorias_sin_colores`
- `005` → `20261219031213 indices_rendimiento`
- `006` → `20261219033835 tutor_busqueda_trgm`
- `007` → `20261219043030 foro_blindaje_y_busqueda`
- `009` → `20261219051233 diccionario_recursos_blindaje` ⚠️ registrada **antes** que 008
- `008` → `20261219053236 mapa_cultura_integridad_indices` ⚠️
- `010` → `20261219053323 limpieza_indices_redundantes`
- `013` → `20261219232704 013_multimedia_integridad_y_sync_limites`
- `014` → `20261221160518 014_tombstones_preguntas_frecuentes`

**No registradas (aplicadas manualmente en SQL Editor):** `011` y `012`.
**Nunca aplicada:** `002` (demo multimedia; `multimedia_senas = 0` en remoto).
**Carga de datos fuera de migraciones:** las 14 señas (incluyendo LETRA A, AZUL, FAMILIA) provienen de `seed.json` del cliente, no de estas migraciones.

---

## 2. Justificación de la nueva estructura consolidada

### 2.1 Ubicación arquitectónica

- **Canónica:** `supabase/migrations/` — reconocida por Supabase CLI (`supabase db push`), **controlada por Git** (a diferencia de `Diseños/01_Base_de_Datos/`, que está en `.gitignore`).
- **Documentación separada:** `Diseños/01_Base_de_Datos/` conserva el histórico como referencia y los diagramas/informes.

### 2.2 Cantidad final: 5 migraciones (de 14)

Agrupación por cohesión funcional con **orden estricto de ejecución** (cero dependencias circulares):

| Archivo | Responsabilidad | Fundamento |
|---|---|---|
| `0001_extensiones_y_esquema_base.sql` | Extensiones, `ALTER DEFAULT PRIVILEGES`, funciones utilitarias, 18 tablas (columnas/CHECK finales foldados). | Un único origen de verdad del esquema; las columnas aditivas (`detalle`, `poster_path`, `mime_type`, `thumbnail_path`) y CHECK se integran en el `CREATE`. |
| `0002_indices_y_vistas.sql` | Conjunto final de índices (sin los 3 redundantes eliminados) y vistas. | Los índices dependen de tablas (0001) y de `tutor_normalize_text` (0001). |
| `0003_funciones_y_triggers.sql` | Funciones, RPCs y disparadores en sus **definiciones vigentes** (sin cadena `CREATE OR REPLACE` repetida). | Dependen de tablas (0001) y vistas (0002). |
| `0004_rls_y_privilegios.sql` | `ENABLE RLS`, políticas finales, GRANT/REVOKE por objeto/columna, política de `storage.objects`. | Los `GRANT EXECUTE` requieren funciones existentes (0003). |
| `0005_storage_y_semillas.sql` | Buckets con MIME final + semillas (`tipos_actividad`, categorías, `HOY`). | Datos de referencia idempotentes (`ON CONFLICT`). |

**Precedencia aplicada (regla cronológica):** toda definición posterior que reemplaza una previa prevalece como vigente (`sincronizar_sesion`=013, `resumen_perfil`=011, `v_progreso_senas`=011, `handle_new_user`=012, `validar_reporte`=007, `eliminar_propio_*`=007, `obtener_tombstones_catalogo`=014, RLS de catálogo=activo-only de 008/009/013). Ninguna regla/permiso/semilla vigente se perdió.

---

## 3. Matriz de trazabilidad

| Histórica | Resolución | Detalle |
|---|---|---|
| `001_esquema_mvp_up.sql` | **Absorbida** | Distribuida en 0001–0005; se corrige el orden `recursos`↔`preguntas_frecuentes` (A1). |
| `001_esquema_mvp_down.sql` | **No consolidada** | Rollback de dev; permanece solo en histórico. |
| `002_seed_demo_multimedia_letra_a.sql` | **Descartada (documentado)** | FK huérfana a seña del cliente; nunca aplicada (A4). |
| `003_seed_categorias_base_y_complementarias.sql` | **Absorbida** | `0005` (idempotente). |
| `004_migrar_camara_5_categorias_sin_colores.sql` | **Resuelta por precedencia** | `COMMENT` foldado en `0001`; los `UPDATE` de datos quedan fuera (los datos de señas los gestiona `seed.json`). |
| `005_indices_rendimiento.sql` | **Absorbida** | `0002`. |
| `006_tutor_busqueda_trgm.sql` | **Absorbida** | Extensiones/helpers→`0001`; GIN→`0002`; RPC→`0003`. |
| `007_foro_blindaje_y_busqueda.sql` | **Absorbida** | Columna→`0001`; índices→`0002`; funciones/triggers→`0003`; RLS/grants→`0004`. |
| `008_mapa_cultura_integridad_indices.sql` | **Absorbida** | CHECK→`0001`; índices→`0002`; RLS→`0004` (el drop de índice se resuelve por omisión). |
| `009_diccionario_recursos_blindaje.sql` | **Absorbida** | Columnas→`0001`; índices→`0002`; RPC→`0003`; RLS/storage→`0004`; MIME bucket→`0005`. |
| `010_limpieza_indices_redundantes.sql` | **Resuelta por precedencia** | Los 3 índices redundantes se omiten directamente en `0002`. |
| `011_progreso_resumen_integridad.sql` | **Absorbida (reemplaza 001)** | Vista→`0002`; funciones→`0003`. |
| `012_auth_rls_endurecimiento.sql` | **Absorbida (reemplaza 001)** | `handle_new_user`→`0003`; RLS→`0004`. |
| `013_multimedia_integridad_y_sync_limites.sql` | **Absorbida (reemplaza 011)** | CHECK→`0001`; unique→`0002`; `sincronizar_sesion`→`0003`; RLS→`0004`. |
| `014_tombstones_preguntas_frecuentes.sql` | **Absorbida (reemplaza 009)** | Función final→`0003`. |

---

## 4. Reporte de verificación de equivalencia

### 4.1 Metodología

Se levantó un **PostgreSQL 15 limpio** (Docker `postgres:15-alpine`) con un *harness* idéntico para ambos casos (roles `anon`/`authenticated`/`service_role`, esquemas mínimos `auth` (`auth.users`, `auth.uid()`, `auth.jwt()`) y `storage` (`storage.buckets`, `storage.objects`), y extensiones `pgcrypto`/`pg_trgm`/`unaccent`).

- **Instancia A (original acumulada):** `001` (con la única corrección de orden de A1) + `003`–`014` en orden, **omitida `002`** (no reproducible por FK huérfana). Aplicada con `ON_ERROR_STOP=1`.
- **Instancia B (consolidada):** `0001`–`0005`. Aplicada con `ON_ERROR_STOP=1`.

### 4.2 Comparación canónica (no por inspección)

Se generó un volcado canónico determinista de catálogo en ambas instancias y se comparó línea a línea (1036 filas por lado), cubriendo:

- Columnas (orden, tipo, nulabilidad, default, generadas)
- Restricciones (`pg_get_constraintdef`: PK/FK/UNIQUE/CHECK)
- Índices (`pg_get_indexdef`, incluye parciales y compuestos)
- Disparadores (`pg_get_triggerdef`)
- Funciones (`pg_get_functiondef`, normalizando solo espacios en blanco y comentarios de línea)
- Vistas (`pg_get_viewdef`)
- Políticas RLS (USING y WITH CHECK) y estado RLS por tabla
- Privilegios de tablas, columnas y funciones (`relacl`/`attacl`/`proacl`)
- Comentarios (`pg_description`)
- Semillas (`tipos_actividad`, `categorias`, `senas`) y configuración de buckets

### 4.3 Resultado

**0 diferencias** en esquema y en semillas/buckets. La única divergencia transitoria detectada y **corregida durante la verificación** fue un error tipográfico introducido al consolidar `votar_contenido_foro` (`p_tipo_vote` → `p_tipo_voto`), lo que demuestra el valor de la ejecución en limpio. Tras la corrección, la equivalencia es exacta.

> **Transparencia metodológica:** (1) la instancia A aplica 001 con el reordenamiento de A1 (la 001 original no compila desde cero); (2) se excluye 002 por no ser reproducible (A4); (3) los `UPDATE` de datos de 004 no forman parte del estado reproducible (sus filas objetivo vienen de `seed.json`). Estas decisiones están documentadas, no son pérdidas silenciosas.

---

## 5. Informe de auditoría técnica (errores y áreas de mejora)

Clasificación: **Crítico / Alto / Medio / Bajo**. «Impacto en la app cliente» indica si la corrección implicaría cambios en el cliente móvil o una migración incremental posterior.

| ID | Severidad | Objeto afectado | Problema detectado | Riesgo real | Propuesta de mejora | Impacto en la app |
|---|---|---|---|---|---|---|
| A1 | **Crítico** | `001_esquema_mvp_up.sql` | Referencia adelantada: `preguntas_frecuentes.recurso_id → public.recursos` se declara antes de crear `recursos`; la migración base **no compila desde cero**. | Reproducibilidad rota; un `db reset`/onboarding de dev falla. | Reordenar `recursos` antes de `preguntas_frecuentes` (ya aplicado en consolidada). | Ninguno en runtime; bloquea despliegues limpios. |
| A2 | **Alto** | Control de versiones | Las migraciones vivían en `Diseños/01_Base_de_Datos/`, **ignorado por `.gitignore`**. | El esquema no era reproducible por el equipo ni auditable en el historial Git. | Migrar a `supabase/migrations/` (tracked). Ya aplicado. | Ninguno directo; mejora gobernanza. |
| A3 | **Alto** | Historial remoto `schema_migrations` | Orden invertido (009 antes de 008); `011`/`012` aplicadas sin registrar; `002` nunca aplicada. | `db reset`/redeploy divergiría del estado real desplegado. | Plan de transición (Fase 6) sin `db reset`. | Ninguno directo. |
| A4 | **Alto** | `002_seed_demo_multimedia_letra_a.sql` | Seed con FK a una seña (`LETRA A`) que no crea ninguna migración. | Fallo si se ejecuta desde cero. | Descartar del baseline reproducible (documentado). | Ninguno (nunca aplicada). |
| A5 | **Medio** | RLS `versiones_modelo_ia` y `preguntas_frecuentes` | Política `lectura_publica USING (true)` expone filas inactivas, inconsistente con el patrón activo-only del resto del catálogo. | Exposición pública de metadatos de modelos retirados y FAQs retiradas. | Política `activo = true` + tombstone (FAQ ya tiene tombstone en 014). | Migración incremental; el cliente ya filtra `activo`. |
| A6 | **Medio** | RLS `votos_foro.votos_select` | 007 endureció `insert`/`update`/`delete` contra JWT anónimos, pero no `select`. | Un JWT `is_anonymous=true` autenticado puede leer sus propios votos. | Añadir `NOT is_anonymous` a `votos_select` (y `reportes_select`, `favoritos` ya cubiertos). | Migración incremental; sin cambio de cliente. |
| A7 | **Medio** | `ALTER DEFAULT PRIVILEGES ... REVOKE` | No materializa efecto (se verificó `pg_default_acl` vacío); la intención de «denegar por defecto a funciones futuras» no opera. | Defensa en profundidad ineficaz; mitigada por `REVOKE` global + grants explícitos. | Revisar semántica o consolidar el `REVOKE` global como única fuente de verdad. | Ninguno en runtime. |
| A8 | **Bajo** | `public.immutable_unaccent` | Helper sin uso (código muerto). | Mantenibilidad. | Eliminar o documentar su propósito. | Ninguno. |
| A9 | **Bajo** | `tutor_normalize_text` / `immutable_unaccent` | Ejecutables por `PUBLIC` (requerido por RPC `SECURITY INVOKER`), pero no documentado. | Si se restringe, las RPC de búsqueda fallarían. | Documentar la dependencia en el comentario de la función. | Ninguno (comportamiento correcto). |
| A10 | **Bajo** | Bucket `modelos-ia` | Público sin política `SELECT` en `storage.objects`. | Los modelos se descargan por URL pública (coherente con `versiones_modelo_ia` público). | Mantener; documentar como decisión consciente. | Ninguno. |
| A11 | **Bajo** | RLS con subconsultas | `(SELECT auth.uid())` y `(SELECT auth.jwt())` por fila en cada política. | Coste menor por fila. | Optimizable con GUC/helpers si el volumen crece. | Ninguno a escala MVP. |

**Confirmaciones positivas (sin acción):** todas las funciones `SECURITY DEFINER` llevan `SET search_path = ''`; `sincronizar_sesion`/`resumen_perfil`/`buscar_*` son `SECURITY INVOKER` y respetan RLS; `sincronizar_sesion` es idempotente (`ON CONFLICT DO NOTHING`) con verificación de propiedad; claves foráneas cubiertas por índices; `fecha_local` generada en `America/Managua` (UTC-6 sin DST).

---

## 6. Plan seguro de transición y sincronización

El conjunto consolidado **no debe aplicarse con `db reset`** sobre la base remota (tiene datos reales: perfiles, sesiones, foro, catálogo).

### 6.1 Entorno remoto (Supabase `hybxbsvboterhjsjxzdx`)

El remoto **ya contiene el estado final** (013/014 aplicadas; 011/012 aplicadas manualmente). Por tanto:

1. **No ejecutar** `supabase db reset` ni recrear la base.
2. **No re-aplicar** las 5 migraciones consolidadas con `db push` sobre el remoto actual (generaría conflictos `already exists`).
3. Mantener el historial remoto tal cual; la consolidación es un artefacto de **referencia reproducida y verificada** para entornos nuevos y para CI.

### 6.2 Adopción para entornos nuevos / CI

1. Un desarrollador nuevo ejecuta `supabase db start` y luego `supabase db push` (o aplica `0001`–`0005` en orden) → obtiene el esquema final idéntico al remoto.
2. En CI, la prueba de equivalencia (harness + `0001`–`0005` + volcado canónico) debe quedar como guardián de regresión.

### 6.3 Sincronización con el segundo desarrollador

1. **Compartir por Git** la carpeta `supabase/migrations/` (ahora versionada).
2. Cada desarrollador **deja de editar** los archivos de `Diseños/01_Base_de_Datos/v002_Auditoria_MVP/`; toda migración nueva se añade a `supabase/migrations/` con prefijo numérico incremental (`0006_…`, `0007_…`).
3. Para el remoto, las **correcciones de auditoría** (A5, A6) se entregan como **migraciones incrementales nuevas** (`0006_…`), nunca editando las 5 consolidadas.

### 6.4 Pasos exactos recomendados

1. Commitear `supabase/migrations/0001–0005` y `supabase/README.md`.
2. (Opcional) Probar en local: `supabase db start` + `supabase db push` → validar.
3. Aprobar y aplicar en remoto **solo** las migraciones incrementales futuras (A5/A6) mediante `supabase db push`, **después** de revisar su impacto en el cliente.
4. Dejar `Diseños/01_Base_de_Datos/v002_Auditoria_MVP/` como histórico de solo lectura (y el respaldo `C:\EnSenas\_backup_migraciones_20261221_111513\` como copia íntegra verificable).

---

### Resultado final de la verificación

- **Backup íntegro:** confirmado (15 archivos, SHA-256).
- **Consolidación:** 14 → 5 migraciones en `supabase/migrations/`.
- **Equivalencia original vs. consolidada:** **0 diferencias** (esquema + semillas + buckets), verificada por ejecución en limpio en PostgreSQL 15.
- **Archivos originales:** intactos; sin pérdida funcional.
