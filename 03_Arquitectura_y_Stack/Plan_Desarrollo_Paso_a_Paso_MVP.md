# Plan de Desarrollo Paso a Paso — Primer MVP de EnSeñas (Android)

**Proyecto:** *EnSeñas* — Aplicación móvil Android para el aprendizaje formativo inicial del Lenguaje de Señas Nicaragüense (LSN)  
**Estado:** Plan maestro de ejecución (Fase actual del repositorio: **SOLO DISEÑO**; este documento guía la futura implementación ordenada cuando se autorice iniciar la programación)  
**Versión:** `1.0.0` — Diciembre 2026  

---

## 1. Principios de Secuenciación y Estrategia de Desacoplamiento

Este plan organiza la construcción del **Primer MVP** de *EnSeñas* en **11 fases secuenciales y lógicas (`Fase 0` a `Fase 10`)**, diseñadas para un equipo de **2 desarrolladores (`Dev A` y `Dev B`)** bajo la arquitectura **Modular por Dominio con Capas Ligeras (*Feature-Based Modular Layered*)** y el flujo **Iterativo-Incremental + Kanban / CRISP-ML(Q)**.

### Regla estratégica clave: dejar la Cámara IA y los modelos `.tflite` al final (Fase 9)

La disponibilidad del modelo entrenado en `Dataset_LSN/` no debe bloquear el desarrollo de la aplicación móvil. Gracias al desacoplamiento entre capas (`app/`, `src/features/`, `src/data/`, `src/store/` y `src/ai/`), el equipo puede construir, probar y validar aproximadamente el **85 % del Primer MVP** antes de integrar MediaPipe Hands y TensorFlow Lite:

1. **Contratos congelados desde la Fase 0–1:** Se fijan las interfaces TypeScript (`src/data/supabase/types.ts`, `src/ai/contract.ts`, `src/ui/tokens/`) para que las pantallas y los almacenes de estado no cambien cuando llegue el modelo real.
2. **Módulos 100 % funcionales sin modelo IA:** Acceso (Invitado, Correo, Google OAuth, recuperación de contraseña), Inicio contextual, Diccionario Visual (10 categorías canónicas), los 6 Minijuegos sin cámara (con temporizador opcional), Comunidad (Cultura + Quiz por apartado, Foro, Mapa ligero y Tutor LSN online + Recursos) y Perfil/Ajustes operan de extremo a extremo sin requerir `.tflite`.
3. **Integración limpia al cierre (Fase 9):** Cuando `Dataset_LSN/` entregue `modelo_estatico.tflite`, `modelo_dinamico.tflite`, `labels_estatico.txt`, `labels_dinamico.txt`, `feature_contract.json` y `golden_vectors.json`, se implementa `src/ai/` y se reemplaza el *placeholder* de la pantalla `2.4` sin refactorizar el resto de la app.

---

## 2. Mapa Secuencial de Fases (`Fase 0` a `Fase 10`)

```mermaid
flowchart TD
    F0["Fase 0: Entorno, Git/GitHub y Estructura de Carpetas"]
    F1["Fase 1: Backend Supabase (BD v3.1 — 18 Tablas, RLS, Auth, Storage)"]
    F2["Fase 2: Design System (src/ui/) y App Shell (M0.5)"]
    F3["Fase 3: Capa Offline-First (src/data/) y Stores Zustand (src/store/)"]
    F4["Fase 4: Modulo 0 (Acceso/Onboarding) y Modulo 1 (Inicio)"]
    F5["Fase 5: Modulo 2 (Diccionario Visual — 10 Categorias)"]
    F6["Fase 6: Modulo 3A (6 Minijuegos sin Camara y Repaso)"]
    F7["Fase 7: Modulo 4 (Cultura+Quiz, Foro, Mapa, Tutor LSN + Recursos)"]
    F8["Fase 8: Modulo 5 (Perfil, 3 Metricas, Ajustes y Cache 80 MB)"]
    F9["Fase 9 (AL FINAL): Edge AI (src/ai/) y Modulo 3B (Camara IA)"]
    F10["Fase 10: Auditoria WCAG 2.2, Pruebas Fisicas y Compilacion APK"]

    F0 --> F1 --> F2 --> F3 --> F4
    F4 --> F5
    F4 --> F6
    F5 --> F6
    F6 --> F7 --> F8 --> F9 --> F10
```

---

## 3. Contratos Congelados y *Stubs* Temporales (Para Evitar Retrabajo)

Para que las Fases 5 y 6 avancen sin bloqueos mientras `Dataset_LSN/` completa el entrenamiento de los clasificadores, se establecen estos contratos y *stubs* temporales:

| Elemento | Contrato congelado desde Fases 1–3 | Comportamiento temporal (*Stub*) en Fases 5–8 | Reemplazo definitivo en Fase 9 |
|---|---|---|---|
| **Acceso a Cámara desde Diccionario (`1.2`, `1.3`)** | Ruta `app/practice/camera.tsx` con parámetros `{ mode: 'category' \| 'sign' \| 'spelling', categoryId?, senaId?, glosa? }` solo visible si `soporta_camara = true`. | Navega a una vista *placeholder* limpia con botón de retorno e indicación *«Verificación con cámara en integración final»*. | Renderiza la Cámara Didáctica IA real (`#0B1120`) con `MediaPipe` + `Fast TFLite`. |
| **Acceso a Cámara desde Hub (`2.0`) y Repaso (`2.3`)** | Tarjetas **«Por categoría»** (`2.0C`, limitado a las 5 categorías con `soporta_camara = true`) y **«Deletrear palabras»** (`CAMARA_DELETREO`). *(Modo Libre queda para Fase 2).* | Abre el selector `2.0C` o pantalla destino y muestra el *placeholder* controlado sin errores (*Zero Dead Screens*). | Ejecuta el flujo completo de cámara guiada o deletreo letra por letra. |
| **Contrato matemático de IA (`src/ai/contract.ts`)** | `static_input_dim: 104`, `dynamic_window_frames: 30`, `dynamic_input_dim: 93`, `confidence_min: 0.85`, `default_hold_time_ms: 1500`. | Interfaces TypeScript puras + simulador opcional de eventos de intento para probar `usePracticeStore` y `@offline_sync_queue`. | `normalizer.ts`, `tfliteRunner.ts`, `stability.ts` y `frameProcessor.ts` reales validados con `golden_vectors.json`. |
| **Registro de intentos en cámara** | Tabla `intentos_sena` + `sesiones_practica` (`CAMARA`, `CAMARA_DELETREO`) y `versiones_modelo_ia`. | El motor de los 6 minijuegos ya valida el flujo completo hacia `@offline_sync_queue` y `sincronizar_sesion()`. | La cámara emite exactamente el mismo objeto de intento con `confianza_ia` y `version_modelo_id`. |

---

## 4. Plan Detallado por Fases

### Fase 0 — Preparación del Entorno, Git/GitHub y Estructura de Carpetas

#### Objetivo
Dejar configurado el entorno nativo Android/Expo (sin depender de Expo Go), el repositorio Git con reglas para 2 desarrolladores y la estructura exacta de carpetas `Feature-Based Modular Layered` antes de escribir lógica de negocio.

#### Documentos guía obligatorios
- [Especificacion_Stack_Tecnologico_y_Arquitectura_Propuesta.md](./Especificacion_Stack_Tecnologico_y_Arquitectura_Propuesta.md)
- [Metodologia_Desarrollo_y_Arquitectura_Carpetas.md](./Metodologia_Desarrollo_y_Arquitectura_Carpetas.md)

#### Responsable sugerido
`Ambos` (`Dev A` inicializa el proyecto Expo/UI/Data; `Dev B` verifica toolchain nativo y contratos `src/ai/`).

#### Pasos detallados
1. **Validar herramientas base en las máquinas de desarrollo:**
   - Instalar **Node.js LTS v20+** y `npm`.
   - Instalar **Android Studio** con **Android SDK (API 33+)**, **NDK** y configurar `ANDROID_HOME` + `adb` en el `PATH` (Android API 26+ como mínimo objetivo).
   - Instalar **VS Code** con extensiones de TypeScript, ESLint, Prettier y Mermaid.
2. **Configurar flujo Git y GitHub para 2 desarrolladores:**
   - Proteger la rama `main` (prohibido hacer *push* directo; todo cambio entra por *Pull Request* con revisión cruzada entre `Dev A` y `Dev B`).
   - Definir convención de ramas cortas (`feat/fase-1-supabase`, `feat/fase-2-ui-shell`, `fix/...`) y tablero Kanban compartido (`WIP = 2–3`).
3. **Inicializar proyecto React Native + Expo con Development Build:**
   - Crear el proyecto con Expo Router y TypeScript en modo estricto (`tsconfig.json` con `"strict": true` y alias `"@/*": ["./src/*"]`).
   - Configurar `expo-dev-client` desde el inicio (el proyecto **no usa Expo Go** por requerir módulos nativos C++/JSI en Fase 9).
   - Configurar `app.config.ts` con el identificador Android, tema de pantalla, ícono provisional, plugins iniciales y permisos base declarados.
   - Crear `.env.example` con variables públicas (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`) asegurando que `.env` esté en `.gitignore` (nunca almacenar claves privadas o `service_role` en el cliente).
4. **Crear la estructura exacta de carpetas del proyecto móvil:**
   - `assets/`: `catalog/`, `fonts/`, `map/`, `models/`, `media/`.
   - `app/`: `_layout.tsx`, `index.tsx`, `(auth)/`, `(tabs)/`, `dictionary/[id].tsx`, `practice/game.tsx`, `practice/camera.tsx`, `community/article/[slug].tsx`, `community/thread/[id].tsx`, `settings.tsx`.
   - `src/ai/`, `src/data/{local,supabase,sync,repositories}`, `src/store/`, `src/features/{auth,home,dictionary,practice,community,profile}`, `src/ui/{tokens,components,theme}`, `src/utils/`.
   - `__tests__/{ai,data,features}/`.
5. **Instalar dependencias base de Fase 1–8** (dejando los binarios nativos de cámara/TFLite documentados para Fase 9 o pre-enlazados sin activar):
   - `expo-router`, `react-native-reanimated`, `react-native-gesture-handler`, `react-native-safe-area-context`, `react-native-svg`, `phosphor-react-native`, `@expo-google-fonts/plus-jakarta-sans`, `zustand`, `@supabase/supabase-js`, `@react-native-async-storage/async-storage`, `expo-secure-store`, `expo-file-system`, `expo-video`, `expo-audio`, `expo-haptics`, `expo-notifications`, `@react-native-community/netinfo`.

#### Criterios de verificación (*Definition of Done*)
- [ ] `npx tsc --noEmit` pasa con `0` errores en modo `strict`.
- [ ] La app vacía compila mediante `npx expo run:android` o **EAS Build** (`development`) en emulador o dispositivo Android físico.
- [ ] Las ramas y reglas de Pull Request cruzado están activas en GitHub.
- [ ] El árbol completo de carpetas coincide con `Metodologia_Desarrollo_y_Arquitectura_Carpetas.md` §3.2.

---

### Fase 1 — Infraestructura Backend en Supabase (BD v3.1 — 18 Tablas)

#### Objetivo
Desplegar y verificar el esquema relacional completo v3.1 en Supabase (18 tablas en 5 dominios con RLS, vistas, RPCs, triggers, 3 *buckets* de Storage y autenticación con correo + Google OAuth + recuperación de contraseña) y generar los contratos TypeScript congelados.

#### Documentos guía obligatorios
- [001_esquema_mvp_up.sql](../01_Base_de_Datos/v002_Auditoria_MVP/001_esquema_mvp_up.sql)
- [prueba_esquema_pglite.mjs](../01_Base_de_Datos/v002_Auditoria_MVP/pruebas/prueba_esquema_pglite.mjs)
- [Diagramas_BD_EnSenas.md](../01_Base_de_Datos/v002_Auditoria_MVP/Diagramas_BD_EnSenas.md)

#### Responsable sugerido
`Dev A`

#### Pasos detallados
1. **Validar localmente con PGlite antes de tocar la nube:**
   - Instalar `@electric-sql/pglite` en entorno de pruebas y ejecutar `node 01_Base_de_Datos/v002_Auditoria_MVP/pruebas/prueba_esquema_pglite.mjs` verificando que migración UP, DOWN, RLS, triggers y comprobaciones v3.1 (`senas.advertencia`, `sesiones_practica.con_temporizador`, `CAMARA_DELETREO`, `public.recursos`) pasen al `100 %`.
2. **Desplegar DDL en el proyecto Supabase:**
   - Ejecutar `001_esquema_mvp_up.sql` en el SQL Editor / CLI de Supabase.
   - Confirmar las **18 tablas con RLS activo** (`perfiles`, `preferencias_usuario`, `categorias`, `senas`, `multimedia_senas`, `tipos_actividad`, `versiones_modelo_ia`, `favoritos`, `sesiones_practica`, `intentos_sena`, `hilos_foro`, `comentarios_foro`, `votos_foro`, `reportes_moderacion`, `articulos_culturales`, `directorio_apoyo`, `preguntas_frecuentes`, `recursos`).
   - Confirmar vistas (`v_progreso_senas`, `v_hilos_foro`), funciones RPC (`resumen_perfil`, `sincronizar_sesion`, `eliminar_propio_hilo`, `eliminar_propio_comentario`) y el trigger `handle_new_user()`.
3. **Verificar Storage y *buckets*:**
   - Comprobar los 3 *buckets* creados por el script: `senas-media` ($\le 15\text{ MB}$), `modelos-ia` ($\le 10\text{ MB}$) y `recursos` ($\le 20\text{ MB}$).
4. **Configurar Supabase Auth:**
   - Habilitar proveedor de **Correo y contraseña** con flujo de **«¿Olvidó su contraseña?»** (`resetPasswordForEmail` + *deep link* de retorno en `app.config.ts`).
   - Configurar **Google OAuth** (activo en MVP 1) con Client ID de Android/Web y URL de redirección de Expo.
5. **Cargar datos semilla (*seed*) iniciales:**
   - Insertar las **10 categorías canónicas** con su `grupo` (`BASICAS`, `INTERACCION`, `ENTORNO`): `Alfabeto`, `Números`, `Saludos y normas de cortesía`, `Estados y emociones`, `Colores`, `Configuración de mano`, `Familia`, `Lugares y orientación`, `Transporte`, `Aula y clases`.
   - Confirmar en `tipos_actividad` los **6 minijuegos** (`ADIVINA_SENA`, `ASOCIACION_INVERSA`, `VERDADERO_FALSO`, `EMPAREJA_SENA`, `SELECCIONA_DIFERENTE`, `DACTILOLOGIA_ORDEN`) más `CAMARA` y `CAMARA_DELETREO`.
   - Marcar `senas.soporta_camara = true` exclusivamente en las glosas de las **5 categorías habilitadas en cámara** (`Alfabeto`, `Números`, `Saludos y normas de cortesía`, `Estados y emociones`, `Colores`) y `false` en las 5 restantes.
   - Cargar contenido base en `articulos_culturales` (con `quiz_jsonb` en cada apartado), `directorio_apoyo` (`latitud`, `longitud`), `preguntas_frecuentes` y `recursos`.
6. **Congelar tipos y cliente en `src/data/supabase/`:**
   - Generar `src/data/supabase/types.ts` desde el esquema de 18 tablas.
   - Implementar `src/data/supabase/client.ts` conectando `@supabase/supabase-js` al adaptador de `expo-secure-store`.
   - Exportar el JSON semilla inicial hacia `assets/catalog/` para garantizar arranque `0 ms` sin conexión.

#### Criterios de verificación (*Definition of Done*)
- [ ] El *Security Linter* de Supabase reporta `0` tablas públicas sin RLS.
- [ ] Las pruebas PGlite pasan sin fallos.
- [ ] Registro por correo, restablecimiento de contraseña y flujo Google OAuth emiten JWT y crean `perfiles` + `preferencias_usuario` automáticamente.
- [ ] `src/data/supabase/types.ts` compila sin errores y `assets/catalog/` contiene la semilla inicial completa.

---

### Fase 2 — *Design System* (`src/ui/`) y *App Shell* (`M0.5`)

#### Objetivo
Construir el sistema visual completo (*Clean Academic EdTech — Operate Mode*, WCAG 2.2 AA, tema Claro/Oscuro/Alto Contraste, `Plus Jakarta Sans`, `Phosphor Icons`) y el esqueleto permanente de 5 pestañas (`Inicio`, `Diccionario`, `Practicar`, `Comunidad`, `Perfil`).

#### Documentos guía obligatorios
- [Diseño_Enseñas_Pantallas.md](../02_Diseno_de_Pantallas/Diseño_Enseñas_Pantallas.md) (§5, §6, §7)
- [Modulo_00_5_Navegacion_Estructura_Global_UI_UX.md](../02_Diseno_de_Pantallas/Modulo_00_5_Navegacion_Estructura_Global_UI_UX.md)
- [Wireflow_Navegacion_MVP.md](../02_Diseno_de_Pantallas/Wireflow_Navegacion_MVP.md)

#### Responsable sugerido
`Dev A`

#### Pasos detallados
1. **Tokens cromáticos (`src/ui/tokens/colors.ts`):**
   - Definir los 12 roles cromáticos para **Modo Claro** (`#F7F8F6`, `#FFFFFF`, `#0B6E68`, `#0A5894`, `#008240`, `#D97706`, `#DC2626`, etc.), **Modo Oscuro** (`#0B1120`, `#162032`, `#2DD4BF` con tinta `#042F2E`, `#38BDF8`, `#22C55E`, `#F59E0B`, `#F87171`), **Alto Contraste WCAG** (bordes `2 dp`, fondos puros `#FFFFFF`/`#000000`) y **Cámara Inmersiva fija (`#0B1120`)**.
2. **Tipografía óptica y espaciado (`src/ui/tokens/typography.ts`, `spacing.ts`):**
   - Cargar únicamente los 4 pesos de `Plus Jakarta Sans` (`400`, `500`, `600`, `700`).
   - Implementar el **escalado óptico amortiguado** (`Normal 1.0×`, `Grande 1.12×`, `Extra Grande 1.20×–1.25×`: `0.45×` Display, `0.50×` H1/TopBar, `0.65×` tope `1.20×` controles, `1.0×–1.25×` lectura).
   - Activar `fontVariant: ['tabular-nums']` para racha, temporizador y porcentajes, y estilo específico de glosas (`Bold 700`, MAYÚSCULAS, tracking `+0.035em`).
   - Configurar retícula (`16 dp` lateral, `12 dp` medianil, radios `8 / 12 / 16 / 24 / 999 dp`).
3. **Proveedor de tema y movimiento (`src/ui/theme/`):**
   - Crear `ThemeProvider` conectado a `usePreferencesStore` (tema, escala tipográfica, alto contraste) y `useReducedMotion()` de Reanimated (elimina traslaciones/escalados, dejando solo fundidos $\le 180\text{ ms}$).
4. **Librería de componentes UI (`src/ui/components/`):**
   - `PrimaryButton` (`52 dp`), `SecondaryButton` (`48 dp`), `IconButton` (área táctil garantizada `48 × 48 dp`), `SearchBar` (`48 dp`, `16 px` input), `MetaChip` (neutro), `StatusBadge`.
   - Microinteracción estándar en `Pressable`: `scale(0.97)` en `onPressIn` (`120 ms` `--ease-out`), prohibido `scale(0)` (usar `scale(0.95)` + opacidad), hápticos selectivos (`expo-haptics`).
   - `TopBar` contextual (`56 dp` + *safe area*) con variante curva (`#0B6E68 → #095F6E → #0A5894` Claro / `#0D3538 → #0E2F44 → #122D47` Oscuro) en radios `28 / 24 / 20 dp`.
   - `BottomTabBar` (`60 dp` + *safe area*): exactamente **5 pestañas** (**Inicio**, **Diccionario**, **Practicar**, **Comunidad**, **Perfil**), `phosphor-react-native` (`Regular` inactivo / `Fill` + píldora suave activo), labels fijos `10.5–11 sp` (`numberOfLines={1}` sin truncamiento desde `320 dp`), transición `0 ms` (`animation: 'none'`). **Cero emojis del sistema.**
   - `SegmentedControl` (`44 dp`), `BottomSheet` (`--ease-sheet` en `260–300 ms`), `GlobalErrorBoundary` y `MultichannelFeedback` (color + ícono + texto).
5. **Configurar `app/_layout.tsx` y `app/(tabs)/_layout.tsx`:**
   - Envolver la app en `GestureHandlerRootView`, `SafeAreaProvider`, `ThemeProvider` y `GlobalErrorBoundary`.
   - Implementar manejo del botón físico **Atrás** de Android (`BackHandler`): en pestañas `2–5` regresa a `Inicio` antes de permitir salir con doble toque.

#### Criterios de verificación (*Definition of Done*)
- [ ] Las 5 pestañas inferiores muestran su texto completo sin puntos suspensivos en emulador de `320 dp` y `360 dp`.
- [ ] El cambio entre pestañas ocurre en `0 ms` sin desplazamiento lateral.
- [ ] Todos los controles interactivos cumplen área táctil $\ge 48 \times 48\text{ dp}$ y contraste WCAG 2.2 AA en Claro, Oscuro y Alto Contraste.

---

### Fase 3 — Capa de Datos *Offline-First* (`src/data/`) y Almacenes (`src/store/`)

#### Objetivo
Implementar la persistencia local cifrada/JSON, el gestor de caché LRU de `80 MB`, la sincronización incremental con *tombstones*, la cola idempotente de eventos de práctica y los 5 almacenes Zustand del MVP.

#### Documentos guía obligatorios
- [Especificacion_Stack_Tecnologico_y_Arquitectura_Propuesta.md](./Especificacion_Stack_Tecnologico_y_Arquitectura_Propuesta.md) (§1.3, §2)
- [Metodologia_Desarrollo_y_Arquitectura_Carpetas.md](./Metodologia_Desarrollo_y_Arquitectura_Carpetas.md) (§2.2, §3.2)
- [Diagramas_BD_EnSenas.md](../01_Base_de_Datos/v002_Auditoria_MVP/Diagramas_BD_EnSenas.md) (§3A, §3D, §5)

#### Responsable sugerido
`Dev A` (con revisión de contratos de práctica por `Dev B`)

#### Pasos detallados
1. **Capa local (`src/data/local/`):**
   - `asyncStorageKeys.ts`: definir constantes tipadas (`@ensenas_user_session`, `@app_preferences`, `@dictionary_cache`, `@favorites_cache`, `@failed_signs_queue`, `@cultural_quiz_progress`, `@offline_sync_queue`, `@forum_recent_cache`, `@directory_cache`, `@faq_local`, `@recursos_cache`, `@practice_stats`, `@onboarding_seen`, `@ultima_sync`).
   - `secureStore.ts`: guardar/leer/limpiar `@secure_auth_tokens` exclusivamente en Android Keystore.
   - `seedLoader.ts`: hidratar la app en `0 ms` desde `assets/catalog/` si `@dictionary_cache` está vacío en primera apertura.
   - `lruVideoCache.ts`: gestionar descarga bajo demanda y por paquete completo en `expo-file-system`, validando `tamano_bytes` y desalojando archivos menos usados recientemente cuando el uso supere **estrictamente `80 MB`** (sin borrar progreso ni favoritos).
2. **Motor de sincronización (`src/data/sync/`):**
   - `catalogSync.ts`: consultar deltas `updated_at > @ultima_sync` en `categorias`, `senas`, `multimedia_senas`, `tipos_actividad`, `articulos_culturales`, `directorio_apoyo`, `preguntas_frecuentes` y `recursos`; aplicar bajas lógicas (*tombstones* `activo = false`) eliminando también del disco videos desactivados.
   - `syncWorker.ts`: observar `@react-native-community/netinfo`; al haber red y sesión autenticada, drenar `@offline_sync_queue` en orden de `ocurrio_en` llamando `supabase.rpc('sincronizar_sesion', { p_sesion, p_intentos })` (incluyendo `con_temporizador`) y borrar de la cola **únicamente tras respuesta `200`**.
3. **Repositorios únicos (`src/data/repositories/`):**
   - Implementar `authRepository.ts`, `dictionaryRepository.ts`, `practiceRepository.ts`, `communityRepository.ts` y `profileRepository.ts`. Ninguna pantalla ni componente podrá importar `supabase` directamente.
4. **Almacenes Zustand (`src/store/`):**
   - `useSessionStore.ts`: gestiona sesión `guest` (UUID v4 local) vs. `auth` (JWT), y dispara migración idempotente al vincular cuenta.
   - `usePreferencesStore.ts`: sincroniza preferencias locales y en `preferencias_usuario`.
   - `useDictionaryStore.ts`: búsqueda local insensible a tildes/mayúsculas (`< 100 ms`), filtros de categoría/grupo/favoritas y estado de caché LRU.
   - `usePracticeStore.ts`: registra sesiones (`sesiones_practica`), intentos (`intentos_sena`), cola `@failed_signs_queue`, racha local en zona `America/Managua` (UTC-6) y progreso local `@cultural_quiz_progress`.
   - `useSyncStore.ts`: estado de red, indicador *Sin conexión listo* y cola pendiente.
5. **Utilidades y pruebas unitarias (`src/utils/`, `__tests__/data/`):**
   - `src/utils/`: cálculo de fecha local `America/Managua` (UTC-6), normalizador de texto sin tildes y generador de UUID v4.
   - Escribir pruebas en `__tests__/data/` para: idempotencia de `@offline_sync_queue`, desalojo LRU `80 MB` y aplicación de *tombstones* `activo = false`.

#### Criterios de verificación (*Definition of Done*)
- [ ] Los tests en `__tests__/data/` pasan al `100 %`.
- [ ] En modo avión completo, la app arranca en `0 ms` con las 10 categorías y contenidos semilla cargados desde `seedLoader.ts`.
- [ ] El cálculo de racha local coincide exactamente con la lógica `America/Managua` (UTC-6) de `resumen_perfil()`.

---

### Fase 4 — Módulo 0 (Acceso y Onboarding) y Módulo 1 (Inicio Contextual)

#### Objetivo
Completar el flujo de entrada sin fricción (*Zero Dead Screens*), acceso por Invitado, Correo, Google OAuth y recuperación de contraseña, más la pantalla principal de Inicio contextual.

#### Documentos guía obligatorios
- [Diseño_Enseñas_Pantallas.md](../02_Diseno_de_Pantallas/Diseño_Enseñas_Pantallas.md) (§8.1, §8.2)
- [Diagramas_UML_EnSenas_MVP.md](../05_Diagramas_UML/Diagramas_UML_EnSenas_MVP.md) (§2)

#### Responsable sugerido
`Dev A`

#### Pasos detallados
1. **Flujo `app/(auth)/` y `app/index.tsx` (Módulo 0):**
   - `0.1 Splash` (`app/index.tsx`): emblema centrado, wordmark **EnSeñas** y subtítulo *«Lenguaje de Señas Nicaragüense»* (`<= 2.0 s`), evaluando `@onboarding_seen` y `@ensenas_user_session`.
   - `0.2 Onboarding`: 3 láminas con botón **«Saltar»** (`48 dp`), ilustración referencial limpia, *dots* indicadores elásticos (`200 ms`) y botón primario `52 dp`.
   - `0.3 Acceso`: título *«Empieza cuando quieras»* con 3 acciones limpias: **«Entrar como invitado»** (1 toque, genera UUID local, 100 % offline), **«Continuar con correo»** y **«Continuar con Google»** (activo en MVP 1 mediante Supabase Auth OAuth).
   - `0.3B / 0.3C Cuenta con correo`: `SegmentedControl` (*Entrar* | *Crear cuenta*), campos de `16 px` con `<label>` explícito y botón mostrar/ocultar contraseña (`48 × 48 dp`), validación inline accesible (`role="alert"`), enlace **«¿Olvidó su contraseña?»** (`resetPasswordForEmail`) y nota de migración automática del progreso de invitado.
2. **Pantalla de Inicio `app/(tabs)/index.tsx` (Módulo 1):**
   - **Zona 1 — Cabecera curva (`28 dp`):** saludo con alias, estado *«Sin conexión listo»*, píldora de racha UTC-6 (sin emojis del sistema), y punto focal de la **categoría activa** (*«Categoría activa · X de Y dominadas»*, barra de progreso y único CTA `52 dp` *«Continuar práctica»*). En primera apertura (*Zero Dead Screens*), mostrar estado *«Aprende tu primera seña»* sin métricas en cero.
   - **Zona 2 — Vitrina «Seña del día»:** cálculo determinista diario por fecha local (`America/Managua`) sin red; muestra etiqueta *«Seña del día»*, glosa en MAYÚSCULAS, **únicamente la categoría debajo** y botón reproducir (`48 × 48 dp`) que abre un `BottomSheet` (`--ease-sheet`) con demostración rápida y salto a practicar.
   - **Zona 3 — Lista única agrupada (4 accesos):** *1) Práctica con cámara* (5 categorías), *2) Minijuegos* (6 modos sin cámara), *3) Conoce la historia del LSN* (navega a Comunidad → Cultura) y *4) Mapa de escuelas LSN* (navega a Comunidad → Mapa).

#### Criterios de verificación (*Definition of Done*)
- [ ] Un invitado nuevo entra en 1 toque sin internet y no ve contadores en cero (*Zero Dead Screens*).
- [ ] Crear cuenta o entrar con Google después de haber usado la app como invitado migra el progreso local sin duplicados.
- [ ] El flujo «¿Olvidó su contraseña?» maneja validación de correo, falta de red y confirmación clara.

---

### Fase 5 — Módulo 2 (Diccionario Visual Completo)

#### Objetivo
Implementar la exploración de las **10 categorías canónicas**, búsqueda instantánea sin tildes, gestión de favoritas y ficha técnica detallada con los 4 parámetros de Stokoe y reproductor multimedia flexible.

#### Documentos guía obligatorios
- [Diseño_Enseñas_Pantallas.md](../02_Diseno_de_Pantallas/Diseño_Enseñas_Pantallas.md) (§8.3)
- [Especificacion_Requerimientos_EnSenas_MVP.md](./Especificacion_Requerimientos_EnSenas_MVP.md) (`RF-07`, `RF-08`, `RF-09`)

#### Responsable sugerido
`Dev A`

#### Pasos detallados
1. **`1.1` Índice de Categorías (`app/(tabs)/dictionary.tsx`):**
   - Cabecera curva (`28 dp`) con buscador reactivo (`< 100 ms`, insensible a tildes y mayúsculas).
   - Píldoras de filtro (`min-height: 48 dp`): *Todas*, *Favoritas (N)*, *Básicas*, *Interacción*, *Entorno*.
   - Cuadrícula simétrica de 2 columnas con las **10 categorías canónicas**, mostrando indicador sutil de soporte de cámara únicamente en las 5 categorías habilitadas (`Alfabeto`, `Números`, `Saludos y normas de cortesía`, `Estados y emociones`, `Colores`).
2. **`1.2` Interior de Categoría (`app/dictionary/[id].tsx`):**
   - Cabecera curva (`24 dp`), botón *Atrás* (`48 × 48 dp`), buscador interno y lista vertical de 1 columna (`min-height: 74 dp` por fila).
   - Cada fila muestra nombre común, `GLOSA:` en MAYÚSCULAS (sin duplicar texto), botón de *Favorito* en Ámbar funcional (`#D97706`/`#F59E0B`) y botón directo de *Cámara* **únicamente si `sena.soporta_camara === true`**.
3. **`1.3` Ficha Detallada de Seña y `1.3B` Visor Pantalla Completa:**
   - Cabecera curva (`20 dp`) con *Atrás*, categoría + posición (`1/N`) y *Favorito*.
   - Tira horizontal desplazable (`min-height: 48 dp`) para $N$ recursos por seña (`Video 1`, `Video 2`, `Avatar 1` y `Avatar 2` Blender, `Imagen 1`), sin ángulos fijos.
   - Visor con etiqueta **«Ilustración referencial»** cuando `es_referencial === true`, controles `48 × 48 dp` fuera del área visual de la mano (`Play/Pausa`, `Repetir`, `1.0× / 0.5×` mediante `expo-video`, respaldo automático si no hay red) y botón de pantalla completa (`1.3B` sobre `#0B1120`).
   - Ficha lingüística: glosa en MAYÚSCULAS, **definición**, **ejemplo de uso (`contexto_uso`)**, **advertencia (`advertencia`, si existe)** y cuadrícula `2 × 2` con los **4 parámetros articulatorios de Stokoe** (*Configuración manual*, *Ubicación*, *Orientación de la palma*, *Movimiento*).
   - CTA primario `52 dp` *«Practicar esta seña con cámara»* visible **únicamente cuando `soporta_camara === true`** (conectado al *placeholder* de Fase 9).

#### Criterios de verificación (*Definition of Done*)
- [ ] Las 10 categorías se filtran y buscan en `< 100 ms` sin internet.
- [ ] Las 5 categorías con `soporta_camara = false` (`Configuración de mano`, `Familia`, `Lugares y orientación`, `Transporte`, `Aula y clases`) ocultan los accesos directos a cámara en `1.2` y `1.3`.
- [ ] Los videos cacheados reproducen en `0 ms` con conmutador `1.0× / 0.5×` y modo pantalla completa `1.3B`.

---

### Fase 6 — Módulo 3A (6 Minijuegos sin Cámara y Repaso Formativo)

#### Objetivo
Construir el Hub de Práctica, la vista anticipada de *Lecciones (Pronto)*, el selector pre-partida con **temporizador opcional en los 6 juegos**, los motores puros de los **6 minijuegos sin cámara** y la pantalla de resumen formativo.

#### Documentos guía obligatorios
- [Diseño_Enseñas_Pantallas.md](../02_Diseno_de_Pantallas/Diseño_Enseñas_Pantallas.md) (§8.4)
- [Diagramas_UML_EnSenas_MVP.md](../05_Diagramas_UML/Diagramas_UML_EnSenas_MVP.md) (§4 Bloque A)
- [Especificacion_Requerimientos_EnSenas_MVP.md](./Especificacion_Requerimientos_EnSenas_MVP.md) (`RF-10..RF-14`)

#### Responsable sugerido
`Dev B`

#### Pasos detallados
1. **`2.0` Hub de Práctica (`app/(tabs)/practice.tsx`):**
   - Cabecera curva (`28 dp`) con racha UTC-6 (`tabular-nums`, sin XP) y `SegmentedControl` (*Actividades* | *Lecciones · Pronto*).
   - En *Actividades*:
     - Bloque **Cámara didáctica IA** con 2 tarjetas: **«Por categoría»** (abre hoja inferior `2.0C` con las **5 categorías habilitadas** hacia el *placeholder* de cámara) y **«Deletrear palabras»** (`CAMARA_DELETREO` hacia *placeholder* de cámara). *(No incluir Modo Libre).*
     - Bloque **Minijuegos sin cámara** con los **6 modos canónicos**: *Adivina la seña*, *Asociación inversa*, *Verdadero o falso*, *Encuentra el par*, *Encuentra el diferente* y *Dactilología*.
   - En *Lecciones · Pronto* (`2.0B`): sendero vertical en S sobrio con aviso amable no bloqueante y CTA de regreso a *Actividades*.
2. **`2.1` Selector Pre-Partida (`BottomSheet` `--ease-sheet`):**
   - Filtro por categoría (cualquiera de las 10), *Todas* o *Favoritas* (con aviso amable si *Favoritas* tiene menos señas que el mínimo requerido).
   - Selector de longitud (`5` o `10` preguntas) y conmutador de **Temporizador opcional (`con_temporizador`) disponible en los 6 minijuegos**.
3. **Motores puros y pantalla `2.2` Juego Activo (`app/practice/game.tsx`):**
   - Implementar la lógica de generación de rondas y evaluación en TypeScript puro dentro de `src/features/practice/engines/`:
     1. *Adivina la seña* (`ADIVINA_SENA`): video/avatar (`1.0× / 0.5×`) $\rightarrow$ 4 opciones de texto.
     2. *Asociación inversa* (`ASOCIACION_INVERSA`): glosa $\rightarrow$ 4 opciones visuales.
     3. *Verdadero o falso* (`VERDADERO_FALSO`): par video/imagen + glosa $\rightarrow$ 2 botones amplios (`56 dp`).
     4. *Encuentra el par* (`EMPAREJA_SENA`): 3 pares usando recursos `IMAGEN` para garantizar `60 FPS`.
     5. *Encuentra el diferente* (`SELECCIONA_DIFERENTE`): 4 señas donde 1 no pertenece al criterio/categoría.
     6. *Dactilología* (`DACTILOLOGIA_ORDEN`): armado de palabra con fichas táctiles $\ge 56\text{ dp}$ retirables (sin teclado completo de 27 teclas).
   - Cabecera fija con salida `✕` mediante confirmación inline no destructiva, barra segmentada, temporizador discreto (`tabular-nums` cuando `con_temporizador = true`), cero vidas y cero XP.
   - Al fallar: retroalimentación constructiva mostrando la respuesta correcta y registro en `@failed_signs_queue`.
4. **`2.3` Resumen de Resultados:**
   - Aciertos, exactitud (`%`), lista *«Señas para repasar hoy»* (con botón a cámara solo si `soporta_camara = true`), y persistencia inmediata de `sesiones_practica` (con `con_temporizador`) + `intentos_sena` en `@offline_sync_queue`.
5. **Pruebas unitarias (`__tests__/features/`):**
   - Probar los 6 generadores de mazos (incluyendo caso borde de *Favoritas* insuficientes y temporizador opcional).

#### Criterios de verificación (*Definition of Done*)
- [ ] Los 6 minijuegos son completamente jugables en modo avión y persisten `sesiones_practica` + `intentos_sena` sin duplicados al reconectar.
- [ ] El temporizador opcional funciona de manera consistente en los 6 modos y registra `con_temporizador = true/false`.
- [ ] Los tests unitarios en `__tests__/features/` pasan al `100 %`.

---

### Fase 7 — Módulo 4 (Comunidad: Cultura + Quiz, Foro, Mapa, Tutor LSN y Recursos)

#### Objetivo
Construir el portal de Comunidad con sus 4 secciones (`Cultura`, `Foro`, `Mapa`, `Tutor y Recursos`), incluyendo la Supabase Edge Function *stateless* del Tutor LSN y los quizzes culturales por apartado.

#### Documentos guía obligatorios
- [Diseño_Enseñas_Pantallas.md](../02_Diseno_de_Pantallas/Diseño_Enseñas_Pantallas.md) (§8.5)
- [Especificacion_Requerimientos_EnSenas_MVP.md](./Especificacion_Requerimientos_EnSenas_MVP.md) (`RF-18..RF-23`)
- [Diagramas_BD_EnSenas.md](../01_Base_de_Datos/v002_Auditoria_MVP/Diagramas_BD_EnSenas.md) (§3C, §4A)

#### Responsable sugerido
`Dev A`

#### Pasos detallados
1. **`4.0` Portal Comunidad (`app/(tabs)/community.tsx`):**
   - Cabecera curva (`28 dp`) con barra horizontal deslizable (`min-height: 48 dp`): **`Cultura`**, **`Foro`**, **`Mapa`**, **`Tutor y Recursos`** (sin FAB flotante).
2. **Sección Cultura y `4.1` Lector Editorial (`app/community/article/[slug].tsx`):**
   - Lectura 100 % offline de Historia del LSN (`1977–hoy`), Ley N.° 675, Ley N.° 763, Mitos y realidades y Decálogo de convivencia.
   - Al cierre de **cada apartado** que contenga `quiz_jsonb`, renderizar el **quiz corto** (3–5 preguntas con explicación inmediata), guardando avance **exclusivamente en `@cultural_quiz_progress`** (nunca en `intentos_sena`).
3. **Sección Foro y `4.2` Detalle de Hilo (`app/community/thread/[id].tsx` + `4.0E`):**
   - Listado con filtros por etiqueta (`COMUNIDAD`, `DUDAS_SENAS`, `CONSEJOS`, `EXPERIENCIAS`) y conmutación automática a `@forum_recent_cache` con banner informativo cuando no hay red.
   - Invitados en modo *Solo lectura* reciben modal amable no punitivo al intentar crear hilo, comentar o votar.
   - Hilos y respuestas (máx. 2 niveles), votos (`▲` / `▼`), eliminación lógica propia (`eliminar_propio_hilo` / `eliminar_propio_comentario`), hoja `--ease-sheet` `4.0E` con validación léxica pedagógica y botón de reportar (dispara ocultamiento preventivo al 3.er reporte independiente).
4. **Sección Mapa:**
   - Renderizar mapa vectorial ligero (`react-native-svg` + `assets/map/`) con pines seleccionables desde `directorio_apoyo` (`latitud`, `longitud`), ficha de institución y acciones nativas (`Linking.openURL` hacia **Google Maps**, marcador telefónico y copiar dirección).
5. **Sección Tutor y Recursos (Tutor LSN online + FAQ + Biblioteca `public.recursos`):**
   - Implementar y desplegar una **Supabase Edge Function (`tutor-lsn`)** *stateless* (**sin guardar historial de chat en la base de datos**): recibe la consulta del usuario, realiza búsqueda RAG sobre `senas`, `articulos_culturales`, `directorio_apoyo` y `preguntas_frecuentes`, y devuelve respuesta acotada con referencias a glosas/artículos.
   - En la UI de **Tutor y Recursos**:
     - Mostrar aviso claro de que el **Tutor LSN requiere conexión a internet** (y estado amable no bloqueante en modo avión).
     - Renderizar **tarjetas tocables** dentro de las respuestas del Tutor para saltar directo a la ficha del Diccionario (`1.3`), a Cultura (`4.1`) o a Cámara IA (si `soporta_camara = true`).
     - Incluir debajo/en subfiltro el acceso 100 % offline a **Preguntas Frecuentes (`@faq_local`)** y a la biblioteca de **Recursos (`public.recursos`)**, soportando PDFs empaquetados localmente (`es_local_bundle = true`) y archivos descargables del bucket `'recursos'`.

#### Criterios de verificación (*Definition of Done*)
- [ ] Cultura (con quiz por apartado), Mapa SVG, FAQ y Recursos locales funcionan al `100 %` sin internet.
- [ ] En el Foro, un usuario no puede autorreportarse, no puede comentar en nivel 3 ni ver hilos en `ELIMINADO`, y el 3.er reporte de cuentas distintas oculta el contenido preventivamente.
- [ ] El Tutor LSN responde en línea con tarjetas tocables funcionales y **cero** almacenamiento de historial conversacional en PostgreSQL.

---

### Fase 8 — Módulo 5 (Perfil, Progreso y Ajustes)

#### Objetivo
Completar la vista de Perfil con sus **3 métricas reales**, la vinculación voluntaria de cuenta para invitados, la pantalla de Ajustes con control en vivo de accesibilidad y la gestión de almacenamiento offline (`80 MB`).

#### Documentos guía obligatorios
- [Diseño_Enseñas_Pantallas.md](../02_Diseno_de_Pantallas/Diseño_Enseñas_Pantallas.md) (§8.6)
- [Especificacion_Requerimientos_EnSenas_MVP.md](./Especificacion_Requerimientos_EnSenas_MVP.md) (`RF-24`, `RF-25`, `RF-26`)

#### Responsable sugerido
`Dev A`

#### Pasos detallados
1. **`5.0` Mi Perfil (`app/(tabs)/profile.tsx`):**
   - Cabecera curva (`28 dp`) con avatar de iniciales, alias/correo (o *Aprendiz invitado*) y botón `Ajustes` (`48 × 48 dp`).
   - Banner voluntario para invitados *«Respalda tu avance en la nube»* con hoja `--ease-sheet` para vincular correo o Google OAuth y ejecutar migración idempotente.
   - Tarjeta única de **3 métricas reales** (`resumen_perfil()` / cálculo local para invitados): **Señas dominadas**, **Racha activa (UTC-6)** y **Tiempo dedicado** en `tabular-nums`, con nota aclaratoria de que consultar el diccionario no incrementa las métricas *(sin puntos XP ni logros)*.
   - Accesos a *Ajustes y preferencias*, *Almacenamiento sin conexión* y *Cerrar sesión* (confirmación en 2 pasos).
2. **`5.1` Ajustes y Preferencias (`app/settings.tsx`):**
   - Cabecera curva compacta (`20 dp`) con gradiente oficial y 4 bloques:
     1. **Cámara didáctica IA:** *Modo espejo*, *Silueta guía*, *Malla de 21 puntos*, *Tiempo del anillo* (`1.0 s`, `1.5 s`, `2.0 s`).
     2. **Apariencia y accesibilidad:** *Tema* (`Sistema`, `Claro`, `Oscuro`), *Tamaño del texto* (`Normal`, `Grande`, `Extra`), *Alto contraste*, *Vibración háptica*, *Efectos de sonido* y *Recordatorio diario (6:30 p. m.)* con `expo-notifications`.
     3. **Almacenamiento sin conexión:** barra de uso frente a cuota de `80 MB`, botón *Descargar catálogo completo* y botón *Vaciar caché de videos* (conservando progreso y favoritos intactos).
     4. **Acerca de y privacidad:** declaración explícita de procesamiento 100 % local en cámara (cero video/imagen guardada) y reconocimiento a la comunidad Sorda y la Ley N.° 675.

#### Criterios de verificación (*Definition of Done*)
- [ ] Cambiar *Tema*, *Tamaño del texto* o *Alto contraste* actualiza toda la app en vivo sin reiniciar.
- [ ] Vaciar caché libera el espacio en `FileSystem` manteniendo intactas las 3 métricas de progreso y favoritos.
- [ ] La pantalla de Perfil muestra exactamente **Señas dominadas**, **Racha activa** y **Tiempo dedicado** (cero XP/logros).

---

### Fase 9 (AL FINAL) — Integración de Edge AI (`src/ai/`) y Módulo 3B (Cámara Didáctica IA)

#### Objetivo
Integrar el motor de visión por computadora en tiempo real sobre Android una vez que `Dataset_LSN/` entregue los modelos `.tflite` entrenados y validados, reemplazando el *placeholder* de la pantalla `2.4` sin alterar el resto de módulos.

#### Documentos guía obligatorios
- [Plan_Entrenamiento_IA_LSN.md](../04_IA_y_Vision/Plan_Entrenamiento_IA_LSN.md)
- [Contrato_Landmarks_y_Datos_IA.md](../04_IA_y_Vision/Contrato_Landmarks_y_Datos_IA.md)
- [Diagramas_IA_LSN.md](../04_IA_y_Vision/Diagramas_IA_LSN.md)
- [Diagramas_UML_EnSenas_MVP.md](../05_Diagramas_UML/Diagramas_UML_EnSenas_MVP.md) (§3)

#### Responsable sugerido
`Dev B`

#### Pasos detallados
1. **Incorporar artefactos exportados desde `Dataset_LSN/`:**
   - Copiar a `assets/models/` los archivos validados (`Macro-F1 >= 0.90`, `ECE <= 0.05`, `0` ops Flex): `modelo_estatico.tflite`, `modelo_dinamico.tflite`, `labels_estatico.txt`, `labels_dinamico.txt`, `feature_contract.json` y `golden_vectors.json`.
   - Subir la versión oficial al bucket `modelos-ia` y registrarla en `public.versiones_modelo_ia` (`es_vigente = true`) con su hash `SHA-256`.
2. **Implementar y validar paridad matemática (`src/ai/contract.ts`, `src/ai/normalizer.ts`):**
   - Implementar exactamente los 5 pasos del contrato: compensación de espejo frontal y canonización `Left -> Right`, Selector de Mano Activa, traslación a muñeca `0` + escala palmar rígida `mcp_mean_3d` (`{5, 9, 13, 17}`), marco ortonormal $(\vec{v}, \vec{u}_{\text{palma}}, \vec{n})$ y recorte/remuestreo temporal `T = 30` para dinámicas.
   - Generar el vector estático de **`104` *floats*** y el tensor dinámico de **`(30, 93)` *floats***.
   - Ejecutar prueba automatizada en `__tests__/ai/` contra los **`50` casos de `golden_vectors.json`**: **criterio obligatorio error absoluto máximo $< 10^{-5}$**.
3. **Implementar carga segura e inferencia (`src/ai/tfliteRunner.ts`, `src/ai/stability.ts`):**
   - Instalar/activar `react-native-vision-camera` (v4+), `react-native-worklets-core`, plugin nativo de **MediaPipe Hands** y `react-native-fast-tflite`.
   - `tfliteRunner.ts`: verificar actualización OTA en `versiones_modelo_ia` validando `modelo_sha256` y `contract_version`, con *fallback* automático al modelo empaquetado en `assets/models/`.
   - `stability.ts`: suavizado **EMA ($\alpha = 0.35$)**, margen Top-1/Top-2 $\ge 0.15$, máscara de dominio por las **5 categorías habilitadas**, anillo radial de estabilidad (`camera_hold_time_ms` `1000 / 1500 / 2000 ms` a confianza `≥ 85 %` con tolerancia a `1–2` frames de micro-corte) y guardias preventivas Ámbar (luminancia `< 45`, `mcp_mean_3d < 0.06`, bordes `< 0.04` o `> 0.96`, pérdida de mano `> 500 ms`).
4. **Implementar `src/ai/frameProcessor.ts`:**
   - Captura frontal `480p @ 20–24 FPS` procesada en RAM **sin espejado previo** a MediaPipe Hands y **sin guardar foto, video ni landmarks**.
5. **Construir la pantalla `2.4` Cámara Didáctica IA (`app/practice/camera.tsx`):**
   - Superficie oscura inmersiva fija `#0B1120` (independiente del tema general).
   - `TopBar` minimalista con salida `48 × 48 dp` y conmutadores `Malla` / `Guía`.
   - `CameraGuideFrame`, `GhostOverlay`, `ReferencePIP` (`88 × 88 dp` tocable), malla de 21 *landmarks* en `#22C55E`, `StabilityRing` y `MultichannelFeedbackPill` (Éxito `#22C55E` + `Haptics` + audio, Ajuste Ámbar `#F59E0B`, Reintento no punitivo).
   - Tarjeta recuperable si el permiso `CAMERA` es denegado, con enlace a Ajustes de Android.
   - Conectar los **3 modos del MVP 1** (**sin Modo Libre**, reservado a Fase 2):
     1. **Por categoría (`CAMARA`):** selector `2.0C` limitado a las 5 categorías habilitadas (*Alfabeto, Números, Saludos y normas de cortesía, Estados y emociones, Colores*).
     2. **Desde ficha del Diccionario (`CAMARA`):** verificación directa de la glosa (`soporta_camara = true`).
     3. **Deletrear palabras (`CAMARA_DELETREO`):** secuencia guiada letra a letra para formar palabras usando el clasificador dactilológico.

#### Criterios de verificación (*Definition of Done*)
- [ ] `50/50` casos de `golden_vectors.json` pasan con error $< 10^{-5}$.
- [ ] En dispositivo Android físico, la inferencia TFLite tarda `< 2 ms` (estático) y `< 6 ms` (dinámico) sin caída de fluidez.
- [ ] Verificar con inspección de almacenamiento que la cámara **nunca** escribe fotos, videos ni archivos de landmarks en disco ni realiza peticiones de red durante la inferencia.

---

### Fase 10 — Auditoría Integral, Pruebas en Dispositivos Reales y Compilación `.apk`

#### Objetivo
Validar calidad visual, accesibilidad WCAG 2.2 AA, resiliencia *offline*, rendimiento y seguridad antes de empaquetar el instalador Android (`.apk`) para las pruebas piloto.

#### Documentos guía obligatorios
- [Especificacion_Requerimientos_EnSenas_MVP.md](./Especificacion_Requerimientos_EnSenas_MVP.md) (§3 `RNF-01..RNF-10`)
- [Especificacion_Stack_Tecnologico_y_Arquitectura_Propuesta.md](./Especificacion_Stack_Tecnologico_y_Arquitectura_Propuesta.md) (§4)

#### Responsable sugerido
`Ambos`

#### Pasos detallados
1. **Auditoría WCAG 2.2 AA y adaptabilidad:**
   - Probar todas las vistas desde `320 × 640 dp` hasta `430 × 860 dp` con escalado tipográfico `Normal (1.0×)`, `Grande (1.12×)` y `Extra (1.20×)`, Modo Claro, Modo Oscuro, Alto Contraste y `useReducedMotion()` activo en Android.
2. **Prueba integral *Offline-First* y recuperación de red:**
   - Instalar app limpia en modo avión: completar onboarding, entrar como invitado, consultar diccionario, jugar los 6 minijuegos (con y sin temporizador), practicar con Cámara IA, leer Cultura y responder quizzes, consultar Mapa/FAQ/Recursos.
   - Activar Wi-Fi/datos, vincular correo o Google OAuth y verificar migración completa en Supabase sin duplicados (`sincronizar_sesion()`).
3. **Pruebas de seguridad y privacidad:**
   - Verificar almacenamiento en Android Keystore (`SecureStore`), caducidad de token sin expulsión offline, rechazo de `.tflite` con hash alterado y funcionamiento correcto del Foro (votos, 2 niveles de respuesta, 3 reportes preventivos).
4. **Compilación de `.apk` firmado para distribución del piloto:**
   - Generar compilación *release* con **EAS Build** (`profile: preview` o `production` con R8/ProGuard) o localmente mediante `npx expo run:android --variant release`.
   - Instalar y validar el `.apk` final en dispositivos Android físicos de gama de entrada/media (`2–3 GB` RAM, Android 8.0+ / API 26+).

#### Criterios de verificación (*Definition of Done*)
- [ ] `0` pantallas rotas, `0` desbordamientos tipográficos y `0` *crashes* en dispositivos Android reales de gama de entrada/media.
- [ ] Instalador `.apk` firmado probado en frío (instalación limpia desde cero) superando el flujo completo del Primer MVP.
