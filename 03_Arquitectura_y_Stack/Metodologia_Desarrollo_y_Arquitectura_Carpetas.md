# Metodología de Desarrollo, Arquitectura del Sistema y Estructura de Carpetas — EnSeñas

**Proyecto:** *EnSeñas* — Aplicación móvil para el aprendizaje del Lenguaje de Señas Nicaragüense (LSN)  
**Fecha:** 2026-12-15 (Actualización alineada al Primer MVP y estructura vigente de `App_EnSeñas/`)  
**Propósito:** Definir, con criterio técnico libre de sesgos, la metodología de desarrollo más adecuada para este caso real, la arquitectura de software recomendada y el orden exacto de carpetas del proyecto antes de iniciar la programación.

---

## 1. Selección de Metodología de Desarrollo

### 1.1 Realidad operativa del proyecto (los hechos)
Antes de elegir una metodología de libro, hay que reconocer las condiciones concretas de *EnSeñas*:
1. **Equipo de desarrollo:** **2 desarrolladores** trabajando en frentes paralelos con revisión cruzada de código, asistidos por herramientas de IA y validación puntual de un asesor metodológico y especialistas de LSN. No existe un equipo grande de 5–9 personas ni un *Scrum Master* ni un *Product Owner* separados.
2. **Doble naturaleza del producto:** no es solo una aplicación CRUD móvil; combina **desarrollo de software móvil *offline-first*** (`React Native + Supabase`) con un **pipeline experimental de visión artificial** (`Dataset_LSN` $\rightarrow$ `MediaPipe` $\rightarrow$ `TensorFlow Lite`) donde la calidad del modelo depende del corpus disponible.
3. **Restricción de tiempo y alcance:** debe producir un **Primer MVP funcional** verificable dentro del calendario de tesis, sin desperdiciar semanas en burocracia documental ni ceremonias artificiales.

### 1.2 Comparativa honesta de metodologías candidatas

| Metodología | Encaje con 2 desarrolladores | Encaje con flujo de IA / Dataset | Riesgo principal en este proyecto | Veredicto |
|---|---|---|---|---|
| **Cascada (*Waterfall*)** | Medio | **Malo.** Si falla la precisión de una seña en cámara (`R` vs. `U`), no permite volver a depurar el corpus sin romper fases cerradas. | Descubrir tarde en la integración Android que el modelo falla en luz real. | **Descartada** |
| **Scrum puro** | **Malo.** Roles (`PO`, `SM`, *Dev Team*) y ceremonias formales pesadas siguen siendo excesivos e improductivos para `2` personas. | Regular. Los *Sprints* rígidos de 2 semanas chocan con bloqueos irregulares de grabación de señas. | Burocracia innecesaria frente a una pareja que coordina directamente por Git/PRs. | **Descartada** |
| **Kanban puro** | Bueno (tablero compartido visible, sin roles ficticios). | Bueno para tareas irregulares de corpus. | Carece de **hitos integrables cerrados**; sin metas de corte, los dos integrantes pueden desfasarse entre UI e IA. | **Insuficiente solo** |
| **Scrumban ligero (2 personas)** *(adaptado de `Scrumban_Desarrollo_Agil_Evolutivo_Modular.md`)* | **Bueno:** con `2` desarrolladores ya cobran sentido el tablero compartido, una sincronización semanal breve (15 min) y la revisión cruzada de Pull Requests. | Regular: organiza bien la parte móvil, pero por sí solo no modela el ciclo experimental de datos y métricas `.tflite`. | Sin acoplar un ciclo específico de IA, los cambios del modelo pueden romper la app móvil. | **Válida como opción secundaria** |
| **Híbrido: Desarrollo Iterativo-Incremental por Hitos + Kanban Compartido (Software) y CRISP-ML(Q) (IA)** | **Óptimo.** Cero roles ficticios; permite trabajar **en paralelo** por módulos con tablero Kanban compartido (`WIP = 2–3`, PRs cruzados y reunión semanal de 15 min) e hitos integrables claros. | **Óptimo.** **CRISP-ML(Q)** (estándar específico para sistemas con aprendizaje automático) cubre exactamente el ciclo *Requisitos $\rightarrow$ Calidad de Datos $\rightarrow$ Entrenamiento $\rightarrow$ Evaluación $\rightarrow$ Despliegue/Monitoreo* `.tflite`. | Exige respetar contratos congelados (`types.ts`, `contract.ts`, `tokens/`) para evitar bloqueos y conflictos de *merge*. | **RECOMENDADA** |

### 1.3 Justificación, supuestos y conciliación con la tesis

- **Por qué es la mejor opción real para *EnSeñas* (con 2 desarrolladores):**
  1. **Trabajo en paralelo sin fricción ni burocracia:** el **Desarrollador A** avanza en núcleo móvil, UI, datos y Supabase mientras el **Desarrollador B** avanza en el pipeline de IA, cámara y práctica, coordinándose mediante un tablero Kanban compartido (`WIP = 2–3`), revisiones cruzadas de código (*Pull Requests*) y una sincronización semanal de 15 minutos, sin inventar ceremonias de Scrum corporativo.
  2. **Separación natural del riesgo de IA mediante CRISP-ML(Q):** los modelos `.tflite` no avanzan al mismo ritmo que las pantallas. **CRISP-ML(Q)** permite al Desarrollador B iterar `Datos → Entrenamiento → Matriz de Confusión → Exportación` en `Dataset_LSN/` en paralelo con las pantallas, conectándose mediante un contrato fijo (`Contrato_Landmarks_y_Datos_IA.md` + `golden_vectors.json`).
  3. **Supuestos y cuándo cambiaría esta recomendación:** asume un equipo de **2 personas** trabajando en ramas paralelas sobre GitHub durante la ventana de tesis. Si el equipo creciera a 4 o más personas con un cliente externo continuo, entonces sí convendría formalizar *Sprints* completos bajo **Scrumban** o **Scrum ligero**.
- **Cómo conciliarlo con `Scrumban_Desarrollo_Agil_Evolutivo_Modular.md` si ya está en tu documentación:**
  - *Camino 1 (Más limpio):* adoptar explícitamente **Desarrollo Iterativo-Incremental con flujo Kanban compartido** para la aplicación móvil y **CRISP-ML(Q)** para el componente de IA, dejando el documento previo de Scrumban como antecedente analizado.
  - *Camino 2 (Si la docente ya aprobó el título Scrumban):* mantener el marco general **Scrumban ligero para 2 desarrolladores** (con tablero compartido, límites WIP y sincronización semanal breve), acoplándole **CRISP-ML(Q)** para el pipeline de IA.

### 1.4 Hoja de ruta ejecutable en 4 Hitos Verticales (Primer MVP)

| Hito | Qué queda funcionando y verificable al cierre | Dependencia IA |
|---|---|---|
| **Hito 1 — Núcleo *Offline-First*, Acceso y Diccionario** | App Shell (5 pestañas), `0.1–0.3C` (Invitado + Correo + Google OAuth + ¿Olvidó su contraseña?), M1 Inicio, M2 Diccionario (**10 categorías canónicas**) en `0 ms` desde paquete JSON, caché LRU `80 MB`, temas Claro/Oscuro y escalado WCAG 2.2. | Ninguna (usa videos/avatares/ilustraciones). |
| **Hito 2 — Práctica sin Cámara y Sincronización Supabase** | BD v3.1 desplegada en Supabase (**18 tablas** + RLS), M3A con los **6 minijuegos sin cámara** y temporizador opcional en todos (`con_temporizador`), `@failed_signs_queue`, `@offline_sync_queue`, `sincronizar_sesion()` y migración Invitado $\rightarrow$ Cuenta. | Ninguna. |
| **Hito 3 — Pipeline IA y Cámara Didáctica (M3B)** | Ejecución del pipeline CRISP-ML(Q) en `Dataset_LSN` sobre las **5 categorías habilitadas en cámara** (*Alfabeto, Números, Saludos y normas de cortesía, Estados y emociones, Colores*), exportación `.tflite` `Float16` (`104` estático + `(30, 93)` `Conv1D + GRU`), prueba de paridad `golden_vectors.json` ($< 10^{-5}$), integración `Vision Camera + MediaPipe + Fast TFLite` en `Expo Dev Build`, Cámara guiada + Deletrear palabras (`CAMARA_DELETREO`), `StabilityRing` y alertas Ámbar. | **CRISP-ML(Q) v1.0.0** cerrado y verificado. |
| **Hito 4 — Comunidad, Tutor LSN, Perfil Completo y Piloto Android** | M4 Cultura + Quiz corto por apartado (`quiz_jsonb`), Mapa vectorial SVG + Google Maps, Foro (votos, 2 niveles, 3 strikes) y **Tutor LSN online (stateless) + Recursos (`public.recursos`)**; M5 Perfil (**señas dominadas, racha activa, tiempo dedicado**) y Ajustes completos; compilación `.apk` vía EAS Build y pruebas en dispositivos Android reales. | Actualización OTA SHA-256 verificada en `modelos-ia`. |

---

## 2. Arquitectura Elegida del Sistema

### 2.1 Comparativa rápida de patrones estructurales

| Alternativa | Ventajas | Desventajas para *EnSeñas* | Veredicto |
|---|---|---|---|
| **Carpetas por tipo de archivo** (`screens/`, `components/`, `hooks/` globales) | Rápida al inicio con 3 pantallas. | Al llegar a `15+` vistas, `6` minijuegos y `Edge AI`, los archivos de un mismo módulo quedan dispersos; difícil mantener fronteras MVP vs. Fase 2. | **Descartada** |
| ***Clean Architecture* estricta** (Entities, UseCases, DTOs, Mappers, DI Container por módulo) | Máximo desacoplamiento teórico. | Exceso de código repetitivo (*boilerplate*) para un equipo de `2` personas en ventana de tesis; duplica interfaces sin necesidad real cuando ya existe TypeScript + Zustand + Supabase. | **Descartada** |
| **Arquitectura Modular por Dominio con Capas Ligeras (*Feature-Based Modular Layered*)** | Agrupa cada módulo del MVP en su carpeta (`features/dictionary`, `features/practice`, etc.), mientras aísla en capas transversales lo crítico: **`ai/`** (Edge AI), **`data/`** (Repository Local/Nube) y **`ui/`** (Design System). | Requiere respetar una regla simple: las pantallas solo llaman a sus `stores`/`hooks` o `repositories`, nunca importan `supabase` ni cálculos de `landmarks` directo en el JSX. | **ELEGIDA** |

### 2.2 Principios de frontera de la arquitectura elegida
1. **`app/` (Expo Router) es delgado:** solo declara rutas, parámetros de navegación y *layouts* (`Tabs` y `Stack`); cada ruta renderiza la pantalla correspondiente desde `src/features/<modulo>/screens/`.
2. **Aislamiento total de Edge AI (`src/ai/`):** el normalizador geométrico puro (`normalizer.ts`) está en TypeScript puro sin depender de React Native ni de la cámara, lo que permite probarlo directamente en Jest/Vitest contra `golden_vectors.json` antes de compilar en Android.
3. **Un solo punto de verdad para datos (`src/data/repositories/`):** los *stores* de Zustand y las vistas consultan al repositorio (`dictionaryRepo`, `practiceRepo`, `communityRepo`, `profileRepo`), que resuelve primero desde local (`AsyncStorage` / `FileSystem` / `SecureStore`) y sincroniza en segundo plano con `src/data/supabase/`.
4. **Expansión limpia a Fase 2:** agregar *Lecciones (Módulo 3)* en el futuro consiste en añadir `src/features/lessons/` sin tocar `dictionary/`, `practice/` ni `ai/`.

### 2.3 Reparto de Trabajo en Paralelo (2 Personas) y Reglas de Integración Git

El diagrama visual de esta arquitectura y división de carpetas se encuentra en [diagramas/Arquitectura_Modular_y_Orden_Carpetas_2Devs.mmd](diagramas/Arquitectura_Modular_y_Orden_Carpetas_2Devs.mmd) ([SVG](diagramas/Arquitectura_Modular_y_Orden_Carpetas_2Devs.svg)).

- **Desarrollador A (Núcleo App, UI/UX, Datos y Supabase):**
  - Responsable de `app/` (Expo Router y App Shell), `src/ui/` (*Design System* WCAG 2.2), `src/data/` (repositorios, `AsyncStorage`, `SecureStore`, caché LRU `80 MB`, sincronización y Supabase BD v3.0) y los módulos `src/features/{auth,home,dictionary,community,profile}/`.
- **Desarrollador B (Pipeline de IA, Cámara Didáctica y Práctica):**
  - Responsable de `Dataset_LSN/` (CRISP-ML(Q), entrenamiento y `.tflite`), `src/ai/` (`normalizer.ts`, `tfliteRunner.ts`, `stability.ts`, `frameProcessor.ts`) y el módulo `src/features/practice/` (`2.4 Cámara IA` + motores de los `6` minijuegos sin cámara).
- **Contratos compartidos congelados (evitan bloqueos entre ambos):**
  - `src/data/supabase/types.ts` (tipos del esquema v3.1 de **18 tablas**).
  - `src/ai/contract.ts` + `golden_vectors.json` (paridad Python $\leftrightarrow$ TypeScript $< 10^{-5}$).
  - `src/ui/tokens/` (paleta, tipografía y espaciado).
- **Reglas obligatorias de GitHub para 2 desarrolladores:**
  1. Rama `main` protegida (prohibido hacer *push* directo; todo cambio entra por *Pull Request*).
  2. Ramas cortas por tarea (`feat/m1-diccionario`, `feat/ai-normalizer`, `fix/sync-lru`).
  3. **Revisión cruzada:** todo PR del Desarrollador A lo revisa y aprueba el Desarrollador B (y viceversa) tras pasar pruebas unitarias (`__tests__/`).
  4. **Archivos compartidos con coordinación previa:** avisar antes de editar `app/_layout.tsx`, `package.json`, `app.config.ts` o `src/ui/tokens/` para prevenir conflictos de *merge*.

---

## 3. Orden Exacto de Carpetas

### 3.1 Nivel Maestro del Workspace (`C:\Users\windows 10 pro\Documents\EnSeñas\`)

```text
EnSeñas/
├── Dataset_LSN/                         # Corpus audiovisual + Pipeline Python CRISP-ML(Q) (independiente del APK)
│   ├── 00_Crudo/                        # Videos originales inmutables
│   ├── 01_Anotaciones_Segmentos/        # Timestamps de corte
│   ├── 02_Corpus_Depurado/              # Clips, imágenes y CSV crudos de MediaPipe
│   ├── 03_Dataset_Entrenamiento/        # Splits sin fuga (train/val/test) + tensores + paquetes .tflite exportados
│   ├── 04_Externos/                     # Datasets de apoyo (solo entran en Train)
│   ├── 05_Datasets_Normalizados/        # Salidas intermedias normalizadas
│   └── Scripts_y_Automatizacion/        # Scripts de curación, entrenamiento y exportación
│
├── Metodologia/                         # Documento maestro de tesis, bibliografía, instrumentos TAM y anexos
│
└── App_EnSeñas/                         # Diseño y futuro código fuente de la aplicación móvil Android
    ├── 01_Base_de_Datos/                # Esquema SQL v3.1 (18 tablas), pruebas PGlite, auditoría y diagramas
    ├── 02_Diseno_de_Pantallas/          # Especificación de pantallas, navegación global y wireflow
    ├── 03_Arquitectura_y_Stack/         # Requerimientos, stack, metodología y diagramas de arquitectura
    ├── 04_IA_y_Vision/                  # Plan de entrenamiento, contrato landmarks y flujo Edge AI
    ├── 05_Diagramas_UML/                # Casos de uso, secuencias, componentes y despliegue UML
    ├── 06_Identidad_Visual/             # Logo y activos de marca
    └── [Futuro código móvil Expo]       # Se inicializará aquí cuando se autorice pasar a implementación
```

### 3.2 Estructura del Futuro Proyecto Móvil (`App_EnSeñas/` en fase de implementación)

*(Nota: hoy `App_EnSeñas/` permanece en **solo diseño**. Esta estructura es el plano oficial para cuando se autorice crear el proyecto Expo).*

```text
App_EnSeñas/
├── 01_Base_de_Datos/ .. 06_Identidad_Visual/  # Documentación de diseño (conservada intacta como referencia)
├── app.config.ts                        # Configuración Expo Dev Build (permisos CAMERA, iconos, Hermes, plugins nativos)
├── package.json
├── tsconfig.json                        # strict: true, alias @/* -> src/*
├── .env.example                         # Variables públicas (EXPO_PUBLIC_SUPABASE_URL / ANON_KEY; nunca secrets)
│
├── assets/                              # Recursos empaquetados dentro del APK (garantía 0 ms primer arranque)
│   ├── catalog/                         # Semilla JSON inicial (categorías, señas, artículos, directorio, FAQ)
│   ├── fonts/                           # Plus Jakarta Sans (400, 500, 600, 700)
│   ├── map/                             # Geometría SVG del mapa vectorial local (Carazo / Managua)
│   ├── models/                          # Respaldo empaquetado: modelo_estatico.tflite, modelo_dinamico.tflite, labels_*.txt, feature_contract.json
│   └── media/                           # Logo, láminas de Onboarding e ilustraciones referenciales base
│
├── app/                                 # Expo Router (solo enrutamiento y App Shell; cero lógica de negocio)
│   ├── _layout.tsx                      # Root Layout (ThemeProvider, fuentes, ErrorBoundary, verificación inicial sesión)
│   ├── index.tsx                        # Splash + redirección inteligente según @ensenas_user_session
│   ├── (auth)/                          # Stack sin BottomTabBar (0.2 Onboarding, 0.3 Acceso, 0.3B/C Correo)
│   ├── (tabs)/                          # App Shell fijo de 5 pestañas (Inicio, Diccionario, Practicar, Comunidad, Perfil)
│   ├── dictionary/[id].tsx              # 1.2 Interior de categoría y 1.3 Ficha / 1.3B Visor pantalla completa
│   ├── practice/
│   │   ├── game.tsx                     # 2.2 Juego activo (6 modos) y 2.3 Resumen de resultados
│   │   └── camera.tsx                   # 2.4 Cámara Didáctica IA (#0B1120)
│   ├── community/
│   │   ├── article/[slug].tsx           # 4.1 Lector editorial + Quiz cultural (quiz_jsonb)
│   │   └── thread/[id].tsx              # 4.2 Detalle de hilo del foro
│   └── settings.tsx                     # 5.1 Ajustes y Preferencias
│
├── src/
│   ├── ai/                              # Capa Edge AI (aislada y testeable fuera de la UI)
│   │   ├── contract.ts                  # Carga y valida feature_contract.json (contract_version, umbrales)
│   │   ├── normalizer.ts                # Funciones puras: canonización, mcp_mean_3d, Selector Mano Activa -> 104 y 30x93
│   │   ├── stability.ts                 # EMA, margen top1-top2, StabilityRing con tolerancia a micro-cortes y guardias Ámbar
│   │   ├── tfliteRunner.ts              # Carga react-native-fast-tflite (SHA-256 + fallback a assets/models/)
│   │   └── frameProcessor.ts            # Worklet Vision Camera + MediaPipe Hands
│   │
│   ├── data/                            # Capa de Datos (Repository Pattern)
│   │   ├── local/
│   │   │   ├── asyncStorageKeys.ts      # Constantes tipadas (@ensenas_user_session, @offline_sync_queue, etc.)
│   │   │   ├── secureStore.ts           # Envoltorio Expo SecureStore para JWT
│   │   │   ├── lruVideoCache.ts         # Gestor de caché en Expo FileSystem con cuota estricta de 80 MB
│   │   │   └── seedLoader.ts            # Carga inicial desde assets/catalog/
│   │   ├── supabase/
│   │   │   ├── client.ts                # Cliente @supabase/supabase-js conectado a SecureStore
│   │   │   └── types.ts                 # Tipos generados desde PostgreSQL (18 tablas)
│   │   ├── sync/
│   │   │   ├── syncWorker.ts            # Drenaje idempotente de @offline_sync_queue vía rpc('sincronizar_sesion')
│   │   │   └── catalogSync.ts           # Delta por updated_at + limpieza de tombstones (activo = false)
│   │   └── repositories/                # Fachadas únicas consumidas por stores/pantallas
│   │       ├── authRepository.ts
│   │       ├── dictionaryRepository.ts
│   │       ├── practiceRepository.ts
│   │       ├── communityRepository.ts
│   │       └── profileRepository.ts
│   │
│   ├── store/                           # 5 almacenes Zustand del Primer MVP
│   │   ├── useSessionStore.ts
│   │   ├── usePreferencesStore.ts
│   │   ├── useDictionaryStore.ts
│   │   ├── usePracticeStore.ts
│   │   └── useSyncStore.ts
│   │
│   ├── features/                        # Módulos funcionales (componentes, lógica de UI y pantallas por dominio)
│   │   ├── auth/                        # Onboarding, Acceso 1 toque, Login/Registro y modal de vinculación
│   │   ├── home/                        # Cabecera curva, Tarjeta Seña del día, Racha UTC-6
│   │   ├── dictionary/                  # Categorías, Buscador, Ficha Stokoe, Reproductor 1.0x/0.5x
│   │   ├── practice/                    # Hub, 6 motores de minijuegos, Resumen y Overlay de Cámara IA
│   │   ├── community/                   # Lector cultural, Quiz local, Foro (2 niveles/3 strikes), Mapa SVG, Tutor LSN online y Recursos
│   │   └── profile/                     # Perfil (métricas reales), Ajustes en vivo y Gestión de almacenamiento 80 MB
│   │
│   ├── ui/                              # Design System compartido (Clean Academic EdTech — Operate Mode)
│   │   ├── tokens/                      # Colores (Claro/Oscuro/Cámara/Alto Contraste), tipografía óptica y espaciado
│   │   ├── components/                  # PrimaryButton, SecondaryButton, TopBar, BottomSheet, SegmentedControl, Pill
│   │   └── theme/                       # Provider dinámico de tema, escala de texto y prefers-reduced-motion
│   │
│   └── utils/                           # Fechas UTC-6 (America/Managua), normalización de texto sin acentos, UUID v4
│
└── __tests__/                           # Pruebas automatizadas críticas
    ├── ai/                              # Prueba de paridad normalizer.ts vs. golden_vectors.json (< 1e-5)
    ├── data/                            # Pruebas de cola offline idempotente, caché LRU 80 MB y tombstones
    └── features/                        # Pruebas de cálculo de racha local, filtros y motores de minijuegos
```
