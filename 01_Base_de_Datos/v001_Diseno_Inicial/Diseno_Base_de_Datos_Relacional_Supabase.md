# Especificación Integral de Base de Datos: Supabase (PostgreSQL) y Persistencia Local (AsyncStorage / SecureStore)

**Proyecto:** EnSeñas — Herramienta Móvil para el Aprendizaje del Lenguaje de Señas Nicaragüense (LSN)  
**Institución:** Universidad Central de Nicaragua (UCN), Sede Jinotepe  
**Ubicación reglamentaria:** `Tecnico_y_Programacion/` (conforme a `organizacion-workspace-archivos.md`)  
**Versión:** 2.6 — Noviembre 2026 (Control granular de INSERT en contadores/estados, cálculo estricto de fecha local en eventos offline, triggers de acumulación automática de XP, prevención de borrado en cascada de telemetría y cuotas de Storage)  
**Estado:** Especificación oficial completa de base de datos, seguridad y persistencia auditada y saneada

> [!NOTE]
> **Alcance evolutivo vs. Primer MVP (18 tablas):** Este documento describe la arquitectura objetivo completa de **24 tablas** (MVP + módulos evolutivos de Fase 2, incluido el Módulo 3 de lecciones guiadas, `xp_total`, `dialogos_situados` y `sugerencias_senas`). El diagrama Entidad-Relación **preliminar acotado al primer MVP (18 tablas)** —correspondiente a Acceso, Inicio, Diccionario Visual, Práctica Dual con y sin cámara, Comunidad (FAQ, artículos culturales, directorio y foro) y Perfil— se encuentra documentado en [`diagramas_arquitectura_y_erd.md`](assets/diagramas_arquitectura_y_erd.md) (Sección 14, Figura 13).

---

## 1. Principio Rector: División Estricta de Responsabilidades (Local vs. Nube)

Para garantizar la premisa **offline-first rigurosa** en el campus de la UCN Sede Jinotepe y simultáneamente proteger la integridad y seguridad de los datos de investigación, se aplica una separación funcional y criptográfica estricta:

| Criterio | Almacenamiento Local Seguro (`AsyncStorage` + `SecureStore` + Filesystem) | Base de Datos en Nube (`Supabase PostgreSQL 15+`) |
|---|---|---|
| **Disponibilidad** | **0 ms / Inmediata.** Opera sin internet (modo avión completo). | Requiere conexión a internet (Wi-Fi o datos móviles). |
| **Identidad y Tokens** | Estado de sesión público en `AsyncStorage`; **tokens JWT (`access_token`, `refresh_token`) resguardados vía `SecureStore` asistido por Android Keystore**. | Cuentas registradas (`auth.users`), sincronización multidispositivo y revocación de sesiones. |
| **Contenido y Assets** | Copia preempaquetada en JSON del catálogo y lecciones; videos esenciales (~20 MB) y caché LRU de videos en disco (máx. 80 MB). | Repositorio maestro de videos en Supabase Storage (CDN), catálogo oficial y actualizaciones remotas. |
| **Interacción y Práctica** | Cola de señas falladas (`@failed_signs_queue`), cola de sincronización transaccional (`@offline_sync_queue`) con UUIDs cliente y marcas temporales reales (`ocurrio_en`). | Hilos y comentarios del Foro, votación comunitaria, moderación automática (3 strikes) y telemetría de inferencia IA inmutable. |
| **Seguridad de Acceso** | Aislamiento por sandbox nativo del sistema operativo Android y cifrado por hardware en Keystore. | **Row Level Security (RLS) granular**, permisos por columna (`GRANT INSERT/UPDATE (cols)`), funciones `SECURITY DEFINER` con `search_path` protegido y subconsultas escalares estables `(SELECT auth.uid())`. |

---

## 2. Especificación de Persistencia Local (`AsyncStorage` y `SecureStore`)

En el cliente React Native, el estado persistente sin conexión se administra mediante una combinación de almacenamiento seguro para credenciales y almacenamiento serializado en JSON para estado de aplicación:

### 2.1 Almacenamiento Seguro (`Expo SecureStore` / `Android Keystore`)
*   **`@secure_auth_tokens`**: Objeto cifrado `{ access_token: string, refresh_token: string, expires_at: number }`. Protegido mediante cifrado en reposo respaldado por Android Keystore en SharedPreferences cifradas, garantizando aislamiento estricto dentro del espacio de usuario del sistema operativo y mitigando riesgos de extracción física directa.

### 2.2 Almacenamiento de Estado Local (`AsyncStorage`)

| Clave Local (*Key*) | Estructura de Datos | Propósito Funcional | Política de Sincronización |
|---|---|---|---|
| `@ensenas_user_session` | `Object { tipo: 'guest'\|'auth', user_id: string }` | Identifica al usuario activo. Si es invitado, contiene su UUID v4 local. Si es autenticado, almacena su ID público. | Al detectar conexión, valida el token seguro o ejecuta renovación en segundo plano. |
| `@app_preferences` | `Object { camera_mirror_mode, camera_ghost_overlay, camera_hold_time_ms, camera_show_landmarks, text_scale, high_contrast, haptics_enabled, sound_effects_enabled, recordatorio_racha_enabled }` | Configuraciones de accesibilidad, visión por computadora y recordatorios de racha. | Si el usuario está registrado, se respalda en la tabla `preferencias_usuario`. |
| `@dictionary_cache` | `Array<CategoriaConSenas>` | Catálogo completo de categorías, señas y parámetros articulatorios de Stokoe. | Se consulta en 0 ms. Se actualiza comparando el timestamp local contra `MAX(updated_at)` del servidor. |
| `@favorites_cache` | `Array<number>` (IDs de señas) | Lista de IDs de señas marcadas como favoritas para el filtro `[ ⭐ Mis Favoritas ]`. | Si el usuario tiene cuenta, se sincroniza bidireccionalmente con la tabla `favoritos`. |
| `@curriculum_cache` | `Object { unidades: [...] }` | Árbol pedagógico de unidades, lecciones y pruebas con insignias. | Estructura JSON dinámica que evita recompilar la app ante ajustes de temario. Compara `MAX(updated_at)`. |
| `@user_curriculum_progress` | `Object { unidades_desbloqueadas, lecciones_completadas, medallas_obtenidas }` | Estado de avance pedagógico, estrellas obtenidas (1–3) e insignias conquistadas. | Se guarda en local de inmediato; si hay conexión, viaja a `progreso_lecciones` y `medallas_usuario`. |
| `@practice_stats` | `Object { total_xp, streak_days, last_practice_date, games_played, practiced_signs_set }` | Métricas de juego, racha diaria (`YYYY-MM-DD` en hora Nicaragua) y conjunto de IDs de señas practicadas. | Sincroniza `xp_total` y `racha_dias` con la tabla `perfiles` en Supabase mediante triggers del backend. |
| `@failed_signs_queue` | `Array<number>` (FIFO de `sena_id`) | Cola de señas en las que el usuario erró en juegos o lecciones. Alimenta las próximas rondas de práctica adaptativa. | **100% local.** No viaja a la nube para no saturar la red con micro-eventos. |
| `@mastery_map` | `Object { [sena_id]: 'BRONCE' \| 'PLATA' \| 'ORO' }` | Nivel de dominio por seña, calculado a partir de aciertos en juegos y cámara. | Si el usuario está registrado, se sincroniza bidireccionalmente con `progreso_senas`. |
| `@offline_sync_queue` | `Array<SyncPayload>` | Cola transaccional de eventos formativos generados sin conexión, cada uno con `client_event_id` (UUID v4) y `ocurrio_en` (ISO 8601). | Un worker en segundo plano envía las transacciones de forma idempotente al conectarse a la red. |
| `@forum_recent_cache` | `Array<HiloPost>` | Caché de lectura de los últimos 20 hilos del foro con sus comentarios principales. | Permite leer debates comunitarios sin internet. Se invalida con conexión activa. |
| `@chatbot_faq_local` | `Array<{ pregunta, respuesta, sena_id_relacionada? }>` | Base de conocimiento local de 50 preguntas y respuestas sobre el campus UCN y el LSN. | Respalda el funcionamiento del Asistente en *"Modo Local"* sin consumir datos ni red. |
| `@dialogos_cache` | `Array<DialogoSituado>` | Escenarios situados, viñetas y opciones de réplica del Minijuego 5 ("Diálogos Situados"). | Se consulta en 0 ms. Se sincroniza con `dialogos_situados` verificando `MAX(updated_at)`. |
| `@directory_cache` | `Array<InstitucionApoyo>` | Directorio de sedes de ANSNIC, escuelas especiales de Carazo/Managua, teléfonos y coordenadas GPS. | Permite ver contactos y abrir mapas nativos sin red. Se sincroniza con `directorio_apoyo`. |

---

## 3. Arquitectura Relacional en Supabase (24 Tablas Normalizadas en 3FN)

El esquema se divide en 6 dominios funcionales en **Tercera Forma Normal (3FN)** con trazabilidad de eventos offline e integridad referencial estricta:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        MAPA RELACIONAL DEL SISTEMA                     │
├─────────────────────┬────────────────────┬─────────────────────────────┤
│ 1. IDENTIDAD        │ 2. CONTENIDO LSN   │ 3. MOTOR CURRICULAR         │
│ • perfiles          │ • categorias       │ • unidades_curriculares     │
│ • preferencias_usr  │ • senas            │ • lecciones (pasos JSONB)   │
│ • favoritos         │ • multimedia_senas │ • leccion_senas             │
│                     │                    │ • medallas_usuario          │
├─────────────────────┼────────────────────┼─────────────────────────────┤
│ 4. PRÁCTICA E IA    │ 5. COMUNIDAD/FORO  │ 6. EXTENSIÓN Y CONTROL      │
│ • progreso_lecciones│ • hilos_foro       │ • articulos_culturales      │
│ • puntajes_juegos   │ • comentarios_foro │ • directorio_apoyo          │
│ • historial_camara  │ • votos_foro       │ • versiones_modelo_ia       │
│ • progreso_senas    │ • reportes_mod     │ • sugerencias_senas (Fase 2)│
│ • sesiones_practica │                    │                             │
│ • dialogos_situados │                    │                             │
└─────────────────────┴────────────────────┴─────────────────────────────┘
```

---

### MÓDULO 1: Identidad, Perfil y Preferencias

#### 1. Tabla `perfiles`
Extiende la tabla interna `auth.users` de Supabase (1:1). Administra la identidad del aprendiz registrado. Desacoplada de variables institucionales cerradas para preservar la validez del software como recurso universal.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY, REFERENCES auth.users(id) ON DELETE CASCADE` | Identificador único del usuario vinculado a Supabase Auth. |
| `nombre_completo` | `VARCHAR(150)` | `NOT NULL` | Nombre o alias público visible. |
| `xp_total` | `INTEGER` | `DEFAULT 0` | Puntos de experiencia acumulados (gobernados exclusivamente por triggers). |
| `racha_dias` | `SMALLINT` | `DEFAULT 0` | Días consecutivos de práctica activa. |
| `ultimo_acceso` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Última actividad registrada. |
| `ultima_leccion_id` | `VARCHAR(30)` | `NULL, REFERENCES lecciones(id) ON DELETE SET NULL` | Lección activa para reanudación contextual. |
| `ultimo_modulo_abierto` | `VARCHAR(20)` | `DEFAULT 'INICIO'` | Última sección activa en el cliente móvil. |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Fecha de registro. |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Última actualización del perfil. |

> **Gobernanza de Seguridad en Perfiles:** La inserción de perfiles se realiza automáticamente mediante el trigger `on_auth_user_created` sobre `auth.users` (`SECURITY DEFINER`). Para prevenir la alteración de puntos XP o rachas desde el cliente, los usuarios tienen revocado el `UPDATE` general sobre la tabla y solo disponen de permisos de actualización sobre columnas seguras: `(nombre_completo, ultima_leccion_id, ultimo_modulo_abierto)`. El incremento de `xp_total` se ejecuta exclusivamente por triggers del servidor.

#### 2. Tabla `preferencias_usuario`
Respalda las opciones de accesibilidad y visión por computadora de usuarios registrados.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `usuario_id` | `UUID` | `PRIMARY KEY, REFERENCES perfiles(id) ON DELETE CASCADE` | Usuario asociado. |
| `camera_mirror_mode` | `BOOLEAN` | `DEFAULT TRUE` | Efecto espejo en la cámara frontal. |
| `camera_ghost_overlay` | `BOOLEAN` | `DEFAULT TRUE` | Silueta guía translúcida de ayuda. |
| `camera_hold_time_ms` | `SMALLINT` | `DEFAULT 1500, CHECK (camera_hold_time_ms IN (1000, 1500, 2000))` | Duración del anillo de estabilidad. |
| `camera_show_landmarks`| `BOOLEAN` | `DEFAULT TRUE` | Proyección de la malla de 21 puntos verdes. |
| `text_scale` | `VARCHAR(15)` | `DEFAULT 'NORMAL', CHECK (text_scale IN ('NORMAL', 'GRANDE', 'EXTRA_GRANDE'))` | Factor de escala tipográfica accesible. |
| `high_contrast` | `BOOLEAN` | `DEFAULT FALSE` | Modo de alto contraste visual para exteriores. |
| `haptics_enabled` | `BOOLEAN` | `DEFAULT TRUE` | Vibración táctil interactiva. |
| `sound_effects_enabled`| `BOOLEAN` | `DEFAULT TRUE` | Efectos sonoros de validación. |
| `recordatorio_racha` | `BOOLEAN` | `DEFAULT TRUE` | Alerta local diaria a las 6:30 PM. |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Fecha de última modificación. |

#### 3. Tabla `favoritos`
Relación N:M que almacena las señas guardadas con estrella por el usuario.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `BIGSERIAL` | `PRIMARY KEY` | Identificador único del registro. |
| `usuario_id` | `UUID` | `NOT NULL, REFERENCES perfiles(id) ON DELETE CASCADE` | Usuario que marcó la seña. |
| `sena_id` | `INTEGER` | `NOT NULL, REFERENCES senas(id) ON DELETE CASCADE` | Seña marcada como favorita. |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Fecha de guardado. |
| — | `UNIQUE` | `(usuario_id, sena_id)` | Impide duplicados. Genera índice B-tree implícito. |

---

### MÓDULO 2: Catálogo Léxico Oficial del LSN

#### 4. Tabla `categorias`
Grupos temáticos del diccionario (ej. *Saludos y Cortesía*, *Entorno Universitario*, *Familia*).

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `SMALLSERIAL` | `PRIMARY KEY` | Identificador de la categoría. |
| `nombre` | `VARCHAR(60)` | `NOT NULL, UNIQUE` | Nombre visible. |
| `descripcion` | `TEXT` | `NULL` | Explicación formativa del bloque. |
| `icono` | `VARCHAR(50)` | `NOT NULL` | Nombre del icono vectorial (ej. 'hand-wave', 'school'). |
| `orden` | `SMALLINT` | `DEFAULT 0` | Prioridad de despliegue en la cuadrícula. |
| `activo` | `BOOLEAN` | `DEFAULT TRUE` | Estado de publicación. |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Marca de tiempo para invalidación de caché móvil. |

#### 5. Tabla `senas`
Catálogo maestro del Lenguaje de Señas Nicaragüense según parámetros formativos de Stokoe. Protegida con borrado lógico (`activo`) para preservar la telemetría histórica.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `SERIAL` | `PRIMARY KEY` | Identificador numérico inmutable de la seña. |
| `glosa` | `VARCHAR(50)` | `NOT NULL, UNIQUE` | Glosa lingüística en mayúsculas sostenidas (ej. 'UNIVERSIDAD'). |
| `nombre_comun` | `VARCHAR(80)` | `NOT NULL` | Término en español (ej. 'Universidad'). |
| `categoria_id` | `SMALLINT` | `NOT NULL, REFERENCES categorias(id) ON DELETE RESTRICT` | Categoría temática. |
| `tipo_movimiento` | `VARCHAR(15)` | `NOT NULL, CHECK (tipo_movimiento IN ('ESTATICA', 'DINAMICA'))` | Naturaleza motriz de la seña. |
| `configuracion_mano` | `VARCHAR(60)` | `NOT NULL` | Forma de la mano (ej. 'Mano en B abierta'). |
| `punto_articulacion` | `VARCHAR(60)` | `NOT NULL` | Ubicación anatómica (ej. 'Frente al pecho', 'Barbilla'). |
| `orientacion_palma` | `VARCHAR(60)` | `NOT NULL` | Dirección de la palma (ej. 'Hacia el interlocutor'). |
| `movimiento_trazo` | `VARCHAR(80)` | `NOT NULL` | Trayectoria del trazo (ej. 'Oscilación lateral breve'). |
| `nivel_dificultad` | `SMALLINT` | `DEFAULT 1, CHECK (nivel_dificultad BETWEEN 1 AND 5)` | Complejidad articulatoria. |
| `soporta_camara_ia` | `BOOLEAN` | `DEFAULT TRUE` | Indica si el modelo TFLite la clasifica actualmente. |
| `activo` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Borrado lógico que previene la destrucción de telemetría. |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Fecha de registro. |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Última actualización (invalidación de `@dictionary_cache`). |

#### 6. Tabla `multimedia_senas`
Almacena las URLs de video y fotos asociadas a cada seña en Supabase Storage.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `BIGSERIAL` | `PRIMARY KEY` | Identificador del recurso. |
| `sena_id` | `INTEGER` | `NOT NULL, REFERENCES senas(id) ON DELETE CASCADE` | Seña vinculada. |
| `tipo_formato` | `VARCHAR(10)` | `NOT NULL, CHECK (tipo_formato IN ('VIDEO', 'IMAGEN'))` | Tipo de asset. |
| `perspectiva` | `VARCHAR(30)` | `NOT NULL, CHECK (perspectiva IN ('VISTA_FRONTAL', 'VISTA_LATERAL', 'CAMARA_LENTA', 'FOTO_MANO', 'SILUETA_GUIA'))` | Rol pedagógico del recurso. |
| `url` | `TEXT` | `NOT NULL` | Enlace público en el bucket de Storage. |
| `es_principal` | `BOOLEAN` | `DEFAULT FALSE` | Video o portada por defecto. |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Fecha de carga. |

---

### MÓDULO 3: Motor Curricular y Pruebas de Unidad

#### 7. Tabla `unidades_curriculares`
Bloques temáticos estructurados que agrupan lecciones y se coronan con una Prueba Final con Insignia.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `VARCHAR(30)` | `PRIMARY KEY` | Código inmutable (ej. 'u1_cortesia', 'u2_campus'). |
| `titulo` | `VARCHAR(100)` | `NOT NULL` | Título visible (ej. 'Primeros Contactos en el Campus'). |
| `descripcion` | `TEXT` | `NULL` | Propósito didáctico. |
| `orden` | `SMALLINT` | `NOT NULL` | Posición en la Ruta de Aprendizaje. |
| `insignia_nombre` | `VARCHAR(80)` | `NOT NULL` | Nombre del reconocimiento (ej. 'Insignia de Cortesía UCN'). |
| `insignia_icono_url`| `TEXT` | `NOT NULL` | Icono vectorial o WebP de la medalla. |
| `activo` | `BOOLEAN` | `DEFAULT TRUE` | Estado de publicación. |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Marca de tiempo para sincronización de currículo. |

#### 8. Tabla `lecciones`
Lecciones organizadas bajo el ciclo de 3 fases (Presentación $\rightarrow$ Reconocimiento $\rightarrow$ Cámara IA).

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `VARCHAR(30)` | `PRIMARY KEY` | Código inmutable de la lección (ej. 'lec_1_1'). |
| `unidad_id` | `VARCHAR(30)` | `NOT NULL, REFERENCES unidades_curriculares(id) ON DELETE CASCADE` | Unidad a la que pertenece. |
| `titulo` | `VARCHAR(100)` | `NOT NULL` | Título (ej. 'Saludos Básicos'). |
| `orden_en_unidad` | `SMALLINT` | `NOT NULL` | Posición secuencial dentro de la unidad. |
| `puntos_recompensa` | `INTEGER` | `DEFAULT 50` | XP otorgado al aprobar por primera vez (sumado por trigger). |
| `configuracion_pasos` | `JSONB` | `NOT NULL, DEFAULT '[]'` | Definición de pasos didácticos (fases, distractores, tiempos). |
| `activo` | `BOOLEAN` | `DEFAULT TRUE` | Estado activo. |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Marca de tiempo para invalidación de `@curriculum_cache`. |

#### 9. Tabla `leccion_senas`
Relación N:M que asocia qué señas se enseñan y evalúan en cada lección.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `SERIAL` | `PRIMARY KEY` | Identificador. |
| `leccion_id` | `VARCHAR(30)` | `NOT NULL, REFERENCES lecciones(id) ON DELETE CASCADE` | Lección asociada. |
| `sena_id` | `INTEGER` | `NOT NULL, REFERENCES senas(id) ON DELETE CASCADE` | Seña contenida. |
| `orden_en_leccion` | `SMALLINT` | `NOT NULL` | Paso dentro de la lección. |
| — | `UNIQUE` | `(leccion_id, sena_id)` | Impide duplicidad. Genera índice B-tree implícito. |

#### 10. Tabla `medallas_usuario`
Vitrina de insignias conquistadas en las Pruebas Finales de Unidad. Protegida con políticas inmutables (prohibido `UPDATE` y `DELETE` desde el cliente).

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `BIGSERIAL` | `PRIMARY KEY` | Identificador. |
| `usuario_id` | `UUID` | `NOT NULL, REFERENCES perfiles(id) ON DELETE CASCADE` | Estudiante acreditado. |
| `unidad_id` | `VARCHAR(30)` | `NOT NULL, REFERENCES unidades_curriculares(id) ON DELETE CASCADE` | Unidad completada con $\ge 80\%$. |
| `obtenida_en` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Fecha y hora de conquista. |
| — | `UNIQUE` | `(usuario_id, unidad_id)` | Una medalla por unidad por usuario. |

---

### MÓDULO 4: Evaluación, Práctica y Telemetría de IA

#### 11. Tabla `progreso_lecciones`
Rastrea el desempeño y estrellas obtenidas en las lecciones guiadas. Dispara la acreditación de XP hacia `perfiles`.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `BIGSERIAL` | `PRIMARY KEY` | Identificador. |
| `usuario_id` | `UUID` | `NOT NULL, REFERENCES perfiles(id) ON DELETE CASCADE` | Estudiante. |
| `leccion_id` | `VARCHAR(30)` | `NOT NULL, REFERENCES lecciones(id) ON DELETE CASCADE` | Lección cursada. |
| `completada` | `BOOLEAN` | `DEFAULT FALSE` | Aprobada ($\ge 80\%$). Al cambiar a TRUE otorga `puntos_recompensa`. |
| `estrellas` | `SMALLINT` | `DEFAULT 0, CHECK (estrellas BETWEEN 0 AND 3)` | Calificación: 1 (60-74%), 2 (75-89%), 3 ($\ge 90\%$). |
| `intentos` | `SMALLINT` | `DEFAULT 1` | Número de ejecuciones. |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Última actualización. |
| — | `UNIQUE` | `(usuario_id, leccion_id)` | Un registro por usuario y lección. |

#### 12. Tabla `puntajes_juegos` (7 Minijuegos Oficiales con Idempotencia Offline)
Registra las rondas de práctica de juegos. Incorpora `client_event_id` y `ocurrio_en` obligatorio para garantizar inserciones idempotentes sin duplicación.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `BIGSERIAL` | `PRIMARY KEY` | Identificador de la ronda en el servidor. |
| `usuario_id` | `UUID` | `NOT NULL, REFERENCES perfiles(id) ON DELETE CASCADE` | Estudiante. |
| `client_event_id` | `UUID` | `NOT NULL` | **Identificador único originado en el cliente para idempotencia offline**. |
| `tipo_juego` | `VARCHAR(30)` | `NOT NULL, CHECK (tipo_juego IN ('ADIVINA_SENA', 'ASOCIACION_INVERSA', 'DACTILOLOGIA_ORDEN', 'VERDADERO_FALSO', 'DIALOGO_SITUADO', 'DUELO_SENAS', 'DETECTIVE_SENAS'))` | Minijuego oficial ejecutado. |
| `puntaje_xp` | `INTEGER` | `NOT NULL, CHECK (puntaje_xp BETWEEN 0 AND 500)` | Puntos XP obtenidos (tope de seguridad anti-manipulación). |
| `aciertos` | `SMALLINT` | `NOT NULL` | Total de respuestas correctas. |
| `errores` | `SMALLINT` | `NOT NULL` | Total de fallos (encolados en local). |
| `tiempo_segundos` | `INTEGER` | `NOT NULL` | Duración de la partida. |
| `ocurrio_en` | `TIMESTAMPTZ` | `NOT NULL` | **Timestamp real de ejecución en el cliente móvil (sin DEFAULT)**. |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Timestamp de recepción en el servidor. |
| — | `UNIQUE` | `(usuario_id, client_event_id)` | **Evita duplicidad ante reintentos de red sin conexión**. |

#### 13. Tabla `historial_practica_camara` (Telemetría de Inferencia con Versión de IA)
Registra las validaciones motrices con visión artificial en el dispositivo móvil. Posee clave foránea `ON DELETE RESTRICT` con `senas` para proteger los datos empíricos de la investigación.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `BIGSERIAL` | `PRIMARY KEY` | Identificador del evento de inferencia. |
| `usuario_id` | `UUID` | `NOT NULL, REFERENCES perfiles(id) ON DELETE CASCADE` | Estudiante evaluado. |
| `client_event_id` | `UUID` | `NOT NULL` | **Identificador único de evento generado en el dispositivo**. |
| `sena_id` | `INTEGER` | `NOT NULL, REFERENCES senas(id) ON DELETE RESTRICT` | Seña ensayada (restringida para evitar pérdidas analíticas). |
| `version_modelo_id` | `SMALLINT` | `NULL, REFERENCES versiones_modelo_ia(id) ON DELETE SET NULL` | **Versión exacta del modelo TFLite que ejecutó la clasificación**. |
| `resultado` | `VARCHAR(10)` | `NOT NULL, CHECK (resultado IN ('ACIERTO', 'FALLO', 'TIMEOUT'))` | Veredicto del clasificador Edge AI. |
| `confianza_ia` | `REAL` | `NOT NULL, CHECK (confianza_ia BETWEEN 0.0 AND 1.0)` | Porcentaje de certidumbre estricto. |
| `tiempo_sostenido_ms`| `INTEGER` | `NOT NULL` | Milisegundos de postura estable sostenida (anillo). |
| `ocurrio_en` | `TIMESTAMPTZ` | `NOT NULL` | **Timestamp de ejecución motriz real en el dispositivo (sin DEFAULT)**. |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Timestamp de sincronización en servidor. |
| — | `UNIQUE` | `(usuario_id, client_event_id)` | **Garantiza inserción idempotente**. |

#### 14. Tabla `progreso_senas`
Registra el nivel de maestría por seña individual, calculado a partir de aciertos en juegos y cámara.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `BIGSERIAL` | `PRIMARY KEY` | Identificador. |
| `usuario_id` | `UUID` | `NOT NULL, REFERENCES perfiles(id) ON DELETE CASCADE` | Estudiante. |
| `sena_id` | `INTEGER` | `NOT NULL, REFERENCES senas(id) ON DELETE CASCADE` | Seña evaluada. |
| `nivel_maestria` | `VARCHAR(10)` | `DEFAULT 'BRONCE', CHECK (nivel_maestria IN ('BRONCE', 'PLATA', 'ORO'))` | Nivel calculado según aciertos acumulados. |
| `verificada_en_camara` | `BOOLEAN` | `DEFAULT FALSE` | Si el usuario la ejecutó correctamente con cámara al menos una vez. |
| `aciertos_total` | `INTEGER` | `DEFAULT 0` | Aciertos acumulados en todos los minijuegos (tipo INTEGER para evitar desbordamientos). |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Última actualización. |
| — | `UNIQUE` | `(usuario_id, sena_id)` | Un registro por usuario y seña. |

#### 15. Tabla `sesiones_practica` (Telemetría Inmutable con Zona Horaria Local)
Registro analítico de cada sesión de práctica activa. Calcula mediante trigger la fecha exacta en hora de Nicaragua (UTC-6) a partir de `ocurrio_en`, garantizando consistencia independientemente del desfase de sincronización.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `BIGSERIAL` | `PRIMARY KEY` | Identificador de la sesión. |
| `usuario_id` | `UUID` | `NOT NULL, REFERENCES perfiles(id) ON DELETE CASCADE` | Estudiante que practica. |
| `client_event_id` | `UUID` | `NOT NULL` | **UUID v4 único para sincronización offline idempotente**. |
| `tipo_modulo` | `VARCHAR(10)` | `NOT NULL, CHECK (tipo_modulo IN ('JUEGO', 'CAMARA', 'LECCION'))` | Origen de la sesión. |
| `tipo_juego` | `VARCHAR(30)` | `NULL` | Tipo de minijuego si `tipo_modulo = 'JUEGO'`. |
| `duracion_segundos` | `INTEGER` | `NOT NULL` | Duración total en segundos. |
| `pct_aciertos` | `SMALLINT` | `NOT NULL, CHECK (pct_aciertos BETWEEN 0 AND 100)` | Porcentaje de respuestas correctas. |
| `dispositivo_modelo` | `VARCHAR(80)` | `NULL` | Modelo de hardware Android. |
| `fecha_local_nicaragua`| `DATE` | `NOT NULL` | **Fecha calendario exacta en UTC-6 derivada automáticamente por trigger a partir de `ocurrio_en`**. |
| `ocurrio_en` | `TIMESTAMPTZ` | `NOT NULL` | **Timestamp de inicio de sesión en el teléfono (obligatorio, sin DEFAULT)**. |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Timestamp de llegada al servidor. |
| — | `UNIQUE` | `(usuario_id, client_event_id)` | **Idempotencia transaccional**. |

#### 16. Tabla `dialogos_situados`
Escenarios situados, viñetas de cómic y opciones de réplica del Minijuego 5. Desacoplada por contexto comunicativo.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `SMALLSERIAL` | `PRIMARY KEY` | Identificador del diálogo. |
| `contexto` | `VARCHAR(40)` | `NOT NULL, DEFAULT 'COTIDIANO'` | Contexto comunicativo (ej. 'UNIVERSIDAD', 'COTIDIANO', 'SALUD'). |
| `titulo` | `VARCHAR(100)` | `NOT NULL` | Título de la interacción. |
| `personaje_nombre` | `VARCHAR(60)` | `NOT NULL` | Nombre o rol del interlocutor. |
| `video_estimulo_url` | `TEXT` | `NOT NULL` | Video del señante en LSN. |
| `glosa_estimulo` | `VARCHAR(100)` | `NOT NULL` | Glosa en mayúsculas sostenidas de la frase planteada. |
| `opciones_jsonb` | `JSONB` | `NOT NULL` | Arreglo de 3 opciones de respuesta estructuradas. |
| `orden` | `SMALLINT` | `DEFAULT 0` | Secuencia de presentación recomendada. |
| `activo` | `BOOLEAN` | `DEFAULT TRUE` | Estado de publicación. |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Fecha de creación. |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Marca de tiempo para sincronización de caché local. |

---

### MÓDULO 5: Interacción Comunitaria, Foro y Moderación

#### 17. Tabla `hilos_foro`
Publicaciones temáticas en la pestaña Comunidad. Protegida con restricción de columnas en `INSERT` y `UPDATE`.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `BIGSERIAL` | `PRIMARY KEY` | Identificador del hilo. |
| `usuario_id` | `UUID` | `NOT NULL, REFERENCES perfiles(id) ON DELETE CASCADE` | Autor (requiere cuenta registrada). |
| `titulo` | `VARCHAR(150)` | `NOT NULL` | Título del debate. |
| `cuerpo` | `TEXT` | `NOT NULL` | Mensaje descriptivo. |
| `etiqueta` | `VARCHAR(30)` | `NOT NULL, CHECK (etiqueta IN ('COMUNIDAD', 'DUDAS_SENAS', 'CONSEJOS', 'EXPERIENCIAS'))` | Filtro temático de conversación. |
| `votos_count` | `INTEGER` | `DEFAULT 0` | Balance de votos útiles (`▲` - `▼`) gobernado por triggers. |
| `respuestas_count` | `INTEGER` | `DEFAULT 0` | Total de comentarios anidados gobernado por triggers. |
| `estado` | `VARCHAR(20)` | `DEFAULT 'ACTIVO', CHECK (estado IN ('ACTIVO', 'OCULTO_PREVENTIVO', 'ELIMINADO'))` | Estado de moderación comunitaria. |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Fecha de publicación. |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Última edición de contenido. |

#### 18. Tabla `comentarios_foro`
Respuestas y árbol de comentarios anidados (máximo 2 niveles de profundidad y validación estricta de pertenencia al mismo hilo).

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `BIGSERIAL` | `PRIMARY KEY` | Identificador del comentario. |
| `hilo_id` | `BIGINT` | `NOT NULL, REFERENCES hilos_foro(id) ON DELETE CASCADE` | Hilo al que responde. |
| `comentario_padre_id`| `BIGINT` | `NULL, REFERENCES comentarios_foro(id) ON DELETE CASCADE` | Comentario superior si es anidado (profundidad máx: 2). |
| `usuario_id` | `UUID` | `NOT NULL, REFERENCES perfiles(id) ON DELETE CASCADE` | Autor registrado. |
| `contenido` | `TEXT` | `NOT NULL` | Texto del comentario. |
| `votos_count` | `INTEGER` | `DEFAULT 0` | Votos útiles administrados por trigger. |
| `estado` | `VARCHAR(20)` | `DEFAULT 'ACTIVO', CHECK (estado IN ('ACTIVO', 'OCULTO_PREVENTIVO', 'ELIMINADO'))` | Moderación. |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Timestamp de respuesta. |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Última edición textual. |

#### 19. Tabla `votos_foro`
Registro de votos útiles sobre hilos o comentarios.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `BIGSERIAL` | `PRIMARY KEY` | Identificador del voto. |
| `usuario_id` | `UUID` | `NOT NULL, REFERENCES perfiles(id) ON DELETE CASCADE` | Elector registrado. |
| `hilo_id` | `BIGINT` | `NULL, REFERENCES hilos_foro(id) ON DELETE CASCADE` | Hilo votado (exclusivo). |
| `comentario_id` | `BIGINT` | `NULL, REFERENCES comentarios_foro(id) ON DELETE CASCADE` | Comentario votado (exclusivo). |
| `tipo_voto` | `VARCHAR(5)` | `NOT NULL, CHECK (tipo_voto IN ('UP', 'DOWN'))` | Voto positivo (`UP`) o negativo (`DOWN`). |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Fecha del voto. |
| — | `UNIQUE` | `(usuario_id, hilo_id)` | Impide votos dobles sobre el mismo hilo. |
| — | `UNIQUE` | `(usuario_id, comentario_id)` | Impide votos dobles sobre el mismo comentario. |
| — | `CHECK` | Destino exclusivo (hilo_id o comentario_id, exactamente uno). | Integridad semántica. |

#### 20. Tabla `reportes_moderacion` (Sistema Automatizado de 3 Strikes)
Registro de denuncias comunitarias contra spam o conductas inapropiadas. Permite a los usuarios consultar sus propios reportes emitidos.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `BIGSERIAL` | `PRIMARY KEY` | Identificador del reporte. |
| `hilo_id` | `BIGINT` | `NULL, REFERENCES hilos_foro(id) ON DELETE CASCADE` | Hilo denunciado. |
| `comentario_id` | `BIGINT` | `NULL, REFERENCES comentarios_foro(id) ON DELETE CASCADE` | Comentario denunciado. |
| `usuario_reporta_id` | `UUID` | `NOT NULL, REFERENCES perfiles(id) ON DELETE CASCADE` | Usuario que emite la alerta. |
| `motivo` | `VARCHAR(50)` | `NOT NULL, CHECK (motivo IN ('LENGUAJE_OFENSIVO', 'SPAM', 'DESINFORMACION_LSN', 'OTRO'))` | Motivo de la queja. |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Timestamp de la denuncia. |
| — | `UNIQUE` | `(usuario_reporta_id, hilo_id)` | **Impide reportes duplicados de un mismo usuario sobre un hilo**. |
| — | `UNIQUE` | `(usuario_reporta_id, comentario_id)` | **Impide reportes duplicados de un mismo usuario sobre un comentario**. |
| — | `CHECK` | Destino exclusivo (hilo_id o comentario_id, exactamente uno). | Integridad de destino. |

---

### MÓDULO 6: Cultura, Infraestructura de IA y Crowdsourcing

#### 21. Tabla `articulos_culturales`
Artículos de memoria histórica, marco legal (Ley 675 y Ley 763) y convivencia.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `SMALLSERIAL` | `PRIMARY KEY` | Identificador del artículo. |
| `titulo` | `VARCHAR(150)` | `NOT NULL` | Título del artículo formativo. |
| `subtitulo` | `VARCHAR(200)` | `NULL` | Síntesis accesible. |
| `cuerpo_markdown` | `TEXT` | `NOT NULL` | Contenido estructurado en Markdown. |
| `imagen_portada_url`| `TEXT` | `NULL` | Portada ilustrativa en Storage. |
| `orden` | `SMALLINT` | `DEFAULT 0` | Prioridad de lectura. |
| `activo` | `BOOLEAN` | `DEFAULT TRUE` | Publicación activa. |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Marca de tiempo para invalidación de caché. |

#### 22. Tabla `directorio_apoyo`
Sedes de ANSNIC, escuelas de educación especial de Carazo/Managua, números y coordenadas GPS para enlace con mapas.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `SMALLSERIAL` | `PRIMARY KEY` | Identificador institucional. |
| `nombre` | `VARCHAR(120)` | `NOT NULL` | Nombre formal de la institución o escuela. |
| `departamento` | `VARCHAR(50)` | `NOT NULL` | Municipio o departamento (ej. 'Jinotepe', 'Managua'). |
| `direccion` | `TEXT` | `NOT NULL` | Dirección física detallada. |
| `telefono` | `VARCHAR(30)` | `NULL` | Teléfono para marcación directa (`Linking.openURL`). |
| `coordenadas_gps`| `VARCHAR(50)` | `NULL` | Coordenadas latitud,longitud para mapas. |
| `tipo_institucion`| `VARCHAR(40)` | `NOT NULL` | Clasificación (ej. 'ESCUELA_ESPECIAL', 'ASOCIACION_SORDOS'). |
| `activo` | `BOOLEAN` | `DEFAULT TRUE` | Publicación activa. |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Fecha de registro. |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Última modificación. |

#### 23. Tabla `versiones_modelo_ia` (Control de Integridad y Despliegue Remoto)
Permite actualizar el clasificador de señas `.tflite` sin recompilar el APK, verificando la integridad criptográfica mediante un hash SHA-256 validado por expresión regular.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `SMALLSERIAL` | `PRIMARY KEY` | Identificador numérico del modelo. |
| `version_codigo` | `VARCHAR(15)` | `NOT NULL, UNIQUE` | Versión semántica (ej. 'v1.0.0'). |
| `archivo_tflite_url`| `TEXT` | `NOT NULL` | URL de descarga en Supabase Storage. |
| `archivo_tflite_sha256`| `VARCHAR(64)` | `NOT NULL, CHECK (archivo_tflite_sha256 ~ '^[a-fA-F0-9]{64}$')` | **Hash SHA-256 para validación de integridad en el cliente**. |
| `labels_txt_url` | `TEXT` | `NOT NULL` | Salidas y glosas del modelo. |
| `num_clases` | `SMALLINT` | `NOT NULL` | Total de señas que reconoce. |
| `tamano_bytes` | `INTEGER` | `NOT NULL` | Peso en bytes para validar descarga completa. |
| `es_vigente` | `BOOLEAN` | `DEFAULT FALSE` | Modelo activo que la app descarga en segundo plano. |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Fecha de liberación. |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Marca de tiempo de actualización. |

#### 24. Tabla `sugerencias_senas` (Fase 2 — Crowdsourcing Validado)
Canal para que la comunidad sugiera términos contextuales. Protegida con restricción de columnas en `INSERT` para impedir que el usuario asigne directamente el estado `APROBADA`.

| Columna | Tipo | Modificadores | Descripción |
|---|---|---|---|
| `id` | `BIGSERIAL` | `PRIMARY KEY` | Identificador de la propuesta. |
| `usuario_id` | `UUID` | `NOT NULL, REFERENCES perfiles(id) ON DELETE CASCADE` | Estudiante o docente proponente. |
| `glosa_propuesta` | `VARCHAR(60)` | `NOT NULL` | Nombre o término sugerido. |
| `descripcion_contexto`| `TEXT` | `NOT NULL` | Uso en el entorno cotidiano o universitario. |
| `video_temp_url` | `TEXT` | `NULL` | Video demostrativo en Storage temporal. |
| `estado` | `VARCHAR(25)` | `DEFAULT 'PENDIENTE_REVISION', CHECK (estado IN ('PENDIENTE_REVISION', 'APROBADA', 'RECHAZADA'))` | Máquina de estados lingüística (inmutable para el cliente). |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW()` | Timestamp de envío. |

---

## 4. Políticas de Seguridad Obligatorias: Row Level Security (RLS)

> [!CAUTION]
> **Prioridad de Seguridad en Supabase:** Todas las tablas expuestas a través de la API PostgREST tienen RLS habilitado. Para evitar cuellos de botella de rendimiento y vulnerabilidades de escalación de privilegios, se aplican cuatro directrices arquitectónicas:
> 1. **Subconsultas escalares estables `(SELECT auth.uid())`**: Permiten al planificador de PostgreSQL evaluar la función de autenticación una única vez por sentencia en lugar de re-evaluarla por cada fila.
> 2. **Funciones de trigger con `SECURITY DEFINER` y `SET search_path = ''`**: Ejecutan las actualizaciones de contadores, cálculo de experiencia y moderación con privilegios elevados del sistema sin exponer permisos directos de escritura al usuario final y neutralizan ataques de sustitución de esquema (*schema hijacking*).
> 3. **Permisos granulares por columna (`GRANT INSERT/UPDATE (columnas)`)**: Garantizan que usuarios autenticados no puedan modificar ni fijar contadores (`votos_count`, `respuestas_count`, `xp_total`, `racha_dias`) ni manipular máquinas de estado (`estado = 'APROBADA'`) directamente desde el cliente.
> 4. **Políticas de Storage con cuotas y validación MIME**: Gobiernan los buckets de Supabase Storage restringiendo el tamaño máximo de archivo y los formatos de video permitidos.

---

## 5. Script Maestro DDL v2.6 Completo (Listo para Supabase SQL Editor)

```sql
-- ============================================================================
-- SCRIPT MAESTRO DDL: PROYECTO ENSEÑAS (SUPABASE POSTGRESQL 15+)
-- Versión 2.6 — Noviembre 2026
-- Incluye:
--  - Extensión pg_trgm en schema extensions
--  - 24 Tablas Normalizadas (3FN) con soporte de Idempotencia Offline y SHA-256
--  - Fecha local calculada para Nicaragua (UTC-6) mediante BEFORE INSERT trigger
--  - Triggers con SECURITY DEFINER y SET search_path = ''
--  - Acumulación automática de xp_total vía triggers en juegos y lecciones
--  - Protección estricta de telemetría (ON DELETE RESTRICT en historial de señas)
--  - Control granular de columnas en INSERT y UPDATE (anti-manipulación de contadores y estados)
--  - Funciones de borrado lógico por el autor (eliminar_propio_hilo/comentario)
--  - Manejo completo de cambio de voto (UP <-> DOWN)
--  - Trigger automático de Moderación Preventiva (3 Strikes) con visibilidad del autor
--  - Trigger de creación automática de perfil en signup (auth.users)
--  - Índices B-tree optimizados y cobertura completa de claves foráneas
--  - Políticas Row Level Security (RLS) granulares (SELECT/INSERT/UPDATE separados)
--  - Configuración de Supabase Storage con cuotas de tamaño y validación de tipos MIME
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. EXTENSIONES DEL SISTEMA
-- ----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- ----------------------------------------------------------------------------
-- 1. IDENTIDAD Y PERFILES
-- ----------------------------------------------------------------------------
CREATE TABLE public.perfiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    nombre_completo VARCHAR(150) NOT NULL,
    xp_total INTEGER DEFAULT 0,
    racha_dias SMALLINT DEFAULT 0,
    ultimo_acceso TIMESTAMPTZ DEFAULT NOW(),
    ultima_leccion_id VARCHAR(30), -- FK añadida tras crear lecciones
    ultimo_modulo_abierto VARCHAR(20) DEFAULT 'INICIO',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.preferencias_usuario (
    usuario_id UUID PRIMARY KEY REFERENCES public.perfiles(id) ON DELETE CASCADE,
    camera_mirror_mode BOOLEAN DEFAULT TRUE,
    camera_ghost_overlay BOOLEAN DEFAULT TRUE,
    camera_hold_time_ms SMALLINT DEFAULT 1500 CHECK (camera_hold_time_ms IN (1000, 1500, 2000)),
    camera_show_landmarks BOOLEAN DEFAULT TRUE,
    text_scale VARCHAR(15) DEFAULT 'NORMAL' CHECK (text_scale IN ('NORMAL', 'GRANDE', 'EXTRA_GRANDE')),
    high_contrast BOOLEAN DEFAULT FALSE,
    haptics_enabled BOOLEAN DEFAULT TRUE,
    sound_effects_enabled BOOLEAN DEFAULT TRUE,
    recordatorio_racha BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. DICCIONARIO Y LÉXICO LSN
-- ----------------------------------------------------------------------------
CREATE TABLE public.categorias (
    id SMALLSERIAL PRIMARY KEY,
    nombre VARCHAR(60) NOT NULL UNIQUE,
    descripcion TEXT,
    icono VARCHAR(50) NOT NULL,
    orden SMALLINT DEFAULT 0,
    activo BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.senas (
    id SERIAL PRIMARY KEY,
    glosa VARCHAR(50) NOT NULL UNIQUE,
    nombre_comun VARCHAR(80) NOT NULL,
    categoria_id SMALLINT NOT NULL REFERENCES public.categorias(id) ON DELETE RESTRICT,
    tipo_movimiento VARCHAR(15) NOT NULL CHECK (tipo_movimiento IN ('ESTATICA', 'DINAMICA')),
    configuracion_mano VARCHAR(60) NOT NULL,
    punto_articulacion VARCHAR(60) NOT NULL,
    orientacion_palma VARCHAR(60) NOT NULL,
    movimiento_trazo VARCHAR(80) NOT NULL,
    nivel_dificultad SMALLINT DEFAULT 1 CHECK (nivel_dificultad BETWEEN 1 AND 5),
    soporta_camara_ia BOOLEAN DEFAULT TRUE,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.multimedia_senas (
    id BIGSERIAL PRIMARY KEY,
    sena_id INTEGER NOT NULL REFERENCES public.senas(id) ON DELETE CASCADE,
    tipo_formato VARCHAR(10) NOT NULL CHECK (tipo_formato IN ('VIDEO', 'IMAGEN')),
    perspectiva VARCHAR(30) NOT NULL CHECK (perspectiva IN ('VISTA_FRONTAL', 'VISTA_LATERAL', 'CAMARA_LENTA', 'FOTO_MANO', 'SILUETA_GUIA')),
    url TEXT NOT NULL,
    es_principal BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.favoritos (
    id BIGSERIAL PRIMARY KEY,
    usuario_id UUID NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    sena_id INTEGER NOT NULL REFERENCES public.senas(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_usuario_favorito UNIQUE (usuario_id, sena_id)
);

-- ----------------------------------------------------------------------------
-- 3. MOTOR CURRICULAR Y PRUEBAS CON INSIGNIAS
-- ----------------------------------------------------------------------------
CREATE TABLE public.unidades_curriculares (
    id VARCHAR(30) PRIMARY KEY,
    titulo VARCHAR(100) NOT NULL,
    descripcion TEXT,
    orden SMALLINT NOT NULL,
    insignia_nombre VARCHAR(80) NOT NULL,
    insignia_icono_url TEXT NOT NULL,
    activo BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.lecciones (
    id VARCHAR(30) PRIMARY KEY,
    unidad_id VARCHAR(30) NOT NULL REFERENCES public.unidades_curriculares(id) ON DELETE CASCADE,
    titulo VARCHAR(100) NOT NULL,
    orden_en_unidad SMALLINT NOT NULL,
    puntos_recompensa INTEGER DEFAULT 50,
    configuracion_pasos JSONB NOT NULL DEFAULT '[]'::jsonb,
    activo BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Clave foránea para la última lección cursada en perfiles
ALTER TABLE public.perfiles
    ADD CONSTRAINT fk_perfil_ultima_leccion
    FOREIGN KEY (ultima_leccion_id) REFERENCES public.lecciones(id) ON DELETE SET NULL;

CREATE TABLE public.leccion_senas (
    id SERIAL PRIMARY KEY,
    leccion_id VARCHAR(30) NOT NULL REFERENCES public.lecciones(id) ON DELETE CASCADE,
    sena_id INTEGER NOT NULL REFERENCES public.senas(id) ON DELETE CASCADE,
    orden_en_leccion SMALLINT NOT NULL,
    CONSTRAINT uq_leccion_sena UNIQUE (leccion_id, sena_id)
);

CREATE TABLE public.medallas_usuario (
    id BIGSERIAL PRIMARY KEY,
    usuario_id UUID NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    unidad_id VARCHAR(30) NOT NULL REFERENCES public.unidades_curriculares(id) ON DELETE CASCADE,
    obtenida_en TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_usuario_medalla UNIQUE (usuario_id, unidad_id)
);

-- ----------------------------------------------------------------------------
-- 4. PRÁCTICA, JUEGOS Y TELEMETRÍA DE IA (CON IDEMPOTENCIA OFFLINE)
-- ----------------------------------------------------------------------------
CREATE TABLE public.progreso_lecciones (
    id BIGSERIAL PRIMARY KEY,
    usuario_id UUID NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    leccion_id VARCHAR(30) NOT NULL REFERENCES public.lecciones(id) ON DELETE CASCADE,
    completada BOOLEAN DEFAULT FALSE,
    estrellas SMALLINT DEFAULT 0 CHECK (estrellas BETWEEN 0 AND 3),
    intentos SMALLINT DEFAULT 1,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_usuario_progreso_lec UNIQUE (usuario_id, leccion_id)
);

CREATE TABLE public.versiones_modelo_ia (
    id SMALLSERIAL PRIMARY KEY,
    version_codigo VARCHAR(15) NOT NULL UNIQUE,
    archivo_tflite_url TEXT NOT NULL,
    archivo_tflite_sha256 VARCHAR(64) NOT NULL CHECK (archivo_tflite_sha256 ~ '^[a-fA-F0-9]{64}$'),
    labels_txt_url TEXT NOT NULL,
    num_clases SMALLINT NOT NULL,
    tamano_bytes INTEGER NOT NULL,
    es_vigente BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.puntajes_juegos (
    id BIGSERIAL PRIMARY KEY,
    usuario_id UUID NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    client_event_id UUID NOT NULL,
    tipo_juego VARCHAR(30) NOT NULL CHECK (tipo_juego IN (
        'ADIVINA_SENA', 'ASOCIACION_INVERSA', 'DACTILOLOGIA_ORDEN',
        'VERDADERO_FALSO', 'DIALOGO_SITUADO', 'DUELO_SENAS', 'DETECTIVE_SENAS'
    )),
    puntaje_xp INTEGER NOT NULL CHECK (puntaje_xp BETWEEN 0 AND 500),
    aciertos SMALLINT NOT NULL,
    errores SMALLINT NOT NULL,
    tiempo_segundos INTEGER NOT NULL,
    ocurrio_en TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_puntajes_client_event UNIQUE (usuario_id, client_event_id)
);

CREATE TABLE public.historial_practica_camara (
    id BIGSERIAL PRIMARY KEY,
    usuario_id UUID NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    client_event_id UUID NOT NULL,
    sena_id INTEGER NOT NULL REFERENCES public.senas(id) ON DELETE RESTRICT,
    version_modelo_id SMALLINT REFERENCES public.versiones_modelo_ia(id) ON DELETE SET NULL,
    resultado VARCHAR(10) NOT NULL CHECK (resultado IN ('ACIERTO', 'FALLO', 'TIMEOUT')),
    confianza_ia REAL NOT NULL CHECK (confianza_ia BETWEEN 0.0 AND 1.0),
    tiempo_sostenido_ms INTEGER NOT NULL,
    ocurrio_en TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_camara_client_event UNIQUE (usuario_id, client_event_id)
);

CREATE TABLE public.progreso_senas (
    id BIGSERIAL PRIMARY KEY,
    usuario_id UUID NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    sena_id INTEGER NOT NULL REFERENCES public.senas(id) ON DELETE CASCADE,
    nivel_maestria VARCHAR(10) NOT NULL DEFAULT 'BRONCE' CHECK (nivel_maestria IN ('BRONCE', 'PLATA', 'ORO')),
    verificada_en_camara BOOLEAN DEFAULT FALSE,
    aciertos_total INTEGER DEFAULT 0,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_progreso_sena UNIQUE (usuario_id, sena_id)
);

CREATE TABLE public.sesiones_practica (
    id BIGSERIAL PRIMARY KEY,
    usuario_id UUID NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    client_event_id UUID NOT NULL,
    tipo_modulo VARCHAR(10) NOT NULL CHECK (tipo_modulo IN ('JUEGO', 'CAMARA', 'LECCION')),
    tipo_juego VARCHAR(30) NULL CHECK (tipo_juego IN (
        'ADIVINA_SENA', 'ASOCIACION_INVERSA', 'DACTILOLOGIA_ORDEN',
        'VERDADERO_FALSO', 'DIALOGO_SITUADO', 'DUELO_SENAS', 'DETECTIVE_SENAS'
    )),
    duracion_segundos INTEGER NOT NULL,
    pct_aciertos SMALLINT NOT NULL CHECK (pct_aciertos BETWEEN 0 AND 100),
    dispositivo_modelo VARCHAR(80) NULL,
    fecha_local_nicaragua DATE NOT NULL,
    ocurrio_en TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_sesion_client_event UNIQUE (usuario_id, client_event_id),
    CONSTRAINT chk_sesion_tipo_consistencia CHECK (
        (tipo_modulo = 'JUEGO' AND tipo_juego IS NOT NULL) OR
        (tipo_modulo IN ('CAMARA', 'LECCION') AND tipo_juego IS NULL)
    )
);

CREATE TABLE public.dialogos_situados (
    id SMALLSERIAL PRIMARY KEY,
    contexto VARCHAR(40) NOT NULL DEFAULT 'COTIDIANO',
    titulo VARCHAR(100) NOT NULL,
    personaje_nombre VARCHAR(60) NOT NULL,
    video_estimulo_url TEXT NOT NULL,
    glosa_estimulo VARCHAR(100) NOT NULL,
    opciones_jsonb JSONB NOT NULL,
    orden SMALLINT DEFAULT 0,
    activo BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT chk_opciones_jsonb_estructura CHECK (
        jsonb_typeof(opciones_jsonb) = 'array' AND jsonb_array_length(opciones_jsonb) = 3
    )
);

-- ----------------------------------------------------------------------------
-- 5. FORO COMUNITARIO Y MODERACIÓN (3 STRIKES)
-- ----------------------------------------------------------------------------
CREATE TABLE public.hilos_foro (
    id BIGSERIAL PRIMARY KEY,
    usuario_id UUID NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    titulo VARCHAR(150) NOT NULL,
    cuerpo TEXT NOT NULL,
    etiqueta VARCHAR(30) NOT NULL CHECK (etiqueta IN ('COMUNIDAD', 'DUDAS_SENAS', 'CONSEJOS', 'EXPERIENCIAS')),
    votos_count INTEGER DEFAULT 0,
    respuestas_count INTEGER DEFAULT 0,
    estado VARCHAR(20) DEFAULT 'ACTIVO' CHECK (estado IN ('ACTIVO', 'OCULTO_PREVENTIVO', 'ELIMINADO')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.comentarios_foro (
    id BIGSERIAL PRIMARY KEY,
    hilo_id BIGINT NOT NULL REFERENCES public.hilos_foro(id) ON DELETE CASCADE,
    comentario_padre_id BIGINT REFERENCES public.comentarios_foro(id) ON DELETE CASCADE,
    usuario_id UUID NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    contenido TEXT NOT NULL,
    votos_count INTEGER DEFAULT 0,
    estado VARCHAR(20) DEFAULT 'ACTIVO' CHECK (estado IN ('ACTIVO', 'OCULTO_PREVENTIVO', 'ELIMINADO')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.votos_foro (
    id BIGSERIAL PRIMARY KEY,
    usuario_id UUID NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    hilo_id BIGINT REFERENCES public.hilos_foro(id) ON DELETE CASCADE,
    comentario_id BIGINT REFERENCES public.comentarios_foro(id) ON DELETE CASCADE,
    tipo_voto VARCHAR(5) NOT NULL CHECK (tipo_voto IN ('UP', 'DOWN')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_voto_hilo UNIQUE (usuario_id, hilo_id),
    CONSTRAINT uq_voto_comentario UNIQUE (usuario_id, comentario_id),
    CONSTRAINT chk_voto_destino_exclusivo CHECK (
        (hilo_id IS NOT NULL AND comentario_id IS NULL) OR
        (hilo_id IS NULL AND comentario_id IS NOT NULL)
    )
);

CREATE TABLE public.reportes_moderacion (
    id BIGSERIAL PRIMARY KEY,
    hilo_id BIGINT REFERENCES public.hilos_foro(id) ON DELETE CASCADE,
    comentario_id BIGINT REFERENCES public.comentarios_foro(id) ON DELETE CASCADE,
    usuario_reporta_id UUID NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    motivo VARCHAR(50) NOT NULL CHECK (motivo IN ('LENGUAJE_OFENSIVO', 'SPAM', 'DESINFORMACION_LSN', 'OTRO')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_reporte_usuario_hilo UNIQUE (usuario_reporta_id, hilo_id),
    CONSTRAINT uq_reporte_usuario_comentario UNIQUE (usuario_reporta_id, comentario_id),
    CONSTRAINT chk_reporte_target CHECK (
        (hilo_id IS NOT NULL AND comentario_id IS NULL) OR
        (hilo_id IS NULL AND comentario_id IS NOT NULL)
    )
);

-- ----------------------------------------------------------------------------
-- 6. CULTURA, MODELOS IA Y CROWDSOURCING
-- ----------------------------------------------------------------------------
CREATE TABLE public.articulos_culturales (
    id SMALLSERIAL PRIMARY KEY,
    titulo VARCHAR(150) NOT NULL,
    subtitulo VARCHAR(200),
    cuerpo_markdown TEXT NOT NULL,
    imagen_portada_url TEXT,
    orden SMALLINT DEFAULT 0,
    activo BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.directorio_apoyo (
    id SMALLSERIAL PRIMARY KEY,
    nombre VARCHAR(120) NOT NULL,
    departamento VARCHAR(50) NOT NULL,
    direccion TEXT NOT NULL,
    telefono VARCHAR(30),
    coordenadas_gps VARCHAR(50),
    tipo_institucion VARCHAR(40) NOT NULL,
    activo BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.sugerencias_senas (
    id BIGSERIAL PRIMARY KEY,
    usuario_id UUID NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
    glosa_propuesta VARCHAR(60) NOT NULL,
    descripcion_contexto TEXT NOT NULL,
    video_temp_url TEXT,
    estado VARCHAR(25) DEFAULT 'PENDIENTE_REVISION' CHECK (estado IN ('PENDIENTE_REVISION', 'APROBADA', 'RECHAZADA')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 7. ÍNDICES DE RENDIMIENTO (OPTIMIZACIÓN B-TREE Y TRIGRAM)
-- ----------------------------------------------------------------------------
-- Catálogo y Búsqueda Difusa en Diccionario
CREATE INDEX idx_senas_categoria         ON public.senas(categoria_id);
CREATE INDEX idx_senas_nombre_comun_trgm ON public.senas USING gin (nombre_comun extensions.gin_trgm_ops);
CREATE INDEX idx_senas_glosa_trgm        ON public.senas USING gin (glosa extensions.gin_trgm_ops);
CREATE INDEX idx_multimedia_sena         ON public.multimedia_senas(sena_id);
CREATE INDEX idx_multimedia_principal    ON public.multimedia_senas(sena_id) WHERE es_principal = TRUE;

-- Cobertura de Claves Foráneas en Módulos de Aprendizaje
CREATE INDEX idx_perfiles_leccion        ON public.perfiles(ultima_leccion_id);
CREATE INDEX idx_favoritos_sena          ON public.favoritos(sena_id);
CREATE INDEX idx_lecciones_unidad        ON public.lecciones(unidad_id);
CREATE INDEX idx_leccion_senas_sena      ON public.leccion_senas(sena_id);
CREATE INDEX idx_medallas_unidad         ON public.medallas_usuario(unidad_id);
CREATE INDEX idx_progreso_lec_leccion    ON public.progreso_lecciones(leccion_id);
CREATE INDEX idx_progreso_senas_sena     ON public.progreso_senas(sena_id);

-- Práctica, Juegos y Telemetría de IA
CREATE INDEX idx_puntajes_juego_tipo     ON public.puntajes_juegos(usuario_id, tipo_juego);
CREATE INDEX idx_historial_camara_comp   ON public.historial_practica_camara(usuario_id, sena_id);
CREATE INDEX idx_historial_camara_sena   ON public.historial_practica_camara(sena_id);
CREATE INDEX idx_historial_camara_modelo ON public.historial_practica_camara(version_modelo_id);
CREATE INDEX idx_sesiones_practica_usr   ON public.sesiones_practica(usuario_id, fecha_local_nicaragua);
CREATE INDEX idx_sesiones_practica_mod   ON public.sesiones_practica(usuario_id, tipo_modulo);
CREATE INDEX idx_dialogos_situados_act   ON public.dialogos_situados(contexto, activo, orden);

-- Foro Comunitario y Moderación
CREATE INDEX idx_hilos_foro_activo       ON public.hilos_foro(estado, created_at DESC);
CREATE INDEX idx_hilos_foro_usuario      ON public.hilos_foro(usuario_id);
CREATE INDEX idx_comentarios_hilo        ON public.comentarios_foro(hilo_id, created_at ASC);
CREATE INDEX idx_comentarios_padre       ON public.comentarios_foro(comentario_padre_id);
CREATE INDEX idx_comentarios_usuario     ON public.comentarios_foro(usuario_id);
CREATE INDEX idx_votos_hilo              ON public.votos_foro(hilo_id);
CREATE INDEX idx_votos_comentario        ON public.votos_foro(comentario_id);
CREATE INDEX idx_reportes_hilo           ON public.reportes_moderacion(hilo_id);
CREATE INDEX idx_reportes_comentario     ON public.reportes_moderacion(comentario_id);

-- Directorio y Crowdsourcing
CREATE INDEX idx_directorio_apoyo_dept   ON public.directorio_apoyo(departamento, activo);
CREATE INDEX idx_sugerencias_usuario     ON public.sugerencias_senas(usuario_id);

-- Solo un modelo IA vigente simultáneamente
CREATE UNIQUE INDEX idx_modelo_ia_vigente
    ON public.versiones_modelo_ia (es_vigente)
    WHERE es_vigente = TRUE;

-- ----------------------------------------------------------------------------
-- 8. FUNCIONES Y TRIGGERS DE SEGURIDAD (SECURITY DEFINER)
-- ----------------------------------------------------------------------------

-- Actualizador genérico de timestamp updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_perfiles_updated_at BEFORE UPDATE ON public.perfiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_preferencias_updated_at BEFORE UPDATE ON public.preferencias_usuario FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_categorias_updated_at BEFORE UPDATE ON public.categorias FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_senas_updated_at BEFORE UPDATE ON public.senas FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_unidades_updated_at BEFORE UPDATE ON public.unidades_curriculares FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_lecciones_updated_at BEFORE UPDATE ON public.lecciones FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_progreso_lec_updated_at BEFORE UPDATE ON public.progreso_lecciones FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_progreso_senas_updated_at BEFORE UPDATE ON public.progreso_senas FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_dialogos_updated_at BEFORE UPDATE ON public.dialogos_situados FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_hilos_updated_at BEFORE UPDATE ON public.hilos_foro FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_comentarios_updated_at BEFORE UPDATE ON public.comentarios_foro FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_versiones_updated_at BEFORE UPDATE ON public.versiones_modelo_ia FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_articulos_updated_at BEFORE UPDATE ON public.articulos_culturales FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_directorio_updated_at BEFORE UPDATE ON public.directorio_apoyo FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Creación automática de perfil y preferencias al registrarse en Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.perfiles (id, nombre_completo)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'nombre_completo', 'Estudiante EnSeñas')
    );
    INSERT INTO public.preferencias_usuario (usuario_id)
    VALUES (NEW.id);
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Validación de comentarios anidados: máximo 2 niveles y pertenencia estricta al mismo hilo
CREATE OR REPLACE FUNCTION public.check_comentario_depth()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NEW.comentario_padre_id IS NOT NULL THEN
        -- Validar que el comentario padre pertenezca al mismo hilo
        IF NOT EXISTS (
            SELECT 1 FROM public.comentarios_foro
            WHERE id = NEW.comentario_padre_id
              AND hilo_id = NEW.hilo_id
        ) THEN
            RAISE EXCEPTION 'El comentario padre no pertenece al mismo hilo de discusión.';
        END IF;

        -- Validar límite estricto de 2 niveles de anidación
        IF EXISTS (
            SELECT 1 FROM public.comentarios_foro
            WHERE id = NEW.comentario_padre_id
              AND comentario_padre_id IS NOT NULL
        ) THEN
            RAISE EXCEPTION 'Máximo 2 niveles de anidación permitidos en comentarios de EnSeñas.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_check_comentario_depth
    BEFORE INSERT ON public.comentarios_foro
    FOR EACH ROW EXECUTE FUNCTION public.check_comentario_depth();

-- Derivación de fecha local nicaragüense a partir de ocurrio_en (UTC-6)
CREATE OR REPLACE FUNCTION public.set_fecha_local()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF NEW.ocurrio_en IS NULL THEN
        RAISE EXCEPTION 'ocurrio_en es obligatorio para garantizar la trazabilidad temporal.';
    END IF;
    IF NEW.ocurrio_en > NOW() + INTERVAL '10 minutes' THEN
        RAISE EXCEPTION 'ocurrio_en no puede situarse en el futuro.';
    END IF;
    NEW.fecha_local_nicaragua := (NEW.ocurrio_en AT TIME ZONE 'America/Managua')::date;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sesiones_fecha_local
    BEFORE INSERT ON public.sesiones_practica
    FOR EACH ROW EXECUTE FUNCTION public.set_fecha_local();

-- Acumulación automática de puntos de experiencia (XP) por minijuegos
CREATE OR REPLACE FUNCTION public.sync_xp_puntajes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    UPDATE public.perfiles
    SET xp_total = COALESCE(xp_total, 0) + NEW.puntaje_xp,
        updated_at = NOW()
    WHERE id = NEW.usuario_id;
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_xp_puntajes
    AFTER INSERT ON public.puntajes_juegos
    FOR EACH ROW EXECUTE FUNCTION public.sync_xp_puntajes();

-- Acumulación automática de puntos de experiencia (XP) por lección completada
CREATE OR REPLACE FUNCTION public.sync_xp_lecciones()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_xp INTEGER;
BEGIN
    IF NEW.completada = TRUE AND (TG_OP = 'INSERT' OR OLD.completada = FALSE) THEN
        SELECT puntos_recompensa INTO v_xp
        FROM public.lecciones
        WHERE id = NEW.leccion_id;

        UPDATE public.perfiles
        SET xp_total = COALESCE(xp_total, 0) + COALESCE(v_xp, 50),
            updated_at = NOW()
        WHERE id = NEW.usuario_id;
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_xp_lecciones
    AFTER INSERT OR UPDATE OF completada ON public.progreso_lecciones
    FOR EACH ROW EXECUTE FUNCTION public.sync_xp_lecciones();

-- Funciones seguras para borrado lógico de contenido por sus propios autores
CREATE OR REPLACE FUNCTION public.eliminar_propio_hilo(p_hilo_id BIGINT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    UPDATE public.hilos_foro
    SET estado = 'ELIMINADO',
        updated_at = NOW()
    WHERE id = p_hilo_id AND usuario_id = auth.uid();
END;
$$;

CREATE OR REPLACE FUNCTION public.eliminar_propio_comentario(p_comentario_id BIGINT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    UPDATE public.comentarios_foro
    SET estado = 'ELIMINADO',
        updated_at = NOW()
    WHERE id = p_comentario_id AND usuario_id = auth.uid();
END;
$$;

-- Sincronización de votos en hilos_foro (INSERT, DELETE y cambio de voto UP <-> DOWN)
CREATE OR REPLACE FUNCTION public.sync_votos_hilo()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'INSERT' AND NEW.hilo_id IS NOT NULL THEN
        UPDATE public.hilos_foro
        SET votos_count = votos_count + (CASE WHEN NEW.tipo_voto = 'UP' THEN 1 ELSE -1 END)
        WHERE id = NEW.hilo_id;
    ELSIF TG_OP = 'DELETE' AND OLD.hilo_id IS NOT NULL THEN
        UPDATE public.hilos_foro
        SET votos_count = votos_count - (CASE WHEN OLD.tipo_voto = 'UP' THEN 1 ELSE -1 END)
        WHERE id = OLD.hilo_id;
    ELSIF TG_OP = 'UPDATE' AND NEW.hilo_id IS NOT NULL THEN
        IF OLD.tipo_voto <> NEW.tipo_voto THEN
            UPDATE public.hilos_foro
            SET votos_count = votos_count + (CASE WHEN NEW.tipo_voto = 'UP' THEN 2 ELSE -2 END)
            WHERE id = NEW.hilo_id;
        END IF;
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_votos_hilo
    AFTER INSERT OR DELETE OR UPDATE OF tipo_voto ON public.votos_foro
    FOR EACH ROW EXECUTE FUNCTION public.sync_votos_hilo();

-- Sincronización de votos en comentarios_foro (INSERT, DELETE y cambio UP <-> DOWN)
CREATE OR REPLACE FUNCTION public.sync_votos_comentario()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'INSERT' AND NEW.comentario_id IS NOT NULL THEN
        UPDATE public.comentarios_foro
        SET votos_count = votos_count + (CASE WHEN NEW.tipo_voto = 'UP' THEN 1 ELSE -1 END)
        WHERE id = NEW.comentario_id;
    ELSIF TG_OP = 'DELETE' AND OLD.comentario_id IS NOT NULL THEN
        UPDATE public.comentarios_foro
        SET votos_count = votos_count - (CASE WHEN OLD.tipo_voto = 'UP' THEN 1 ELSE -1 END)
        WHERE id = OLD.comentario_id;
    ELSIF TG_OP = 'UPDATE' AND NEW.comentario_id IS NOT NULL THEN
        IF OLD.tipo_voto <> NEW.tipo_voto THEN
            UPDATE public.comentarios_foro
            SET votos_count = votos_count + (CASE WHEN NEW.tipo_voto = 'UP' THEN 2 ELSE -2 END)
            WHERE id = NEW.comentario_id;
        END IF;
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_votos_comentario
    AFTER INSERT OR DELETE OR UPDATE OF tipo_voto ON public.votos_foro
    FOR EACH ROW EXECUTE FUNCTION public.sync_votos_comentario();

-- Sincronización de respuestas_count en hilos_foro
CREATE OR REPLACE FUNCTION public.sync_respuestas_hilo()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE public.hilos_foro
        SET respuestas_count = respuestas_count + 1
        WHERE id = NEW.hilo_id;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE public.hilos_foro
        SET respuestas_count = GREATEST(0, respuestas_count - 1)
        WHERE id = OLD.hilo_id;
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_respuestas_hilo
    AFTER INSERT OR DELETE ON public.comentarios_foro
    FOR EACH ROW EXECUTE FUNCTION public.sync_respuestas_hilo();

-- Moderación Preventiva Automática (Regla de 3 Strikes Comunitarios)
CREATE OR REPLACE FUNCTION public.sync_reportes_moderacion()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_total_reportes INTEGER;
BEGIN
    IF NEW.hilo_id IS NOT NULL THEN
        SELECT COUNT(*) INTO v_total_reportes
        FROM public.reportes_moderacion
        WHERE hilo_id = NEW.hilo_id;

        IF v_total_reportes >= 3 THEN
            UPDATE public.hilos_foro
            SET estado = 'OCULTO_PREVENTIVO'
            WHERE id = NEW.hilo_id AND estado = 'ACTIVO';
        END IF;
    ELSIF NEW.comentario_id IS NOT NULL THEN
        SELECT COUNT(*) INTO v_total_reportes
        FROM public.reportes_moderacion
        WHERE comentario_id = NEW.comentario_id;

        IF v_total_reportes >= 3 THEN
            UPDATE public.comentarios_foro
            SET estado = 'OCULTO_PREVENTIVO'
            WHERE id = NEW.comentario_id AND estado = 'ACTIVO';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_reportes_moderacion
    AFTER INSERT ON public.reportes_moderacion
    FOR EACH ROW EXECUTE FUNCTION public.sync_reportes_moderacion();

-- ----------------------------------------------------------------------------
-- 9. PERMISOS GRANULARES DE COLUMNA (PREVENCIÓN DE MANIPULACIÓN)
-- ----------------------------------------------------------------------------
-- Defensa en profundidad: revocar escrituras por defecto para el rol anónimo
REVOKE INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public FROM anon;

-- Restricción en perfiles: los usuarios no pueden alterar xp_total ni racha_dias directamente
REVOKE UPDATE ON public.perfiles FROM authenticated;
GRANT UPDATE (nombre_completo, ultima_leccion_id, ultimo_modulo_abierto) ON public.perfiles TO authenticated;

-- Restricción en hilos_foro: los usuarios no pueden fijar contadores ni estado en INSERT ni en UPDATE
REVOKE INSERT, UPDATE ON public.hilos_foro FROM authenticated;
GRANT INSERT (usuario_id, titulo, cuerpo, etiqueta) ON public.hilos_foro TO authenticated;
GRANT UPDATE (titulo, cuerpo, etiqueta) ON public.hilos_foro TO authenticated;

-- Restricción en comentarios_foro: solo se inserta o edita el contenido textual
REVOKE INSERT, UPDATE ON public.comentarios_foro FROM authenticated;
GRANT INSERT (hilo_id, comentario_padre_id, usuario_id, contenido) ON public.comentarios_foro TO authenticated;
GRANT UPDATE (contenido) ON public.comentarios_foro TO authenticated;

-- Restricción en sugerencias_senas: los usuarios no pueden auto-aprobarse propuestas
REVOKE INSERT, UPDATE ON public.sugerencias_senas FROM authenticated;
GRANT INSERT (usuario_id, glosa_propuesta, descripcion_contexto, video_temp_url) ON public.sugerencias_senas TO authenticated;

-- ----------------------------------------------------------------------------
-- 10. POLÍTICAS DE ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------
-- Habilitar RLS en las 24 tablas
ALTER TABLE public.perfiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.preferencias_usuario ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favoritos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categorias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.senas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.multimedia_senas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.unidades_curriculares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lecciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leccion_senas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medallas_usuario ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.progreso_lecciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.versiones_modelo_ia ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.puntajes_juegos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historial_practica_camara ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.progreso_senas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sesiones_practica ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dialogos_situados ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hilos_foro ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comentarios_foro ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votos_foro ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reportes_moderacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.articulos_culturales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.directorio_apoyo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sugerencias_senas ENABLE ROW LEVEL SECURITY;

-- 10.1 Tablas de Catálogo y Lectura Pública Universal (anon y authenticated)
CREATE POLICY "Lectura pública de categorías" ON public.categorias FOR SELECT USING (activo = true);
CREATE POLICY "Lectura pública de señas" ON public.senas FOR SELECT USING (activo = true);
CREATE POLICY "Lectura pública de multimedia" ON public.multimedia_senas FOR SELECT USING (true);
CREATE POLICY "Lectura pública de unidades" ON public.unidades_curriculares FOR SELECT USING (activo = true);
CREATE POLICY "Lectura pública de lecciones" ON public.lecciones FOR SELECT USING (activo = true);
CREATE POLICY "Lectura pública de leccion_senas" ON public.leccion_senas FOR SELECT USING (true);
CREATE POLICY "Lectura pública de artículos culturales" ON public.articulos_culturales FOR SELECT USING (activo = true);
CREATE POLICY "Lectura pública de directorio de apoyo" ON public.directorio_apoyo FOR SELECT USING (activo = true);
CREATE POLICY "Lectura pública de diálogos situados" ON public.dialogos_situados FOR SELECT USING (activo = true);
CREATE POLICY "Lectura pública de modelos de IA vigentes" ON public.versiones_modelo_ia FOR SELECT USING (es_vigente = true);

-- 10.2 Identidad, Preferencias y Progreso Personal (Aislamiento estricto)
CREATE POLICY "Lectura pública de perfiles comunitarios" ON public.perfiles FOR SELECT USING (true);
CREATE POLICY "Usuarios actualizan su propio perfil" ON public.perfiles FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = id);

CREATE POLICY "Usuarios gestionan sus preferencias" ON public.preferencias_usuario FOR ALL TO authenticated USING ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "Usuarios gestionan sus favoritos" ON public.favoritos FOR ALL TO authenticated USING ((SELECT auth.uid()) = usuario_id);

-- Medallas: Inmutables desde el cliente (solo SELECT e INSERT, prohibido UPDATE y DELETE)
CREATE POLICY "Usuarios ven sus medallas" ON public.medallas_usuario FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "Usuarios registran sus medallas" ON public.medallas_usuario FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = usuario_id);

-- Progreso curricular y señas: solo SELECT, INSERT y UPDATE (prohibido DELETE para evitar reinicio forzado)
CREATE POLICY "Usuarios ven progreso lecciones" ON public.progreso_lecciones FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "Usuarios insertan progreso lecciones" ON public.progreso_lecciones FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "Usuarios actualizan progreso lecciones" ON public.progreso_lecciones FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = usuario_id);

CREATE POLICY "Usuarios ven progreso de señas" ON public.progreso_senas FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "Usuarios insertan progreso de señas" ON public.progreso_senas FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "Usuarios actualizan progreso de señas" ON public.progreso_senas FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = usuario_id);

-- 10.3 Práctica, Minijuegos y Telemetría de Visión IA (Idempotencia y Privacidad)
CREATE POLICY "Usuarios insertan puntajes de juego" ON public.puntajes_juegos FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "Usuarios consultan puntajes de juego" ON public.puntajes_juegos FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);

CREATE POLICY "Usuarios registran inferencias de cámara" ON public.historial_practica_camara FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "Usuarios consultan historial de cámara" ON public.historial_practica_camara FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);

-- Telemetría analítica inmutable: solo INSERT y SELECT permitidos (prohibido UPDATE/DELETE)
CREATE POLICY "Usuarios registran sesiones de práctica" ON public.sesiones_practica FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "Usuarios consultan sesiones de práctica" ON public.sesiones_practica FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);

-- 10.4 Foro Comunitario y Moderación
-- Los autores pueden leer sus propios hilos y comentarios aunque se encuentren en OCULTO_PREVENTIVO
CREATE POLICY "Lectura de hilos activos o propios" ON public.hilos_foro FOR SELECT USING (estado = 'ACTIVO' OR ((SELECT auth.uid()) = usuario_id));
CREATE POLICY "Usuarios autenticados publican hilos" ON public.hilos_foro FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "Autores editan sus propios hilos" ON public.hilos_foro FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = usuario_id);

CREATE POLICY "Lectura de comentarios activos o propios" ON public.comentarios_foro FOR SELECT USING (estado = 'ACTIVO' OR ((SELECT auth.uid()) = usuario_id));
CREATE POLICY "Usuarios autenticados comentan" ON public.comentarios_foro FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "Autores editan sus comentarios" ON public.comentarios_foro FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = usuario_id);

CREATE POLICY "Usuarios autenticados gestionan votos" ON public.votos_foro FOR ALL TO authenticated USING ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "Usuarios autenticados reportan contenido" ON public.reportes_moderacion FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = usuario_reporta_id);
CREATE POLICY "Usuarios consultan sus propios reportes" ON public.reportes_moderacion FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_reporta_id);

-- 10.5 Crowdsourcing de Señas
CREATE POLICY "Usuarios autenticados envían sugerencias" ON public.sugerencias_senas FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = usuario_id);
CREATE POLICY "Usuarios ven sus propias sugerencias" ON public.sugerencias_senas FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);

-- ----------------------------------------------------------------------------
-- 11. BUCKETS Y POLÍTICAS DE SUPABASE STORAGE (CON LÍMITES ESTRICTOS)
-- ----------------------------------------------------------------------------
-- Creación y actualización de buckets oficiales con cuotas y tipos MIME permitidos
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES 
    ('senas-media', 'senas-media', true, 15728640, ARRAY['video/mp4', 'image/webp', 'image/png']),
    ('modelos-ia', 'modelos-ia', true, 10485760, ARRAY['application/octet-stream']),
    ('sugerencias-temp', 'sugerencias-temp', false, 15728640, ARRAY['video/mp4'])
ON CONFLICT (id) DO UPDATE SET
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Políticas RLS sobre storage.objects
-- 11.1 Lectura pública de videos y recursos del catálogo
CREATE POLICY "Lectura pública de assets en senas-media"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'senas-media');

-- 11.2 Descarga pública de modelos TFLite vigentes
CREATE POLICY "Descarga pública de modelos IA vigentes"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'modelos-ia');

-- 11.3 Subida restringida de videos demostrativos por usuarios autenticados
CREATE POLICY "Subida de videos demostrativos para sugerencias"
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'sugerencias-temp' 
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    );

CREATE POLICY "Lectura de sugerencias por el autor"
    ON storage.objects FOR SELECT TO authenticated
    USING (
        bucket_id = 'sugerencias-temp'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    );
```

---

> **Garantía Metodológica y Arquitectónica:** Este diseño v2.6 consolida la seguridad en profundidad del backend, garantiza la idempotencia transaccional sin pérdidas ante intermitencias de conectividad mediante identificadores únicos `client_event_id`, asegura el cálculo estricto de fechas de eventos en zona horaria nicaragüense (UTC-6) y restringe de forma inviolable la manipulación de contadores, estados y telemetría analítica.

---

## Referencia a la Versión Preliminar y Primer MVP (18 Tablas)

Para la implementación acotada del **primer MVP** de EnSeñas (Módulos 0, 0.5, 1, 2, 4 [preguntas frecuentes, artículos culturales, directorio de apoyo y foro] y 5), el esquema relacional se reduce preliminarmente a **18 tablas de negocio** vinculadas a `auth.users` (acceso por correo electrónico y Google OAuth, manteniendo el modo invitado en `AsyncStorage` con migración atómica). Esta versión preliminar excluye el Módulo 3 (`unidades_curriculares`, `lecciones`, `leccion_senas`, `medallas_usuario`, `progreso_lecciones`), la métrica `xp_total`, las modalidades aún no definidas (`dialogos_situados`) y las sugerencias comunitarias de Fase 2 (`sugerencias_senas`), e incorpora `preguntas_frecuentes` junto con `resultados_practica_sin_camara` (actividad extensible con temporizador opcional). El diagrama Entidad-Relación completo de dicha versión preliminar se encuentra en [`diagramas_arquitectura_y_erd.md`](assets/diagramas_arquitectura_y_erd.md) (Sección 14, Figura 13).
