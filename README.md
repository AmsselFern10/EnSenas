# EnSeñas — App móvil Android (LSN)

**EnSeñas** es una aplicación móvil Android orientada al **estudio inicial y la práctica interactiva del Lenguaje de Señas Nicaragüense (LSN)** para personas oyentes de la comunidad universitaria (UCN, sede Jinotepe).

> **Importante:** EnSeñas **no es un traductor automático** ni sustituye a docentes o intérpretes certificados de LSN. La cámara funciona únicamente como **verificación didáctica** de señas individuales durante la práctica y **no graba, almacena ni transmite video o imágenes**.

## Funciones principales

- **Acceso y onboarding:** inducción breve, modo invitado 100 % offline y cuenta registrada con correo o Google OAuth (incluye recuperación de contraseña y migración del progreso de invitado a cuenta).
- **Inicio:** saludo personalizado, estado sin conexión, racha de estudio diaria (hora de Nicaragua, UTC-6), categoría activa con progreso, seña del día y accesos directos.
- **Diccionario visual:** 10 categorías temáticas, búsqueda en tiempo real, ficha con video/avatar, definición, configuración de mano y 4 parámetros articulatorios de Stokoe, favoritos y salto a práctica con cámara cuando la seña lo permite.
- **Práctica interactiva:**
  - **6 minijuegos sin cámara:** Adivina la seña, Asociación inversa, Verdadero o falso, Encuentra el par, Encuentra el diferente y Dactilología (con temporizador opcional).
  - **Cámara IA local (edge):** práctica guiada por categoría o deletreo de palabras con MediaPipe Hands (21 landmarks) e inferencia local con TensorFlow Lite; sin Modo Libre en el MVP.
- **Comunidad y cultura:** artículos culturales y normativos (Ley 675, Ley 763, historia del LSN), quiz por apartado, foro comunitario con votos y reportes, mapa ligero de instituciones de apoyo con redirección a Google Maps, Tutor LSN (RAG por Edge Function) y biblioteca de recursos/PDF.
- **Perfil y ajustes:** estadísticas reales (señas dominadas, racha activa, tiempo dedicado), accesibilidad (espejo de cámara, silueta guía, tamaño de texto, alto contraste), gestión de almacenamiento offline (caché de videos de hasta 80 MB) y sincronización con Supabase.
- **Offline-first:** catálogo, minijuegos, cultura y cámara funcionan sin conexión; las sesiones de práctica se encolan localmente y se sincronizan cuando vuelve la red.

## Stack tecnológico

- **Móvil:** Expo SDK 58, React Native 0.88, React 19, Expo Router, TypeScript, Zustand, Phosphor React Native y Plus Jakarta Sans.
- **Backend:** Supabase (PostgreSQL 15 + RLS, Auth/GoTrue y Edge Functions) mediante `@supabase/supabase-js` + **Cloudflare R2** para los binarios públicos (buckets `senas-media`, `modelos-ia` y `recursos` con egress $0).
- **Local/offline:** AsyncStorage, SecureStore, caché LRU de medios (`expo-file-system`), cola de sincronización y tombstones.
- **IA local:** MediaPipe Hands + TensorFlow Lite (pipeline en `src/ai/`).
- **Pruebas y calidad:** Jest + Testing Library, `tsc --noEmit`.

## Inicio rápido

```powershell
cd C:\EnSenas\App_EnSenas
npm install
# .env ya debe existir localmente; si no, créalo desde .env.example
npm start          # Expo dev server (dev-client)
npm run android    # compilar/instalar en Android
npm run typecheck  # comprobación TypeScript
npm test           # pruebas Jest
```

### Variables de entorno

El proyecto usa **solo variables públicas** `EXPO_PUBLIC_*` (Expo las incrusta en el cliente):

| Variable | Descripción |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | URL del proyecto Supabase (`https://hybxbsvboterhjsjxzdx.supabase.co`). |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Clave pública `anon` del proyecto. |
| `EXPO_PUBLIC_R2_MEDIA_URL` | URL pública del bucket R2 `senas-media` (videos, avatares, imágenes y pósters). |
| `EXPO_PUBLIC_R2_MODELS_URL` | URL pública del bucket R2 `modelos-ia` (artefactos `.tflite` y etiquetas). |
| `EXPO_PUBLIC_R2_RESOURCES_URL` | URL pública del bucket R2 `recursos` (PDFs, guías e imágenes descargables). |

- `.env.example` documenta la plantilla; `.env` es local e ignorado por Git.
- **Nunca** colocar `service_role`, contraseñas ni claves privadas en `.env` del cliente móvil.
- Si `.env` no existe, créalo copiando `.env.example` y completando los valores del proyecto.

## Estructura del proyecto

- `app/` — rutas de Expo Router (pestañas `Inicio`, `Diccionario`, `Practicar`, `Comunidad`, `Perfil`, flujos de acceso y pantallas de detalle).
- `src/features/` — módulos por dominio (`auth`, `home`, `dictionary`, `practice`, `community`, `profile`).
- `src/data/` — capa de datos: `local/` (almacenamiento, caché LRU, semillas), `repositories/`, `supabase/` y `sync/` (cola offline y sincronización de catálogo).
- `src/store/` — stores Zustand (`session`, `practice`, `dictionary`, `preferences`, `sync`, `sessionBridge`).
- `src/core/` — bootstrap de la app, constantes y navegación.
- `src/ui/` — sistema de diseño: `tokens/`, `theme/`, `components/`.
- `src/ai/` — pipeline de inferencia local (normalizador, estabilidad, frame processor, runner TFLite).
- `src/utils/` — utilidades transversales.
- `__tests__/` — pruebas unitarias y de integración.
- `supabase/` - configuración, Edge Functions (`tutor-lsn`, `admin-dashboard`, `admin-catalog`, `admin-media`, `admin-ai-models`, `admin-contents`, `admin-moderation`, `admin-users`) y migraciones SQL canónicas (`migrations/0001`-`0013`).
- `Diseños/` — documentación de diseño y auditoría local (ignorada por Git).

Más detalle en [`ARCHITECTURE.md`](./ARCHITECTURE.md).

## Backend y migraciones

- **Fuente canónica de migraciones:** `supabase/migrations/` (`0001`-`0013`: consolidación del MVP, gobernanza admin W1, catálogo multimedia/IA W2, desacople a Cloudflare R2, contenidos/moderación/usuarios W3, endurecimiento de uploads/concurrencia/índices de búsqueda, importación masiva transaccional del catálogo y acciones masivas/reordenamiento/completitud). Ver [`supabase/README.md`](./supabase/README.md) y [`supabase/CONSOLIDACION_MIGRACIONES.md`](./supabase/CONSOLIDACION_MIGRACIONES.md).
- El histórico `001`-`014` se conserva como referencia en `Diseños/01_Base_de_Datos/v002_Auditoria_MVP/` y no debe reaplicarse.
- **Edge Functions:** `tutor-lsn` (Tutor LSN) y `admin-dashboard`, `admin-catalog`, `admin-media`, `admin-ai-models`, `admin-contents`, `admin-moderation`, `admin-users` (panel admin con JWT + MFA + RBAC y firma SigV4 hacia Cloudflare R2).
- **Almacenamiento de binarios:** Cloudflare R2 (`senas-media`, `modelos-ia`, `recursos`) con lectura pública y escritura exclusivamente vía URLs prefirmadas desde las Edge Functions. Supabase Storage no se usa para binarios del catálogo.
- **Panel web admin desacoplado:** repositorio hermano `../ensenas-admin` (Vite + React + TS) - Hitos W1, W2 y W3 implementados.

## Documentación de diseño

La documentación de diseño y auditoría vive en `Diseños/` (carpetas `01_Base_de_Datos` a `06_Identidad_Visual`), separada del código ejecutable y respaldada por fuera de Git. La especificación visual de referencia es `Diseños/02_Diseno_de_Pantallas/Diseño_Enseñas_Pantallas.md`.

## Alcance y limitaciones del MVP

- Repertorio acotado de **señas aisladas** (estáticas y dinámicas simples) según recolección y validación; no incluye conversaciones fluidas ni traducción continua.
- Plataforma objetivo **Android** (sin soporte iOS en esta etapa).
- Evaluación TAM de aceptación tecnológica (facilidad de uso percibida, utilidad percibida e intención de uso), no medición de aprendizaje efectivo.
- Los modelos `.tflite`, videos definitivos y PDFs finales se incorporan cuando el corpus validado esté disponible; la app ya implementa la lógica y los contratos para consumirlos.
