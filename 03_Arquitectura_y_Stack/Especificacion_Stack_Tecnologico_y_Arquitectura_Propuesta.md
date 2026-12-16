# Especificación Técnica: Stack Tecnológico, Herramientas y Arquitectura de Software

**Proyecto:** EnSeñas — Aplicación móvil para el aprendizaje del Lenguaje de Señas Nicaragüense (LSN)  
**Estado:** Especificación oficial vigente de stack tecnológico y arquitectura (Fase de diseño cerrada para el Primer MVP)  
**Versión:** 3.1 — Diciembre 2026 (Alineado al alcance canónico y BD v3.1)

> **Premisa fundamental (Regla de Oro):** *EnSeñas* **no es un traductor ni un intérprete automático** de lengua de señas en tiempo real. Es una aplicación móvil orientada al **aprendizaje formativo inicial y la práctica interactiva** del Lenguaje de Señas Nicaragüense (LSN), donde la visión por computadora opera exclusivamente como **mecanismo de verificación y retroalimentación didáctica** en memoria, sin grabar, almacenar ni transmitir imágenes ni videos del usuario.

---

## 1. Stack Tecnológico Real y Coherente (Solo Herramientas en Uso)

Cada herramienta elegida responde a cuatro criterios verificables: ejecución fluida en **Android de gama de entrada y media** (`2–3 GB` RAM, `360 × 800 dp`), operación **100 % desconectada (*Offline-First*)** en las funciones de aprendizaje, compatibilidad nativa real entre módulos (sin dependencias muertas ni contradictorias) y **cero costos de licencia**.

### 1.1 Lenguajes de Programación
* **TypeScript (modo estricto, ES2022+):** Lenguaje principal del cliente móvil en React Native. Tipa interfaces de dominio, contratos de sincronización offline (`@offline_sync_queue`), estados de navegación y la normalización geométrica de *landmarks*.
* **Python (3.10+):** Lenguaje exclusivo del entorno de ingeniería de datos y aprendizaje automático (`Dataset_LSN/`): recorte y depuración audiovisual con OpenCV, extracción de los 21 *landmarks* con MediaPipe Hands, normalización relativa a la muñeca, división de conjuntos sin *data leakage* por `sujeto_id`, entrenamiento en TensorFlow/Keras y conversión cuantizada a TensorFlow Lite.
* **SQL (PostgreSQL 15+):** Definición del esquema relacional v3.1 en Supabase (`001_esquema_mvp_up.sql`, **18 tablas**), vistas derivadas (`v_progreso_senas`, `v_hilos_foro`), funciones RPC (`resumen_perfil`, `sincronizar_sesion`, `eliminar_propio_*`), disparadores (*triggers*), restricciones y políticas de seguridad a nivel de fila (*Row Level Security — RLS*).

### 1.2 Entornos de Desarrollo, Compilación y Control de Versiones
* **Visual Studio Code (VS Code):** Entorno principal para desarrollo TypeScript, SQL y scripts de Python, con soporte para ESLint, Prettier y vista previa de diagramas Mermaid.
* **Android Studio & Android SDK (API 33+):** Gestión de Gradle, SDK/NDK de Android, emulador para pruebas de interfaz y depuración en teléfonos físicos mediante *Android Debug Bridge* (ADB).
* **Node.js (LTS v20+) & npm:** Gestión de dependencias, ejecución de scripts del cliente móvil y validación local del esquema SQL mediante PGlite (`@electric-sql/pglite`).
* **Expo Development Build (`expo-dev-client`) + EAS Build:**
  > **Decisión técnica crítica:** *EnSeñas* **no puede ejecutarse en Expo Go** porque `react-native-vision-camera`, **MediaPipe Hands** y **`react-native-fast-tflite`** requieren código nativo C++/JSI en Android. El desarrollo diario se ejecuta sobre un *Development Build* nativo compilado con **EAS Build** (nube gratuita de Expo) o localmente con `npx expo run:android`.
* **Jupyter Notebook / Google Colab:** Exploración de distribuciones de *landmarks*, generación de matrices de confusión y entrenamiento acelerado en GPU T4 cuando el volumen de muestras lo requiera.
* **Git, GitHub y `rclone`:** Control de versiones del código fuente y respaldos sincronizados del corpus y documentación.

### 1.3 Cliente Móvil Android (React Native + Expo)

| Categoría | Herramienta / Librería | Propósito exacto en *EnSeñas* (MVP) |
|---|---|---|
| **Framework base** | **React Native + Expo SDK (motor Hermes)** | Compilación nativa para Android sin vistas web (*WebViews*), con arranque rápido mediante Hermes. |
| **Navegación** | **Expo Router** *(sobre React Navigation)* | Enrutamiento basado en archivos para el *App Shell* de 5 pestañas (`Inicio`, `Diccionario`, `Practicar`, `Comunidad`, `Perfil`), pilas internas y *bottom sheets* nativos. |
| **Animación y gestos** | **React Native Reanimated + Gesture Handler** | Microinteracciones en el hilo nativo de UI a 60 FPS (`scale(0.97)` en `pointer-down`, anillo `StabilityRing`, hojas inferiores `--ease-sheet`), respetando `useReducedMotion()`. |
| **Tipografía e iconografía** | **`@expo-google-fonts/plus-jakarta-sans`**, **`phosphor-react-native`**, **`react-native-svg`** | Familia única oficial `Plus Jakarta Sans` (4 pesos: 400/500/600/700), íconos `Phosphor` (`Regular`/`Fill`), y renderizado vectorial del **anillo radial de cámara** y del **mapa vectorial local con pines** en Comunidad (sin SDK de mapas externo). |
| **Gestión de estado** | **Zustand** | Almacenes ligeros desacoplados para el MVP: `useSessionStore`, `usePreferencesStore`, `useDictionaryStore`, `usePracticeStore` y `useSyncStore`. |
| **Cámara y Visión Artificial (*Edge AI*)** | **`react-native-vision-camera` (v4+)**, **`react-native-worklets-core`**, **MediaPipe Hands (Android Tasks Vision / plugin JSI)**, **`react-native-fast-tflite`** | Captura frontal en 480p (VGA) a 20–24 FPS, extracción en tiempo real de los 21 *landmarks* 3D vía *Frame Processor*, normalización geométrica (`104` *floats* estático / `(30, 93)` dinámico) e inferencia local de `modelo_estatico.tflite` (`< 2 ms`) y `modelo_dinamico.tflite` (`< 6 ms`) con aceleración NNAPI/GPU. |
| **Persistencia local segura** | **`expo-secure-store`** *(Android Keystore)* | Almacenamiento cifrado por hardware exclusivamente para `@secure_auth_tokens` (`access_token`, `refresh_token`). |
| **Persistencia local de estado** | **`@react-native-async-storage/async-storage`** | Estado *offline-first*: `@ensenas_user_session`, `@app_preferences`, `@dictionary_cache`, `@favorites_cache`, `@failed_signs_queue`, `@cultural_quiz_progress`, `@offline_sync_queue`, `@forum_recent_cache`, `@directory_cache`, `@faq_local` y `@practice_stats`. |
| **Multimedia y caché en disco** | **`expo-video`** + **`expo-file-system`** | Reproducción fluida (`1.0x` y `0.5x`) de videos/avatares del diccionario y caché LRU en disco con cuota máxima de **80 MB** (y descarga controlada usando `tamano_bytes`). |
| **Retroalimentación y utilidades nativas** | **`expo-audio`**, **`expo-haptics`**, **`expo-notifications`**, **`@react-native-community/netinfo`**, **`Linking` (RN)** | Sonidos discretos, háptica selectiva, recordatorio local de racha (6:30 p. m.), detección de conectividad para disparar la sincronización y apertura de **Google Maps nativo** / marcador telefónico desde `directorio_apoyo`. |

> **Descartes explícitos por coherencia:**
> - **Sin `expo-camera`:** se estandariza exclusivamente `react-native-vision-camera` para evitar duplicar módulos de cámara y habilitar *Frame Processors* nativos.
> - **Sin SDK de mapas embebidos (`react-native-maps` / Mapbox):** el mapa interactivo de Comunidad usa **SVG local (`react-native-svg`) + `Linking` a mapas nativos**, operando al 100 % sin internet y sin cuotas de API.
> - **Sin Firebase:** toda la infraestructura en nube se unifica en **Supabase**.

### 1.4 Backend en la Nube (Supabase BaaS)
* **Supabase PostgreSQL 15+ (Esquema v3.1 — 18 tablas en 3FN):** Organizado en 5 dominios (Identidad, Catálogo Léxico, Práctica e IA, Comunidad y Cultura/Tutor/Recursos), con políticas **Row Level Security (RLS)** en las 18 tablas, privilegios por columna (`GRANT`), vistas derivadas (`v_progreso_senas`, `v_hilos_foro`) y funciones RPC (`resumen_perfil`, `sincronizar_sesion`, `eliminar_propio_hilo`, `eliminar_propio_comentario`).
* **Supabase Auth (GoTrue):** Registro, inicio de sesión y **recuperación de contraseña («¿Olvidó su contraseña?»)** por correo electrónico, más **Google OAuth activo en MVP 1** con emisión de JWT y trigger `handle_new_user()` (lectura de `alias`/`nombre_completo`/`full_name`).
* **Supabase Edge Functions (Tutor LSN online):** Función serverless *stateless* (sin historial guardado en BD) que consulta mediante RAG las tablas verificadas (`senas`, `articulos_culturales`, `directorio_apoyo`, `preguntas_frecuentes`) y devuelve respuestas con tarjetas tocables hacia el Diccionario o Cámara IA.
* **Supabase Storage (CDN S3-compatible):** Tres *buckets* públicos con cuotas y tipos MIME validados:
  - `senas-media` ($\le 15\text{ MB}$: `video/mp4`, `image/webp`, `image/png`) para demostraciones del diccionario y portadas.
  - `modelos-ia` ($\le 10\text{ MB}$: `application/octet-stream`, `text/plain`) para `modelo_estatico.tflite`, `modelo_dinamico.tflite` y `labels_*.txt` con verificación **SHA-256**.
  - `recursos` ($\le 20\text{ MB}$: `application/pdf`, `image/png`, `image/webp`, `text/plain`) para guías y materiales descargables referenciados desde `public.recursos`.
* **Cliente oficial (`@supabase/supabase-js`):** Comunicación tipada desde la capa de repositorio hacia PostgREST, Auth, Edge Functions y Storage.

### 1.5 Pipeline de Inteligencia Artificial (Entorno de Entrenamiento en `Dataset_LSN/`)
* **OpenCV (`cv2`):** Lectura, recorte temporal y conversión BGR $\rightarrow$ RGB de videos del corpus.
* **MediaPipe Hands (Python):** Extracción de los 21 *landmarks* 3D crudos a archivos CSV/NumPy.
* **NumPy, Pandas y Scikit-learn:** Limpieza de manifests, normalización geométrica (`mcp_mean_3d`, canonización `Left -> Right`, vector `104` estático y tensor `(30, 93)` dinámico), partición por `sujeto_id`/`ORIGEN` sin fuga de datos (*data leakage*) y métricas científicas (*Accuracy*, *Precision*, *Recall*, *Macro-F1*, *ECE*, matriz de confusión).
* **TensorFlow / Keras + TensorFlow Lite Converter:** Entrenamiento de los submodelos del Primer MVP sobre las **5 categorías habilitadas en cámara** (*Alfabeto, Números, Saludos y normas de cortesía, Estados y emociones, Colores*): **MLP Residual ligero** (`104` *floats*) + **`Conv1D + GRU`** (`(30, 93)`), cuantizados a **Float16** sin ops Flex. La arquitectura **LSTM extensa** y el soporte bimanual `(30, 160)` quedan para Fase 2.

---

## 2. Arquitectura de Software del Sistema

*EnSeñas* adopta una **Arquitectura en Capas** adaptada a dispositivos Android con recursos acotados, reforzada con tres patrones de diseño:

1. **Patrón Repositorio (*Repository Pattern*):** Desacopla las pantallas de la fuente de datos. Toda lectura del diccionario, directorio, FAQ o artículos se resuelve primero en `0 ms` desde el paquete local/`AsyncStorage` y se sincroniza en segundo plano contra Supabase mediante `updated_at > ultima_sync` (con soporte de *tombstones* para bajas con `activo = false`).
2. **Patrón Tubería (*Pipeline Pattern*):** Procesa los fotogramas de cámara en etapas puras y aisladas del hilo de interfaz:
   $$\text{Fotograma VGA (480p)} \rightarrow \text{MediaPipe Hands} \rightarrow \text{21 Landmarks 3D} \rightarrow \text{Normalización (104 est. / 30}\times\text{93 din.)} \rightarrow \text{Fast TFLite} \rightarrow \text{Filtro temporal (}\ge 85\%,\ 1.5\text{ s)}$$
3. **Patrón Observador (*Observer Pattern*) y Cola Idempotente:** La cámara emite eventos estructurados hacia la UI sin acoplarse al motor nativo; al cerrar cada ronda o verificación, el evento se persiste con un **UUID v4 generado en el cliente** en `@offline_sync_queue` y se sincroniza mediante `sincronizar_sesion()` (`ON CONFLICT DO NOTHING`), garantizando cero pérdidas y cero duplicados ante cortes de red.

### Almacenes Zustand del Primer MVP (Sin Módulos de Fase 2)

| Store Zustand | Responsabilidad en el Primer MVP | Persistencia asociada |
|---|---|---|
| `useSessionStore` | Identidad activa (`guest` con UUID local o `auth` con JWT), cierre de sesión y disparo de migración al vincular correo. | `@ensenas_user_session` + `SecureStore` |
| `usePreferencesStore` | Tema (`SISTEMA`/`CLARO`/`OSCURO`), escala tipográfica, alto contraste, háptica, sonido, recordatorio 6:30 p. m. y ajustes de cámara. | `@app_preferences` $\leftrightarrow$ `preferencias_usuario` |
| `useDictionaryStore` | Catálogo de categorías, señas, multimedia, búsqueda local sin acentos, filtro por grupo/favoritas y estado de caché LRU (`80 MB`). | `@dictionary_cache`, `@favorites_cache`, `FileSystem` |
| `usePracticeStore` | Motor de los **6 modos sin cámara** (4 base MVP + *Dactilología en orden* + *Selecciona el diferente*), estado de Cámara IA, cola `@failed_signs_queue`, racha local UTC-6 y progreso local del Quiz cultural. | `@practice_stats`, `@failed_signs_queue`, `@cultural_quiz_progress` |
| `useSyncStore` | Observación de `NetInfo`, drenaje idempotente de `@offline_sync_queue`, actualización incremental de catálogos (*tombstones*) y verificación SHA-256 de `modelo_lsn.tflite`. | `@offline_sync_queue`, `ultima_sync` |

---

## 3. Estructura Modular del Primer MVP (5 Pestañas — Patrón Hub)

En coherencia con el diseño visual aprobado para el Primer MVP, el *App Shell* mantiene exactamente **5 pestañas fijas** sin puntos XP ni vitrinas de medallas:

1. **Módulo 1 — Inicio:** Saludo con alias, indicador de disponibilidad sin conexión, racha diaria (UTC-6), progreso de la categoría activa (*X de Y dominadas*), tarjeta *Seña del día* (cálculo determinista local por fecha) y 4 accesos directos (cámara, 6 minijuegos, historia del LSN y mapa de apoyo).
2. **Módulo 2 — Diccionario:** Cuadrícula de **10 categorías canónicas** con filtros (*Todas*, *Favoritas*, *Básicas*, *Interacción*, *Entorno*), búsqueda local instantánea sin acentos, listado ordenado por categoría y ficha detallada con glosa en MAYÚSCULAS, los **4 parámetros articulatorios de Stokoe**, definición, ejemplo de uso, advertencia, tira flexible de $N$ recursos (`Video 1/2`, `Avatar 1/2` Blender, `IMAGEN`) con velocidad `1.0x / 0.5x`, visor pantalla completa y salto directo a cámara (solo cuando `soporta_camara = true`).
3. **Módulo 3 — Practicar:**
   * *Submódulo 3B (Cámara Didáctica IA):* Modos **Por categoría** (5 categorías habilitadas), **desde ficha del Diccionario** y **Deletrear palabras con cámara** (**sin Modo Libre en MVP 1**, el cual pasa a Fase 2); superficie oscura inmersiva `#0B1120`, malla de 21 *landmarks*, silueta guía, `ReferencePIP`, anillo radial de estabilidad (`1.0 / 1.5 / 2.0 s`, confianza $\ge 85\%$) y píldora multicanal no punitiva.
   * *Submódulo 3A (6 Minijuegos sin Cámara):* *Adivina la seña*, *Asociación inversa*, *Verdadero o falso*, *Encuentra el par*, *Encuentra el diferente* y *Dactilología* (fichas táctiles), todos con selector de categoría/general/favoritas, **temporizador opcional (`con_temporizador`)** y repaso formativo de señas falladas.
   * *Pestaña interna `Lecciones · Pronto`:* Vista previa no bloqueante de Fase 2 (sin tablas ni lógica curricular en el MVP).
4. **Módulo 4 — Comunidad:** Selector horizontal de 4 bloques:
   * *Cultura:* Artículos históricos, Ley N.° 675, Ley N.° 763, Mitos y realidades, Decálogo de convivencia y **quiz corto por cada apartado** (`quiz_jsonb`, progreso 100 % local).
   * *Foro:* Debates comunitarios con etiquetas, comentarios en máximo 2 niveles, votos (`▲`/`▼`), moderación preventiva automática al tercer reporte independiente y modo *Solo lectura* para invitados.
   * *Mapa:* Mapa vectorial local interactivo (`react-native-svg`) con pines desde `directorio_apoyo` + acciones nativas (*Abrir en Google Maps*, *Llamar*, *Copiar dirección*).
   * *Tutor y Recursos:* **Tutor LSN online (stateless, sin historial en BD)** vía Supabase Edge Function + RAG con tarjetas tocables hacia el Diccionario/Cámara y aviso de conectividad, unido a FAQ base offline (`@faq_local`) y biblioteca de **Recursos** (`public.recursos` + PDFs locales).
5. **Módulo 5 — Perfil:** Identidad (alias o *Aprendiz invitado*), banner voluntario para vincular correo o Google con migración idempotente del progreso local, **3 métricas reales** derivadas (`resumen_perfil()`: **señas dominadas**, **racha activa UTC-6** y **tiempo dedicado**), gestión de caché offline (`80 MB`) y pantalla de **Ajustes** (cámara IA, tema Claro/Oscuro/Sistema, escala tipográfica, alto contraste, háptica, sonido y recordatorio).

---

## 4. Estrategia de Compilación, Distribución y Actualización

1. **Compilación de instalador Android (`.apk`):** Generación de ejecutable firmado mediante **EAS Build** (`profile: preview` / `production`, optimizado con R8/ProGuard) o compilación local con Gradle (`npx expo run:android --variant release`).
2. **Distribución del piloto:** Instalación directa del `.apk` en los dispositivos Android de los participantes del estudio piloto, sin depender de tiempos de revisión de Play Store.
3. **Actualización de catálogos sin recompilar:** Altas, ediciones y bajas (*tombstones* con `activo = false`) de señas, multimedia, artículos (`quiz_jsonb`), directorio, FAQ y recursos se publican en Supabase y se sincronizan de forma incremental por `updated_at`.
4. **Actualización segura del clasificador neuronal:** El cliente consulta `versiones_modelo_ia` (`es_vigente = true`), descarga `modelo_estatico.tflite`, `modelo_dinamico.tflite` y `labels_*.txt` desde el bucket `modelos-ia`, verifica tamaño y hash **SHA-256** antes de reemplazar el binario local, y conserva siempre el modelo empaquetado en el APK como respaldo de emergencia.
