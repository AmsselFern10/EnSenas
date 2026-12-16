# Especificación de Requerimientos Funcionales, No Funcionales y Técnicos — EnSeñas (Primer MVP)

**Proyecto:** *EnSeñas* — Aplicación móvil para el aprendizaje del Lenguaje de Señas Nicaragüense (LSN)  
**Versión:** 1.1 — Diciembre 2026 (Alineado al alcance canónico del Primer MVP y BD v3.1)

---

## 1. Propósito, Alcance y Criterios de Viabilidad

*EnSeñas* es una **aplicación móvil Android orientada al aprendizaje formativo inicial y la práctica interactiva del Lenguaje de Señas Nicaragüense (LSN)** para personas oyentes que desean iniciar su aprendizaje. **No es un traductor ni un intérprete automático** en tiempo real: la visión por computadora opera exclusivamente como un **mecanismo de verificación y retroalimentación didáctica** en memoria sobre las **5 categorías habilitadas en cámara** del repertorio inicial (`Alfabeto`, `Números`, `Saludos y normas de cortesía`, `Estados y emociones`, `Colores`), dentro de un diccionario de **10 categorías canónicas**.

Los requerimientos aquí definidos son **viables, medibles y acotados** a lo que puede construirse, probarse y defenderse bajo restricción de hardware Android de gama de entrada/media, operación **100 % sin conexión (*Offline-First*)** en las funciones de aprendizaje y respaldo/servicios en línea en **Supabase** (Foro comunitario, sincronización y Tutor LSN online sin historial en BD).

---

## 2. Requerimientos Funcionales (`RF`)

| ID | Módulo | Prioridad | Requerimiento funcional | Criterio de verificación medible |
|---|---|---|---|---|
| **RF-01** | M0 Acceso | Obligatorio MVP | Pantalla *Splash* breve seguida de un *Onboarding* de 3 láminas con botón **«Saltar»** (`@onboarding_seen`), omitido automáticamente en aperturas posteriores. | Primer arranque $\le 2.0\text{ s}$; al pulsar *Saltar* o completar las 3 láminas, no vuelve a mostrarse al reabrir. |
| **RF-02** | M0 Acceso | Obligatorio MVP | Acceso inmediato en **Modo Invitado** a un toque (100 % sin conexión, generando UUID v4 local en `@ensenas_user_session`), sin formularios obligatorios. | Funciona en modo avión completo y redirige sin pantallas vacías (*Zero Dead Screens*). |
| **RF-03** | M0 Acceso | Obligatorio MVP | Registro, inicio de sesión y **recuperación de contraseña («¿Olvidó su contraseña?»)** mediante correo electrónico, además de inicio de sesión activo con **Google OAuth** contra Supabase Auth (`0.3B`/`0.3C`) con validación inline accesible. | Crea usuario en `auth.users`, dispara `handle_new_user()` (`perfiles` + `preferencias_usuario`) y resguarda JWT en `SecureStore`. |
| **RF-04** | M0 / M5 | Obligatorio MVP | Migración idempotente del progreso local del invitado (sesiones, intentos, favoritos y preferencias) al vincular una cuenta registrada. | Al llamar `sincronizar_sesion()`, todos los eventos en `@offline_sync_queue` suben sin duplicarse y la cola local se limpia solo tras respuesta `200`. |
| **RF-05** | M0.5 Shell | Obligatorio MVP | Barra de navegación inferior fija de **5 pestañas** (`Inicio`, `Diccionario`, `Practicar`, `Comunidad`, `Perfil`) con transición instantánea (`0 ms`) y retorno inteligente de tecla *Atrás* a `Inicio`. | Etiquetas visibles sin truncamiento (`numberOfLines={1}`) desde `320 dp` hasta `430 dp`. |
| **RF-06** | M1 Inicio | Obligatorio MVP | Pantalla de Inicio contextual con saludo, estado sin conexión, racha diaria (hora UTC-6), progreso de la categoría activa (*X de Y dominadas*), tarjeta **Seña del día** (hoja rápida) y 4 accesos directos (incluyendo los 6 minijuegos). | `Seña del día` se calcula determinísticamente por fecha local sin internet; ningún contador aparece vacío en primera apertura. |
| **RF-07** | M2 Diccionario | Obligatorio MVP | Índice de **10 categorías canónicas** (*Alfabeto, Números, Saludos y normas de cortesía, Estados y emociones, Colores, Configuración de mano, Familia, Lugares y orientación, Transporte, Aula y clases*) en cuadrícula de 2 columnas con píldoras de filtro (*Todas*, *Favoritas*, *Básicas*, *Interacción*, *Entorno*) y buscador local en tiempo real insensible a tildes y mayúsculas. | Búsqueda y filtrado responden en `< 100 ms` en `0 ms` de red sobre `@dictionary_cache`. |
| **RF-08** | M2 Diccionario | Obligatorio MVP | Listado interior por categoría con glosa en MAYÚSCULAS sostenidas, botón de favorito (`favoritos` / `@favorites_cache`) y acceso directo a verificación en cámara **únicamente cuando `soporta_camara = true`** (en las 5 categorías habilitadas). | El favorito persiste tras reiniciar la aplicación y se sincroniza bidireccionalmente cuando hay cuenta y red; las señas sin soporte de cámara ocultan el acceso directo. |
| **RF-09** | M2 Diccionario | Obligatorio MVP | Ficha detallada de seña (`1.3`) con glosa, los **4 parámetros articulatorios de Stokoe**, **definición**, **ejemplo de uso (`contexto_uso`)**, **advertencia (`advertencia`, opcional)**, tira desplazable de $N$ recursos (`Video 1/2`, `Avatar 1/2` Blender, `IMAGEN`), etiqueta *«Ilustración referencial»* cuando `es_referencial = true`, velocidad `1.0x / 0.5x` y visor en pantalla completa (`1.3B`). | Reproduce clips cacheados en `0 ms`; si un video no está descargado y no hay red, muestra respaldo empaquetado sin errores. |
| **RF-10** | M3 Hub | Obligatorio MVP | Hub de Práctica con `SegmentedControl` (*Actividades* \| *Lecciones · Pronto*), acceso a Cámara IA (**Por categoría** en las 5 categorías habilitadas y **Deletrear palabras**, sin Modo Libre en MVP 1) y selector de los **6 minijuegos**. La pestaña *Lecciones* muestra vista previa no bloqueante redirigiendo a *Actividades* (Fase 2). | Ningún toque en *Lecciones* produce error ni pantalla vacía; el modal de categoría solo lista las 5 categorías con `soporta_camara = true`. |
| **RF-11** | M3A Juegos | Obligatorio MVP | Selector pre-partida (`2.1`) para elegir categoría, general o *Favoritas*, longitud de ronda (`5` o `10` preguntas) y **temporizador opcional (`con_temporizador`, aplicable a los 6 minijuegos)**, con aviso no bloqueante si *Favoritas* tiene menos señas que el mínimo del modo. | Permite completar la ronda en modo avión usando `@dictionary_cache` y registra `con_temporizador` en `sesiones_practica`. |
| **RF-12** | M3A Juegos | Obligatorio MVP | **6 minijuegos sin cámara del Primer MVP** (*Adivina la seña*, *Asociación inversa*, *Verdadero o falso*, *Encuentra el par* [3 pares con `IMAGEN` para 60 FPS], *Encuentra el diferente* y *Dactilología* con fichas táctiles $\ge 56\text{ dp}$ sin teclado virtual), todos con temporizador opcional, sin puntos XP, sin vidas limitadas y con salida anticipada confirmada inline. | Cada partida genera una fila `sesiones_practica` (con `con_temporizador`) y `N` filas `intentos_sena` en `@offline_sync_queue`. |
| **RF-13** | M3B Deletreo | Obligatorio MVP | **Deletrear palabras con cámara (`CAMARA_DELETREO`)** que valida letra por letra una palabra objetivo usando el clasificador local de dactilología sobre los `21` *landmarks*. | Registra la sesión bajo `CAMARA_DELETREO` e `intentos_sena` por letra evaluada sin requerir internet. |
| **RF-14** | M3A Resumen | Obligatorio MVP | Pantalla de resumen (`2.3`) con aciertos, exactitud (`%`), lista formativa *«Señas para repasar hoy»* alimentada por `@failed_signs_queue` y salto directo a Cámara IA (cuando la seña tiene `soporta_camara = true`). | Los fallos nunca descuentan puntaje y alimentan la cola local de repaso. |
| **RF-15** | M3B Cámara IA | Obligatorio MVP | Cámara didáctica frontal (`2.4`, superficie fija `#0B1120`) con extracción local de 21 *landmarks* (MediaPipe Hands) e inferencia `.tflite` (`Fast TFLite`) en memoria (`104` estático / `(30, 93)` dinámico `Conv1D + GRU`) para verificar la seña objetivo en las 5 categorías habilitadas. | Opera 100 % sin conexión, con `< 2 ms` (estática) o `< 6 ms` (dinámica) de inferencia TFLite. |
| **RF-16** | M3B Cámara IA | Obligatorio MVP | Anillo radial de estabilidad (`StabilityRing`) que confirma el acierto al sostener confianza $\ge 85\%$ (con suavizado EMA y margen $\ge 0.15$) durante `camera_hold_time_ms` (`1000 / 1500 / 2000 ms`), con tolerancia a micro-cortes de `1–2` frames. | Emite retroalimentación multicanal (color verde `#22C55E` + ícono + texto + `Haptics` + audio) y registra `intentos_sena`. |
| **RF-17** | M3B Cámara IA | Obligatorio MVP | Alertas preventivas no punitivas en Ámbar (`#F59E0B`) ante baja iluminación, mano muy lejana, mano recortada en bordes o pérdida de mano (`> 500 ms`), más pantalla recuperable si el permiso `CAMERA` es denegado. | Nunca penaliza al usuario ni registra `FALLO` por condiciones ambientales. |
| **RF-18** | M4 Cultura | Obligatorio MVP | Lector editorial sin conexión (`4.1`) con apartados de historia del LSN, Ley N.° 675, Ley N.° 763, mitos y realidades y decálogo de convivencia. | Disponible al 100 % desde caché/paquete local con escalado tipográfico completo. |
| **RF-19** | M4 Cultura | Obligatorio MVP | **Quiz cultural corto por cada apartado** (`quiz_jsonb`, 3–5 preguntas con retroalimentación inmediata al cierre de cada artículo), persistiendo avance únicamente en `@cultural_quiz_progress`. | El resultado del quiz **nunca** escribe en `intentos_sena` ni altera *«Señas dominadas»*. |
| **RF-20** | M4 Mapa | Obligatorio MVP | Mapa vectorial ligero local (`react-native-svg`) con pines seleccionables leídos de `directorio_apoyo` (`latitud`, `longitud`), ficha de institución y botones nativos (*Abrir en Google Maps*, *Llamar*, *Copiar dirección*). | Funciona sin conexión y sin SDK de mapas externo; `Abrir mapas` lanza Google Maps nativo vía `Linking`. |
| **RF-21** | M4 Tutor y Recursos | Obligatorio MVP | Pestaña combinada **Tutor y Recursos** que reúne: (a) **Tutor LSN (Chatbot online sin historial en BD)** conectado vía Supabase Edge Function + RAG sobre fuentes verificadas (`senas`, `articulos_culturales`, `directorio_apoyo`, `preguntas_frecuentes`) con tarjetas tocables hacia el Diccionario/Cámara y aviso explícito de que requiere internet; (b) acceso a FAQ base offline (`@faq_local`); y (c) biblioteca de **Recursos** (`public.recursos` + bucket `'recursos'`, PDFs empaquetados localmente y archivos descargables). | El Tutor LSN no guarda historial en BD y muestra aviso amable sin conexión; los recursos locales y FAQ permanecen accesibles offline. |
| **RF-22** | M4 Foro | Obligatorio MVP | Foro comunitario con lectura abierta (online o caché `@forum_recent_cache` con banner offline), publicación de hilos, comentarios anidados hasta 2 niveles, votos (`▲`/`▼`) y eliminación lógica propia. | Invitados en modo *Solo lectura* reciben modal informativo amable al intentar publicar, comentar o votar. |
| **RF-23** | M4 Moderación | Obligatorio MVP | Reporte comunitario por hilo/comentario (prohibido autorreporte o doble reporte por el mismo usuario) con ocultamiento preventivo automático al **3.er reporte independiente** (`OCULTO_PREVENTIVO`). | Al tercer reporte de cuentas distintas, el contenido desaparece para terceros y solo sigue visible para su autor. |
| **RF-24** | M5 Perfil | Obligatorio MVP | Panel de perfil (`5.0`) con alias, banner voluntario de vinculación para invitados, **3 métricas reales** (`resumen_perfil()`: **señas dominadas**, **racha activa UTC-6** y **tiempo dedicado**) y cierre de sesión confirmado en 2 pasos. | Consultar el diccionario **no** incrementa *Señas dominadas*; las métricas provienen de `intentos_sena` / `sesiones_practica`. |
| **RF-25** | M5 Ajustes | Obligatorio MVP | Pantalla de ajustes (`5.1`) con control en vivo de: parámetros de cámara (`espejo`, `silueta guía`, `malla 21 puntos`, `tiempo del anillo`), **tema** (`Sistema / Claro / Oscuro`), **tamaño de texto** (`Normal / Grande / Extra`), **alto contraste**, háptica, sonido y recordatorio local (`6:30 p. m.`). | Todo cambio visual impacta la interfaz al instante y se respalda en `@app_preferences` (y `preferencias_usuario` si hay cuenta). |
| **RF-26** | M5 Caché | Obligatorio MVP | Gestión explícita de almacenamiento sin conexión: visualización de uso frente a cuota de `80 MB`, descarga voluntaria de paquete de videos y vaciado seguro de caché conservando intacto el progreso local. | Vaciar caché libera espacio en `Expo FileSystem` sin borrar `@practice_stats`, `@favorites_cache` ni `@offline_sync_queue`. |
| **RF-27** | Transversal | Obligatorio MVP | Sincronización incremental de catálogos por `updated_at` (con soporte de *tombstones* `activo = false`), actualización remota segura de `.tflite` verificando `modelo_sha256` y `contract_version`, y drenaje automático de `@offline_sync_queue` al recuperar red. | Si el hash SHA-256 no coincide o `contract_version` es incompatible, descarta la descarga y conserva el modelo anterior. |

---

## 3. Requerimientos No Funcionales (`RNF`)

| ID | Atributo | Requerimiento medible |
|---|---|---|
| **RNF-01** | **Fluidez UI** | Transiciones de interfaz y microinteracciones ejecutadas en el hilo nativo (`Reanimated`) a **`60 FPS`** estables en Android de gama media/entrada (`2–3 GB` RAM), con cambio entre pestañas inferiores en `0 ms`. |
| **RNF-02** | **Latencia Edge AI** | Captura frontal regulada a `480p @ 20–24 FPS` con inferencia `.tflite` **`< 2 ms`** (estático) y **`< 6 ms`** (dinámico) sin bloquear la interfaz ni provocar sobrecalentamiento sostenido. |
| **RNF-03** | **Disponibilidad *Offline-First*** | El `100 %` de consulta del diccionario, 6 juegos sin cámara, cámara de verificación (5 categorías + deletreo), cultura, quiz, mapa vectorial, FAQ, recursos empaquetados y perfil local debe responder en **`0 ms` sin conexión** a internet. Solo el Foro en vivo, la sincronización y el Tutor LSN requieren conectividad. |
| **RNF-04** | **Huella de almacenamiento** | Caché de videos en disco acotada estrictamente a **`80 MB`** mediante política de reemplazo **LRU**; artefactos `.tflite` cuantizados en `Float16` con peso $\le 500\text{ KB}$ (estático) / $\le 850\text{ KB}$ (dinámico) y sin dependencias `Flex Delegate` (`+25–40 MB`). |
| **RNF-05** | **Privacidad biométrica** | Prohibido grabar, guardar en disco o transmitir a la nube fotografías, clips de video o vectores crudos de *landmarks* de los usuarios desde la cámara frontal. Solo se sincronizan métricas numéricas de intentos (`resultado`, `confianza_ia`, `tiempo_ms`). El Tutor LSN tampoco almacena historial conversacional en BD. |
| **RNF-06** | **Seguridad de datos** | `100 %` de las tablas en Supabase (`18/18`) con **RLS** habilitado, privilegios por columna (`GRANT`), funciones `SECURITY DEFINER` con `search_path = ''`, credenciales JWT exclusivamente en `Expo SecureStore` (Android Keystore) y rechazo de modelos `.tflite` sin firma SHA-256 válida. |
| **RNF-07** | **Accesibilidad (WCAG 2.2 AA)** | Contraste mínimo `4.5:1` en texto normal y `3:1` en gráficos, áreas táctiles $\ge 48 \times 48\text{ dp}$, retroalimentación **multicanal** (color + ícono + texto), escalado tipográfico óptico amortiguado (`1.0× / 1.12× / 1.20×`), modo Alto Contraste y respeto a `useReducedMotion()`. |
| **RNF-08** | **Usabilidad y diseño DUA** | Redimensionado continuo sin desbordamientos de `320 × 640 dp` a `430 × 860 dp`; gamificación no punitiva (cero vidas, cero XP coercitivo) y lenguaje respetuoso hacia la comunidad Sorda y el LSN. |
| **RNF-09** | **Fiabilidad e idempotencia** | Cero duplicación o pérdida de eventos ante cortes de red intermedios mediante UUID v4 de cliente en `sesiones_practica` / `intentos_sena` y borrado de cola únicamente tras confirmación `200`. |
| **RNF-10** | **Compatibilidad de plataforma** | Compilación y operación verificada en dispositivos físicos **Android (API 26+ / Android 8.0 en adelante, foco de pruebas API 33+)**; distribución mediante `.apk` firmado sin requerir tienda oficial durante el piloto. |

---

## 4. Requerimientos Técnicos y de Interoperabilidad (`RT`)

| ID | Área | Especificación técnica obligatoria |
|---|---|---|
| **RT-01** | **Compilación nativa Expo** | La aplicación móvil debe compilarse con **Expo Development Build (`expo-dev-client` / EAS Build)** o `npx expo run:android`, prescindiendo de Expo Go por el uso de módulos nativos C++/JSI (`Vision Camera`, `MediaPipe Hands`, `Fast TFLite`). |
| **RT-02** | **Unificación de sensores** | Usar únicamente `react-native-vision-camera` v4 + `react-native-worklets-core` (sin duplicar `expo-camera`) y extraer *landmarks* sobre el frame **sin** espejado visual previo para no invertir erróneamente la lateralidad `Left`/`Right`. |
| **RT-03** | **Paridad matemática Python $\leftrightarrow$ TS** | `GeometricNormalizer` en TypeScript debe implementar exactamente `Contrato_Landmarks_y_Datos_IA.md` (`mcp_mean_3d`, canonización derecha, `104` estático / `30×93` dinámico) con error $< 10^{-5}$ frente a los `50` casos de `golden_vectors.json`. |
| **RT-04** | **Restricción del grafo TFLite** | Todo modelo `.tflite` exportado en `Float16` debe contener **`0` operadores `SELECT_TF_OPS` (`Flex`)** y superar un umbral mínimo de evaluación de **Macro-F1 $\ge 0.90$** y **ECE $\le 0.05$** en Test ciego 100 % LSN autóctono. |
| **RT-05** | **Entorno de entrenamiento aislado** | El pipeline en Python se ejecuta en entorno virtual dedicado (`venv_lsn_train`, `numpy >=2.0,<2.2`, `tensorflow >=2.18,<2.20`, `mediapipe == 0.10.35`) con partición por `(sujeto_id, origen)` y `EXT` excluido de `Val/Test`. |
| **RT-06** | **Persistencia PostgreSQL / Supabase** | Esquema desplegado desde `001_esquema_mvp_up.sql` v3.1 (**18 tablas**, zona `America/Managua` para `fecha_local`, buckets `senas-media` $\le 15\text{ MB}$, `modelos-ia` $\le 10\text{ MB}$ y `recursos` $\le 20\text{ MB}$) más Edge Function stateless para el Tutor LSN online. |
| **RT-07** | **Paquete inicial empaquetado** | El `.apk` debe incluir internamente un paquete JSON semilla del catálogo, el mapa vectorial SVG y una versión base empaquetada de `modelo_estatico.tflite` / `modelo_dinamico.tflite` como respaldo ante arranque inicial sin internet. |

---

## 5. Requerimientos de Contenido y Pedagogía *(En extracción próxima — Pendientes de cierre)*

Conforme al flujo del proyecto, los contenidos lingüísticos y pedagógicos definitivos se incorporarán en la siguiente etapa de curación. Para que la implementación de BD, pantallas e IA no sufra retrabajo al recibirlos, se dejan definidos sus **contratos de entrada obligatorios**:

1. **Repertorio léxico oficial del MVP (`senas` + `multimedia_senas`):**
   - Lista cerrada de glosas activas en las **10 categorías canónicas**, con distinción explícita entre las **5 categorías habilitadas en Cámara IA** (`soporta_camara = true`: *Alfabeto, Números, Saludos y normas de cortesía, Estados y emociones, Colores*) y las **5 categorías de consulta en diccionario y minijuegos** (`soporta_camara = false`).
   - Cada seña debe entregar: `glosa` (MAYÚSCULAS), `nombre_comun`, `categoria_id`, `tipo` (`ESTATICA`/`DINAMICA`), los **4 parámetros de Stokoe**, `definicion`, `contexto_uso`, `advertencia` (opcional), fecha de validación con especialista (`validada_en`) y sus recursos multimedia (`Video 1/2`, `Avatar 1/2` Blender, `IMAGEN`) con `tamano_bytes` verificado para respetar los `80 MB` de caché.
2. **Textos editoriales y Quiz Cultural (`articulos_culturales`):**
   - Textos definitivos en Markdown para historia del LSN (`1977–hoy`), Ley N.° 675, Ley N.° 763, Mitos y realidades y Decálogo de convivencia, revisados con asesores de la comunidad Sorda (`revisado_en`).
   - Arreglos JSON (`quiz_jsonb`) de `3` a `5` preguntas por artículo (enunciado, opciones, índice correcto y explicación formativa breve).
3. **Directorio verificado (`directorio_apoyo`):**
   - Confirmación real de direcciones, teléfonos y coordenadas (`latitud`, `longitud`) de sedes ANSNIC y escuelas de educación especial de Carazo y Managua (`verificado_en`), además de sus coordenadas relativas dentro del mapa vectorial SVG.
4. **Base de Preguntas Frecuentes (`preguntas_frecuentes`):**
   - Banco curado de preguntas organizadas por tema, con enlace opcional único (`sena_id`, `articulo_id` o `institucion_id`).
5. **Criterios pedagógicos operativos pendientes de cierre con asesoría:**
   - Umbral definitivo de **«seña dominada»** en `v_progreso_senas` (valor provisional actual: $\ge 3$ aciertos).
   - Decisión sobre incluir texto de **consentimiento informado** de telemetría en pantallas `0.3B` y `5.1` (`perfiles.consentimiento_datos_en`).
   - Revisión del texto definitivo de las pantallas `1.3` si incorporan `definicion` y `contexto_uso`.

---

## 6. Matriz de Trazabilidad Resumida

| Bloque de Requerimientos | Pantallas vinculadas | Persistencia Local / Nube | Método de verificación |
|---|---|---|---|
| **RF-01..04** (Acceso y Migración) | `0.1`–`0.3C`, `5.0` | `SecureStore`, `@ensenas_user_session`, `perfiles`, `sincronizar_sesion()` | Prueba de arranque en modo avión + migración en PGlite/Supabase. |
| **RF-05..09** (Inicio y Diccionario) | `1.0`–`1.3B` | `@dictionary_cache`, `@favorites_cache`, `FileSystem LRU`, `categorias`, `senas`, `multimedia_senas`, `favoritos` | Prueba de búsqueda `0 ms`, cuota `80 MB` y sincronización de *tombstones*. |
| **RF-10..14** (Práctica sin Cámara) | `2.0`–`2.3` | `@failed_signs_queue`, `@offline_sync_queue`, `tipos_actividad`, `sesiones_practica`, `intentos_sena`, `v_progreso_senas` | Partidas completas sin red + verificación de no duplicación tras reconexión. |
| **RF-15..17, RT-02..04** (Cámara IA) | `2.4`, `5.1` | `Vision Camera`, `MediaPipe Hands`, `Fast TFLite`, `versiones_modelo_ia`, `intentos_sena` | Test `golden_vectors.json` ($< 10^{-5}$), Macro-F1 $\ge 0.90$, latencia en Android físico. |
| **RF-18..23** (Comunidad, Tutor y Recursos) | `4.0`–`4.2` | `@cultural_quiz_progress`, `@faq_local`, `articulos_culturales`, `directorio_apoyo`, `preguntas_frecuentes`, `recursos`, Edge Function Tutor LSN (stateless), `hilos_foro`, `comentarios_foro`, `votos_foro`, `reportes_moderacion` | Prueba offline de Cultura/Quiz/Mapa/FAQ/Recursos locales + prueba online de Tutor LSN + RLS de 3 strikes y 2 niveles en foro. |
| **RF-24..27, RNF-01..10** (Perfil y Calidad) | `5.0`, `5.1` y global | `@app_preferences`, `preferencias_usuario`, `resumen_perfil()` | Auditoría WCAG 2.2 (`320–430 dp`), perfilado 60 FPS y pruebas RLS. |
