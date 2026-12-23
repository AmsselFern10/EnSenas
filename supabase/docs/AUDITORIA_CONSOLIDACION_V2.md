# Auditoría y Consolidación — Línea Base v2 de Migraciones (solo generación)

**Proyecto:** `hybxbsvboterhjsjxzdx` · **Fecha:** 2026-12-22
**Estado:** SOLO GENERACIÓN — **no se aplicó, subió, reinició ni alteró nada en la base de datos** ni en Cloudflare R2 ni en Supabase Auth.

---

## 1. Confirmación de respaldo e inventario de migraciones originales

### 1.1 Respaldo íntegro (confirmado)

Se verificó que las **14 migraciones originales fragmentadas** ya residen (desde la consolidación previa) en:

```
C:\EnSenas\_backup_migraciones_20261221_111513\
```

y que el directorio histórico `Diseños/01_Base_de_Datos/v002_Auditoria_MVP` **permanece íntegro en disco** como referencia de solo lectura (con `001`–`014`, `.md`, `diagramas/` y `pruebas/`). Además se creó un **segundo respaldo de trabajo** que congela tanto los fragmentos originales como las migraciones canónicas vigentes:

```
C:\EnSenas\_backup_consolidacion_v2_20261222_121219\
  ├── actuales\    (13 archivos .sql vigentes de supabase/migrations, con SHA-256)
  ├── originales\  (14 fragmentos 001–014 + MANIFEST.txt, con SHA-256)
  └── MANIFEST.txt (ruta relativa + tamaño en bytes + SHA-256 de cada archivo)
```

Total: **30 archivos respaldados** con sus hashes SHA-256. No se modificó ni eliminó ningún archivo original.

### 1.2 Inventario de las migraciones originales (001–014)

| # | Archivo | Responsabilidad | Destino en la línea base |
|---|---|---|---|
| 001 | `001_esquema_mvp_up.sql` | 18 tablas, RLS, triggers, funciones, buckets, semilla `tipos_actividad`. | 0001 (tablas/helpers) + 0002 (índices/vistas) + 0003 (funciones/triggers) + 0004 (RLS/privilegios). Buckets **no** se reintroducen (R2). |
| 002 | `002_seed_demo_multimedia_letra_a.sql` | Demo multimedia LETRA A con FK huérfana al seed del cliente. | **Excluida** (nunca aplicada). |
| 003 | `003_seed_categorias_base_y_complementarias.sql` | 11 categorías + seña `HOY`. | Semilla provisional (`supabase/seed/provisional_seed.sql`). |
| 004 | `004_migrar_camara_5_categorias_sin_colores.sql` | `COMMENT` de `soporta_camara` + `UPDATE` de datos. | COMMENT absorbido en 0001; `UPDATE` de datos proviene del `seed.json` del cliente. |
| 005 | `005_indices_rendimiento.sql` | Índices de FK/feed/deltas `updated_at`. | 0002. |
| 006 | `006_tutor_busqueda_trgm.sql` | Extensiones `pg_trgm`/`unaccent`, helpers, GIN, `buscar_contexto_tutor`. | 0001 (helpers) + 0002 (GIN) + 0003 (`buscar_contexto_tutor`). |
| 007 | `007_foro_blindaje_y_busqueda.sql` | Columna `detalle`, RLS anti-anónimo, triggers, RPCs de foro. | 0001 (`detalle`) + 0002 + 0003 + 0004. |
| 008 | `008_mapa_cultura_integridad_indices.sql` | Índices + CHECK + RLS activo-only de cultura/directorio; drop de índice redundante. | 0001 (CHECK) + 0002 + 0004. |
| 009 | `009_diccionario_recursos_blindaje.sql` | Columnas `poster_path`/`mime_type`/`thumbnail_path`, `obtener_tombstones_catalogo`, RLS activo-only, política `storage.objects`. | 0001 (columnas) + 0003 (`obtener_tombstones_catalogo`) + 0004 (RLS); política `storage.objects` **retirada** (0008). |
| 010 | `010_limpieza_indices_redundantes.sql` | Drop de 3 índices redundantes. | Resuelto por precedencia en 0002. |
| 011 | `011_progreso_resumen_integridad.sql` | `v_progreso_senas`, `resumen_perfil`, `sincronizar_sesion`. | 0002 (vista) + 0003 (funciones). |
| 012 | `012_auth_rls_endurecimiento.sql` | `handle_new_user` final + RLS anti-anónimo de identidad/práctica. | 0003 (`handle_new_user`) + 0004 (RLS). |
| 013 | `013_multimedia_integridad_y_sync_limites.sql` | CHECK de `multimedia_senas`, `uq_multimedia_storage_path`, RLS `tipos_actividad`, `sincronizar_sesion` endurecida. | 0001 (CHECK) + 0002 (único) + 0003 (`sincronizar_sesion`) + 0004 (RLS). |
| 014 | `014_tombstones_preguntas_frecuentes.sql` | Amplía `obtener_tombstones_catalogo` a `preguntas_frecuentes`. | 0003 (`obtener_tombstones_catalogo` final). |

> Las migraciones canónicas vigentes `0001`–`0013` ya absorbían 001–014 (ver `supabase/CONSOLIDACION_MIGRACIONES.md`); esta v2 pliega además los añadidos incrementales administrativos 0006–0013 en una única línea base sin sobreescrituras internas.

---

## 2. Resumen de la nueva agrupación consolidada

Directorio de entrega: `supabase/migrations/_consolidada_v2/` (subcarpeta con prefijo `_`, **no** la toma el CLI de Supabase; es un artefacto de revisión).

| # | Archivo | Responsabilidad (orden de dependencias estricto) |
|---|---|---|
| 0001 | `0001_extensiones_tipos_tablas.sql` | Extensiones (`pg_trgm`, `unaccent`), privilegios por defecto, helpers (`set_updated_at`, `validar_ocurrio_en`, `immutable_unaccent`, `tutor_normalize_text`) y **18 tablas móviles en su forma final** (columnas/CHECK de 0006/0007/0011 **foldados** en el `CREATE TABLE`). |
| 0002 | `0002_indices_vistas.sql` | Índices definitivos (parciales, compuestos, GIN trigram, únicos) + vistas `v_hilos_foro` y `v_progreso_senas`; incluye `uq_modelo_vigente_por_tipo`/`uq_modelo_version_por_tipo`, hash SHA-256, completitud y trigram de búsqueda admin. |
| 0003 | `0003_funciones_triggers.sql` | Funciones/RPCs **del cliente móvil** (`handle_new_user`, moderación, votos, foro, `resumen_perfil`, `sincronizar_sesion`, `buscar_contexto_tutor`, `obtener_tombstones_catalogo`, etc.) + disparadores. |
| 0004 | `0004_rls_privilegios.sql` | Políticas RLS y `GRANT`/`REVOKE` **del cliente móvil** (incluye la corrección de RLS de `preguntas_frecuentes` → `activo = true`). |
| 0005 | `0005_gobernanza_admin.sql` | **Gobernanza administrativa definitiva:** tablas `admin_usuarios`/`bitacora_admin`/`admin_idempotencia`, su bitácora inmutable, sus triggers/índices/RLS/privilegios y **todas las RPC privilegiadas** (`admin_dashboard_metricas`, `admin_cambiar_estado_cuenta`, `admin_buscar_ids`, `admin_siguiente_orden_sena`, `admin_activar_modelo`, `admin_registrar_multimedia`, `admin_confirmar_*_idempotente`, `admin_importar_senas_lote`, `admin_actualizar_senas_masivo`, `admin_reordenar_categoria_senas`, `admin_resumen_completitud_senas`, `admin_senas_completitud_ids`). |

**Aparte de la estructura DDL (FASE 3):**

| Archivo | Responsabilidad |
|---|---|
| `supabase/seed/provisional_seed.sql` | Seed provisional limpio (categorías, 14 señas, tipos de actividad, artículos, directorio, FAQ y recurso) con **saltos de línea reales** en Markdown. |
| `supabase/scripts/reaprovisionar_superadmin.sql` | Bloque idempotente de re-aprovisionamiento de `fernandoamssel@gmail.com` como `SUPER_ADMIN`. |

**Cero ciclos y cero sobreescrituras internas:** cada objeto (tabla, columna, índice, vista, función, disparador, política y privilegio) nace exactamente una vez, con su definición definitiva.

---

## 3. Matriz de trazabilidad por precedencia

Leyenda: **Prevalece** = definición vigente (la de mayor precedencia cronológica); **En v2** = ubicación en la línea base.

### 3.1 Tablas (estructura final)

| Objeto | Prevalece | En v2 | Nota de precedencia |
|---|---|---|---|
| `perfiles` | 0006 (columnas suspensión) sobre 0001 | 0001 | `estado_cuenta`, `motivo_suspension`, `suspendido_en` + `chk_perfil_suspension_coherente` **foldados** en el `CREATE TABLE`. |
| `preferencias_usuario` | 0001 | 0001 | Sin cambios posteriores. |
| `categorias` | 0001 | 0001 | — |
| `senas` | 0001 | 0001 | — |
| `multimedia_senas` | 0011 (`hash_sha256`) sobre 0001/0009/0013 | 0001 | `hash_sha256 char(64)` + CHECK **foldados**; resto de columnas/CHECK ya estaban en 0001 (incluye `poster_path`/`mime_type` de 0009). |
| `tipos_actividad` | 0001 | 0001 | — |
| `versiones_modelo_ia` | 0007 (`tipo_modelo`, `notas_cambio`, `categorias_cubiertas`, `exactitud`, `macro_f1`) sobre 0001 | 0001 | Columnas + CHECK **foldados**; `version_codigo` pierde `UNIQUE` global (unicidad por tipo pasa a índice en 0002). |
| `favoritos` | 0001 | 0001 | — |
| `sesiones_practica` | 0001 | 0001 | — |
| `intentos_sena` | 0001 | 0001 | — |
| `hilos_foro` | 0001 | 0001 | — |
| `comentarios_foro` | 0001 | 0001 | — |
| `votos_foro` | 0001 | 0001 | — |
| `reportes_moderacion` | 0001/0007 (`detalle`) | 0001 | `detalle` ya estaba foldado. |
| `articulos_culturales` | 0001/0009 | 0001 | — |
| `directorio_apoyo` | 0001 | 0001 | — |
| `recursos` | 0001/0009 (`thumbnail_path`) | 0001 | — |
| `preguntas_frecuentes` | 0001 | 0001 | — |
| `admin_usuarios` | 0006 | 0005 | Nueva en gobernanza. |
| `bitacora_admin` | 0006 | 0005 | Nueva en gobernanza. |
| `admin_idempotencia` | 0011 | 0005 | Nueva en gobernanza. |

### 3.2 Índices únicos y críticos (cambios de precedencia)

| Objeto | Prevalece | En v2 | Nota |
|---|---|---|---|
| `uq_modelo_vigente` (global) | **Obsoleto** (0001) | — | Reemplazado en 0007 por unicidad por tipo. |
| `uq_modelo_vigente_por_tipo` | 0007 | 0002 | `(tipo_modelo) WHERE es_vigente = true`. |
| `uq_modelo_version_por_tipo` | 0007 | 0002 | `(tipo_modelo, version_codigo)`; reemplaza `version_codigo UNIQUE` global. |
| `uq_multimedia_storage_path` | 0013 | 0002 | — |
| `uq_multimedia_orden` | 0001 | 0001 (constraint) | — |
| `uq_multimedia_principal` | 0001 | 0002 | — |
| `idx_multimedia_sena_hash_sha256` | 0011 | 0002 | — |
| `idx_senas_sin_validar` / `idx_senas_con_camara` | 0013 | 0002 | — |
| `idx_admin_busqueda_*_trgm` (10) | 0011 | 0002 | Sobre tablas móviles (soporte `admin_buscar_ids`). |
| `idx_bitacora_admin_*` + `idx_bitacora_admin_accion` | 0006/0007 | 0005 | Sobre `bitacora_admin`. |
| `idx_admin_usuarios_activo_rol` | 0006 | 0005 | — |
| `idx_admin_idempotencia_created_at` | 0011 | 0005 | — |
| `idx_directorio_activo_depto`, `idx_intentos_sesion`, `idx_comentarios_hilo` | **Obsoletos** (008/010) | — | No se reintroducen. |

### 3.3 Vistas

| Objeto | Prevalece | En v2 | Nota |
|---|---|---|---|
| `v_hilos_foro` | 0001/0002 | 0002 | `security_invoker = true`. |
| `v_progreso_senas` | 011 | 0002 | Filtro activo + dominada ≥ 3. |

### 3.4 Funciones y disparadores

| Objeto | Prevalece | En v2 |
|---|---|---|
| `set_updated_at`, `validar_ocurrio_en`, `immutable_unaccent`, `tutor_normalize_text` | 001/006 | 0001 |
| `handle_new_user` | 012 | 0003 |
| `check_comentario`, `validar_transicion_estado`, `sync_votos`, `validar_reporte`, `aplicar_moderacion_preventiva`, `validar_voto_activo` | 001/007 | 0003 |
| `resumen_perfil` | 011 | 0003 |
| `sincronizar_sesion` | 013 | 0003 |
| `eliminar_propio_hilo` / `eliminar_propio_comentario` | 001/007 | 0003 |
| `editar_propio_hilo` / `editar_propio_comentario` | 007 | 0003 |
| `votar_contenido_foro` | 007 | 0003 |
| `reportar_contenido_foro` | 007 | 0003 |
| `buscar_hilos_foro` | 007 | 0003 |
| `buscar_contexto_tutor` | 006 | 0003 |
| `obtener_tombstones_catalogo` | 014 | 0003 |
| `bitacora_admin_bloquear_mutacion` | 0006 | 0005 |
| `admin_dashboard_metricas` | **0010** (dual IA) sobre 0006/0008 | 0005 |
| `admin_cambiar_estado_cuenta` | 0010 | 0005 |
| `admin_buscar_ids` | 0010 | 0005 |
| `admin_siguiente_orden_sena` | 0010 | 0005 |
| `admin_activar_modelo` | 0007 | 0005 |
| `admin_registrar_multimedia` | 0007 | 0005 |
| `admin_confirmar_multimedia_idempotente` | 0011 | 0005 |
| `admin_confirmar_modelo_ia_idempotente` | 0011 | 0005 |
| `admin_importar_senas_lote` | 0012 | 0005 |
| `admin_actualizar_senas_masivo` | 0013 | 0005 |
| `admin_reordenar_categoria_senas` | 0013 | 0005 |
| `admin_resumen_completitud_senas` / `admin_senas_completitud_ids` | 0013 | 0005 |

Disparadores: `trg_*_upd` (set_updated_at), `trg_sesiones_fecha`/`trg_intentos_fecha` (validar_ocurrio_en), `on_auth_user_created`, moderación/votos/reportes → **0003**; `trg_admin_usuarios_upd`, `trg_bitacora_admin_inmutable`, `trg_bitacora_admin_sin_truncate` → **0005**.

### 3.5 Políticas RLS y privilegios con cambio de precedencia

| Objeto | Prevalece | En v2 | Nota |
|---|---|---|---|
| `lectura_publica` de `preguntas_frecuentes` | 0009 (`activo = true`) sobre 0004 (`true`) | 0004 | Corrección de hueco de exposición de inactivas. |
| Política `storage_lectura_publica_catalogo` sobre `storage.objects` | **Retirada** (0008) | — | Sin buckets de Supabase Storage. |
| RLS de `admin_usuarios`, `bitacora_admin`, `admin_idempotencia` | 0006/0011 | 0005 | Solo `service_role`. |
| `GRANT SELECT, UPDATE ON perfiles TO service_role` | 0006 | 0005 | Preservado. |
| `GRANT EXECUTE ... TO service_role` de todas las RPC admin | 0007/0010/0011/0012/0013 | 0005 | Preservado. |

---

## 4. Hallazgos y correcciones propuestas (separado de la verdad acumulada)

Todo lo anterior es **verdad acumulada vigente** (nada se perdió ni se pisó). Lo siguiente son **hallazgos/correcciones propuestas para revisión**, no aplicadas:

| Severidad | Hallazgo | Impacto | Propuesta |
|---|---|---|---|
| **Alta** | El seed provisional heredaba 3 rutas `storage_path` de `assets/catalog/seed.json` (`alfabeto/letra-a/…`) que devolvían `404` en R2 y no cumplían el convenio `senas/<uuid>/<tipo>/<uuid>.<ext>` de `admin-media`. | Panel admin (validación de ruta) y enlaces 404 en móvil. | **Corregido antes del corte:** retiradas las 3 filas ficticias de `provisional_seed.sql` (multimedia queda en `0`, coherente con R2). |
| **Media** | `seed.json` asigna `orden` 7/8 a `CAMARA`/`CAMARA_DELETREO`, mientras `0005_storage_y_semillas.sql` usaba 10/11. | Orden visual de tipos de actividad en el cliente. | Adoptar el orden del `seed.json` (fuente de verdad del cliente) y actualizar cualquier otra referencia. |
| **Media** | `version_codigo` deja de ser único global (ahora único por `tipo_modelo`). | Solo si el cliente móvil asume unicidad global del código de versión. | Verificar que el cliente no dependa de `version_codigo` único global; es el contrato W2 (dual estático/dinámico). |
| **Baja** | `admin_siguiente_orden_sena` calcula `MAX(orden)+1` sin advisory lock; en creación individual simultánea puede colisionar. | Panel admin (creación de señas concurrente). | Envolver con `pg_advisory_xact_lock` por categoría o dejar que `admin-import`/bulk ya serialicen. |
| **Baja** | Los helpers `immutable_unaccent`/`tutor_normalize_text` dependían de `EXECUTE` implícito pese a `ALTER DEFAULT PRIVILEGES ... REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon`. | Bloqueante para `buscar_hilos_foro` como `anon` en instalación limpia. | **Corregido antes del corte:** añadidos `GRANT EXECUTE ... TO PUBLIC` explícitos al final de la sección 1 de `0001_extensiones_tipos_tablas.sql`. |
| **Info** | `buscar_hilos_foro` otorga `EXECUTE` a `anon` (búsqueda pública del foro). | Seguridad/moderación. | Confirmar que la lectura anónima del foro es intencional (paridad con 0007); si no, restringir a `authenticated`. |

---

## 5. Confirmación del seed provisional y del re-aprovisionamiento (preparados, NO ejecutados)

- **Seed provisional** — `supabase/seed/provisional_seed.sql`
  - 8 tipos de actividad, 11 categorías, 14 señas, 0 multimedia ficticia (alineado con R2), 2 artículos culturales (Markdown con **saltos de línea reales**), 2 directorio, 2 FAQ, 1 recurso.
  - Idempotente (`ON CONFLICT DO UPDATE`). **No se ejecutó.**
- **Re-aprovisionamiento SUPER_ADMIN** — `supabase/scripts/reaprovisionar_superadmin.sql`
  - Localiza el id real de `fernandoamssel@gmail.com` en `auth.users` (sin crear ni borrar la cuenta), sincroniza `perfiles` y `preferencias_usuario`, y activa `admin_usuarios` como `SUPER_ADMIN`.
  - Incluye la **verificación recomendada** de `app_metadata.admin_role` (gestionada por Supabase Auth, **no** por SQL) para conservar rol y MFA. **No se ejecutó.**

---

## 6. Guía de ejecución manual (solo cuando el desarrollador apruebe)

1. **Revisar** `_consolidada_v2/0001…0005`, `supabase/seed/provisional_seed.sql`, `supabase/scripts/reaprovisionar_superadmin.sql` y esta auditoría.
2. **Confirmar respaldo** `_backup_consolidacion_v2_20261222_121219\MANIFEST.txt` (hashes SHA-256).
3. **Reinicio de esquema** (entorno de pruebas, decisión manual):
   ```powershell
   supabase db reset
   ```
4. **Aplicar la línea base consolidada** en orden (o `supabase db push` si se decide reemplazar `supabase/migrations` con los 5 archivos):
   1. `0001_extensiones_tipos_tablas.sql`
   2. `0002_indices_vistas.sql`
   3. `0003_funciones_triggers.sql`
   4. `0004_rls_privilegios.sql`
   5. `0005_gobernanza_admin.sql`
5. **Aplicar el seed** (manual): `supabase db query --file supabase/seed/provisional_seed.sql` (o equivalente) y, si aplica R2, alinear previamente las rutas de `multimedia_senas` (hallazgo Alta).
6. **Re-aprovisionar el SUPER_ADMIN** (manual): ejecutar `supabase/scripts/reaprovisionar_superadmin.sql` y verificar `app_metadata.admin_role = 'SUPER_ADMIN'` vía Admin API/Dashboard (sin tocar `auth.users` por SQL).
7. **Sincronización del equipo / historial:**
   - Commitear la línea base y el seed en Git.
   - El segundo desarrollador hace `git pull` y alinea su `supabase/migrations` local con los 5 archivos consolidados (o conserva la numeración si el equipo prefiere mantener 0001–0013 y aplicar la consolidación como referencia).
   - **No** borrar el historial remoto de `supabase_migrations.schema_migrations` sin decisión explícita: la línea base consolidada es un **artefacto nuevo**, no una reescritura del historial ya registrado.
8. **Verificación final:** smoke-test del Panel Admin con sesión `aal2` (login + MFA), listados de señas/completitud, acciones masivas y reordenamiento; y del móvil (sincronización incremental + tombstones) antes de dar por válido el reinicio.

> Resumen de cumplimiento de restricciones: **cero ejecución** contra la BD remota, **cero** subida/reinicio, **cero** alteración del historial remoto, **cero** reintroducción de buckets/políticas de Supabase Storage, y **ninguna** regla, política, vista, trigger o privilegio vigente se perdió.

---

## Registro de ejecución y corte (22 dic 2026)

1. **Ajuste adicional pre-corte en `0003_funciones_triggers.sql`:** `public.buscar_hilos_foro(...)` pasó de `SECURITY INVOKER` a `SECURITY DEFINER` con `SET search_path = ''`, filtro explícito de visibilidad (`estado = 'ACTIVO'` o `OCULTO_PREVENTIVO` solo para su autor) y guarda `prm.uid IS NOT NULL` en los `LEFT JOIN` a `votos_foro` y `reportes_moderacion`. Esto corrigió un error preexistente `42501: permission denied for table votos_foro` al invocar la RPC con el rol `anon`.
2. **Compuerta 1 (PGlite limpio):** 100 % aprobada (`21` tablas, `2` vistas, `36` funciones, `25` triggers, `31` políticas RLS; seed idempotente x2; aislamiento `anon`/`authenticated`; `bitacora_admin` inmutable; unicidad dual de modelos IA; tombstones).
3. **Compuerta 2 (limpieza activa):** se retiraron `0001`–`0013`, se promovieron `0001`–`0005` en `supabase/migrations/`, se añadió `[db.seed] enabled = false` en `supabase/config.toml` y se actualizó `supabase/README.md`.
4. **Compuerta 3 (re-migración remota `hybxbsvboterhjsjxzdx`):** esquema `public` reiniciado preservando `auth.users` y factores MFA; `0001`–`0005` aplicadas y registradas en `schema_migrations` (`20261222183607`–`20261222183818`); seed provisional cargado y `fernandoamssel@gmail.com` re-aprovisionada (`SUPER_ADMIN`, MFA `verified = 1`).
5. **Compuerta 4 (verificación post-migración):** pruebas SQL (`GATE4_SQL_TESTS_PASSED` con rollback limpio) y smoke tests HTTP de Edge Functions y PostgREST aprobados.
6. **Reconciliación `0014` → `0006` y auditoría Cloudflare R2:** se renombró `0014_indice_idempotencia_y_default_media.sql` a `0006_indice_idempotencia_y_default_media.sql`, se alineó `p_es_referencial DEFAULT false` (y `coalesce(p_es_referencial, false)`) también en `admin_registrar_multimedia`, se reconciliaron las versiones de `supabase_migrations.schema_migrations` (`0001`–`0006` 1:1 con local) y se auditó Cloudflare R2 en solo lectura confirmando los 3 buckets (`senas-media`, `modelos-ia`, `recursos`) con `0` objetos residuales, `r2.dev` alineado con `.env`, CORS válido para `http://localhost:5173` y lifecycle de aborto multipart activo.
