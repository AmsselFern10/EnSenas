# Diseño de Pantallas — Aplicación Móvil EnSeñas

**Proyecto de Investigación:** Desarrollo de aplicación móvil para el aprendizaje del Lenguaje de Señas Nicaragüense (LSN), 2026  
**Prototipo:** *EnSeñas* (Android)  
**Autor:** Br. Amssel Fernando Picado Hernández  
**Fase actual:** Solo Diseño — Arquitectura Visual Alineada al Alcance Canónico del Primer MVP (BD v3.1)

---

## 1. Marco de Restricciones y Reglas Innegociables de la Investigación

Todo criterio visual, de navegación o de interacción de *EnSeñas* queda supeditado a cinco restricciones estructurales establecidas en la tesis:

### 1.1 Naturaleza exacta del producto (Regla de Oro)
*EnSeñas* **no es un traductor ni un intérprete automático** de lengua de señas en tiempo real. Se trata de un prototipo móvil orientado al **aprendizaje formativo inicial y a la práctica interactiva** del **Lenguaje de Señas Nicaragüense (LSN)**. Dentro del flujo educativo, la visión por computadora opera exclusivamente como un **mecanismo de verificación y retroalimentación didáctica** sobre un repertorio básico acotado de señas estáticas y señas dinámicas simples seleccionadas.

### 1.2 Población objetivo y contexto real de uso
El prototipo está dirigido a **personas oyentes que inician su aprendizaje del LSN** (estudiantes, docentes, personal administrativo y público interesado). Las pantallas deben funcionar con solvencia en el uso cotidiano: sesiones breves y autónomas, en aulas, pasillos o espacios con iluminación ambiental variable y sin requerir acompañamiento técnico continuo.

### 1.3 Condicionantes técnicos y de plataforma
- **Plataforma exclusiva:** Dispositivos **Android** (desde gama de entrada con 2–3 GB de RAM hasta gama alta), desarrollado en **React Native + Expo**.
- **Arquitectura *Offline-First* estricta:** Todas las funciones esenciales de aprendizaje (consulta del diccionario visual, actividades sin cámara y cámara de práctica con verificación) deben operar al 100 % sin conexión a internet.
- **Procesamiento local (*Edge AI*):** La cámara frontal extrae **21 *landmarks* tridimensionales** mediante **MediaPipe Hands** y clasifica localmente en memoria con **TensorFlow Lite**, sin grabar, almacenar ni transmitir imágenes o videos de los participantes a la nube.

### 1.4 Frontera MVP (Fase 1) frente a Expansión Evolutiva (Fase 2)
El diseño visual cubre prioritariamente los seis módulos exigibles del **Primer MVP** para la evaluación mediante el Modelo de Aceptación Tecnológica (TAM):

- **Módulo 0:** Bienvenida, *onboarding* breve y acceso inmediato en **Modo Invitado** a un toque (100 % desconectado), más registro/inicio de sesión por correo, **Google OAuth activo en MVP 1** y recuperación de contraseña (**«¿Olvidó su contraseña?»**) en Supabase Auth.
- **Módulo 0.5:** *App Shell* fijo de **5 pestañas** (`Inicio`, `Diccionario`, `Practicar`, `Comunidad`, `Perfil`), *Top Bar* contextual y enrutamiento inteligente sin pantallas vacías (*Zero Dead Screens*).
- **Módulo 1:** Pantalla de Inicio contextual con saludo, estado sin conexión, racha (UTC-6), progreso de categoría activa, *Seña del día* y 4 accesos directos.
- **Módulo 2:** Diccionario Visual con **10 categorías canónicas**, buscador reactivo, favoritos y ficha técnica con glosa, los **4 parámetros articulatorios de Stokoe**, definición, ejemplo de uso, advertencia, tira de recursos (`Video 1/2`, `Avatar 1/2` Blender, `Imagen`) con velocidad `1.0x / 0.5x`, pantalla completa y botón de cámara **solo cuando `soporta_camara = true`**.
- **Módulo 3 (Submódulos 3A y 3B):** Práctica interactiva dual: **3A** con **6 minijuegos sin cámara** (con temporizador opcional en todos) y **3B** con cámara didáctica en tiempo real (**Por categoría** en las 5 categorías habilitadas, desde ficha y **Deletrear palabras**, **sin Modo Libre en MVP 1**) mediante anillo de estabilidad temporal de $1.5\text{ s}$ y umbral de confianza $\ge 85\%$.
- **Módulo 4:** Comunidad con 4 pestañas: **Cultura** (historia del LSN, Ley N.° 675, Ley N.° 763, mitos, decálogo y **quiz corto por apartado**), **Foro** comunitario, **Mapa** ligero desconectado con redirección a Google Maps, y **Tutor y Recursos** (Tutor LSN online stateless sin historial en BD + FAQ base + biblioteca `public.recursos` con PDFs locales).
- **Módulo 5:** Perfil, métricas de avance (**señas dominadas**, **racha activa** en hora UTC-6 y **tiempo dedicado**, sin puntos XP ni logros) y ajustes de cámara y accesibilidad.

La estructura visual adopta el **Patrón Hub** (agrupación mediante selectores internos) para absorber la **Fase 2** (Lecciones guiadas completas, Modo Libre de cámara + LSTM extenso, minijuegos competitivos extra y crowdsourcing `sugerencias_senas`) sin rediseñar ni saturar la barra de navegación base.

### 1.5 Rigor lingüístico, ético y criterio sobre material visual de maquetas
- **Denominación oficial:** Usar siempre **Lenguaje de Señas Nicaragüense (LSN)** conforme a la Ley N.° 675 (2009), reservando *Idioma de Señas de Nicaragua (ISN)* únicamente para referencias históricas previas a 2009.
- **Respeto sociocultural:** Escribir **comunidad Sorda** y **persona Sorda** con «S» mayúscula (Muñoz, 2020). Quedan prohibidos los términos «sordomudo», «mudo», «discapacitados auditivos» como sustantivo, «lengua universal» o usar «gestos» como sinónimo de **señas**. Las **glosas** se escriben siempre en MAYÚSCULAS sostenidas (`HOLA`, `GRACIAS`).
- **Regla para maquetas visuales (Figma):** Las fotografías, siluetas o ilustraciones de manos utilizadas en la entrega de diseño de pantallas cumplen una función **estrictamente referencial (*placeholder*)** para comunicar estructura, jerarquía y flujo general. En ningún caso sustituyen las grabaciones ni las referencias anatómicas reales del corpus LSN validado con especialista.

---

## 2. Análisis Comparativo de Paradigmas y Elección del Tipo de Diseño

Se evaluaron cuatro paradigmas de diseño de interfaz móvil frente a los requisitos metodológicos, cognitivos y técnicos de *EnSeñas*:

| Paradigma evaluado | Coherencia con público universitario (UCN) | Cumplimiento Mayer (2024) y DUA | Cumplimiento WCAG 2.2 AA | Impacto en rendimiento (Android + MediaPipe) | Veredicto |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Gamificación Lúdica Intensiva** *(estética arcade, animaciones constantes, avatares invasivos)* | Baja: infantiliza a estudiantes, docentes y personal administrativo, debilitando la utilidad percibida en el TAM. | Deficiente: vulnera el principio de coherencia por exceso de estímulos decorativos y contradice el enfoque no punitivo. | Variable: fondos saturados y elementos móviles dificultan la lectura rápida. | Negativo: consume ciclos de GPU/RAM en gama de entrada y compite con la cámara. | **Descartado** |
| **2. Minimalismo Extremo / Ultra-Plano** *(acciones ocultas por gestos, iconos sin etiqueta)* | Media: genera incertidumbre en usuarios novatos oyentes que se acercan por primera vez al LSN. | Deficiente: obliga a adivinar rutas, incrementando la carga cognitiva extrínseca. | Riesgoso: incumple comprensibilidad y reduce la claridad de zonas interactivas. | Neutro/Bueno, pero sacrifica usabilidad (ISO 9241-11). | **Descartado** |
| **3. Neomorfismo / Glassmorfismo Pesado** *(desenfoques *blur* generalizados, sombras difusas multicapa)* | Media: atractivo estético superficial, pero poco funcional en consulta rápida. | Medio: los paneles translúcidos restan nitidez entre contenido verbal y visual. | Deficiente: degrada el contraste mínimo ($4.5:1$) bajo luz diurna en pasillos o aulas. | Negativo: el renderizado de *blur* continuo penaliza fluidez durante la inferencia en tiempo real. | **Descartado** |
| **4. Diseño Educativo Funcional Limpio en *Modo Operar* (*Clean Academic EdTech — Operate Mode*)** | **Óptima:** proyecta seriedad académica, cercanía institucional y foco en la tarea formativa. | **Óptima:** prioriza la contigüidad espacial, cero adornos distractores y múltiples canales claros. | **Óptima:** garantiza contraste $\ge 4.5:1$, áreas táctiles $\ge 48\text{ dp}$ y redundancia visual. | **Óptima:** superficies sólidas con bordes de 1 px liberan memoria para MediaPipe y TensorFlow Lite. | **SELECCIONADO** |

### Definición del Tipo de Diseño Seleccionado

El estilo oficial de *EnSeñas* es **Diseño Educativo Funcional Limpio en *Modo Operar* (*Clean Academic EdTech — Operate Mode*)**, construido sobre la base estructural nativa de Android (**Material 3 adaptado**) y refinado con la disciplina de ingeniería de detalle documentada en `Modulo_00_5_Navegacion_Estructura_Global_UI_UX.md` (**Apple Design Foundations + Emil Kowalski + Impeccable *Operate Mode* + Animate-Expo/Mobile-Native**).

Sus rasgos visuales definitorios son:

1. **Estética editorial-académica luminosa y de alta escaneabilidad:** Fondos neutros suaves y tarjetas limpias delimitadas por bordes sutiles de $1\text{ px}$ en lugar de sombras pesadas o gradientes ornamentales.
2. **Protagonismo del contenido pedagógico:** La interfaz se mantiene visualmente silenciosa para que los videos demostrativos, los parámetros de Stokoe y las guías de posición manual concentren toda la atención del aprendiz.
3. **Soporte de Tema Dual con Cámara Inmersiva:**
   - **Tema Dual (Modo Claro y Modo Oscuro)** seleccionable en las pantallas de inicio, diccionario, fichas de señas, actividades sin cámara, módulo cultural y perfil, garantizando legibilidad tanto en aulas luminosas como en estudio nocturno.
   - **Superficie Oscura Inmersiva (obligatoria en la Cámara Didáctica IA)** independientemente del tema general elegido, para maximizar el contraste de la cámara frontal, la silueta guía translúcida (*ghost overlay*), la malla de 21 *landmarks* y el anillo radial de verificación ($1.5\text{ s}$), evitando deslumbramiento y fatiga visual.

---

## 3. Matriz de Trazabilidad Científica y de Ingeniería (Tesis a Decisiones de Diseño)

| Fundamento en la investigación | Fuente / Autor | Traducción obligatoria en el diseño de pantallas |
| :--- | :--- | :--- |
| **Teoría Lingüística de las Lenguas de Señas** | Stokoe (1960, 1980) | La ficha de cada seña presenta la glosa en MAYÚSCULAS, distinción clara entre *seña estática* y *seña dinámica*, y un desglose visual limpio de los **4 parámetros articulatorios**: configuración manual, ubicación/punto de articulación, orientación de la palma y movimiento. |
| **Teoría del Aprendizaje Móvil (*m-Learning*)** | Traxler (2007, 2011); Crompton (2013) | Arquitectura diseñada para microsesiones autónomas y asincrónicas en cualquier horario; indicador discreto de disponibilidad sin conexión (*Offline-First*) y reanudación de la última práctica en un toque. |
| **Modelo TAM — Facilidad de Uso Percibida (FUP)** | Davis (1989) | Cero fricción de entrada mediante **Modo Invitado en un toque**; navegación predecible de **5 pestañas fijas con etiqueta de texto**; principio *Zero Dead Screens* (un usuario nuevo salta al contenido activo sin toparse con métricas en cero). |
| **Modelo TAM — Utilidad Percibida (UP)** | Davis (1989) | Valor formativo visible desde el primer vistazo: reproductor didáctico con conmutador `1.0x / 0.5x`, salto directo desde cada ficha hacia la cámara de verificación e indicaciones concretas de corrección en tiempo real. |
| **Modelo TAM — Intención de Uso (IU)** | Davis (1989) | Experiencia fluida, libre de bloqueos técnicos y con seguimiento constructivo de constancia (**señas dominadas**, **racha activa UTC-6** y **tiempo dedicado**, sin puntos XP ni penalizaciones). |
| **Diseño Universal para el Aprendizaje (DUA)** | Rose & Meyer (2002); CAST (2018) | Representación múltiple (video/ilustración + cámara lenta `0.5x` + descripción breve); vías alternativas de práctica motriz (cámara IA) y cognitiva (actividades sin cámara para entornos con poca luz o silencio); implicación afectiva no punitiva. |
| **Teoría Cognitiva del Aprendizaje Multimedia** | Mayer (2024) | *Principio multimedia:* combinar demostración visual con texto conciso. *Contigüidad espacial:* situar parámetros, glosa o mini-guía junto al área visual correspondiente sin saltos forzados. *Coherencia:* eliminar sonidos, adornos o animaciones que no aporten al aprendizaje. |
| **Accesibilidad Digital (WCAG 2.2 AA)** | W3C (2024) | Contraste mínimo de $4.5:1$ en texto normal y $3:1$ en componentes gráficos; **retroalimentación multicanal obligatoria** (color acompañado siempre de ícono y mensaje textual); zonas táctiles $\ge 48 \times 48\text{ dp}$; soporte para escalado tipográfico (`Normal`, `Grande`, `Extra Grande`) y alto contraste. |
| **Usabilidad** | ISO 9241-11 (2018) | *Eficacia:* estados inequívocos de acierto/ajuste. *Eficiencia:* acceso al camino primario en un toque y mínimo número de pasos intermedios. *Satisfacción:* estética ordenada, limpia y predecible. |
| **Apple Design Foundations** | `Modulo_00_5` | *Simplicidad frente a minimalismo:* priorizar acciones frecuentes sin ocultar la navegación básica. *Respuesta en `pointer-down`:* confirmación visual inmediata al primer contacto del dedo. *Consistencia espacial:* sin transición deslizante horizontal entre pestañas pares. |
| **Emil Kowalski (Design Engineering)** | `Modulo_00_5` | Botones táctiles con respuesta física (`scale(0.97)` en $120\text{ ms}$ `ease-out`); prohibición de apariciones desde `scale(0)` (iniciar desde `scale(0.95)` con opacidad); presupuesto de animación: $0\text{ ms}$ en cambio de pestañas, $\le 150\text{ ms}$ en microinteracciones y $\le 300\text{ ms}$ en hojas inferiores (*bottom sheets*, $\zeta = 1.0$). |
| **Impeccable & Animate-Expo / Mobile-Native** | `Modulo_00_5` | Ejecución de animaciones en el hilo nativo de UI (*Reanimated Worklets* a 60 FPS), hápticos selectivos (`Haptics.selectionAsync()`) y adaptación automática a áreas seguras de Android (*notches*, perforaciones y barra gestual). |

---

## 4. Principios Operativos y Reglas de Coherencia Visual para Figma

### 4.1 Los 7 principios rectores del diseño de pantallas

1. ***Zero Dead Screens* (Cero pantallas vacías):** Ninguna vista inicial debe presentar contadores en cero o tableros desiertos en la primera apertura; el diseño de Inicio contempla un estado de activación directa o tarjetas listas para iniciar el aprendizaje.
2. **Camino primario en un toque:** Las dos acciones centrales del usuario —consultar una seña o practicar frente a la cámara— deben estar accesibles sin menús profundos ni formularios previos.
3. **Estructura fija de 5 pestañas bajo Patrón Hub:** Barra inferior permanente de $60\text{ dp}$ (`Inicio`, `Diccionario`, `Practicar`, `Comunidad`, `Perfil`) acompañada de una *Top Bar* contextual de $56\text{ dp}$, todas con iconos diferenciados entre estado inactivo (lineal) y activo (relleno + píldora suave).
4. **Soporte de Tema Dual y Cámara Inmersiva:** Compatibilidad completa con **Modo Claro** y **Modo Oscuro** en los módulos de navegación y lectura; la cámara didáctica mantiene siempre una superficie oscura inmersiva para priorizar la visibilidad de la mano y las alertas.
5. **Gamificación formativa no punitiva:** Prohibido diseñar corazones, «vidas limitadas» o contadores negativos al fallar una seña. El error se representa con retroalimentación neutral-constructiva (*ámbar/coral suave + instrucción breve*) y envío silencioso a repaso.
6. **Retroalimentación multicanal obligatoria:** Todo estado crítico —especialmente la verificación en cámara mediante el anillo radial de $1.5\text{ s}$ ($\ge 85\%$ de confianza)— combina cambio cromático, iconografía explícita y mensaje textual corto, garantizando accesibilidad ante daltonismo.
7. **Economía gráfica para Android de gama entrada:** Privilegiar tarjetas planas con borde de $1\text{ px}$ y radios consistentes sobre efectos de desenfoque o sombras pesadas que degraden los FPS durante el rastreo de MediaPipe Hands.

### 4.2 Reglas de veracidad institucional y rigor en maquetas

Todo diseño visual, prototipo o pantalla entregable en Figma debe respetar sin excepción las siguientes tres reglas:

1. **Terminología lingüística e identitaria oficial:** Utilizar siempre **Lenguaje de Señas Nicaragüense (LSN)** conforme a la Ley N.° 675 (2009) y escribir **comunidad Sorda** o **personas Sordas** con «S» mayúscula (Muñoz, 2020).
2. **Prohibición de entidades o normas ficticias:** No incluir sellos, comisiones ni normas inventadas en las etiquetas de interfaz; emplear únicamente formulaciones reales del proyecto (por ejemplo: **«Repertorio LSN validado con especialista»**).
3. **Rotulación explícita de material visual referencial:** Cualquier fotografía, silueta o ilustración genérica de una persona o mano ejecutando una seña en los mockups de entrega debe incluir una etiqueta discreta de **«Ilustración referencial»**, dejando constancia de que no sustituye el video oficial del corpus LSN validado.

---

## 5. Sistema Cromático Oficial — Paleta Dual (Fase 2)

### 5.1 Decisión de Identidad Cromática (Dirección 2 aprobada)

Para evitar el aspecto genérico de plantilla corporativa y respetar el principio de coherencia de Mayer (2024), *EnSeñas* adopta una paleta sobria y distintiva basada en la regla **60–30–10**:

- **Primario — Turquesa Profundo / Luminoso:** Identidad protagonista de la aplicación en botones principales, barras de progreso, racha diaria y pestaña activa.
- **Secundario puntual — Azul Pacífico UCN:** Derivado del azul bandera del escudo institucional (`#0890D8`) y calibrado a nivel WCAG AAA para etiquetas destacadas (como *«Seña del día»*) y enlaces institucionales secundarios.
- **Éxito — Verde UCN Verificado:** Derivado del mapa del escudo universitario (`#00A050`), reservado exclusivamente para estados de validación LSN, módulos completados y el anillo de acierto en cámara ($1.5\text{ s}$).
- **Neutros editoriales:** Superficie **Papel Neutro Cálido (`#F7F8F6`)** en Modo Claro y **Noche Pizarra (`#0B1120`)** en Modo Oscuro, eliminando cualquier amarillo decorativo en bordes o fondos de tarjeta.

### 5.2 Tabla Oficial de Tokens Cromáticos (12 Roles — Modo Claro y Modo Oscuro)

| Rol | Nombre | Modo Claro (HEX) | Modo Oscuro (HEX) | Contraste WCAG 2.2 | Uso oficial |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Primario** | Turquesa Profundo / Luminoso | `#0B6E68` (texto `#FFFFFF`) | `#2DD4BF` (botón con texto `#042F2E`; acento/progreso `#2DD4BF`) | `6.10:1` (Claro AA+) · `7.77:1` texto / `8.77:1` sobre card (Oscuro AAA) | Botones principales (*«Practicar con cámara»*), barras de progreso, racha diaria y pestaña activa. |
| **Primario Suave** | Turquesa Claro / Noche | `#E6F5F3` | `#113837` | Superficie de realce | Píldora de pestaña activa, fondos de progreso y selección suave. |
| **Secundario** | Azul Pacífico UCN (Puntual) | `#0A5894` (fondo `#EAF4FC`) | `#38BDF8` (fondo `#122D47`) | `7.40:1` (Claro AAA) · `7.62:1` (Oscuro AAA) | Etiquetas destacadas (*«Seña del día»*) y enlaces institucionales secundarios. |
| **Éxito** | Verde UCN Verificado | `#008240` (fondo `#ECFDF5`) | `#22C55E` (fondo `#052E16`) | `4.92:1` (Claro AA) · `7.16:1` (Oscuro AAA) | Seña reconocida en cámara (anillo 1.5 s), módulo completado y validación LSN. |
| **Advertencia** | Ámbar Guía *(Solo funcional)* | `#D97706` ícono / `#B45309` texto | `#F59E0B` | `5.02:1` (Claro AA) · `8.50:1+` (Oscuro AAA) | Exclusivo para mensajes de ajuste en cámara (*«Acerca tu mano»*, *«Poca luz»*) e ícono de estrella de Favorito activa. |
| **Error / Reintento** | Coral Legible | `#DC2626` (fondo `#FEF2F2`) | `#F87171` (fondo `#3B1219`) | `4.83:1` (Claro AA) · `5.90:1` (Oscuro AA) | Seña no reconocida o error de detección (siempre con ícono + texto, sin penalización). |
| **Fondo App** | Papel Cálido / Noche Pizarra | `#F7F8F6` | `#0B1120` | `16.65:1` / `17.06:1` (AAA) | Fondo general de pantallas en ambos temas. |
| **Superficie / Card** | Blanco Puro / Pizarra Elevada | `#FFFFFF` | `#162032` | Superficie elevada | Tarjetas de módulos, fichas de señas, hojas inferiores y paneles. |
| **Borde y Chip Neutro** | Piedra Suave / Pizarra Borde | Borde `#E5E7E3` · Chip `#F1F3F0` (texto `#374151`) | Borde `#263348` · Chip `#1E293B` (texto `#CBD5E1`) | Metadatos sin sobrecarga | Contornos de 1 px y chips informativos (*«Seña dinámica»*, *«4 parámetros Stokoe»*). |
| **Texto Principal** | Tinta Oscura / Blanco Suave | `#111827` | `#F8FAFC` | `16.65:1` / `17.06:1` (AAA) | Títulos, glosas en MAYÚSCULAS y lectura principal. |
| **Texto Secundario** | Gris Editorial / Pizarra Suave | `#4B5563` | `#94A3B8` | `7.09:1` (Claro AAA) · `6.36:1` (Oscuro AA) | Descripciones cortas, subtítulos y etiquetas auxiliares. |
| **Fondo Cámara IA** | Noche Pizarra *(Fijo)* | `#0B1120` (`rgba(15,23,42,0.78)`) | `#0B1120` (`rgba(15,23,42,0.78)`) | Inmersivo WCAG AA/AAA | Entorno fijo de Cámara Didáctica en ambos temas. |

### 5.3 Reglas operativas de aplicación cromática (Figma y React Native)

1. **Regla 60–30–10 estricta:** El 60 % de cada pantalla corresponde a neutros (fondo y tarjetas), el 30 % a la jerarquía Turquesa + Azul puntual y el 10 % restante a estados semánticos. Queda prohibido usar amarillo o dorado decorativo en bordes o fondos de tarjetas.
2. **Metadatos descriptivos en neutro:** Los chips informativos (*«Seña dinámica»*, *«4 parámetros Stokoe»*) utilizan siempre el token neutro (`#F1F3F0` en claro / `#1E293B` en oscuro) para no saturar visualmente las tarjetas.
3. **Regla de botón primario en Modo Oscuro:** Sobre tarjetas oscuras (`#162032`), los botones principales y distintivos de acción emplean relleno luminoso `#2DD4BF` con tinta oscura `#042F2E` (`7.77:1` AAA), evitando tonos oscuros apagados con texto blanco que pierden jerarquía visual.
4. **Retroalimentación multicanal obligatoria:** Ningún estado crítico depende únicamente del color; el anillo radial de cámara ($1.5\text{ s}$ a $\ge 85\%$), los mensajes de ajuste y los errores combinan color, ícono y texto breve.
5. **Modo Alto Contraste WCAG (Módulo 5):** Cuando el usuario active el modo de alto contraste en Ajustes, las superficies pasan a fondos puros (`#FFFFFF` o `#000000`), el texto a `#000000` o `#FFFFFF`, los bordes de tarjeta se refuerzan a $2\text{ px}$ y los enlaces interactivos muestran subrayado explícito.

---

## 6. Sistema Tipográfico Oficial y Escalas Accesibles (Fase 3)

### 6.1 Familia Tipográfica Seleccionada (Opción 3 — Familia Única Ultraligera)

- **Familia única oficial:** **`Plus Jakarta Sans`** (Google Fonts, licencia SIL OFL, nativa en Figma y compatible con React Native / Expo mediante `@expo-google-fonts/plus-jakarta-sans`).
- **Pesos cargados (solo 4 variantes para proteger el tamaño del APK en Android de gama de entrada):** `Regular (400)`, `Medium (500)`, `SemiBold (600)` y `Bold (700)`.
- **Justificación alineada con la investigación:**
  - Garantiza máxima coherencia visual y cero fricción operativa en Figma al trabajar con una única familia tipográfica.
  - Aporta personalidad moderna y académica que evita la estética genérica de fuentes por defecto (*Roboto* / *Inter*).
  - Ofrece soporte completo de caracteres del español (`ñ`, `Ñ`, `á`, `é`, `í`, `ó`, `ú`, `ü`, `¿`, `¡`), alta legibilidad en **glosas LSN en MAYÚSCULAS** y fluidez estable en dispositivos Android con memoria limitada.

### 6.2 Escala Tipográfica Base y Niveles de Configuración Accesible (Módulo 5 — WCAG 2.2 / DUA)

Definida sobre el marco base móvil Android de **`360 × 800 dp`**. Para evitar que la geometría ancha y la altura de x de `Plus Jakarta Sans` rompan la proporción móvil al activar accesibilidad, se descarta `1.30×`, se mantienen tres niveles (`1.0×`, `1.12×`, `1.20×`–`1.25×`) y se aplica **escalado óptico amortiguado** por rol (`0.45×` en *Display*, `0.50×` en títulos/cabeceras, `0.65×` con tope `1.20×` en controles y escalado completo `1.0×`–`1.25×` únicamente en lectura):

| Nivel / Rol | Normal (`1.0×`) | Grande (`1.12×`) | Extra Grande (`1.20×`–`1.25×`) | Peso | Interlineado / Tracking | Uso oficial |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Display · Wordmark Splash** | `22 sp` | `23.2 sp` *(0.45×)* | `24.0 sp` *(0.45×)* | Bold `700` | `1.15` / `-0.02em` | Logotipo tipográfico centrado en *0.1 Splash*. |
| **H1 · Onboarding / Acceso** | `19 sp` | `20.1 sp` *(0.50×)* | `20.9 sp` *(0.50×)* | Bold `700` | `1.22` / `-0.02em` | Títulos principales en *Onboarding* y *Acceso*. |
| **H1 · Hero Inicio** | `18 sp` | `19.1 sp` *(0.50×)* | `19.8 sp` *(0.50×)* | Bold `700` | `1.22` / `-0.02em` | Categoría focal principal (*«Saludos y cortesía»*). |
| **Cabecera / TopBar y Glosa LSN** | `16 sp` | `17.0 sp` *(0.50×)* | `17.6 sp` *(0.50×)* | Bold `700` | `1.20` / `-0.015em` (`+0.035em`–`+0.04em` en glosa) | Saludo/TopBar (*«Hola, Amssel»*, *«Cuenta con correo»*) y glosas en MAYÚSCULAS (`GRACIAS`). |
| **Botón Primario (`52 dp`)** | `14.5 sp` | `15.6 sp` *(0.65×)* | `16.4 sp` *(tope 1.20×)* | SemiBold `600` / Bold `700` | `1.20` / `0` | Acciones principales (*Continuar práctica*, *Siguiente*, *Entrar*). |
| **Título de Fila / Tarjeta** | `14 sp` | `15.1 sp` *(0.65×)* | `15.8 sp` *(tope 1.20×)* | SemiBold `600` | `1.25` / `0` | Accesos en lista agrupada, categorías y controles secundarios. |
| **Cuerpo / Lectura** | `14 sp` | `15.7 sp` *(1.12×)* | `16.8–17.5 sp` *(1.20×–1.25×)* | Regular `400` | `1.45–1.54` / `0` | Descripciones breves, definiciones y lectura continua. |
| **Etiqueta / Categoría / Badge** | `12 sp` | `12.9 sp` *(0.65×)* | `13.6 sp` *(tope 1.20×)* | Medium `500` / SemiBold `600` | `1.30` / `+0.01em` | Categoría bajo glosa, subtítulos, chips neutros y métricas. |
| **BottomTabBar (5 pestañas)** | `10.5–11 sp` | `10.5–11 sp` *(fijo)* | `10.5–11 sp` *(fijo)* | Medium `500` / Bold `700` | `1.15` / `-0.01em` a `-0.02em` | Excepción fija (`numberOfLines={1}`) sin truncamiento desde `320 dp`. |

### 6.3 Reglas Tipográficas Obligatorias (Stokoe, Mayer, WCAG 2.2 y Módulo 0.5)

1. **Glosas LSN diferenciadas:** Toda glosa se escribe en MAYÚSCULAS sostenidas con peso `Bold 700` y tracking `+0.035em`–`+0.04em` para separarla visualmente del texto explicativo en español.
2. **Números tabulares (`font-variant-numeric: tabular-nums`):** Obligatorios en porcentajes de confianza de la cámara (`85 %`, `92 %`), anillo de estabilidad temporal (`1.5 s`), temporizador opcional, tiempo dedicado y racha diaria para impedir desplazamientos horizontales (*zero layout shift*).
3. **Escalado óptico amortiguado y tope ergonómico (`1.20×`):** Los títulos grandes (`0.45×`–`0.50×` de incremento) y controles (`0.65×` con tope `1.20×`) crecen de forma controlada para preservar áreas táctiles $\ge 48 \times 48\text{ dp}$ sin inflar ni truncar la interfaz móvil; únicamente el texto de lectura recibe el escalado completo.
4. **Mínimo absoluto de lectura:** Ningún texto informativo o etiqueta funcional debe descender de `12 sp` en escala `Normal`. *Excepción ergonómica única:* las 5 etiquetas de `BottomTabBar` se mantienen fijas en **`10.5 sp`** ($\le 375\text{ dp}$) y **`11 sp`** ($> 375\text{ dp}$, `numberOfLines={1}`, tracking `-0.01em` a `-0.02em`) para mostrarse íntegras sin puntos suspensivos (*«Diccionario»*, *«Comunidad»*) desde `320 dp`.
5. **Validación redimensionable sin desbordamientos:** Toda vista se prueba de **`320 × 640 dp` hasta `430 × 860 dp`** (*Container Queries* en prototipos web y *Flexbox* fluido en React Native) junto con los tres niveles de escala tipográfica (`1.0×`, `1.12×`, `1.20×`).

---

## 7. Elementos, Espaciado, Iconografía y Librería de Componentes UI (Fase 4)

### 7.1 Retícula, Espaciado y Geometría (Frame Android `360 × 800 dp`)

- **Layout Grid en Figma:** 4 columnas, margen lateral de **`16 dp`** y medianil (*gutter*) de **`12 dp`**, compatible tanto con listas de 1 columna como con cuadrículas simétricas de 2 columnas.
- **Sistema de espaciado (`8 dp` base con paso fino de `4 dp`):** `4 · 8 · 12 · 16 · 20 · 24 · 32 dp`.
- **Radios de esquina:**
  - Tarjetas principales y visor demostrativo: **`16 dp`**
  - Botones primarios, botones secundarios y barra de búsqueda: **`12 dp`**
  - Chips neutros y etiquetas internas: **`8 dp`**
  - Píldoras de estado, racha y realce de pestaña activa: **`999 dp`**
  - Esquinas superiores de hojas inferiores (*bottom sheets*): **`24 dp`**
- **Elevación y planos:** Tarjetas planas con contorno nítido de **`1 dp`** (`#E5E7E3` en claro / `#263348` en oscuro) y cero sombras pesadas para proteger el rendimiento en Android de gama de entrada; la sombra sutil se reserva exclusivamente para hojas inferiores y controles flotantes sobre la cámara.

### 7.2 Sistema de Iconografía Oficial (`Phosphor Icons`)

- **Librería aprobada:** **`Phosphor Icons`** (gratuita en Figma mediante plugin oficial y compatible con React Native a través de `phosphor-react-native`).
- **Regla de pesos para diferenciación de estados:** Variante **`Regular`** para elementos inactivos y **`Fill`** para elementos activos, cumpliendo la diferenciación visual exigida en `Modulo_00_5` para las 5 pestañas de la barra inferior.
- **Tamaños y ergonomía táctil (WCAG 2.2):** **`24 dp`** en barra inferior y barra superior (*Top Bar*); **`20 dp`** dentro de botones, tarjetas y badges. Todo ícono interactivo se centra en un área táctil mínima de **`48 × 48 dp`**.
- **Prohibición de emojis del sistema:** Queda prohibido usar emojis nativos del sistema operativo en pestañas, insignias, racha o tarjetas; toda iconografía estructural se construye con vectores `Phosphor`.

### 7.3 Disposición Óptima de Listados y Catálogos (Respaldada en la Investigación)

- **Nivel 1 — Categorías del Diccionario:** Cuadrícula simétrica de **2 columnas** (`gap: 12 dp`) para mostrar las categorías principales de un vistazo con mínimo desplazamiento (eficiencia ISO 9241-11).
- **Nivel 2 — Señas dentro de cada Categoría:** **Lista vertical de tarjetas horizontales (`1 columna`, altura mínima `72 dp`)** para impedir el truncamiento de glosas compuestas largas (*«BUENOS DÍAS»*, *«BUENAS NOCHES»*, *«POR FAVOR»*, fricción documentada en `Modulo_01`) y garantizar espacio cómodo para el botón de Favorito y el salto directo a cámara.

### 7.4 Catálogo Oficial de Componentes del UI Kit (4 Bloques para Figma)

| Bloque | Componente UI | Especificación técnica y reglas de uso |
| :--- | :--- | :--- |
| **A. Navegación (*App Shell*)** | `TopBar` | Altura fija **`56 dp`** + *inset* superior (*safe area*); borde inferior `1 dp`. Variantes: `Home` (logo + estado *Offline* + racha), `Catalog` (Atrás + título + filtro), `Detail` (Atrás + título + Favorito) y `Camera` (translúcida minimalista). |
| | `BottomTabBar` | Altura fija **`60 dp`** + *inset* inferior; superficie translúcida (`backdrop-filter: blur(16px)` / `BlurView`, con respaldo sólido bajo transparencia reducida). Exactamente **5 pestañas** completas sin truncamiento (`Inicio`, `Diccionario`, `Practicar`, `Comunidad`, `Perfil`), labels `10.5–11 sp` (`numberOfLines={1}`), área táctil $\ge 64 \times 48\text{ dp}$, icono `Phosphor Regular` (inactivo) / `Fill` + píldora suave (activo) y transición `0 ms`. |
| | `SegmentedControl` | Altura **`44 dp`**, implementa el **Patrón Hub** para alternar subsecciones internas (por ejemplo, *Actividades* / *Lecciones* en Practicar) sin añadir pestañas a la barra inferior. |
| **B. Controles e Interacción** | `PrimaryButton` | Altura **`52 dp`**, ancho completo, radio `12 dp`. Claro: `#0B6E68` con texto `#FFFFFF`; Oscuro: `#2DD4BF` con texto `#042F2E`. |
| | `SecondaryButton` | Altura **`48 dp`**, radio `12 dp`, borde `1.5 dp` sin relleno sólido para acciones complementarias (*Repetir*, *Ver guía*). |
| | `IconButton` | Área táctil obligatoria **`48 × 48 dp`** para *Atrás*, *Favorito* (estrella neutra a ámbar `#D97706` / `#F59E0B`), velocidad `1.0× / 0.5×` y modo espejo. |
| | `SearchBar` | Altura **`48 dp`**, radio `12 dp`, icono de lupa, texto guía claro y botón de borrado rápido en un toque. |
| | `MetaChip` y `StatusBadge` | `MetaChip` en neutro (`#F1F3F0` / `#1E293B`, radio `8 dp`) para metadatos (*Seña estática*, *Seña dinámica*); `StatusBadge` (`999 dp`) para validación LSN, *Seña del día* y racha. |
| **C. Contenedores Didácticos** | `ProgressHeroCard` | Tarjeta focal limpia con banda superior de acento (`3 dp`), barra de avance Turquesa (`6–8 dp`) enfocada en categoría temática activa (*«Categoría activa»* + *«X de Y dominadas»*, sin glosa competidora) y acceso único en 1 toque (*Zero Dead Screens*). |
| | `CategoryCard` y `SignListCard` | `CategoryCard` en cuadrícula de 2 columnas; `SignListCard` en lista vertical (`>= 72 dp`) con glosa en MAYÚSCULAS (`Bold 700`, `+0.04em`), chip neutro y check verde al completarse. |
| | `SignDemoViewer` | Marco `16:9` o `4:3` (radio `16 dp`) con etiqueta discreta **«Ilustración referencial»** y barra de controles ubicada **fuera del área visual de la mano** (`Play/Pausa`, `Repetir`, `1.0× / 0.5×`), cumpliendo el principio de contigüidad espacial de Mayer. |
| | `StokoeGrid` | Cuadrícula `2 × 2` (`gap: 8 dp`) contigua al visor con los 4 parámetros articulatorios (*Configuración manual*, *Ubicación*, *Orientación de la palma*, *Movimiento*). |
| **D. Cámara Didáctica IA (`#0B1120`)** | `CameraGuideFrame` y `GhostOverlay` | Marco guía central redondeado con silueta guía translúcida opcional para orientar la postura de la mano sin saturar la vista. |
| | `ReferencePIP` | Mini-tarjeta flotante (`88 × 88 dp`) en esquina superior derecha con la ilustración referencial de la seña objetivo, tocable para ampliar sin salir de la cámara. |
| | `StabilityRing` | Anillo radial temporal de **`1.5 s`** que progresa al sostener confianza **$\ge 85\%$**, acompañado de porcentaje con `tabular-nums` y destello verde `#22C55E` al completarse. |
| | `MultichannelFeedbackPill` | Píldora inferior fija sobre `rgba(15,23,42,0.78)` que combina color, ícono `Phosphor` y texto breve en 3 estados: Éxito (`#22C55E`), Ajuste (`#F59E0B`) y Reintento no punitivo (`#F87171`). |

### 7.5 Matriz de Estados, Animaciones, Transiciones y Accesibilidad Motriz (Figma y React Native)

Todo componente interactivo del UI Kit contempla **7 variantes de estado** más **foco accesible visible** (`2 dp`, contraste $\ge 3:1$ conforme a WCAG 2.2 criterio `1.4.11`):

| Estado / Variante | Comportamiento visual y técnico |
| :--- | :--- |
| `Default` | Estado de reposo con contraste mínimo WCAG 2.2 AA (`4.5:1` texto, `3:1` gráficos) y borde `1 dp`. |
| `Pressed` | Respuesta inmediata en `pointer-down` (`onPressIn`): reescalado físico a **`scale(0.97)`** en **`120 ms`** (`--ease-out`), sin esperar a soltar el dedo (`onPressOut`). |
| `Active / Selected` | Pestaña con ícono `Phosphor Fill` + píldora Turquesa suave (`#E6F5F3` / `#113837`); cambio instantáneo entre pestañas (**`0 ms`**). |
| `Focus Visible` | Contorno de enfoque de `2 dp` con separación `2 dp` y contraste $\ge 3:1$ para navegación por teclado o lectores asistivos (WCAG 2.2). |
| `Disabled` | Opacidad reducida al `40–45 %`, sin respuesta háptica ni cambio cromático llamativo. |
| `Loading` | Contenedores *skeleton* en tono neutro suave sin bloqueos de pantalla completa ni spinners innecesarios. |
| `Offline` | Indicador discreto en cabecera; las funciones de aprendizaje operan al 100 % y únicamente el Foro Comunitario muestra tarjeta informativa no bloqueante. |
| `Error Recuperable` | Alerta multicanal (color Coral + ícono + texto claro) o tarjeta de rescate (*Global Error Boundary*) con botón directo de retorno. |

#### Compuerta de Frecuencia de Movimiento (¿Qué se anima y qué NO?)

| Frecuencia de uso | Decisión oficial | Aplicación en *EnSeñas* |
| :--- | :--- | :--- |
| **100+ veces/día** | **Sin animación (`0 ms`, `animation: 'none'`)** | Cambio entre las 5 pestañas inferiores (*nunca* deslizar pestañas pares), apertura de teclado, scroll y switches de ajustes. |
| **Decenas de veces/día** | **Micro-respuesta imperceptible (`100–150 ms`)** | Toque en botones (`scale(0.97)`), selección de chips y desplazamiento de píldora en `SegmentedControl`. |
| **Ocasional** | **Animación estándar ($\le 300\text{ ms}$)** | Hojas inferiores (*bottom sheets*), modales, alertas/toasts y cambio de láminas en *Onboarding* (saliendo por el mismo eje por el que entró). |
| **Rara / primera vez** | **Deleite sobrio y puntual** | Entrada suave del *Splash Screen* y confirmación de acierto en cámara (`StabilityRing` + destello perimetral `#22C55E`). |

#### Tokens de Curvas, Duraciones y Resortes (*Reanimated 4* + CSS)

Queda estrictamente prohibido usar `ease-in` en interfaz (retrasa la respuesta inicial en el instante que el usuario mira) y prohibido arrancar elementos desde `scale(0)` (deben partir de **`scale(0.95)` + `opacity: 0`**).

- **Curvas de aceleración:**
  - `--ease-out`: `cubic-bezier(0.23, 1, 0.32, 1)` *(entradas, salidas y feedback táctil de botones)*.
  - `--ease-in-out`: `cubic-bezier(0.77, 0, 0.175, 1)` *(desplazamientos en pantalla e indicador de `SegmentedControl`)*.
  - `--ease-sheet`: `cubic-bezier(0.32, 0.72, 0, 1)` *(apertura y cierre de hojas inferiores)*.
  - `linear`: exclusivo para el avance continuo del anillo radial de cámara (`1.5 s`).
- **Resortes físicos (*springs* cuando interviene arrastre con el dedo):**
  - Asentamiento sin rebote: `{ duration: 400, dampingRatio: 1 }`.
  - Hojas inferiores o arrastre: `{ duration: 300, dampingRatio: 0.8, velocity }` *(añadir `overshootClamping: true` frente a bordes rígidos)*.
- **Transiciones entre pantallas:** Delegadas al *stack* nativo de **Expo Router / React Navigation**; no reimplementar transiciones de página en JavaScript.

#### Propiedades Seguras para 60 FPS en Android de Gama de Entrada

- Animar exclusivamente **`transform`** y **`opacity`** en el hilo nativo de UI (*Reanimated Worklets*), sin `setState` dentro de gestos o scroll (*excepción única: `width` en barra de progreso aislada sin hijos*).
- Prohibido animar `elevation` o intensidad de `BlurView` en tiempo real; prohibido dejar estados `:hover` pegados en pantallas táctiles (aislar hover tras `@media (hover: hover) and (pointer: fine)` en prototipos web) y usar `touch-action: manipulation` junto con `user-select: none` únicamente en botones.
- Campos de entrada (`input`) con tamaño mínimo de **`16 sp/px`** para evitar zoom automático no deseado y permitir edición cómoda.

#### Mapa de Hápticos Selectivos (`expo-haptics`)

- Selección de pestaña inferior o `SegmentedControl` → `Haptics.selectionAsync()`
- Cambio de lámina en Onboarding o anclaje de *bottom sheet* → `Haptics.impactAsync(ImpactFeedbackStyle.Light)`
- Seña verificada en cámara (`1.5 s`, confianza $\ge 85\%$) → `Haptics.notificationAsync(NotificationFeedbackType.Success)`
- Error de validación o red → `Haptics.notificationAsync(NotificationFeedbackType.Error)`

#### Reducción de Movimiento (`prefers-reduced-motion` / `useReducedMotion()`)

Todo componente animado respeta de origen la preferencia del sistema operativo (`useReducedMotion()` en React Native y `@media (prefers-reduced-motion: reduce)` en prototipos web): elimina traslaciones (`translateX`/`translateY`) y escalados (`scale`), conservando únicamente **fundidos suaves de opacidad ($\le 180\text{ ms}$)** para mantener comprensible el cambio de estado sin provocar fatiga ni mareo vestibular.

---

## 8. Arquitectura Visual de Pantallas Aprobadas (Fase 5 — En Progreso)

### 8.1 Bloque Aprobado: Módulo 0 — Bienvenida, Onboarding y Acceso

#### Decisiones visuales cerradas
- **Lenguaje neutro y cotidiano en la interfaz:** Ausencia total de menciones universitarias o jerga técnica (*Stokoe*, *landmarks*, referencias legales) dentro del flujo de bienvenida, priorizando comprensión inmediata para cualquier usuario principiante.
- **Composición limpia y respirada:** Eliminación de tarjetas anidadas, bordes decorativos y etiquetas innecesarias; jerarquía centrada en el contenido y en una única acción principal por pantalla.
- **Identidad visual propia:** Wordmark bicolor (**En** en tinta principal + **Señas** en Turquesa `#0B6E68` / `#2DD4BF`) acompañado de un halo radial ambiental superior sutil (6–8 % de opacidad) sobre los fondos oficiales (`#F7F8F6` en Modo Claro y `#0B1120` en Modo Oscuro).
- **Adaptabilidad y accesibilidad validadas:** Soporte comprobado mediante *Container Queries* desde `320 × 640 dp` hasta `430 × 860 dp`, escalas tipográficas `1.0× / 1.12× / 1.20×`, foco visible WCAG 2.2 (`2 dp`) y degradación motriz completa bajo `prefers-reduced-motion` / `useReducedMotion()`.

#### Especificación de las 4 vistas aprobadas

| Vista | Estructura y contenido aprobado | Movimiento y accesibilidad |
| :--- | :--- | :--- |
| **0.1 Splash Screen** | Emblema centrado (`78 × 78 dp`), wordmark **EnSeñas** y subtítulo *«Lenguaje de Señas Nicaragüense»*. Sin spinner ni texto de carga (timeout máximo de `2.0 s`). | Entrada suave (`scale(0.95) → 1` + opacidad en `260 ms` `--ease-out`), degradada a fundido puro en movimiento reducido. |
| **0.2 Onboarding (3 láminas)** | Botón superior derecho **«Saltar»** (`min-height: 48 dp`, oculto en lámina 3), ilustración libre sin caja contenedora (*Ilustración referencial*), texto breve de máx. 2 líneas (*«Aprende a tu ritmo»*, *«Practica con tu cámara»*, *«Comunícate con respeto»*), 3 *dots* indicadores y botón primario `52 dp` (**«Siguiente»** / **«Comenzar»**). | Transición horizontal sutil (`translateX(12px) → 0` en `220 ms` `--ease-out`), *dots* elásticos (`200 ms` `--ease-in-out`) y respuesta táctil `scale(0.97)` en `pointer-down`. |
| **0.3 Acceso (1 toque)** | Botón *Atrás* (`48 × 48 dp`), título **«Empieza cuando quieras»**, subtítulo breve (*«Usa toda la aplicación sin crear una cuenta.»*) y 3 acciones limpias directo sobre el lienzo: **«Entrar como invitado»** (`52 dp` primario), **«Continuar con correo»** (`48 dp` secundario) y **«Continuar con Google»** (`48 dp` activo en MVP 1 mediante Supabase Auth OAuth). Pie discreto: *«Funciona sin conexión. Tu progreso se guarda en el dispositivo.»* | Cero formularios ni barreras para el acceso como invitado; foco visible y áreas táctiles $\ge 48\text{ dp}$ en todos los controles. |
| **0.3B / 0.3C Cuenta con correo (`Entrar` / `Crear cuenta` / `Recuperar`)** | `TopBar` (`56 dp`), `SegmentedControl` (`44 dp`, **«Entrar»** / **«Crear cuenta»** con vista directa `0.3C`), campos mínimos con `<label for>` explícito (`Nombre o alias` en registro, `Correo electrónico` y `Contraseña` con botón mostrar/ocultar `48 × 48 dp`), enlace accesible **«¿Olvidó su contraseña?»** (flujo de restablecimiento por correo), nota breve de migración automática de progreso y botón primario `52 dp`. | Inputs con texto fijo de **`16 px`** para evitar zoom no deseado; píldora deslizante (`200 ms` `--ease-in-out`); alerta de error multicanal (`role="alert"`, `aria-invalid`, Coral `#DC2626` / `#F87171` + ícono + texto). |

#### Activos visuales pendientes para arte final y Figma
1. **Ícono / logotipo definitivo de *EnSeñas*:** Reemplazará el emblema vectorial provisional en la pantalla *Splash* y en el lanzador Android.
2. **Tres ilustraciones finales de alta calidad para el Onboarding:** Escenas definitivas para *«Aprende a tu ritmo»*, *«Practica con tu cámara»* y *«Comunícate con respeto»*, manteniendo su carácter ilustrativo referencial sin sustituir las grabaciones oficiales del corpus LSN.

### 8.2 Bloque Aprobado: Pantalla de Inicio Contextual y Barra Inferior de 5 Pestañas

#### Decisiones visuales y estructurales cerradas
- **Menos tarjetas sueltas, mayor jerarquía visual (máximo 3 zonas claras):** La vista unifica cabecera y punto focal dentro de una cabecera arquitectónica curva en colores oficiales (eliminando la sensación de «cajas blancas repetidas» y el vacío superior) y deja debajo únicamente **2 superficies limpias** sobre `#F7F8F6` / `#0B1120`.
- **Juego equilibrado entre Turquesa y Azul Pacífico (`60–30–10`):** La cabecera superior fusiona Turquesa Profundo y Azul Pacífico (`#0B6E68 → #095F6E → #0A5894` en Claro · `#0D3538 → #0E2F44 → #122D47` en Oscuro), manteniendo un **único botón primario sólido** en pantalla y acentos serenos en Azul Pacífico en la vitrina *Seña del día* e íconos duotono en la lista inferior.
- **Escala tipográfica óptica amortiguada:** Cabecera `16 sp`, título focal `18 sp`, glosa LSN `16 sp` (`+0.035em`), títulos de fila `14 sp`, categoría `12 sp`, botón `14.5 sp`, `tabular-nums` y labels `10.5–11 sp` fijos en `BottomTabBar`.
- **Adaptabilidad comprobada:** Redimensionable continuamente entre **`320 × 640 dp` y `430 × 860 dp`** junto con escalas `1.0× / 1.12× / 1.20×` sin recortes ni solapamientos.

#### Especificación por zona y navegación global

| Zona / Componente | Estructura y comportamiento aprobado | Fundamento y accesibilidad |
| :--- | :--- | :--- |
| **Zona 1 — Cabecera arquitectónica curva (`28 dp`)** | Bloque continuo de borde a borde (`border-bottom-left/right-radius: 28 dp`) que integra *Status Bar*, saludo (`Hola, Amssel` o `EnSeñas`) + estado `Sin conexión listo` (punto verde `#4ADE80`) + píldora translúcida frosted glass `3 días` (visual `34 dp` dentro de área táctil `48 dp`, o `Invitado`), separador sutil y punto focal directo sin caja anidada: `Categoría activa` / `9 de 15 dominadas`, título `Saludos y cortesía`, barra de progreso `6 dp` (`60 %`) y único CTA `52 dp` (*«Continuar práctica»*, blanco `#FFFFFF`/`#0B6E68` en Claro y `#2DD4BF`/`#042F2E` en Oscuro). Sin glosa competidora. En *Primera vez (sin ceros)* invita a *«Aprende tu primera seña»* sin métricas en cero. | Enfoque atencional único (Mayer), identidad visual sin «carditis» y alineación con categorías temáticas del MVP. |
| **Zona 2 — Tarjeta #1: Vitrina `Seña del día`** | Tarjeta limpia (`min-height: 92 dp`) con contorno Azul Pacífico suave (`#D8E8F5` / `rgba(56,189,248,0.22)`), escenario editorial `68 × 68 dp` con ilustración SVG duotono renovada de `GRACIAS`, etiqueta Azul Pacífico *«Seña del día»*, glosa `GRACIAS` (`16 sp` Bold `+0.035em`), debajo **únicamente el nombre completo de la categoría** (`Saludos y cortesía`, sin `15 s · Referencial` en portada) y botón circular **`48 × 48 dp`** en Azul Pacífico suave. Al tocarla abre una hoja rápida (*bottom sheet* con `--ease-sheet` en `260 ms`, `Ilustración referencial · 15 s`, guía breve, CTA `Practicar ahora`, cierre con `Escape`/backdrop/botón `48 × 48 dp`). | Cero sobrecarga informativa en tarjeta, área táctil WCAG 2.2 AA (`48 × 48 dp`) y consulta rápida contextual. |
| **Zona 3 — Tarjeta #2: Lista única agrupada (4 accesos)** | Un solo contenedor limpio (`rounded-[20 dp]`, borde `1 dp`) con 4 filas táctiles (`min-height: 56 dp`) e íconos duotono `40 × 40 dp` separados por divisores finos con sangría (`64 dp`), omitiendo *Diccionario* por estar fijo en la barra inferior: **1) `Práctica con cámara`** (`IA local · 5 categorías` → `Practicar`), **2) `Minijuegos`** (`6 modos · Sin cámara` → `Practicar`), **3) `Conoce la historia del LSN`** (`Cultura Sorda · Sin red` → `Comunidad`) y **4) `Mapa de escuelas LSN`** (`Instituciones y centros de apoyo` → `Comunidad`). | Agrupación gestalt limpia, múltiples vías DUA (práctica dual + cultura + mapa de apoyo) en zona ergonómica del pulgar. |
| **Barra inferior (`BottomTabBar`)** | 5 pestañas completas sin puntos suspensivos (**Inicio**, **Diccionario**, **Practicar**, **Comunidad**, **Perfil**), tipografía fija `10.5–11 sp` (`numberOfLines={1}`), superficie translúcida (`backdrop-filter: blur(16px)` / `BlurView`) con respaldo sólido, íconos `Phosphor` (`Regular` / `Fill`), cambio instantáneo (`0 ms`) y `scale(0.95)` en `pointer-down`. | Navegación predecible con una mano y cero truncamiento de etiquetas en Android. |

### 8.3 Bloque Aprobado: Módulo 2 — Diccionario Visual y Consulta de Señas

#### Decisiones visuales y estructurales cerradas
- **Continuidad del hilo visual:** Las tres vistas mantienen la **cabecera arquitectónica curva oficial** (`#0B6E68 → #095F6E → #0A5894` en Claro · `#0D3538 → #0E2F44 → #122D47` en Oscuro) ajustando su radio de curvatura según profundidad (`28 dp` en raíz 1.1, `24 dp` en interior 1.2 y `20 dp` en ficha 1.3), sobre lienzo neutro sereno debajo.
- **Catálogo canónico de 10 categorías (5 con Cámara IA + 5 de Diccionario/Minijuegos):**
  - *Habilitadas en Cámara IA (`soporta_camara = true`):* **Alfabeto**, **Números**, **Saludos y normas de cortesía**, **Estados y emociones**, **Colores**.
  - *Consulta en Diccionario y Minijuegos (`soporta_camara = false` en MVP 1):* **Configuración de mano**, **Familia**, **Lugares y orientación**, **Transporte**, **Aula y clases**.
- **Principio de no redundancia (Mayer):** Cada fila muestra nombre natural y `GLOSA:` en mayúsculas sostenidas sin duplicar textos (`Letra A` / `GLOSA: A`) ni incluir conteos prematuros de vistas.
- **Soporte multimedial flexible sin ángulos fijos:** Tira horizontal desplazable (`min-height: 48 dp`) preparada para $N$ recursos por seña (`Video 1`, `Video 2`, `Avatar 1` y `Avatar 2` en Blender, `Imagen 1`) sin asumir ángulos predefinidos.
- **Accesibilidad WCAG 2.2 AA verificada:** Áreas táctiles $\ge 48 \times 48\text{ dp}$, `<input>` fijo en `16 px`, Ámbar funcional exclusivo para *Favorito* activo (`#D97706` sobre `#FFFFFF` `3.19:1`, `#FBBF24` sobre cabecera oscura `5.65:1`, `#F59E0B` en Modo Oscuro), escalado óptico amortiguado (`1.0× / 1.12× / 1.20×`) y redimensionado fluido entre `320 × 640 dp` y `430 × 860 dp`.

#### Especificación de las 3 vistas aprobadas

| Vista | Estructura y contenido aprobado | Interacción, multimedia y accesibilidad |
| :--- | :--- | :--- |
| **1.1 Índice de Categorías, Búsqueda y Favoritas** *(con `BottomTabBar`)* | Cabecera curva (`28 dp`) con título, contador y buscador reactivo embebido (`48 dp`, `16 px`); píldoras de filtro con área táctil `48 dp` (`Todas`, `Favoritas (N)` con estado vacío limpio, `Básicas`, `Interacción`, `Entorno`) y cuadrícula de 2 columnas con las **10 categorías canónicas** e íconos duotono `40 × 40 dp`. | Filtrado instantáneo sin acentos ni distinción de mayúsculas; estado vacío sereno en Favoritas con contraste verificado (`3.19:1`). |
| **1.2 Interior de Categoría** *(con `BottomTabBar`)* | Cabecera curva compacta (`24 dp`) con botón *Atrás* (`48 × 48 dp`), título, contador y buscador interno (`Buscar en esta categoría...`); lista única agrupada de 1 columna (`min-height: 74 dp` por fila) con emblema izquierdo `40 × 40 dp`, línea `GLOSA:` sin duplicación y accesos derechos `48 × 48 dp`. | Botón de *Favorito* en Ámbar funcional y salto directo de *Cámara* visible **únicamente cuando `soporta_camara = true`**; respuesta táctil `scale(0.97)` en `pointer-down`. |
| **1.3 Ficha Detallada de Seña + `1.3B` Visor Pantalla Completa** *(sin `BottomTabBar`)* | Cabecera curva compacta (`20 dp`) con *Atrás*, categoría + posición (`1/6`) + indicadores discretos no táctiles y *Favorito* sincronizado (`48 × 48 dp`); tira horizontal desplazable para $N$ recursos (`Video 1/2`, `Avatar 1/2`, `Imagen`); visor etiquetado *Ilustración referencial* con **botón de pantalla completa** (`48 × 48 dp` táctil) que abre el visor inmersivo **`1.3B`** (`#0B1120`, controles `0.5× / 1×`, `Play/Pausa`, `Repetir` y tira rápida de recursos); **definición**, **ejemplo de uso (`contexto_uso`)**, **advertencia (`advertencia`, si aplica)**, cuadrícula `2 × 2` con los 4 parámetros articulatorios (*Configuración manual*, *Ubicación*, *Orientación de palma*, *Movimiento*) y CTA `52 dp` (*«Practicar esta seña con cámara»*, visible únicamente si `soporta_camara = true`). | *Swipe* horizontal en el visor, respaldo *offline* de video, cierre de pantalla completa con `×` / `Escape` y controles `48 × 48 dp` fuera de la mano adaptados al recurso activo (Video/Avatar: `<`, `Play/Pausa`, `Repetir`, `1.0× / 0.5×`, `>`; Imagen: `<`, `Imagen referencial estática`, `>`). |

#### Activos pendientes para arte final y Figma
1. Sustitución de ilustraciones referenciales por grabaciones reales y videos de avatar (Blender) validados del corpus LSN.

### 8.4 Bloque Aprobado: Módulo 3 — Práctica Interactiva Dual (+ Ruta de Lecciones Próximamente)

#### Decisiones visuales y estructurales cerradas
- **Continuidad del hilo visual:** Cabecera arquitectónica curva oficial (`Turquesa Profundo → Azul Pacífico`, `28 dp` en Hub `2.0` y `24 dp` en Resultados `2.3`) integrando indicador discreto de constancia (`3 días de racha`, `tabular-nums`, sin puntos XP) y un **`SegmentedControl` (`Actividades` | `Lecciones · Pronto`)** con áreas táctiles $\ge 48\text{ dp}$.
- **Alcance oficial de Práctica (6 minijuegos + 2 modos guiados de Cámara IA):**
  - *Submódulo 3B — Cámara Didáctica IA (sin Modo Libre en MVP 1):* 2 accesos en el Hub: **«Por categoría»** (modal `2.0C` limitado a las **5 categorías habilitadas**: *Alfabeto, Números, Saludos y normas de cortesía, Estados y emociones, Colores*) y **«Deletrear palabras»** (`CAMARA_DELETREO`), más el acceso directo desde fichas del diccionario cuando `soporta_camara = true`. **Modo Libre pasa a Fase 2.**
  - *Submódulo 3A — 6 Minijuegos sin cámara:* **Adivina la seña**, **Asociación inversa**, **Verdadero o falso**, **Encuentra el par**, **Encuentra el diferente** y **Dactilología**, todos configurables por categoría/general/favoritas y con **temporizador opcional (`con_temporizador`)** en la hoja pre-partida `2.1`.
- **Diseño anticipado de Ruta de Lecciones (`Próximamente · Fase 2`):** Pestaña `Lecciones` diseñada como un **camino vertical arquitectónico en S** sobrio (sin estética arcade infantil ni amarillo decorativo), con nodos `56 × 56 dp`, hito integrador (*Prueba de ruta 1 · Cierre de ruta*) y CTA de regreso a *Actividades* (*Zero Dead Screens*).
- **Gamificación formativa no punitiva (DUA + WCAG 2.2):** Sin pérdida de vidas ni penalizaciones (y sin puntos XP); retroalimentación multicanal obligatoria (color + ícono + mensaje) y envío silencioso de errores a la revisión formativa *«Señas para repasar hoy»*.
- **Superficie Oscura Inmersiva fija `#0B1120` en Cámara IA (`2.4`):** Independiente del tema Claro/Oscuro seleccionado, reservando el Ámbar funcional (`#F59E0B`) exclusivamente para alertas de iluminación o encuadre.

#### Especificación de las 5 vistas aprobadas (`2.0` / `2.0B`, `2.1`, `2.2`, `2.3`, `2.4`)

| Vista | Estructura y contenido aprobado | Interacción, IA y accesibilidad |
| :--- | :--- | :--- |
| **2.0 Hub Central (`Actividades`) + `2.0C` Modal de Categoría (Cámara IA)** *(con `BottomTabBar`)* | Cabecera curva (`28 dp`) con `SegmentedControl` (`Actividades` \| `Lecciones · Pronto`), cuadrícula de 2 columnas para Cámara IA (**Por categoría** y **Deletrear palabras**, estado *Local · Sin red*, sin Modo Libre) y lista única agrupada con los **6 minijuegos del MVP**. Al tocar **«Por categoría»** abre la hoja inferior **`2.0C`** con las 5 categorías habilitadas en cámara. | Áreas táctiles $\ge 48\text{ dp}$, respuesta `scale(0.97)` en `pointer-down`, cierre accesible (`×` / *backdrop* / `Escape`) en el selector **`2.0C`** y transición inmediata a `2.4 Cámara IA`. |
| **2.0B Ruta de Lecciones (`Próximamente · Fase 2`)** *(con `BottomTabBar`)* | Banner editorial de vista previa, sendero vertical en S conectado entre 4 nodos (`56 × 56 dp`) de *Ruta 1 · Primeros pasos en LSN* (incluyendo hito *Prueba de ruta 1 · Cierre de ruta*), anticipo atenuado de *Ruta 2 · Aula y clases* y CTA primario `50 dp` (*«Practicar hoy en Actividades»*). | Estética académica serena sin amarillo decorativo; al tocar un nodo muestra aviso amable redirigiendo a *Actividades* (*Zero Dead Screens*). |
| **2.1 Selector Pre-Partida** *(Modal Bottom Sheet)* | Hoja inferior sobre Vista `2.0` con asa, cierre `48 × 48 dp`, filtros horizontales por categoría, general o favoritas (`min-height: 48 dp`), duración (`5` o `10` preguntas), conmutador de **Temporizador opcional** (disponible en los 6 minijuegos) y único CTA primario `52 dp` (*«Jugar ronda rápida»*). | Apertura con curva `--ease-sheet` (`260 ms`, fundido bajo movimiento reducido) y cierre con `Escape`, *backdrop* o botón `✕`. |
| **2.2 Pantalla de Juego Activo** *(sin `BottomTabBar`)* | Cabecera fija (`✕` con confirmación inline no destructiva, barra de progreso segmentada, temporizador discreto si fue activado y contador de aciertos sin puntos XP), zona adaptativa para los **6 modos jugables** 100 % sin conexión y pie de retroalimentación formativa. | Gráficos marcados *Ilustración referencial*; en *Adivina* control `1.0× / 0.5×` fuera de la mano; en *Encuentra el par* 3 pares con `IMAGEN` para 60 FPS; en *Dactilología* fichas $\ge 56\text{ dp}$ y casillas retirables sin teclado de 27 teclas; en *V o F* dos botones amplios `56 dp`. |
| **2.3 Resumen de Resultados** *(sin `BottomTabBar`)* | Cabecera curva compacta (`24 dp`), tarjeta única de 2 métricas (`Aciertos` y `Exactitud %` en `tabular-nums`, sin XP ni logros), lista formativa *«Señas para repasar hoy»* con salto directo `48 × 48 dp` a Cámara IA (si `soporta_camara = true`) y botones `Jugar otra vez` / `Volver a Práctica`. | Cero penalización por errores; refuerzo inmediato conectado al visor de práctica motriz con la seña fallada precargada. |
| **2.4 Visor de Cámara Didáctica IA** *(fija `#0B1120`, sin `BottomTabBar`)* | Modos **Por categoría (`2/5`)**, **Desde Diccionario** y **Deletrear palabras** (progreso letra a letra, sin Modo Libre); `TopBar` con salida `48 × 48 dp` y conmutadores `Malla` y `Guía`; `CameraGuideFrame`, `ReferencePIP` (`88 × 88 dp`), malla de 21 *landmarks* en verde `#22C55E`, `GhostOverlay`, `StabilityRing` radial lineal (`1.5 s`, confianza $\ge 85\%$) y `MultichannelFeedbackPill` inferior. | Superficie oscura inmersiva obligatoria; Ámbar `#F59E0B` exclusivo para avisos de luz/encuadre; retorno exacto al punto de origen. |

#### Activos pendientes para arte final y Figma
1. Sustitución de ilustraciones referenciales de señas por videos reales del corpus LSN y pruebas empíricas de latencia/iluminación del visor de cámara en dispositivos Android reales.

### 8.5 Bloque Aprobado: Módulo 4 — Comunidad (Cultura Sorda, Foro, Mapa, Tutor y Recursos)

#### Decisiones visuales y estructurales cerradas
- **Continuidad visual con selector horizontal de 4 secciones:** Cabecera arquitectónica curva oficial (`28 dp` en `4.0`, `20 dp` en `4.1` y `4.2`) integrando una barra horizontal deslizable (**`Cultura`**, **`Foro`**, **`Mapa`**, **`Tutor y Recursos`**, `min-height: 48 dp`) para alternar en un toque sin comprimir texto en pantallas de `320 dp`.
- **Tutor LSN online integrado con Recursos (sin FAB flotante ni historial en BD):** La cuarta pestaña unifica el **Tutor LSN** (asistente online *stateless* vía Supabase Edge Function + RAG sobre fuentes verificadas, con tarjetas tocables hacia el Diccionario o Cámara y aviso claro de que requiere internet) con el acceso a **FAQ base offline** y la biblioteca de **Recursos** (`public.recursos`: PDFs locales empaquetados y guías descargables).
- **Rigor sociocultural y lingüístico:** Denominación oficial **Lenguaje de Señas Nicaragüense (LSN)**, **comunidad Sorda / personas Sordas** con «S» mayúscula, filtro léxico pedagógico al redactar y política no punitiva de *Solo lectura* para usuarios invitados.
- **Resiliencia *Offline-First*:** *Cultura* (con **quiz corto por apartado**), *Mapa / Directorio*, *FAQ* y *Recursos empaquetados* operan al 100 % sin internet; *Foro* conmuta a caché local con aviso discreto y *Tutor LSN* informa amablemente que requiere conexión sin bloquear el resto de la pestaña.

#### Especificación de las 3 vistas aprobadas (`4.0`, `4.1`, `4.2`)

| Vista | Estructura y contenido aprobado | Interacción, resiliencia y accesibilidad |
| :--- | :--- | :--- |
| **4.0 Portal de Comunidad** *(con `BottomTabBar`)* | Selector horizontal de 4 bloques: **Cultura** (Historia del LSN `1977–hoy`, Leyes N.° 675/763, Mitos y realidades, Decálogo de convivencia), **Foro** (filtros por tema, voto positivo `▲` y negativo `▼`, banderita discreta para reportar, botón `+ Nuevo hilo` / hoja **`4.0E`** y banner *offline* en caché), **Mapa** (mapa vectorial ligero interactivo con pines seleccionables de ANSNIC y escuelas especiales + redirección a Google Maps) y **Tutor y Recursos** (Tutor LSN online sin historial con tarjetas tocables + aviso de conexión + biblioteca de Recursos PDF/guías + FAQ). | Barra deslizable `min-height: 48 dp`, acciones del directorio con respaldo (`Abrir en Google Maps`, `Llamar`, `Copiar dir.`) y tarjetas tocables desde el Tutor hacia Diccionario, Cultura o Cámara IA. |
| **4.1 Lector Editorial Inmersivo + Quiz Corto** *(sin `BottomTabBar`)* | Cabecera curva compacta (`20 dp`) con retorno `48 × 48 dp`, insignia de lectura y tiempo estimado; cuerpo adaptable con línea de tiempo histórica (`1977`, `1986`, `2009`), citas legales destacadas, acordeón interactivo de *Mitos y realidades*, *Decálogo de convivencia* y **quiz corto de comprobación al cierre de cada apartado** (`quiz_jsonb`, 3–5 preguntas con retroalimentación inmediata y progreso 100 % local). | Escalado óptico completo en lectura (`1.0× / 1.12× / 1.20×`), alto contraste WCAG 2.2 AA y 100 % disponible sin red. |
| **4.2 Detalle de Hilo del Foro + Hojas Modales (`4.0E`)** *(sin `BottomTabBar`)* | Publicación principal con píldora combinada de voto (`▲` / `▼`), banderita de **Reportar** con confirmación inline en publicación principal y respuestas, árbol de comentarios (máx. 2 niveles) con guía lateral y barra inferior de respuesta (`16 px`). | Hoja inferior `--ease-sheet` **`4.0E`** (*Nuevo hilo comunitario*) con chips de categoría, campos de `16 px`, validación léxica pedagógica (orienta sin castigar) y modal no punitivo para Invitados en modo *Solo lectura*. |

#### Activos pendientes para arte final y Figma
1. Verificación final de teléfonos y direcciones reales del directorio regional y revisión editorial de textos con asesores de la comunidad Sorda.

### 8.6 Bloque Aprobado: Módulo 5 — Perfil, Progreso y Ajustes

#### Decisiones visuales y estructurales cerradas
- **Identidad integrada y sobria (sin puntos XP ni vitrina de logros):** Cabecera arquitectónica curva oficial (`28 dp` en `5.0`) con avatar de iniciales, alias y acceso directo a *Ajustes* (`48 × 48 dp`), centrando el seguimiento en **3 métricas reales y transparentes** (**Señas dominadas**, **Racha activa UTC-6** y **Tiempo dedicado**).
- **Respaldo voluntario en un toque:** Para usuarios en modo invitado, banner limpio con botón *«Vincular cuenta»* (correo o Google OAuth) que despliega una hoja inferior (`--ease-sheet`) para migrar el avance local sin reiniciar contadores.
- **Transparencia de cómputo y privacidad explícita:** Aclaración visible de que consultar el diccionario no suma señas dominadas, junto con la declaración explícita de procesamiento 100 % local en la cámara frontal.
- **Control en vivo de accesibilidad y caché offline:** Los cambios de *Tema*, *Tamaño del texto* y *Alto contraste* impactan la interfaz de forma inmediata, con gestión segura de descargas sin perder progreso.

#### Especificación de las 2 vistas aprobadas (`5.0`, `5.1`)

| Vista | Estructura y contenido aprobado | Interacción, accesibilidad y privacidad |
| :--- | :--- | :--- |
| **5.0 Mi Perfil** *(con `BottomTabBar`)* | Cabecera curva (`28 dp`) con avatar (`54 × 54 dp`), alias/correo (o *Aprendiz invitado*) y botón `Ajustes` (`48 × 48 dp`); banner voluntario *«Respalda tu avance en la nube»* (solo invitados); tarjeta única de **3 métricas** (**Señas dominadas**, **Racha activa** UTC-6 y **Tiempo dedicado**, en `tabular-nums`, con nota explicativa); y lista única agrupada (*Ajustes y preferencias*, *Almacenamiento sin conexión*, *Cerrar sesión*). | Hoja `--ease-sheet` *Vincular cuenta* (correo o Google, inputs `16 px`), cierre de sesión con confirmación segura en 2 pasos y cero métricas ficticias o vitrinas de medallas. |
| **5.1 Ajustes y Preferencias** *(sin `BottomTabBar`)* | Cabecera curva compacta (`20 dp`) con el mismo gradiente oficial `#0B6E68 → #095F6E → #0A5894`, retorno `48 × 48 dp` y 4 bloques agrupados: **1) Cámara didáctica IA** (*Modo espejo*, *Silueta guía*, *Malla de 21 puntos*, *Tiempo del anillo* `1.0 / 1.5 / 2.0 s`), **2) Apariencia y accesibilidad** (*Tema Claro/Oscuro*, *Tamaño del texto* `Normal / Grande / Extra`, *Alto contraste*, *Háptica*, *Sonido*, *Recordatorio 6:30 p. m.*), **3) Almacenamiento sin conexión** (cuota `80 MB`, descarga completa `~35 MB`, vaciado de caché) y **4) Acerca de y privacidad**. | Switches `role="switch"` (`min-height: 58 dp`), descarga y vaciado de caché conservando el progreso intacto y reconocimiento expreso a la comunidad Sorda y la Ley N.° 675 (2009). |

---

## 9. Hoja de Ruta Progresiva del Documento de Diseño

Este archivo crecerá de forma incremental hasta completar la especificación integral para Figma y el Anexo Técnico de interfaz de la tesis:

- [x] **Fase 1:** Marco de restricciones, elección justificada del tipo de diseño, matriz de trazabilidad científica y reglas de coherencia visual *(completado en este documento)*.
- [x] **Fase 2:** Paleta de colores oficial y tokens cromáticos (Modo Claro, Modo Oscuro, Cámara Oscura Inmersiva y Alto Contraste WCAG 2.2) *(completado en este documento)*.
- [x] **Fase 3:** Sistema tipográfico oficial y escalas accesibles (`Normal 1.0×`, `Grande 1.12×`, `Extra Grande 1.20×–1.25×`) *(completado en este documento)*.
- [x] **Fase 4:** Elementos, librería de componentes UI, espaciado, iconografía (`Phosphor Icons`) y estados (UI Kit base para Figma) *(completado en este documento)*.
- [x] **Fase 5:** Arquitectura visual detallada de las pantallas prioritarias y vistas previas interactivas aprobadas (Módulo 0, Inicio + Barra Inferior, Diccionario Visual, Práctica Dual, Comunidad y Perfil/Ajustes), listas para traslado ordenado a Figma.
