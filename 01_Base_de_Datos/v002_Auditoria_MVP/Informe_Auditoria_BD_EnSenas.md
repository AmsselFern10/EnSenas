# Auditoría integral de la base de datos de EnSeñas

**Proyecto:** EnSeñas — Aplicación móvil para el aprendizaje del Lenguaje de Señas Nicaragüense (LSN)  
**Fecha:** 2026-12-15 (Actualización v3.1 alineada al alcance canónico del Primer MVP)  
**Resultado:** Propuesta depurada de **18 tablas en 5 dominios**, lista para verificación en PostgreSQL/PGlite (`pruebas/prueba_esquema_pglite.mjs`, incluye pruebas v3.1 para `senas.advertencia`, `sesiones_practica.con_temporizador`, `CAMARA_DELETREO` y `public.recursos`)

| Entregable | Archivo |
|---|---|
| Esquema depurado (migración UP) | [001_esquema_mvp_up.sql](001_esquema_mvp_up.sql) |
| Reversión (migración DOWN) | [001_esquema_mvp_down.sql](001_esquema_mvp_down.sql) |
| Diagramas editables (Mermaid y DBML) | carpeta [diagramas/](diagramas/), visor en [Diagramas_BD_EnSenas.md](Diagramas_BD_EnSenas.md) |
| Pruebas ejecutables | [pruebas/prueba_esquema_pglite.mjs](pruebas/prueba_esquema_pglite.mjs) |

---

## 0. Veredicto

La v2.6 tiene buenas decisiones de fondo (idempotencia offline, `(SELECT auth.uid())`, permisos por columna, `SECURITY DEFINER` con `search_path` vacío). Pero el documento se declara «auditado y saneado» y esa afirmación no se sostiene. Estos son los problemas que impiden usarlo tal cual:

1. **La racha nunca se actualiza para cuentas registradas.** `perfiles.racha_dias` no tiene ningún trigger que la escriba y al cliente se le revocó el `UPDATE` sobre esa columna. La pantalla 5.0 mostraría siempre 0 (G-09).
2. **El diseño no corresponde al MVP.** 7 de las 24 tablas pertenecen a Fase 2 (§3.2 de la regla de alcance) y el esquema carga XP, medallas y 7 minijuegos que las pantallas aprobadas descartan expresamente (G-S1, G-S2).
3. **Faltan datos que las pantallas muestran:** preguntas frecuentes, tema claro/oscuro, grupo de categorías para las píldoras de filtro, definición y contexto de uso de la seña, recursos multimedia de tipo avatar sin ángulos fijos, coordenadas numéricas del directorio (G-01 a G-08).
4. **Dos fallos de seguridad concretos:** (a) `votos_foro` permite mover un voto a otro hilo con `UPDATE` y desincroniza los contadores; (b) `perfiles` es legible por cualquiera, incluidos `xp_total`, `racha_dias` y `ultimo_acceso` (R-01, R-02).
5. **El catálogo no puede sincronizarse incrementalmente.** La política `USING (activo = true)` oculta las bajas, de modo que la comparación `MAX(updated_at)` no detecta una seña desactivada y el teléfono conserva contenido retirado (N-12).
6. **Cuatro cifras distintas de tablas** circulan en los documentos (24, 18, 17 y «24 en el Stack»), y dos documentos contradicen a las pantallas aprobadas (sección 2).

La v3.1 resuelve estos puntos con **18 tablas** (las 17 tablas base de la auditoría v3.0 más la tabla genérica `public.recursos` para el módulo de Tutor LSN y Recursos), tres de las cuales ya no almacenan agregados sino hechos: el progreso, la racha y las métricas se **derivan** de un registro inmutable de intentos.

---

## 1. Alcance, fuentes y advertencias previas

### 1.1 Jerarquía de autoridad usada
Cuando las fuentes se contradicen, se aplicó este orden:

1. `proyecto-clasificacion-alcance.md` (alcance de tesis; «Primer MVP exigible» es la sección 3.1).
2. Pantallas aprobadas (`Diseño_Enseñas_Pantallas.md` §8 y las vistas `preview_*.html`).
3. `Guia_Maestra…`, `Especificacion_Stack…` y `Modulo_00_5…` (anteriores a las pantallas aprobadas; contienen XP y 7 minijuegos).
4. `Diseno_Base_de_Datos_Relacional_Supabase.md` v2.6.

### 1.2 Dos desajustes con la solicitud
- **`Tecnico_y_Programacion/` no contiene el alcance del MVP ni una carpeta `01_Base_de_Datos/Temp/`.** Las salidas depuradas se ubican en `App_EnSeñas/01_Base_de_Datos/v002_Auditoria_MVP/`, respetando la organización del workspace. No se escribió nada en `Metodologia/` y los archivos históricos de `v001_Base_Original/` no se tocaron. El alcance canónico se tomó de `Metodologia/.agents/rules/proyecto-clasificacion-alcance.md`.
- **El propio documento v2.6 incumple la regla de ubicación.** Su cabecera declara `Ubicación reglamentaria: Tecnico_y_Programacion/` y enlaza a `assets/diagramas_arquitectura_y_erd.md`, que no existe en `BD/` (allí solo hay `Figura_3_Diagrama_ER_Supabase_3FN.png/.svg`, correspondiente al esquema anterior).

### 1.3 Límites de esta auditoría
- Las vistas HTML se revisaron por búsqueda de términos y lectura de los fragmentos relevantes (XP, favoritas, minijuegos), no línea por línea. La fuente principal de cada pantalla fue la especificación escrita.
- Las pruebas se ejecutaron en PostgreSQL real (PGlite) con simulación mínima de `auth`, `storage` y los roles `anon`/`authenticated`. No sustituyen una verificación en el proyecto Supabase real con su *linter* de seguridad.

---

## 2. Discrepancias entre documentos (resolver antes de implementar)

| Id | Tema | Fuente A | Fuente B | Tratamiento en v3.1 |
|---|---|---|---|---|
| D-01 | Número de tablas | v2.6: 24. v3.0: 17. | Regla de alcance + decisión del investigador (tabla genérica `recursos`). | **18 tablas** en 5 dominios (ver §6). |
| D-02 | Minijuegos del MVP | Regla de alcance §3.1 (Módulo 3A): 6 minijuegos sin cámara (*Adivina la seña, Asociación inversa, Verdadero o falso, Encuentra el par, Encuentra el diferente, Dactilología*), con temporizador opcional en todos. | Pantallas anteriores listaban 4 modos. | **Resuelto en v3.1:** los 6 modos figuran activos en `tipos_actividad` y `sesiones_practica.con_temporizador` registra el uso del temporizador opcional en cualquiera de los 6. |
| D-03 | XP y puntos | Guía Maestra y documentos previos: XP, +15 de bonificación, tarjeta de «Puntos totales». | Pantallas aprobadas y Regla §3.1: sin XP ni logros; métricas de señas dominadas, racha y tiempo dedicado. | Sin XP. La regla de alcance prevalece. |
| D-04 | Métricas del perfil | Regla §3.1 (Módulo 5): **señas dominadas**, **racha activa** y **tiempo dedicado**. | Versión previa de Pantalla 5.0 mostraba solo 2 métricas. | `resumen_perfil()` devuelve practicadas, dominadas, racha (UTC-6) y tiempo dedicado; la pantalla 5.0 muestra las 3 métricas canónicas. |
| D-05 | Mapa | Pantalla 4.0 e Inicio: mapa interactivo con pines. | Regla §3.1 (Módulo 4): mapa vectorial ligero con pines y redirección a Google Maps / mapas nativos; SDK cartográfico pesado es Fase 2. | **Resuelto:** mapa vectorial local (SVG) con pines leídos de `directorio_apoyo` (`latitud`, `longitud`) + botón para abrir Google Maps (100 % offline, sin SDK externo). |
| D-06 | Google OAuth y recuperación | Regla §3.1 (Módulo 0): correo + Google OAuth + «¿Olvidó su contraseña?». | Prototipo previo mostraba «Google · Próximamente». | **Resuelto en v3.1:** Google OAuth y recuperación de contraseña están **activos en MVP 1** mediante Supabase Auth (`auth.users`); `handle_new_user` lee `alias`, `nombre_completo` y `full_name`. |
| D-07 | Regla de racha | `Modulo_00_5` §6.4 previa: reinicio tras ≥ 48 horas. | Pantallas y v3.x: «día calendario en UTC-6». | Racha por días calendario consecutivos (`fecha_local` en `America/Managua`). |
| D-08 | Tutor LSN (Chatbot) y Recursos | Regla §3.1 (Módulo 4): Chatbot/Tutor LSN online conectado a API + materiales descargables. | v3.0 solo incluía FAQ estática sin tabla de recursos. | **Resuelto en v3.1:** Tutor LSN **online y sin historial en BD** (stateless vía Supabase Edge Function + RAG sobre `senas`, `articulos_culturales`, `directorio_apoyo` y `preguntas_frecuentes`) combinado con la nueva tabla genérica `public.recursos` y bucket `'recursos'` (PDFs, guías o imágenes). |
| D-09 | Modos de Cámara IA | Regla §3.1 (Módulo 3B): práctica guiada por categoría (5 categorías habilitadas), desde diccionario y deletreo de palabras con cámara; **Modo Libre pasa a Fase 2**. | Prototipo previo incluía «Modo libre». | **Resuelto en v3.1:** `tipos_actividad` incluye `'CAMARA'` (*Cámara guiada*) y `'CAMARA_DELETREO'` (*Deletrear con cámara*). `senas.soporta_camara = true` solo en las 5 categorías habilitadas (*Alfabeto, Números, Saludos y normas de cortesía, Estados y emociones, Colores*). |

---

## 3. Auditoría de cobertura funcional (pantallas frente a base de datos)

Convención: **Local** = persiste solo en `AsyncStorage`/`SecureStore` (correcto, no requiere tabla). **Derivado** = se calcula, no se almacena.

### 3.1 Pantalla por pantalla

| Módulo y vista | Datos que muestra, captura o filtra | Respaldo en v2.6 | Brecha | Solución v3.0 |
|---|---|---|---|---|
| **0.1 Splash, 0.2 Onboarding** | Indicador de onboarding visto | Ninguno necesario | Ninguna | Local |
| **0.3 Acceso** | Invitado (UUID local), correo, Google OAuth y «¿Olvidó su contraseña?» | `@ensenas_user_session` + `auth.users` | Faltaba recuperar contraseña y Google estaba deshabilitado | El invitado no existe en la nube (protege modo offline); Google OAuth y recuperación de contraseña operan sobre `auth.users` |
| **0.3B/C Cuenta con correo** | Alias, correo, contraseña, recuperación, migración | `perfiles.nombre_completo` (`VARCHAR(150)`) | El metadato lo controla el cliente: un alias de más de 150 caracteres hace fallar el registro. Google guarda el nombre en `full_name`, no en `nombre_completo` | `perfiles.alias` (2 a 40), `handle_new_user` recorta y sanea `alias`/`nombre_completo`/`full_name` (R-09) |
| **Inicio (M1)** | Saludo con alias, estado sin conexión, racha, «Categoría activa · 9 de 15 dominadas», Seña del día, 4 accesos (incluye 6 minijuegos) | `racha_dias` (no se actualiza), `ultima_leccion_id` (Fase 2) | Racha rota (G-09). «Dominadas por categoría» sin definición ni fuente | `resumen_perfil()`, `v_progreso_senas` + `senas.categoria_id`, `sesiones_practica.categoria_id`. Seña del día: cálculo determinista en el cliente por fecha |
| **Diccionario — Categorías (M2)** | **10 categorías canónicas** con icono, píldoras *Todas / Favoritas / Básicas / Interacción / Entorno*, indicador de cámara en las 5 categorías habilitadas | `categorias` sin grupo | Faltan las píldoras *Básicas/Interacción/Entorno* (G-04) | `categorias.grupo`. Se eliminan índices trigram (búsqueda 100 % local) |
| **Diccionario — Interior (M2)** | Lista ordenada, glosa, favorito, salto a cámara (solo si `soporta_camara = true`) | `senas`, `favoritos`. Sin orden de presentación | Falta `orden_en_categoria`. `soporta_camara_ia` por defecto `TRUE` es engañoso | `orden_en_categoria`, `soporta_camara DEFAULT false` (activo solo en Alfabeto, Números, Saludos y normas de cortesía, Estados y emociones, Colores) |
| **Diccionario — Ficha y visor (M2)** | Glosa, 4 parámetros de Stokoe, definición, ejemplo de uso, **advertencia**, N recursos (`Video 1/2`, `Avatar 1/2` Blender, Imagen), `1.0x/0.5x`, pantalla completa | `multimedia_senas` con `perspectiva` fija y sin tipo avatar ni `advertencia` | Faltaban `definicion`, `contexto_uso`, `advertencia` y tipo avatar sin ángulos fijos (G-03, G-05) | `definicion`, `contexto_uso`, `advertencia`; `multimedia_senas` con `tipo_recurso` (VIDEO/AVATAR/IMAGEN), `etiqueta`, `orden`, `es_referencial`, `tamano_bytes`, `storage_path` |
| **Práctica — Hub y Selector (M3)** | Cámara IA (**Por categoría** en 5 categorías + **Deletrear palabras**, sin Modo Libre), **6 minijuegos sin cámara** con temporizador opcional en todos, pestaña `Lecciones [Pronto]` | `tipo_juego` con `CHECK` de 7 valores | Lista fija sin soporte de deletreo ni temporizador opcional (D-02, D-09) | `tipos_actividad` (6 minijuegos + `CAMARA` + `CAMARA_DELETREO`) y `sesiones_practica.con_temporizador` |
| **Práctica — Lecciones (Fase 2)** | Vista informativa `Lecciones [Pronto]` | Módulo de lecciones completo | Fuera del MVP 1 | No se crean tablas de lecciones |
| **Práctica — Pre-partida (M3A)** | Categoría o general/favoritas, cantidad de preguntas, **temporizador opcional** | `favoritos` | Faltaba persistir si la sesión usó temporizador | Local + `sesiones_practica.categoria_id` y `sesiones_practica.con_temporizador` |
| **Práctica — Juego y Resultados (M3A)** | Aciertos, exactitud, «Señas para repasar hoy» | `puntajes_juegos` (con XP) + `sesiones_practica` | Dos tablas registran el mismo hecho. Sin detalle por seña | `intentos_sena` (una fila por respuesta). Aciertos y exactitud se derivan. Lista de repaso en `@failed_signs_queue` |
| **Práctica — Cámara IA (M3B)** | Modo espejo, silueta, malla 21 pts, tiempo de anillo (`1.5 s`), confianza (`≥ 85 %`), versión del modelo, modo guiado o deletreo | `preferencias_usuario`, `historial_practica_camara` | `version_modelo_id` quedaba en `NULL` si la fila del modelo no era la vigente (R-07) | Política de lectura sobre todas las versiones; FK `ON DELETE RESTRICT`; `CAMARA` y `CAMARA_DELETREO` |
| **Comunidad — Cultura (M4)** | Historia, Leyes 675 y 763, Mitos y realidades, Decálogo y **quiz corto por cada apartado** | `articulos_culturales` | Sin `slug`, `tipo`, fuente ni quiz por apartado | `slug`, `tipo`, `fuente_referencia`, `quiz_jsonb` (progreso 100 % local en `@cultural_quiz_progress`), `revisado_en` |
| **Comunidad — Foro (M4)** | Hilos, etiquetas, votos ▲▼, reportes, comentarios en 2 niveles, invitado en solo lectura | `hilos_foro`, `comentarios_foro`, `votos_foro`, `reportes_moderacion` | Ver R-02 a R-06 y N-04 | Tablas conservadas y corregidas |
| **Comunidad — Mapa (M4)** | Pines en mapa vectorial ligero, ficha, llamar, copiar dirección, abrir en Google Maps | `directorio_apoyo.coordenadas_gps` `VARCHAR` | Coordenadas no atómicas (N-05). `departamento` mezclaba municipio | `latitud`, `longitud` `numeric(9,6)`, `municipio`, `departamento`, `verificado_en` |
| **Comunidad — Tutor y Recursos (M4)** | **Tutor LSN online (stateless, sin historial en BD)** con tarjetas tocables + FAQ base + **Recursos descargables** (PDFs locales y archivos futuros) | Solo clave `@chatbot_faq_local`; sin tabla de FAQ ni recursos | Faltaban tablas de soporte (G-02) y catálogo genérico de recursos | `preguntas_frecuentes` (base FAQ + RAG) y **`public.recursos`** + bucket `'recursos'`. El Tutor LSN opera online vía Supabase Edge Function sin guardar conversaciones |
| **Perfil (M5)** | Alias, banner de invitado, **3 métricas** (*Señas dominadas*, *Racha activa*, *Tiempo dedicado*), cerrar sesión | `xp_total`, `racha_dias` | Métricas sin cálculo (G-09). XP no se muestra | `resumen_perfil()` |
| **Ajustes (M5)** | Espejo, silueta, malla, anillo, **tema Claro/Oscuro**, tamaño de texto, alto contraste, háptica, sonido, recordatorio, caché, privacidad | `preferencias_usuario` | **Falta `tema`** (G-01) | `tema` en `preferencias_usuario`. Caché y cuota LRU (80 MB) locales |

### 3.2 Campos y tablas faltantes (consolidado)

| Id | Faltante | Prueba en pantalla o regla | Corrección |
|---|---|---|---|
| G-01 | `preferencias_usuario.tema` | 5.1 «Tema Claro/Oscuro» | Columna con `CHECK` |
| G-02 | Tabla `preguntas_frecuentes` | 4.0 FAQ, regla §3.1 Módulo 4 | Tabla nueva |
| G-03 | `senas.definicion`, `senas.contexto_uso` | Regla §3.1 Módulo 1 (ficha técnica) | Columnas `NULL`. **La pantalla 1.3 tampoco las muestra**: actualizar el diseño o la regla |
| G-04 | `categorias.grupo` | Píldoras *Básicas / Interacción / Entorno* | Columna con `CHECK` |
| G-05 | Recurso multimedia de tipo avatar, sin ángulos fijos, con orden, rótulo referencial y peso | 1.3, 1.3B, 5.1 (descarga ~35 MB, cuota 80 MB) | Rediseño de `multimedia_senas` |
| G-06 | `senas.orden_en_categoria`, `senas.validada_en` | Posición «1/6»; etiqueta «Repertorio validado con especialista» | Columnas |
| G-07 | `articulos_culturales.slug/tipo/fuente_referencia/revisado_en`; `directorio_apoyo.verificado_en` | Enlaces cruzados; activos pendientes de verificación en 8.5 | Columnas. La base debe poder decir si algo está validado antes de que la interfaz lo afirme |
| G-08 | Coordenadas numéricas y municipio | Mapa y acción «Abrir mapas» | Ver tabla anterior |
| G-09 | **Cálculo de racha y métricas** | Inicio, 5.0, 2.0 (cabecera) | Derivado de `sesiones_practica.fecha_local` (G-09 es bug, no solo faltante) |
| G-10 | Consentimiento de telemetría | La investigación involucra personas; el diseño de pantallas no incluye texto de consentimiento antes de subir eventos | `perfiles.consentimiento_datos_en` (nullable) **y** texto en 0.3B y 5.1. Decisión del investigador y su asesor |
| G-11 | Vía de restauración de contenido oculto | 4.2: contenido pasa a `OCULTO_PREVENTIVO` y nadie puede revertirlo | En el MVP la restauración es manual con `service_role`. Declararlo como limitación; no hay interfaz de administración |

### 3.3 Estructuras sobrantes o fuera del Primer MVP

| Id | Elemento | Motivo | Acción |
|---|---|---|---|
| G-S1 | Tablas `unidades_curriculares`, `lecciones`, `leccion_senas`, `medallas_usuario`, `progreso_lecciones` | Módulo 3 completo es Fase 2 (§3.2.1) | Retiradas del MVP. Entran después como tablas nuevas |
| G-S1 | Tabla `dialogos_situados` | Variante extendida de minijuego (§3.2.3) | Retirada |
| G-S1 | Tabla `sugerencias_senas` y bucket `sugerencias-temp` | Crowdsourcing (§3.2.4) | Retiradas |
| G-S2 | `perfiles.xp_total`, `racha_dias`, `ultima_leccion_id`, `ultimo_modulo_abierto`, `ultimo_acceso`; `puntajes_juegos.puntaje_xp`; triggers `sync_xp_*` | XP descartado en pantallas. `ultimo_modulo_abierto` es estado de interfaz. `ultimo_acceso` no se usa y expone actividad | Eliminados |
| G-S2 | `tipo_juego` con `DIALOGO_SITUADO`, `DUELO_SENAS`, `DETECTIVE_SENAS`; `tipo_modulo = 'LECCION'` | Fase 2 | Entran como filas de `tipos_actividad` cuando existan |
| G-S3 | Índices `gin_trgm_ops` y extensión `pg_trgm` | La búsqueda es local y sin red | Eliminados. Se añaden si algún día hay búsqueda en servidor |
| G-S4 | `senas.nivel_dificultad`, `categorias.descripcion` | Ninguna pantalla los usa | Eliminados. Añadir una columna nullable después es barato; quitarla con datos no lo es |
| G-S5 | `puntajes_juegos` y `historial_practica_camara` como tablas separadas de `sesiones_practica` | Registran el mismo hecho con tres estructuras | Unificadas en `sesiones_practica` + `intentos_sena` |
| G-S6 | `progreso_senas` como tabla | Almacena agregados derivados (N-03) | Reemplazada por la vista `v_progreso_senas` |
| G-S7 | `UPDATE` de hilos y comentarios por el cliente | Ninguna pantalla edita publicaciones | Retirado. Solo existe el borrado lógico por RPC |

---

## 4. Auditoría lógica, normalización (3FN) y seguridad

### 4.1 Lo que está bien diseñado (se conserva)

- Idempotencia de eventos sin conexión mediante un identificador generado en el cliente.
- Subconsulta escalar `(SELECT auth.uid())` en las políticas (evalúa una vez por sentencia).
- Funciones `SECURITY DEFINER` con `SET search_path = ''` y nombres calificados.
- Permisos por columna (`GRANT INSERT/UPDATE (cols)`) para impedir que el cliente fije contadores y estados.
- `ON DELETE RESTRICT` hacia `senas` desde la telemetría y borrado lógico (`activo`) del catálogo.
- `TIMESTAMPTZ` en todas las marcas y zona `America/Managua` para la fecha local (Nicaragua no usa horario de verano).
- `CHECK` con expresión regular del hash SHA-256, índice único parcial para «un solo modelo vigente», validación de profundidad de comentarios y umbral de tres reportes.
- Separación local/nube coherente con la premisa *offline-first* y con la privacidad (no se almacenan imágenes, video ni landmarks).

### 4.2 Inconsistencias lógicas, de normalización y de seguridad

Severidad: **Alta** (rompe una pantalla o permite manipular datos), **Media** (riesgo o deuda técnica real), **Baja** (calidad).

#### Normalización y modelo de datos

| Id | Sev. | Hallazgo | Evidencia en v2.6 | Corrección en v3.0 |
|---|---|---|---|---|
| N-01 | Alta | **Racha nunca se escribe.** Ninguna función ni trigger actualiza `racha_dias` y el cliente no tiene `UPDATE` sobre esa columna | §5 sección 9 (`GRANT UPDATE (nombre_completo, …)`) y ausencia de trigger | Se elimina la columna. `resumen_perfil()` calcula la racha con *gaps and islands* sobre `fecha_local`. Además es robusta a eventos que llegan desordenados o desde varios dispositivos, algo que un contador incremental no soporta |
| N-02 | Media | **Dependencia transitiva en `sesiones_practica`:** `pct_aciertos` y `fecha_local_nicaragua` se derivan de otras columnas | Tabla 15 | `pct_aciertos` desaparece (se deriva de `intentos_sena`). `fecha_local` pasa a columna **generada** (`GENERATED ALWAYS … STORED`), de modo que el motor garantiza su consistencia y se elimina el trigger |
| N-03 | Media | **Dependencia transitiva en `progreso_senas`:** `nivel_maestria` depende de `aciertos_total` y `verificada_en_camara`. Los umbrales no están definidos en ningún documento y el servidor no puede recalcularlos | Tabla 14 | Se reemplaza por la vista `v_progreso_senas`. Si cambia la definición de «dominada», se ejecuta `CREATE OR REPLACE VIEW`, sin migrar ni rellenar datos |
| N-04 | Media | **Contadores desnormalizados sin control completo:** `respuestas_count` solo aumenta (el borrado lógico no lo reduce) y cuenta comentarios ocultos | Triggers `sync_respuestas_hilo` | `respuestas_count` se calcula en `v_hilos_foro` (respeta RLS con `security_invoker`). Se conserva `votos_count` como desnormalización controlada: es clave de orden y las políticas impiden contar votos ajenos |
| N-05 | Media | **Atributo no atómico (1FN):** `coordenadas_gps VARCHAR(50)` con «lat,lon». `departamento` mezcla niveles | Tabla 22 | `latitud` y `longitud` `numeric(9,6)` con `CHECK` de rango; `municipio` separado |
| N-06 | Media | **Enumeración duplicada** en dos `CHECK` (`puntajes_juegos` y `sesiones_practica`), y en conflicto con el alcance | Tablas 12 y 15 | Tabla de referencia `tipos_actividad` |
| N-07 | Media | **`DEFAULT` sin `NOT NULL`:** `estado VARCHAR DEFAULT 'ACTIVO' CHECK (...)` admite `NULL`, y un `CHECK` se satisface con `NULL`. Un `NULL` en `activo` o `estado` hace invisible la fila para las políticas | `hilos_foro`, `comentarios_foro`, `categorias`, etc. | `NOT NULL` en todas las columnas con valor por defecto |
| N-08 | Baja | **Claves sustitutas innecesarias en tablas puente** (`favoritos.id`, `leccion_senas.id`) | Tablas 3 y 9 | Clave compuesta (`usuario_id, sena_id`) |
| N-09 | Media | **Claves enteras autoincrementales en el catálogo** (`senas.id SERIAL`). Los identificadores empaquetados en el JSON de la aplicación dependen del orden de inserción en cada entorno (desarrollo, producción) | `senas`, `categorias`, `articulos`… | `UUID` en todas las entidades. Los *seeds* fijan el UUID explícitamente y el JSON empaquetado usa los mismos |
| N-10 | Media | **URL completa almacenada** (`multimedia_senas.url`, `archivo_tflite_url`) | Tablas 6 y 23 | `storage_path` (ruta relativa en el bucket). La URL depende del proyecto y del entorno |
| N-11 | Baja | Faltan `CHECK` de rango (`duracion`, `tiempo_sostenido_ms`, `num_clases`, `tamano_bytes`, `aciertos`) | Varias tablas | Añadidos |
| N-12 | Alta | **Sincronización de catálogo que no detecta bajas.** La política `USING (activo = true)` oculta las filas desactivadas. Al desactivar una seña, su `updated_at` cambia en una fila que el cliente ya no ve, por lo que `MAX(updated_at)` visible no cambia y el teléfono conserva la seña retirada | §10.1 y `@dictionary_cache` | Lectura pública de **todas** las filas (la información es pública) y el cliente filtra `activo`. Las bajas viajan como *tombstones* por `updated_at > ultima_sincronizacion` |
| N-13 | Media | `versiones_modelo_ia`: la FK de telemetría usa `ON DELETE SET NULL`, perdiendo la trazabilidad de qué modelo clasificó | Tabla 13 | `ON DELETE RESTRICT`. Una versión usada no se borra |
| N-14 | Baja | `soporta_camara_ia DEFAULT TRUE` | Tabla 5 | `soporta_camara DEFAULT false`. Se activa solo cuando la seña está en el modelo vigente |

#### Seguridad (PostgreSQL / Supabase)

| Id | Sev. | Hallazgo | Corrección en v3.0 |
|---|---|---|---|
| R-01 | Alta | `perfiles` con `SELECT USING (true)`: cualquiera, incluso sin cuenta, lee `xp_total`, `racha_dias`, `ultimo_acceso` | `perfiles` solo contiene `id` y `alias`. `GRANT SELECT (id, alias)` (el foro necesita mostrar al autor). Hecho comprobado: `SELECT created_at` como `anon` falla |
| R-02 | Alta | `votos_foro` con `FOR ALL` y sin límite de columnas: el autor del voto puede cambiar `hilo_id`/`comentario_id` con `UPDATE`, lo que desincroniza `votos_count` | `GRANT UPDATE (tipo_voto)` únicamente. Comprobado: mover el voto devuelve `permission denied` |
| R-03 | Media | La defensa «anti-manipulación» de XP es parcial: `CHECK (puntaje_xp <= 500)` por fila, pero se pueden insertar filas ilimitadas, y `progreso_lecciones.completada = TRUE` entrega XP desde un valor que fija el cliente | Desaparece con la eliminación de XP. Ninguna columna de v3.0 es un incentivo manipulable |
| R-04 | Media | Los autores ven sus propias publicaciones en estado `ELIMINADO` en el listado principal | La política de lectura distingue: `OCULTO_PREVENTIVO` visible para el autor, `ELIMINADO` para nadie |
| R-05 | Media | Se puede comentar en hilos ocultos o eliminados; el trigger solo valida el padre | `check_comentario` exige hilo `ACTIVO` y padre `ACTIVO` |
| R-06 | Media | Se puede reportar contenido propio. Tres cuentas coordinadas pueden ocultar a cualquier persona | Trigger `validar_reporte` rechaza el autorreporte (comprobado). **El ataque de varias cuentas no se elimina**: es una limitación inherente a la moderación por umbral. Declararla en la tesis |
| R-07 | Media | Solo la versión vigente es legible, de modo que el cliente con un modelo anterior no puede resolver su `version_modelo_id` | Lectura de todas las versiones (metadatos no sensibles) |
| R-08 | Media | Los privilegios por defecto de Supabase conceden todo a `anon` y `authenticated` sobre tablas nuevas. v2.6 revoca solo algunas operaciones; el resto depende únicamente de RLS | `REVOKE ALL` + concesiones mínimas, y `ALTER DEFAULT PRIVILEGES` para que las tablas de Fase 2 nazcan sin permisos |
| R-09 | Media | `handle_new_user` inserta `raw_user_meta_data->>'nombre_completo'` en `VARCHAR(150)`: un metadato largo hace fallar el alta en `auth.users` con error genérico. Google no usa esa clave | Se prueba `alias`, `nombre_completo` y `full_name`, se recorta a 40 y se usa un valor por defecto. Comprobado con 500 caracteres |
| R-10 | Baja | Las funciones se crean con `EXECUTE` para `PUBLIC` | `REVOKE … FROM PUBLIC, anon` y `GRANT` solo a `authenticated` (comprobado: `anon` recibe `permission denied`) |
| R-11 | Baja | El bucket `modelos-ia` solo admite `application/octet-stream`, pero `labels.txt` es `text/plain`: la subida fallaría | Se añade `text/plain` |
| R-12 | Baja | Sin cota inferior en `ocurrio_en` ni defensa ante relojes desfasados hacia atrás | Trigger: rechaza futuro (> 10 min) y fechas anteriores al 2026-01-01 |

### 4.3 Veredicto de normalización por tabla (v3.0)

| Tabla | 1FN | 2FN | 3FN | Observación |
|---|---|---|---|---|
| `perfiles`, `preferencias_usuario`, `categorias`, `senas`, `multimedia_senas`, `tipos_actividad`, `versiones_modelo_ia`, `favoritos`, `articulos_culturales`, `directorio_apoyo`, `preguntas_frecuentes`, `recursos`, `reportes_moderacion` | Sí | Sí | Sí | |
| `sesiones_practica` | Sí | Sí | Sí | `fecha_local` es columna generada (dependencia mantenida por el motor) |
| `intentos_sena` | Sí | Sí | Sí | `usuario_id` repite al de la sesión **a propósito**: la FK compuesta `(sesion_id, usuario_id)` impide que diverjan y permite una política RLS sin *join* |
| `hilos_foro`, `comentarios_foro` | Sí | Sí | Sí\* | \* `votos_count` es la única desnormalización aceptada, mantenida por trigger |
| `votos_foro` | Sí | Sí | Sí | Patrón de arco exclusivo (hilo XOR comentario) con `CHECK`; funciona pero cada destino nuevo exigiría otra columna |

### 4.4 Claves, restricciones e índices

- **Claves primarias.** `UUID` en todas las entidades. Para eventos creados sin conexión el UUID **es** el identificador de idempotencia (sustituye al par `usuario_id + client_event_id`). Las excepciones son deliberadas: `tipos_actividad.codigo` (clave natural estable), `perfiles.id` y `preferencias_usuario.usuario_id` (1:1 con la cuenta) y la clave compuesta de `favoritos`.
- **Costo de UUID.** 16 bytes y orden aleatorio (v4). Con cientos de señas y miles de eventos el costo es despreciable. Si el volumen creciera, el cliente puede generar UUID v7 sin cambiar el esquema.
- **Claves foráneas.** Todas indexadas (el *linter* de Supabase lo exige). Reglas de borrado: `CASCADE` desde la cuenta hacia sus datos (derecho a eliminar), `RESTRICT` hacia `senas` y `versiones_modelo_ia` desde los eventos (protege los datos de investigación), `SET NULL` en enlaces opcionales.
- **Consultas frecuentes cubiertas:** racha y tiempo (`sesiones_practica(usuario_id, fecha_local)`), progreso por seña (`intentos_sena(usuario_id, sena_id)`), lista de señas de una categoría (`senas(categoria_id, orden_en_categoria)`), feed del foro (`hilos_foro(estado, created_at DESC)`).
- **RLS.** Activo en las 18 tablas (verificado en DDL). Todo `INSERT` del cliente exige `usuario_id = auth.uid()`. Los eventos son de solo inserción: sin `UPDATE` ni `DELETE`.
- **Separación nube/local.** Nube: cuentas, catálogo, eventos formativos de cuentas registradas, foro y contenido. Local: sesión y UUID de invitado, cola `@offline_sync_queue`, `@failed_signs_queue`, caché de diccionario y videos (LRU 80 MB), tokens (`SecureStore`), última actividad e indicadores de interfaz.

---

## 5. Decisiones de diseño para evitar modificaciones frecuentes

Estas decisiones responden a la petición de que la base no se esté cambiando constantemente. El criterio es: **lo difícil de cambiar después se decide bien ahora; lo fácil se pospone.**

| Decisión | Por qué reduce cambios futuros |
|---|---|
| **Eventos inmutables, métricas derivadas** (`intentos_sena`, vistas, `resumen_perfil()`) | Las definiciones de «practicada», «dominada» y «racha» **aún no están cerradas** en la tesis. Si se almacenaran, cada cambio exigiría una migración y un rellenado. Derivadas, se cambian con `CREATE OR REPLACE` |
| **`tipos_actividad` como tabla** | El cuarto minijuego del MVP está en disputa (D-02) y existen tres variantes de Fase 2 más las lecciones. Todo es un `INSERT` o un `UPDATE` de `activo` |
| **XP, medallas y lecciones fuera de las tablas del MVP** | Ninguna tabla del MVP lleva columnas de Fase 2. Cuando el Módulo 3 se implemente, se agregan tablas nuevas (por ejemplo `lecciones`, `progreso_lecciones`, `movimientos_xp`) que **apuntan** a `senas`, `perfiles` y `tipos_actividad`. No hay `ALTER` sobre tablas con datos |
| **`ALTER DEFAULT PRIVILEGES`** | Toda tabla futura nace sin permisos; no se vuelve a repetir el error de exposición |
| **Catálogos con *tombstones*** | La sincronización incremental funciona desde el primer día y no cambia al crecer el contenido |
| **`storage_path` en lugar de URL** | Cambiar de proyecto Supabase o de CDN no obliga a reescribir filas |
| **Metadatos de validación** (`validada_en`, `revisado_en`, `verificado_en`) | La interfaz afirma «validado con especialista» (§4.2 del diseño de pantallas). La base debe poder sostener esa afirmación o negarla |
| **Cambios pequeños y baratos deliberadamente pospuestos** | Agregar una columna `nullable` o un valor de lista es una operación de metadatos en PostgreSQL 15. No se incluyó nada «por si acaso» |

### Ruta de extensión a Fase 2 (sin tocar tablas del MVP)

| Funcionalidad | Cambio |
|---|---|
| Lecciones guiadas y medallas (Módulo 3) | Tablas nuevas `unidades_curriculares`, `lecciones`, `leccion_senas`, `progreso_lecciones`, `medallas_usuario`. `INSERT` en `tipos_actividad` (`LECCION`) |
| XP (si se aprobara) | Tabla `movimientos_xp(id, usuario_id, sesion_id, puntos)`; el total se deriva |
| Minijuegos adicionales | `INSERT` en `tipos_actividad` |
| Sugerir seña | Tabla `sugerencias_senas` + bucket nuevo |
| Búsqueda en servidor | `CREATE EXTENSION pg_trgm` + índices |
| Modelo LSTM | Nueva fila en `versiones_modelo_ia`. Si cambia la forma de las clases, tabla `modelo_clases(version_modelo_id, sena_id, indice)` |
| Panel de moderación | Columna `revisado_por`/`revisado_en` en `reportes_moderacion` y rol de administración |

---

## 6. Esquema depurado v3.1: 18 tablas en 5 dominios

| Dominio | Tablas | Cambios respecto de v2.6 / v3.0 |
|---|---|---|
| 1. Identidad | `perfiles`, `preferencias_usuario` | `perfiles` queda en `id` y `alias` (+ consentimiento opcional). `preferencias_usuario` gana `tema` |
| 2. Catálogo léxico | `categorias`, `senas`, `multimedia_senas` | + `grupo`, `definicion`, `contexto_uso`, **`advertencia`**, `orden_en_categoria`, `validada_en`; multimedia rediseñada (Video/Avatar/Imagen) |
| 3. Práctica, progreso e IA | `tipos_actividad`, `versiones_modelo_ia`, `favoritos`, `sesiones_practica`, `intentos_sena` | Tres tablas de telemetría se consolidan en dos de eventos; + `con_temporizador` en `sesiones_practica` y `CAMARA_DELETREO` en `tipos_actividad`; `progreso_senas` pasa a vista |
| 4. Comunidad | `hilos_foro`, `comentarios_foro`, `votos_foro`, `reportes_moderacion` | Triggers y permisos corregidos; `respuestas_count` pasa a vista |
| 5. Cultura, Tutor y Recursos | `articulos_culturales`, `directorio_apoyo`, `preguntas_frecuentes`, **`recursos`** | `preguntas_frecuentes` (FAQ/RAG) y **`recursos`** (catálogo genérico de PDFs, guías o enlaces + bucket `'recursos'`) son nuevas; coordenadas atómicas; el Tutor LSN online no guarda historial en BD |

**Tablas retiradas o consolidadas del MVP (10):** `unidades_curriculares`, `lecciones`, `leccion_senas`, `medallas_usuario`, `progreso_lecciones`, `dialogos_situados`, `sugerencias_senas` (7 de Fase 2), junto con `puntajes_juegos`, `historial_practica_camara` y `progreso_senas` (3 consolidadas en `intentos_sena` / `v_progreso_senas`). Cuenta: 24 − 10 + 4 nuevas (`tipos_actividad`, `intentos_sena`, `preguntas_frecuentes`, `recursos`) = **18 tablas**.

**Objetos derivados (no son tablas):** vistas `v_hilos_foro` y `v_progreso_senas`; funciones `resumen_perfil()`, `sincronizar_sesion()`, `eliminar_propio_hilo()`, `eliminar_propio_comentario()`.

### Contrato de sincronización para el cliente
1. Una sesión termina: el cliente genera `id` (UUID v4) para la sesión y cada intento y los guarda en `@offline_sync_queue`.
2. Con red y sesión autenticada: `rpc('sincronizar_sesion', { p_sesion, p_intentos })`. Es una sola transacción e idempotente. El cliente borra el evento de su cola **solo tras la respuesta 200**.
3. «Migración atómica» del invitado: no necesita una transacción global. Basta con sincronizar la cola completa con `ON CONFLICT DO NOTHING` y no borrar nada local hasta recibir la confirmación. Esto es lo que garantiza que no se pierda progreso.
4. Catálogo: `GET /senas?updated_at=gt.<última_sync>` y filtrar `activo` en el dispositivo.

---

## 7. Diagramas

Se entregan como código fuente editable. Pueden visualizarse en la vista previa de Markdown de VS Code o en <https://mermaid.live>, y editarse allí mismo.

| # | Diagrama | Archivo editable | Herramienta alternativa |
|---|---|---|---|
| 1 | ERD conceptual/lógico | `diagramas/01_ERD_conceptual_logico.mmd` | Mermaid |
| 2 | Esquema relacional físico (PostgreSQL) | `diagramas/02_Esquema_fisico_postgres.mmd` | **DBML** (`.dbml`) en dbdiagram.io, con `TableGroup` por dominio y tipos exactos |
| 3 | Secuencia: A migración y sincronización, B modelo y cámara, C foro y moderación, **D catálogo (tombstones) y caché LRU 80 MB** | `diagramas/03A…`, `03B…`, `03C…`, `03D….mmd` | Mermaid |
| 4 | Estados: A contenido del foro, B evento de práctica en cola, C versión del modelo | `diagramas/04A…`, `04B…`, `04C….mmd` | Mermaid |
| 5 | Mapa de persistencia Local (`AsyncStorage`/`SecureStore`/`FileSystem`) $\leftrightarrow$ Nube (Supabase) | `diagramas/05_Mapa_Local_vs_Nube_Offline_First.mmd` | Mermaid |
| 6 | Capas de seguridad RLS y privilegios por rol (`anon` / `authenticated` / `service_role`) | `diagramas/06_Capas_seguridad_RLS_Supabase.mmd` | Mermaid |

Los tipos con paréntesis se escriben con guion bajo en Mermaid (`varchar_40` equivale a `varchar(40)`) por una limitación de la sintaxis; el DBML y el SQL usan la notación exacta.

La visualización de todos los diagramas está en [Diagramas_BD_EnSenas.md](Diagramas_BD_EnSenas.md).

---

## 8. Verificación realizada

Se ejecutó el DDL en PostgreSQL real (PGlite) con simulación de `auth.users`, `auth.uid()`, `storage.buckets` y los roles `anon`/`authenticated`/`service_role`.

- Migración UP, DOWN y UP de nuevo: diseñadas para 18 tablas en `public`, **0 sin RLS**.
- Suite de pruebas en `pruebas/prueba_esquema_pglite.mjs` ampliada en v3.1 (58 comprobaciones base v3.0 ejecutadas con 0 fallos + comprobaciones v3.1 añadidas para `senas.advertencia`, `sesiones_practica.con_temporizador`, `CAMARA_DELETREO` y RLS de `public.recursos`; pendiente re-ejecutar donde esté instalado `@electric-sql/pglite`).
  - Alta de cuenta crea perfil y preferencias; alias de 500 caracteres se recorta a 40.
  - `sincronizar_sesion` repetida no duplica (1 sesión, 4 intentos); la fecha local se genera.
  - `resumen_perfil`: racha 3 con práctica ayer, anteayer y hace tres días; racha 0 con última práctica hace 10 días; un usuario no ve el progreso de otro.
  - `anon` no escribe catálogo, no lee preferencias ni columnas de `perfiles` distintas de `id`/`alias`, no ejecuta RPC.
  - Sin `UPDATE`/`DELETE` sobre eventos; no se suplanta `usuario_id`; fechas futuras rechazadas.
  - Foro: nivel 3 rechazado, voto doble rechazado, mover voto rechazado, contador correcto con cambio y borrado de voto, autorreporte rechazado, tres reportes ocultan, el autor ve el oculto, el eliminado es terminal y nadie lo ve.
  - Un solo modelo vigente; hash en mayúsculas rechazado.

**No verificado:** comportamiento con el *linter* y los roles reales de Supabase, rendimiento con volumen real y el flujo de Google OAuth.

Para repetir: `node pruebas/prueba_esquema_pglite.mjs` (requiere `npm i @electric-sql/pglite`).

---

## 9. Decisiones pendientes del investigador

Estas decisiones cambian datos o definiciones, no la estructura. Hasta resolverlas, el esquema funciona con los valores provisionales indicados.

| # | Decisión | Valor provisional | Impacto si cambia |
|---|---|---|---|
| 1 | Minijuegos activos en `tipos_actividad` | **Resuelto (2026-12-15):** los 6 minijuegos canónicos activos con temporizador opcional en todos (`con_temporizador`), más `CAMARA` y `CAMARA_DELETREO` (sin Modo Libre) | `UPDATE tipos_actividad` |
| 2 | Definición operativa de «seña dominada» (se usa en Inicio y en el perfil) | ≥ 3 aciertos (provisional) | `CREATE OR REPLACE VIEW` |
| 3 | Racha por día calendario (UTC-6) o por 48 horas | **Resuelto:** Día calendario (UTC-6, `America/Managua`) | Reescribir `resumen_perfil()` |
| 4 | ¿El perfil muestra «tiempo dedicado»? | **Resuelto (2026-12-15):** Sí, el perfil muestra las 3 métricas (*Señas dominadas*, *Racha activa*, *Tiempo dedicado*) | Ninguno |
| 5 | Consentimiento informado para subir eventos de práctica | Columna opcional `consentimiento_datos_en`, sin imponer | Añadir texto en 0.3B y 5.1 |
| 6 | Opción `SISTEMA` en el tema | Incluida | `CHECK` |
| 7 | Mapa en Comunidad, Quiz cultural, Tutor LSN y Recursos | **Resuelto (2026-12-15):** mapa vectorial SVG + Google Maps; quiz corto por apartado en `quiz_jsonb`; Tutor LSN online sin historial en BD combinado con `public.recursos` | Ninguno en la base |
| 8 | Quién modera el contenido oculto y con qué herramienta | Manual con `service_role` (sin interfaz de administración en MVP 1) | Si se crea un panel, ver §5 |
| 9 | Ficha de seña: `definicion`, `contexto_uso` y `advertencia` | **Resuelto (2026-12-15):** las 3 columnas presentes en `public.senas` y reflejadas en la pantalla 1.3 | Ninguno |

### Riesgos que deben quedar escritos en la tesis (`pensamiento-critico-antisesgo.md` §2.2)
- La telemetría de un grupo reducido de participantes no permite generalizar y **no mide aprendizaje**; el TAM mide percepciones. Los eventos de práctica son un indicador de uso, no de retención lingüística.
- La moderación por umbral de tres reportes es vulnerable a cuentas coordinadas y no tiene instancia de revisión en el MVP.
- La calidad del repertorio depende del corpus validado; mientras `validada_en` sea `NULL`, el material debe rotularse «Ilustración referencial».
- «Señas dominadas» es una definición provisional del prototipo, no un constructo validado.

---

## 10. Cumplimiento de reglas del workspace

| Regla | Aplicación |
|---|---|
| `proyecto-clasificacion-alcance.md` | Solo se modelan los seis módulos del Primer MVP; lo de §3.2 queda fuera y se documenta su ruta de extensión. Se mantiene la premisa: la cámara verifica y retroalimenta, no traduce, y no se guardan imágenes, video ni landmarks |
| `vocabulario-terminologia.md` | «aplicación móvil», «TensorFlow Lite», «Lenguaje de Señas Nicaragüense (LSN)», «comunidad Sorda», glosas en mayúsculas sostenidas (`CHECK glosa = upper(glosa)`), sin emojis. Los identificadores técnicos conservan su forma (`.tflite`, `AsyncStorage`) |
| `pensamiento-critico-antisesgo.md` | Se corrigió la afirmación de «auditado y saneado» de v2.6 con evidencia, se señalaron las contradicciones entre documentos sin elegir en silencio (§2 y §9) y se listaron limitaciones propias de la verificación (§1.3 y §8) |
| `organizacion-workspace-archivos.md` | Salidas en `App_EnSeñas/01_Base_de_Datos/v002_Auditoria_MVP/`; nada en `Tecnico_y_Programacion/`, `assets/` ni `Metodologia/`. Originales de `v001_Base_Original/` intactos |
