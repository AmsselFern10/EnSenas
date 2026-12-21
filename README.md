# App EnSeñas

> **Estado actual: SOLO DISEÑO UI/UX.** No generar código de producción móvil (React Native / Expo) en esta carpeta hasta completar y aprobar la arquitectura visual en Figma.

Carpeta destinada a la aplicación móvil orientada al estudio del **Lenguaje de Señas Nicaragüense (LSN)** (futura implementación en React Native + Expo + TypeScript + MediaPipe + inferencia local `.tflite` *offline-first*).

## Especificación oficial de diseño

Consulta el documento rector completo en [`Diseños/02_Diseno_de_Pantallas/Diseño_Enseñas_Pantallas.md`](./Diseños/02_Diseno_de_Pantallas/Diseño_Enseñas_Pantallas.md), alineado con **WCAG 2.2 Nivel AA**, **Mayer**, **DUA**, **m-Learning** e **ISO 9241-11**:

- **Estilo oficial:** *Clean Academic EdTech — Operate Mode* (regla `60–30–10`, tema Claro `#F7F8F6` / `#FFFFFF`, tema Oscuro `#0B1120` / `#162032` y Cámara IA inmersiva fija `#0B1120`).
- **Paleta cromática:** Primario Turquesa (`#0B6E68` Claro · `#2DD4BF` con tinta `#042F2E` Oscuro), Azul Pacífico puntual (`#0A5894` / `#38BDF8`) y Verde funcional (`#008240` / `#22C55E`), sin amarillo decorativo.
- **Tipografía oficial (`Plus Jakarta Sans`):** Pesos `400`, `500`, `600`, `700` con `tabular-nums` y **escalado óptico amortiguado** (`1.0×` / `1.12×` / `1.20×`–`1.25×`: *Splash* `22 sp`, títulos `18–19 sp`, cabecera y glosas MAYÚS `+0.035em` en `16 sp`, botones `14.5 sp`, filas `14 sp`, cuerpo `14 sp` con escalado completo en lectura, y `10.5–11 sp` fijo `numberOfLines={1}` en las 5 pestañas inferiores para evitar truncamientos).
- **Adaptabilidad y redimensionado:** Diseño fluido probado continuamente desde **`320 × 640 dp` hasta `430 × 860 dp`** (*Container Queries* en prototipos y *Flexbox* en móvil), áreas táctiles mínimas de `48 × 48 dp` y degradación bajo `prefers-reduced-motion` / `useReducedMotion()`.
- **Bloques de pantalla alineados al alcance canónico del Primer MVP (BD v3.1 — 18 tablas):**
  - `8.1` **Módulo 0** — Bienvenida, Onboarding (3 láminas), Acceso en 1 toque (Invitado offline + Correo + **Google OAuth activo** + **«¿Olvidó su contraseña?»**).
  - `8.2` **Módulo 0.5 y Módulo 1** — Inicio Contextual (cabecera curva Turquesa → Azul Pacífico con Categoría activa, vitrina `Seña del día` + hoja rápida y lista única agrupada de 4 accesos: Cámara IA, **6 Minijuegos**, Historia del LSN y Mapa de escuelas LSN) y Barra Inferior translúcida de 5 pestañas completas (**Inicio**, **Diccionario**, **Practicar**, **Comunidad**, **Perfil**).
  - `8.3` **Módulo 2 — Diccionario Visual** (3 vistas con cabecera curva oficial: índice de **7 categorías base obligatorias y 4 complementarias** con búsqueda reactiva y favoritas, listado interior agrupado y ficha detallada con definición, ejemplo de uso, advertencia, selector desplazable para `Video 1/2`, `Avatar 1/2` Blender e imágenes, controles `1.0× / 0.5×` de `48 × 48 dp`, pantalla completa `1.3B`, 4 parámetros de Stokoe y salto directo a cámara solo cuando `soporta_camara = true`).
  - `8.4` **Módulo 3 — Práctica Interactiva Dual** (5 vistas con cabecera curva oficial: Hub con `SegmentedControl` entre *Actividades* [**Cámara IA** *Por categoría* en categorías con corpus validado (`Alfabeto`, `Números`, `Saludos y normas de cortesía`, ampliable a `Familia` u otras $\ge 85\ \%$) + *Deletrear palabras*, **sin Modo Libre en MVP 1**; y **6 minijuegos sin cámara** con **temporizador opcional en todos**] y *Lecciones · Próximamente* con ruta vertical en S; hoja pre-partida `--ease-sheet`, resumen formativo con repaso y Cámara IA fija `#0B1120` con malla de 21 *landmarks*, `GhostOverlay`, `ReferencePIP` y anillo radial de `1.5 s ≥ 85 %`, sin puntos XP ni logros).
  - `8.5` **Módulo 4 — Comunidad** (cabecera curva con selector horizontal de 4 secciones sin FAB flotante: *Cultura* con historia del LSN, Leyes 675/763, mitos, decálogo y **quiz corto por cada apartado**; *Foro* comunitario con votos `▲`/`▼`, reporte y solo lectura para invitados; *Mapa* vectorial ligero + redirección a Google Maps; y **Tutor y Recursos** que une el **Tutor LSN online sin historial en BD** [RAG + tarjetas tocables] con FAQ base y biblioteca `public.recursos` de PDFs locales y descargables).
  - `8.6` **Módulo 5 — Perfil y Ajustes** (2 vistas con cabecera curva oficial, sin puntos XP ni logros: Perfil `5.0` con identidad, respaldo voluntario por correo/Google para invitados, **3 métricas reales** de **Señas dominadas**, **Racha activa UTC-6** y **Tiempo dedicado**, y cierre de sesión en 2 pasos; y Ajustes `5.1` con controles accesibles de Cámara IA, Tema, Escala óptica, Alto contraste, Almacenamiento offline `80 MB` y Privacidad local).

## Migraciones SQL y archivos locales en raíz

- **Fuente oficial de migraciones:** `supabase/migrations/` (5 migraciones consolidadas `0001`–`0005`; ver [`supabase/README.md`](./supabase/README.md) y [`supabase/CONSOLIDACION_MIGRACIONES.md`](./supabase/CONSOLIDACION_MIGRACIONES.md)). El histórico `001`–`014` se conserva como referencia en `Diseños/01_Base_de_Datos/v002_Auditoria_MVP/` y no debe reaplicarse.
- **Herramientas y registros locales:** `sync_drive.ps1` (sincronización manual a Drive, ver `README_SINCRONIZACION.md`), `opencode.json` (configuración local de agente), y logs ignorados por `.gitignore` (`dev_log.txt`, `sync_log.txt`).

