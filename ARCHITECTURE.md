# Arquitectura de desarrollo — EnSeñas (App móvil)

Documento técnico de referencia para desarrolladores. Describe cómo está organizado el proyecto, el flujo de datos, el contrato offline-first, los tokens de diseño y las convenciones de trabajo.

---

## 1. Visión general

EnSeñas es una app **Android offline-first** (Expo + React Native + TypeScript) con arquitectura híbrida **Supabase** (PostgreSQL + RLS, Auth y Edge Functions) + **Cloudflare R2** (almacenamiento de objetos públicos con egress \$0). La app:

- Mantiene el catálogo (categorías, señas, multimedia, contenidos, recursos) en caché local para funcionar sin internet.
- Registra la práctica como **eventos inmutables** y los sincroniza de forma idempotente cuando hay red.
- Ejecuta la verificación de señas con **visión por computadora local** (MediaPipe Hands + TFLite), sin enviar ni almacenar video.
- Se complementa con un **Panel Web Admin desacoplado** (`../ensenas-admin`, Vite + React) que opera contra el mismo backend mediante Edge Functions privilegiadas.

```
┌──────────────────────────── App móvil (Android / Expo) ───────────────────────────┐
│  app/ (rutas Expo Router)                                                          │
│    └── src/features/* (UI + hooks por dominio)                                     │
│          ├── src/store/* (Zustand: session, practice, dictionary, preferences, sync)│
│          ├── src/ai/* (MediaPipe/TFLite local)                                     │
│          └── src/data/* (repositories, local storage, sync, supabase client)       │
└───────────────┬────────────────────────────────────────────────────────────────────┘
                │ HTTPS (anon key + JWT) / lecturas RLS / deltas updated_at
                ▼
┌──────────────────────────── Supabase (proyecto hybxbsvboterhjsjxzdx) ───────────────┐
│  PostgreSQL 15 (18 tablas en 5 dominios + RLS + RPCs) · Auth (GoTrue)               │
│  Edge Functions: tutor-lsn · admin-dashboard · admin-catalog · admin-media ·        │
│                  admin-ai-models (firma SigV4 hacia Cloudflare R2)                  │
└────────────────────────────────────────────────────────────────────────────────────┘
                ▲
                │ HTTPS lectura pública (rutas relativas + EXPO_PUBLIC_R2_*_URL)
┌──────────────────────────── Cloudflare R2 (egress \$0) ─────────────────────────────┐
│  Buckets públicos: senas-media (≤15 MB) · modelos-ia (≤10 MB) · recursos (≤15 MB)   │
└────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Orden y significado de carpetas

```
App_EnSenas/
├─ app/                         Rutas Expo Router (pantallas y layouts)
│  ├─ _layout.tsx               Raíz: fuentes, splash, bootstrap, Stack
│  ├─ (auth)/                   Onboarding, acceso, login, callback OAuth, reset
│  ├─ (tabs)/                   5 pestañas: index(Inicio), dictionary, practice, community, profile
│  ├─ dictionary/               Detalle de seña y lista interior
│  ├─ practice/                 Cámara y juego
│  └─ community/                Artículo, quiz, hilo del foro
├─ src/
│  ├─ ai/                       Pipeline de inferencia local
│  ├─ core/                     Bootstrap, constantes y navegación transversal
│  ├─ data/                     Capa de datos (única que habla con almacenamiento/red)
│  │  ├─ local/                 AsyncStorage, SecureStore, semillas, caché LRU, descargas, sesión
│  │  ├─ repositories/          Acceso por dominio (auth, dictionary, practice, profile, community, sync)
│  │  ├─ supabase/              Cliente Supabase, timeouts y tipos del esquema
│  │  └─ sync/                  Worker de cola offline y sincronización de catálogo
│  ├─ features/                 Módulos funcionales por dominio
│  │  ├─ auth/                  Acceso, sesión, onboarding
│  │  ├─ home/                  Inicio y seña del día
│  │  ├─ dictionary/            Diccionario, búsqueda y fichas
│  │  ├─ practice/              Hub, 6 minijuegos, cámara IA, dactilología
│  │  ├─ community/             Cultura, foro, mapa, tutor, recursos
│  │  └─ profile/               Perfil, ajustes, métricas y almacenamiento
│  ├─ store/                    Zustand: useSessionStore, usePracticeStore, useDictionaryStore,
│  │                            usePreferencesStore, useSyncStore, sessionBridge
│  ├─ ui/                       Sistema de diseño
│  │  ├─ tokens/                colors, typography, spacing, motion
│  │  ├─ theme/                 ThemeProvider (Claro/Oscuro/Sistema/Alto contraste)
│  │  └─ components/            Componentes reutilizables accesibles
│  └─ utils/                    Utilidades puras (fechas, diccionario, texto, sonidos)
├─ __tests__/                   Pruebas Jest por dominio
├─ assets/                      Fuentes, iconos, imágenes y datos semilla locales
├─ supabase/
│  ├─ config.toml               Configuración de funciones (verify_jwt)
│  ├─ functions/                Edge Functions: tutor-lsn, admin-*, _shared/ (r2.ts)
│  ├─ migrations/               Migraciones SQL canónicas (0001–0006, consolidadas v2)
│  └─ README.md / CONSOLIDACION_MIGRACIONES.md
├─ Diseños/                      Documentación de diseño/auditoría local (ignorada por Git)
├─ android/                      Proyecto nativo generado por Expo (CNG; no editar a mano)
├─ app.config.ts                Configuración Expo (incluye ajuste de build Windows)
├─ package.json / tsconfig.json
├─ .env.example                 Plantilla de variables públicas
└─ README.md / ARCHITECTURE.md
```

### Regla de dependencias entre capas

1. `app/` y `src/features/` **no** ejecutan SQL ni acceden directo a AsyncStorage/Supabase: usan hooks/stores/repositorios.
2. `src/store/` coordina estado de sesión y dominio; los repositorios (`src/data/repositories`) son la única puerta a Supabase/almacenamiento local.
3. `src/data/sync/` encapsula la cola offline y la sincronización incremental del catálogo.
4. `src/ui/` y `src/utils/` no dependen de features (para evitar ciclos).
5. El ciclo `useSessionStore ↔ usePracticeStore` se rompe con `src/store/sessionBridge.ts`.
6. La app móvil **solo** usa la clave pública `anon` y JWT de usuario; las operaciones privilegiadas viven en Edge Functions.

---

## 3. Flujo de arranque y estado

1. `app/_layout.tsx` carga fuentes, controla splash y delega en `useAppBootstrap`.
2. `useAppBootstrap` hidrata en orden: preferencias → sesión → catálogo local → contador de pendientes → práctica; luego reconcilia la caché LRU de vídeos y recursos en segundo plano y arranca el listener de red.
3. **Estado remoto/dominio:** Zustand (`useSessionStore`, `usePracticeStore`, `useDictionaryStore`, `usePreferencesStore`, `useSyncStore`).
4. **Persistencia local:** claves centralizadas en `src/data/local/asyncStorageKeys.ts` (prefijos `@ensenas_*`, sesión, colas, caché de catálogo, estadísticas, quiz, foro, LRU, recursos). Los datos privados se purgan en `signOut`/cambio de cuenta (`privateUserData.ts`).
5. **Sesión:** invitado local (`guest:<uuid>`) o cuenta Supabase (`auth:<uuid>`). `sessionContext.ts` mantiene `sessionEpoch` para invalidar operaciones en vuelo al cambiar de sesión. La migración invitado→cuenta reasigna eventos y progreso; `signOut` usa `scope: 'local'` y limpia estado privado.

---

## 4. Contrato offline-first y sincronización

### Tablas del backend (5 dominios)
- **Identidad:** `perfiles`, `preferencias_usuario`.
- **Catálogo:** `categorias`, `senas`, `multimedia_senas`.
- **Práctica/IA:** `tipos_actividad`, `versiones_modelo_ia`, `favoritos`, `sesiones_practica`, `intentos_sena`.
- **Comunidad:** `hilos_foro`, `comentarios_foro`, `votos_foro`, `reportes_moderacion`.
- **Cultura/recursos:** `articulos_culturales`, `directorio_apoyo`, `preguntas_frecuentes`, `recursos`.

### Sincronización de catálogo
- El cliente descarga deltas por `updated_at` y **tombstones** mediante la RPC `obtener_tombstones_catalogo(p_desde)` (categorías, señas, multimedia, recursos, artículos, directorio y preguntas frecuentes).
- Las bajas son **lógicas** (`activo = false`); nunca `DELETE` físico en catálogo. El trigger `set_updated_at()` actualiza `updated_at`.
- El cursor `@ultima_sync` solo avanza si la consulta de tombstones fue exitosa.

### Cola de práctica offline
- Cada sesión se serializa como evento con UUID de cliente y `owner_id`; se guarda en `@offline_sync_queue` (validación runtime, respaldo ante JSON corrupto, tope de 500 eventos).
- `syncWorker.ts` drena en orden FIFO por `ocurrio_en`, con deduplicación por `id`, sin paralelismo; los errores permanentes van a `@offline_quarantine_queue`, los transitorios conservan el evento y detienen el drenado.
- El servidor expone `sincronizar_sesion(p_sesion, p_intentos)` idempotente (`ON CONFLICT DO NOTHING`), con verificación de propiedad de sesión, límite de 200 intentos, duración acotada y bloqueo de JWT anónimos.
- **Caché de medios:** LRU de 80 MB (`src/data/local/lruVideoCache.ts`) con descarga temporal, validación y evicción posterior; descargas de recursos/PDF en `Paths.document/ensenas-downloads` con reconciliación al arranque.
- **Ahorro de datos:** la preferencia `wifi_only_downloads` se respeta en detalle de seña, reproductor y descargas de recursos; las descargas masivas revalidan Wi-Fi dentro del bucle.

---

## 5. IA local (MediaPipe Hands + TFLite)

`src/ai/` implementa el pipeline de verificación didáctica:

- `frameProcessor.ts` / `contract.ts` — captura de frames y contrato de entrada/salida.
- `normalizer.ts` — normalización de los 21 *landmarks* de la mano.
- `stability.ts` — ventana temporal de estabilidad (≥ 85 % de confianza durante 1.5 s continuos).
- `tfliteRunner.ts` — inferencia local con modelo `.tflite` empaquetado/descargado.
- `index.ts` — punto de entrada del módulo.

**Privacidad:** los frames se procesan en memoria; no se guardan ni se suben video, imágenes ni landmarks crudos.

---

## 6. Sistema de diseño y paleta oficial

Tokens en `src/ui/tokens/` (`colors.ts`, `typography.ts`, `spacing.ts`, `motion.ts`). Estilo **Clean Academic EdTech – Operate Mode**, regla 60-30-10 y WCAG 2.2 AA.

### Paleta principal

| Rol | Modo claro | Modo oscuro |
|---|---|---|
| Primario (Turquesa) | `#0B6E68` (texto sobre primario `#FFFFFF`) | `#2DD4BF` (texto `#042F2E`) |
| Primario suave | `#E6F5F3` | `#113837` |
| Secundario (Azul Pacífico) | `#0A5894` | `#38BDF8` |
| Secundario suave | `#EAF4FC` | `#122D47` |
| Éxito (Verde) | `#008240` | `#22C55E` |
| Advertencia (Ámbar) | `#D97706` | `#F59E0B` |
| Error (Coral) | `#DC2626` | `#F87171` |
| Fondo | `#F7F8F6` | `#0B1120` |
| Superficie | `#FFFFFF` | `#162032` |
| Borde | `#E5E7E3` | `#263348` |
| Texto principal | `#111827` | `#F8FAFC` |
| Texto secundario | `#4B5563` | `#94A3B8` |

- **Gradiente de cabecera:** claro `#0B6E68 → #095F6E → #0A5894`; oscuro `#0D3538 → #0E2F44 → #122D47`.
- **Cámara IA:** fondo fijo `#0B1120` con overlay `rgba(15, 23, 42, 0.78)`.
- **Alto contraste:** variantes `HIGH_CONTRAST_LIGHT` / `HIGH_CONTRAST_DARK` (fondo/tarjeta `#FFFFFF`/`#000000`, borde `#000000`/`#FFFFFF`, texto `#000000`/`#FFFFFF`, primario `#005A54` en claro y Turquesa `#2DD4BF` en oscuro).

### Tipografía y espaciado

- **Fuente única:** Plus Jakarta Sans (400, 500, 600, 700). Escalado óptico amortiguado (`NORMAL 1.0`, `GRANDE 1.12`, `EXTRA_GRANDE 1.22`) según rol; `tabular-nums` en KPIs.
- **Espaciado base 8 dp (paso 4):** `4, 8, 12, 16, 20, 24, 32`.
- **Radios:** chip `8`, botón `12`, tarjeta `16`, tarjeta grande `20`, hoja `24`, cabecera `28`.
- **Áreas táctiles:** mínimo `48 × 48 dp`; botón primario `52`, pestaña inferior `60`.
- **Movimiento:** duraciones/curvas en `motion.ts`; respetar `useReducedMotion`/`prefers-reduced-motion`.

### Accesibilidad

- Contraste WCAG 2.2 AA, foco visible, etiquetas accesibles, navegación por teclado donde aplique, escalado de texto, alto contraste y feedback multicanal (color + icono + texto).
- Terminología: «Lenguaje de Señas Nicaragüense (LSN)», «comunidad Sorda», «persona Sorda».

---

## 7. Entorno y configuración

`.env.example`:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=tu-anon-key-publica
EXPO_PUBLIC_R2_MEDIA_URL=https://tu-bucket-media.r2.dev
EXPO_PUBLIC_R2_MODELS_URL=https://tu-bucket-modelos.r2.dev
EXPO_PUBLIC_R2_RESOURCES_URL=https://tu-bucket-recursos.r2.dev
```

- **`.env`** es local (ignorado por Git) y ya existe en el entorno de desarrollo; si falta, copiar `.env.example` y completar con los valores del proyecto `hybxbsvboterhjsjxzdx`.
- Solo variables `EXPO_PUBLIC_*` (públicas). **Prohibido** `service_role`, contraseñas o secretos en el cliente.
- El panel admin (carpeta hermana `../ensenas-admin`) usa `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_ADMIN_ENV_LABEL` y `VITE_ADMIN_IDLE_TIMEOUT_MS`; su `service_role` vive solo en Edge Functions.

### Scripts

| Comando | Uso |
|---|---|
| `npm start` | Expo dev server (dev-client) |
| `npm run android` | Compilar/instalar Android (`expo run:android`) |
| `npm run typecheck` | TypeScript (`tsc --noEmit`) |
| `npm test` | Jest |

---

## 8. Convenciones de código y trabajo

- **TypeScript estricto**, sin `any` implícito; utilidades puras en `src/utils`, efectos/IO en `src/data`.
- **Feature-first:** cada dominio en `src/features/<dominio>` con `screens/`, `components/`, `hooks/`, `engines/`, `utils/`.
- **Nombres en inglés para código** (archivos/exportaciones técnicas) y **copy en español** para la interfaz.
- **Acceso a datos:** siempre vía `src/data/repositories` y `src/data/local`; no importar `supabase` directamente en componentes.
- **Pruebas:** archivos `__tests__/**/*.test.ts(x)`; cubrir autorización, cola offline, caché, filtros de catálogo y lógica de minijuegos.
- **Migraciones:** toda modificación de esquema se agrega como archivo incremental en `supabase/migrations/` (nunca editar migraciones ya aplicadas). Los diseños/documentación local viven en `Diseños/` (ignorado por Git).
- **Secretos:** nunca en el repositorio ni en variables públicas.
- **Git:** ramas cortas por tarea, PR con revisión cruzada, WIP acotado (2–3 tareas por desarrollador).

---

## 9. Backend, migraciones y panel admin

- **Migraciones canónicas:** `supabase/migrations/0001`–`0006` (línea base consolidada v2 que pliega las 13 migraciones anteriores `0001`–`0013` y los añadidos administrativos W1–W3): `0001_extensiones_tipos_tablas.sql` (extensiones, helpers normalizadores y 18 tablas móviles en su forma final, sin Supabase Storage), `0002_indices_vistas.sql` (índices definitivos, GIN trigram, unicidad dual IA y vistas), `0003_funciones_triggers.sql` (funciones, RPCs y triggers del dominio móvil), `0004_rls_privilegios.sql` (RLS y `GRANT`/`REVOKE` del dominio móvil), `0005_gobernanza_admin.sql` (tablas `admin_usuarios`, `bitacora_admin`, `admin_idempotencia`, suspensión en `perfiles` y RPCs administrativas: métricas duales, búsquedas, importación/acciones masivas, reordenamiento y completitud) y `0006_indice_idempotencia_y_default_media.sql` (índice FK `idx_admin_idempotencia_admin_id` y default seguro `p_es_referencial DEFAULT false`). Los binarios públicos viven en Cloudflare R2 (`senas-media`, `modelos-ia`, `recursos`) con subida directa por URL prefirmada SigV4 (`cache-control;host` inmutable firmado), validación de magic bytes/SHA-256 y borrado compensatorio seguro. La importación/exportación tabular y la carga masiva de multimedia se documentan en `ensenas-admin/docs/IMPORTACION_MASIVA_Y_MULTIMEDIA.md`; las acciones masivas, reordenamiento y resiliencia editorial en `ensenas-admin/docs/ACCIONES_MASIVAS_REORDEN_RESILIENCIA.md`.
- **Edge Functions:**
  - `tutor-lsn` — búsqueda/consulta RAG del Tutor LSN; `verify_jwt = true`.
  - `admin-dashboard` - métricas agregadas del panel admin + consumo real de buckets R2 vía `ListObjectsV2`; `verify_jwt = true`; guard RBAC en `functions/_shared/admin/` (JWT + MFA `aal2` + `app_metadata.admin_role` + `admin_usuarios.activo` en vivo + CORS exacto).
  - `admin-catalog`, `admin-media` y `admin-ai-models` - catálogo léxico, multimedia (subida directa a R2 con URL prefirmada SigV4, verificación `HEAD` y borrado compensatorio) y modelos IA (verificación de tamaño/MIME, SHA-256 en servidor, activación atómica y rollback).
  - `admin-contents`, `admin-moderation` y `admin-users` - Hito W3: CRUD con baja lógica de artículos, directorio, FAQ y recursos (subida a R2 `recursos`), moderación del foro con máquina de estados (`ELIMINADO` terminal) y gestión mínima de perfiles/suspensión con auditoría.
  - `_shared/r2.ts` - cliente S3-compatible mínimo para Cloudflare R2 con firma AWS SigV4 (sin SDKs).
- **Panel admin:** `../ensenas-admin` (repositorio independiente, Vite + React + TS), documentado en `../ensenas-admin/docs/HITO_W1.md`, `../ensenas-admin/docs/HITO_W2.md`, `../ensenas-admin/docs/HITO_W3.md` y `../ensenas-admin/docs/MARCO_ARQUITECTONICO.md`.
