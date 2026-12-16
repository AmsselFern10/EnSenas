# Módulo 0.5 — Navegación Global, Shell de la Aplicación y Arquitectura UI/UX

**Proyecto:** EnSeñas — Herramienta Móvil para el Aprendizaje del Lenguaje de Señas Nicaragüense (LSN)  
**Versión:** 1.1 — Diciembre 2026 (Alineado al alcance canónico del Primer MVP y BD v3.1)  
**Estado:** Especificación oficial de interfaz, navegación y escalabilidad

---

## 1. Propósito y Filosofía del Shell de la Aplicación

El Módulo 0.5 define el **esqueleto estructural permanente** (*App Shell*) de *EnSeñas*: cómo se organiza la pantalla, cómo se mueve el usuario entre secciones y cómo la aplicación se adapta dinámicamente según quién la use y en qué momento del día lo haga.

La premisa de diseño es categórica: **la interfaz debe desaparecer para que el aprendizaje del LSN sea el protagonista**. Siguiendo las directrices de diseño de *Apple Human Interface Guidelines*, la filosofía de ingeniería de detalle de *Emil Kowalski* y los estándares de artesanía visual de *Impeccable*:
1. **Ninguna pantalla vacía (*Zero Dead Screens*):** Un usuario nuevo jamás debe aterrizar en un panel con métricas en cero o gráficos desiertos.
2. **Cero fricción en el camino primario:** La acción pedagógica más lógica (continuar practicando o consultar una duda) debe alcanzarse en exactamente **un toque**.
3. **Escalabilidad desacoplada:** La navegación se proyecta desde el día uno para albergar las funcionalidades avanzadas futuras (foros de discusión comunitaria, mapas de instituciones y crowdsourcing de señas) sin que sea necesario rediseñar o romper la experiencia del MVP inicial.

---

## 2. Principios de Diseño UI/UX y Animación Aplicados

Este sistema sintetiza cuatro marcos de referencia rigurosos adaptados a React Native / Expo sobre dispositivos Android:

### 2.1 Apple Design (WWDC Design Foundations)
* **Simplicidad frente a minimalismo:** Simplificar no es esconder todo detrás de menús ocultos, sino priorizar el camino común y colocar lo secundario a un nivel de profundidad lógico.
* **Respuesta táctil inmediata (Kill latency):** El *feedback* visual ocurre en el evento `pointer-down` (toque inicial), no al soltar el dedo (`pointer-up`). Si el usuario presiona un botón o pestaña, la interfaz confirma en el primer fotograma (0 ms de retraso percibido).
* **Consistencia espacial:** Los elementos entran y salen por el mismo eje vectorial. Las pestañas laterales son pares jerárquicos y no representan profundidad; por tanto, **el cambio entre pestañas no se desliza horizontalmente** (evita la falsa metáfora de túnel).

### 2.2 Emil Kowalski (Design Engineering & Polish)
* **Botones físicos y responsivos:** Todo componente táctil (`Pressable`) implementa un reescalado sutil a `scale(0.97)` con duración de 120 ms mediante curvas `ease-out`. La interfaz se siente elástica y viva.
* **Prohibición de `scale(0)`:** Ningún modal, tooltip o tarjeta emerge desde la nada absoluta. Las apariciones arrancan desde `scale(0.95)` combinado con fundido de opacidad (`opacity: 0` $\rightarrow$ `1`), simulando materia física real.
* **Presupuesto estricto de animación:**
  * Transición de pestañas: **0 ms / instantánea** (`animation: 'none'`).
  * Micro-interacciones de estado: $\le 150\text{ ms}$.
  * Apertura de hojas inferiores (*bottom sheets*): $\le 300\text{ ms}$ con resortes amortiguados (*critically damped spring*, $\zeta = 1.0$).

### 2.3 Impeccable (Jerarquía Visual y Modo Operativo)
* **Modo Operar (*Operate Mode*):** EnSeñas es una herramienta de estudio y práctica continua. La escaneabilidad visual, los contrastes cromáticos legibles (mínimo 4.5:1 bajo WCAG 2.2 AA) y las áreas táctiles amplias ($\ge 48 \times 48\text{ dp}$) superan cualquier capricho ornamental.

### 2.4 Animate-Expo & Mobile-Native
* **Aislamiento en UI Runtime:** Toda animación corre en el hilo nativo de UI a través de `react-native-reanimated` y Worklets. Cero llamadas a `setState` o cruces del puente JavaScript durante gestos de arrastre o scroll.
* **Hápticos selectivos:** Uso quirúrgico de `Haptics.selectionAsync()` al seleccionar pestañas de la barra inferior, sincronizado exactamente en el mismo frame en que cambia el estado visual.

---

## 3. Matriz de Casos de Uso: Enrutamiento Dinámico de Entrada

Al abrir la aplicación y superarse el Splash Screen (Módulo 0), el enrutador central evalúa el estado del usuario para decidir cuál es la pantalla que debe mostrarse en primer plano:

| Escenario de Usuario | Estado Técnico Detectado | Pantalla de Destino Inicial | Justificación Pedagógica y de UX |
|---|---|---|---|
| **1. Invitado, primera vez absoluta** | `@ensenas_user_session` tipo `guest` + sin prácticas previas | **Inicio (estado «Primera vez · Aprende tu primera seña»)** | Un *Home* tradicional estaría vacío (0 señas, 0 racha). Mostrar una invitación directa a la primera seña elimina la parálisis por elección y cumple *Zero Dead Screens*. |
| **2. Invitado recurrente** | `@ensenas_user_session` tipo `guest` + avance local $> 0$ | **Pestaña Inicio (Home Contextual)** | Muestra la tarjeta interactiva de categoría activa con botón *«Continuar práctica»* en un toque. |
| **3. Usuario con cuenta, recurrente** | Sesión Supabase activa + perfil sincronizado | **Pestaña Inicio (Dashboard Completo)** | Despliega indicadores de constancia formativa (racha activa UTC-6, categoría activa y señas dominadas). |
| **4. Usuario intensivo ($\ge 5$ aperturas/día)** | Sesión activa + última apertura $< 2\text{ horas}$ | **Pestaña Inicio con Acceso Rápido Directo** | El Home prioriza accesos directos de 1 toque a *«Práctica con cámara»* y *«Minijuegos»*, sin textos introductorios. |
| **5. Primera sesión del día** | Sesión activa + primera apertura del día calendario | **Pestaña Inicio con «Seña del día»** | Destaca la vitrina *Seña del día* (cálculo determinista local por fecha UTC-6) con hoja rápida y salto directo a práctica. |

---

## 4. Diagrama de Enrutamiento y Navegación Global

```mermaid
flowchart TD
    Start([Apertura de la App / Fin de Splash]) --> SessionCheck{"Evaluar Estado en\nAsyncStorage"}

    SessionCheck -->|"Invitado Nuevo\n(Sin progreso)"| DirectRoute["Inicio Estado Primera Vez:\nInvitacion 'Aprende tu primera sena'\n(Evita Home con ceros)"]
    SessionCheck -->|"Usuario con Progreso\n(Invitado o Cuenta)"| HomeRoute["Abre Pestana Inicio\n(Dashboard Contextual Adaptativo)"]

    subgraph Shell["Shell Principal de Navegacion (Bottom Bar 5 Pestanas — Iconos Phosphor)"]
        direction TB
        Tab1["1. Inicio\n(Contextual / Resumen)"]
        Tab2["2. Diccionario\n(10 Categorias / Busqueda)"]
        Tab3["3. Practicar\n(6 Minijuegos + Camara IA)"]
        Tab4["4. Comunidad\n(Cultura, Foro, Mapa, Tutor y Recursos)"]
        Tab5["5. Perfil\n(3 Metricas + Ajustes)"]
    end

    DirectRoute --> Shell
    HomeRoute --> Tab1

    Tab1 -.->|"Un toque: 'Continuar'"| Tab3
    Tab1 -.->|"Un toque: 'Seña del día'"| Tab2
```

---

## 5. Arquitectura de las 5 Pestañas: Fase 1 (MVP) frente a Fase 2 (Escalable)

Para impedir la saturación visual, la barra inferior se fija en **exactamente 5 pestañas**. Las funcionalidades secundarias y futuras se albergan de manera orgánica mediante el patrón *Hub* (centros de contenido agrupados):

```
┌────────────────────────────────────────────────────────┐
│                   TOP BAR CONTEXTUAL                   │
│   [Título de Sección]              [Acción Contextual] │
├────────────────────────────────────────────────────────┤
│                                                        │
│                                                        │
│                   ÁREA DE CONTENIDO                    │
│                  (Scroll Independiente)                │
│                                                        │
│                                                        │
├────────────────────────────────────────────────────────┤
│   🏠          📖           🎯          🌐          👤   │
│ Inicio    Diccionario   Practicar   Comunidad    Perfil │
│                 BOTTOM NAVIGATION BAR                  │
└────────────────────────────────────────────────────────┘
```

### Tabla de Despliegue por Pestaña

| Pestaña | Rol Principal | Contenido en Fase 1 (Primer MVP) | Expansión en Fase 2 (Futuro sin alterar barra) |
|---|---|---|---|
| **1. Inicio (M1)** | Centro de reanudación y motivación rápida | • Cabecera curva con categoría activa (*X de Y dominadas*) y CTA único *«Continuar práctica»* (en primera vez: *«Aprende tu primera seña»*)<br>• Vitrina *«Seña del día»* (cálculo determinista local por fecha UTC-6)<br>• Lista agrupada de 4 accesos: Cámara IA, 6 Minijuegos, Historia del LSN y Mapa de escuelas LSN | • Hilos destacados de la comunidad |
| **2. Diccionario (M2)** | Consulta rápida y vocabulario oficial | • **10 categorías canónicas** con buscador reactivo sin acentos y filtros (*Todas, Favoritas, Básicas, Interacción, Entorno*)<br>• Fichas con glosa, 4 parámetros de Stokoe, definición, ejemplo de uso, advertencia, `Video 1/2`, `Avatar 1/2` (Blender), `1.0x/0.5x`, pantalla completa y salto a cámara **solo si `soporta_camara = true`** | • Botón `[+ Proponer Seña]` (crowdsourcing moderado en `sugerencias_senas`) |
| **3. Practicar (M3)** | Entrenamiento motor y cognitivo | • **Selector superior (*SegmentedControl*):**<br>  1. *Actividades*: **Cámara IA** (*Por categoría* en 5 categorías habilitadas + *Deletrear palabras*, sin Modo Libre) y **6 minijuegos sin cámara** con temporizador opcional en todos<br>  2. *Lecciones · Pronto*: vista previa no bloqueante de Fase 2 | • **Lecciones guiadas** completas (ruta curricular)<br>• **Modo Libre** de cámara + modelo LSTM extenso<br>• Minijuegos competitivos extra |
| **4. Comunidad (M4)** | Cultura, diálogo, apoyo y orientación | • **Selector horizontal de 4 bloques:**<br>  1. *Cultura*: Historia, Leyes 675/763, Mitos, Decálogo + **quiz corto por apartado**<br>  2. *Foro*: Hilos, comentarios (2 niveles), votos `▲`/`▼`, 3 reportes preventivos, solo lectura para invitados<br>  3. *Mapa*: Mapa vectorial ligero + redirección a Google Maps<br>  4. *Tutor y Recursos*: **Tutor LSN online (stateless, sin historial en BD)** con tarjetas tocables + FAQ base + biblioteca `public.recursos` (PDFs locales y descargables) | • Mapa con SDK cartográfico completo (si se requiere) |
| **5. Perfil (M5)** | Identidad, sincronización y configuración | • **3 métricas reales:** *Señas dominadas*, *Racha activa (UTC-6)* y *Tiempo dedicado* (**sin puntos XP ni logros**)<br>• Migración Invitado $\rightarrow$ Cuenta (correo o Google OAuth)<br>• Ajustes en vivo de cámara IA, tema, texto, alto contraste, caché `80 MB` y privacidad | • Historial de sugerencias de señas enviadas |

---

## 6. Especificación de Componentes Estructurales

### 6.1 Top Bar (Barra Superior Contextual)
* **Altura fija:** 56 dp (+ *inset* superior de la barra de estado mediante `react-native-safe-area-context`).
* **Comportamiento:** No es genérica ni estática; varía según la pestaña activa:
  * En *Inicio*: Saludo contextual con alias y distintivo de estado sin conexión/racha.
  * En *Diccionario*: Se transforma reactivamente en barra de búsqueda integrada con botón de borrado rápido.
  * En *Practicar*: Oculta o minimalista (modo inmersivo durante el uso de cámara).
  * En *Comunidad*: Título sobrio y selector de subcategorías.
  * En *Perfil*: Título de cuenta y botón de acceso a Ajustes.
* **Material:** Superficie sólida o translúcida sutil con `borderBottomWidth: 1` de bajo contraste (`#E5E7EB` en modo claro, `#1F2937` en modo oscuro).

### 6.2 Bottom Navigation Bar (Barra de Navegación Inferior)
* **Altura fija:** 60 dp (+ *inset* inferior de seguridad para gestos de Android).
* **Dimensiones táctiles:** Cada una de las 5 opciones dispone de un área mínima de $64 \times 48\text{ dp}$ centrada, garantizando pulsaciones cómodas sin falsos toques.
* **Estados visuales:**
  * *Pestaña Inactiva:* Icono lineal de 24 dp, color neutro tenue, etiqueta tipográfica de 11 sp.
  * *Pestaña Activa:* Icono relleno (*filled*) en el color de acento primario, etiqueta en seminegrita (11 sp), indicador luminoso o píldora suave de fondo.
* **Transición entre pestañas:** `animation: 'none'`. La navegación por pestañas representa cambio de dominio funcional, no un recorrido espacial continuo.

### 6.3 Pestaña 1: Inicio (Módulo 1 — Dashboard Contextual y Reanudación Rápida)
* **Propósito:** No es una portada estática ni decorativa; es el trampolín para activar el aprendizaje en exactamente 1 toque.
* **Estructura Vertical de la Pantalla:**
  1. **Cabecera Curva Unificada:** Saludo contextual (*«Hola, [Alias]»* o *«EnSeñas»*), indicador *«Sin conexión listo»*, píldora de racha (UTC-6, sin emojis del sistema), progreso de la **categoría activa** (*X de Y dominadas*) y único CTA primario (*«Continuar práctica»* o, en primera apertura, *«Aprende tu primera seña»* para cumplir *Zero Dead Screens*).
  2. **Vitrina «Seña del día»:** Rota diariamente a las 00:00 según fecha local (`America/Managua`, UTC-6) con cálculo determinista sin red; muestra glosa + categoría y abre hoja rápida con demostración y salto a práctica.
  3. **Lista Única Agrupada (4 accesos directos):** *Práctica con cámara* (5 categorías), *Minijuegos* (6 modos sin cámara), *Conoce la historia del LSN* y *Mapa de escuelas LSN*.

### 6.4 Mecanismo de Racha Diaria y Notificaciones Locales
* **Cálculo de Racha (Día calendario `America/Managua`, UTC-6):** Se deriva de las fechas únicas de `sesiones_practica.fecha_local` (y localmente en `@practice_stats`):
  * Si hay práctica hoy (`fecha_local = hoy`): la racha incluye el día actual y cuenta días calendario consecutivos hacia atrás.
  * Si la última práctica fue ayer (`hoy - 1 día`): la racha sigue vigente a la espera de la práctica de hoy.
  * Si pasaron 2 o más días calendario sin práctica: la racha regresa a `0` (y reinicia a `1` al volver a practicar, sin mensajes culpabilizadores).
* **Notificación Local Push (`expo-notifications`):**
  * Programada localmente a las 6:30 p. m. si no se ha detectado actividad en el día calendario corriente.
  * Mensaje no intrusivo: *«Mantén tu constancia en LSN: dedica 2 minutos a practicar hoy.»*
  * Totalmente desactivable desde Ajustes del Módulo 5.

---

## 7. Fricciones Técnicas Identificadas, Riesgos Futuros y Soluciones

### 7.1 Fricción: Integridad Lingüística en el Módulo de Sugerencias (Crowdsourcing)
* **Riesgo:** El Lenguaje de Señas Nicaragüense es un patrimonio cultural protegido por la Ley N.° 675. Permitir que cualquier usuario suba señas que se publiquen automáticamente deformaría el léxico y destruiría el rigor pedagógico de la herramienta.
* **Solución de Arquitectura:** El módulo de sugerencias opera bajo una máquina de estados estricta en base de datos. Toda contribución se almacena en la tabla `sugerencias_senas` con estado `PENDIENTE_REVISION`. Solo usuarios con rol administrativo o validadores docentes pueden promover una sugerencia al catálogo maestro `senas`.

### 7.2 Fricción: Ruptura del Principio Offline en Foros y Comunidad
* **Riesgo:** Los hilos de discusión comunitaria dependen intrínsecamente de conexión a internet. Si la app intenta cargar el foro sin red, puede provocar bloqueos o dar la impresión de que el sistema está descompuesto.
* **Solución de Arquitectura:** La pestaña *Comunidad* utiliza un guardián de conectividad (`NetInfo`). La subsección de Historia, Leyes y Directorio de Apoyo vive 100% en caché local. La subsección de *Foro* muestra un estado alternativo no bloqueante:
  > *"Los hilos comunitarios requieren conexión a internet. El diccionario, las lecciones y la cámara de práctica continúan plenamente disponibles sin conexión."*

### 7.3 Fricción: Rendimiento del Mapa de Instituciones en Dispositivos Modestos
* **Riesgo:** Cargar SDKs pesados de mapas en tiempo real (Google Maps) consume memoria RAM excesiva y puede degradar la ejecución de MediaPipe en la pestaña de práctica.
* **Solución de Arquitectura:** En Fase 1 y 2 temprana, el directorio de instituciones se presenta como una **lista interactiva de tarjetas ordenadas por cercanía/departamento** (Jinotepe, Managua, Carazo), con opción de abrir la ubicación en la app nativa de mapas del sistema operativo mediante un intent externo (`Linking.openURL`). El renderizado interno de mapas se posterga.

### 7.4 Fricción: Latencia, Conectividad y Alucinaciones en el Tutor LSN (Chatbot)
* **Riesgo:** Integrar un modelo de lenguaje sin control puede generar respuestas imprecisas sobre señas del LSN o frustrar al usuario si intenta usarlo sin internet.
* **Solución de Arquitectura:** En el Primer MVP, el **Tutor LSN** opera **online y sin guardar historial en BD** (stateless vía Supabase Edge Function) restringido mediante **RAG** exclusivamente a las tablas verificadas (`senas`, `articulos_culturales`, `directorio_apoyo`, `preguntas_frecuentes`), entregando tarjetas tocables hacia el Diccionario o Cámara IA y mostrando un aviso claro cuando no hay internet, mientras las FAQ base y los PDFs locales de **Recursos** siguen disponibles al 100 % sin conexión.

---

## 8. Matriz de Decisiones de Interacción y Animación (Estándar Emil Kowalski)

A continuación se contrastan las decisiones de ingeniería de detalle tomadas para el shell frente a prácticas comunes desaconsejadas:

| Práctica Convencional Rechazada (Before) | Decisión de Ingeniería Adoptada (After) | Fundamento Técnico y de UX (Why) |
|---|---|---|
| Transición deslizante (*swipe*) horizontal entre pestañas. | Cambio instantáneo sin animación (`animation: 'none'`). | El deslizamiento consume ciclos de GPU innecesarios e induce la falsa noción de jerarquía o túnel espacial entre secciones independientes. |
| Botones de la barra inferior con activación en `onPressOut`. | Detección reactiva en toque inicial (`pointer-down`) con `Haptics.selectionAsync()`. | Elimina el retraso percibido de 100-200 ms; la aplicación se siente físicamente ligada al dedo del usuario. |
| Entrar siempre a un *Dashboard* estático, incluso en el primer arranque. | Enrutamiento condicional: usuarios nuevos van directo a la lección 1 o diccionario. | Un panel desierto con métricas en cero produce fatiga y desmotiva; llevar directo al aprendizaje aumenta la tasa de activación. |
| Modal de bienvenida o filtros emergiendo desde `scale(0)`. | Aparición desde `scale(0.95)` y opacidad `0` $\rightarrow$ `1` en 200 ms `ease-out`. | Nada en el mundo físico surge de un punto cero adimensional; una escala inicial visible se percibe orgánica y natural. |
| Colocar 7 pestañas en la barra inferior al añadir nuevas funciones. | Límite estricto de 5 pestañas; funciones secundarias agrupadas contextualmente (*Hubs*). | Respeta los límites antropométricos del pulgar y mantiene áreas táctiles $\ge 48\text{ dp}$. |

---

## 9. Portabilidad, Eficiencia y Rendimiento por Gama de Dispositivo

| Métrica / Parámetro | Gama de Entrada (Android 9/10, 2–3 GB RAM) | Gama Media (Android 11–13, 4–6 GB RAM) | Gama Alta (Android 14+, 8+ GB RAM) |
|---|---|---|---|
| **Consumo de Memoria del Shell** | $\le 30\text{ MB}$ en memoria base | $\le 45\text{ MB}$ | $\le 60\text{ MB}$ |
| **Tiempo de Cambio de Pestaña** | Instantáneo ($\le 16\text{ ms}$, 1 frame) | Instantáneo ($\le 8\text{ ms}$) | Instantáneo ($\le 4\text{ ms}$) |
| **Tasa de Refresco de Gestos** | 60 FPS estables vía Reanimated | 60 FPS estables | 90–120 FPS adaptativo (ProMotion / LTPO) |
| **Adaptabilidad a Muescas y Barras** | Insets dinámicos (`react-native-safe-area-context`) para botones virtuales de navegación antiguos | Gestión de muescas (*notches*) y perforaciones (*punch holes*) | Soporte para barras de navegación gestual modernas de Android |
| **Pantallas Estrechas ($320\text{ dp}$)** | Ocultamiento opcional de etiquetas de texto en pestañas, manteniendo iconos legibles de 26 dp | Icono + Etiqueta tipográfica completa ($11\text{ sp}$) | Icono + Etiqueta con espaciado generoso |

---

## 10. Tolerancia a Fallos, Resiliencia y Casos Límite

1. **Barrera de Error Global de la Aplicación (*Global Error Boundary*):**
   * El Shell completo está envuelto en un componente `GlobalErrorBoundary`. Si una subpantalla lanza una excepción no controlada en React, la barra de navegación inferior permanece operativa y se renderiza una tarjeta de rescate limpia:  
     *«Ocurrió un problema en esta sección. Puedes volver a Inicio o al Diccionario con un toque»*, evitando que la aplicación se cierre abruptamente (*crash to desktop*).
2. **Resiliencia ante Pulsaciones Repetidas (*Debounce de Navegación*):**
   * Para evitar la creación de pantallas duplicadas o colapsos de pila si un usuario presiona compulsivamente una pestaña o botón de navegación, todos los enrutadores implementan un bloqueo de transición de $250\text{ ms}$.
3. **Manejo del Botón Físico "Atrás" de Android (`BackHandler`):**
   * En la pantalla principal de cualquier pestaña, pulsar "Atrás" no cierra la aplicación de golpe; si el usuario se encuentra en una pestaña secundaria (*Diccionario*, *Practicar*, *Comunidad*, *Perfil*), el primer toque de "Atrás" lo regresa a la pestaña *Inicio*. Solo un segundo toque consecutivo en *Inicio* dentro de una ventana de 2 segundos despliega la salida de la app con un toast confirmatorio.

---

## 11. Modularidad y Desacoplamiento Arquitectónico

* **Arquitectura de Pestañas Independientes (*Isolated Tab Stacks*):** Cada una de las 5 pestañas posee su propia pila de navegación independiente (`createStackNavigator`). La memoria y el estado de una pestaña no contaminan ni bloquean el ciclo de vida de las demás.
* **Desacoplamiento de Módulos Específicos:** El Shell no conoce la lógica interna de la cámara (Módulo 2B) ni el reproductor de video (Módulo 1). Cada módulo expone únicamente una vista raíz (`ScreenComponent`) y un contrato de props estándar, permitiendo actualizar o reemplazar cualquier módulo sin tocar el código del Shell.

---

## 12. Criterios de Aceptación para el Tablero Scrumban

Para que el Shell de Navegación del Módulo 0.5 se declare **Terminado (Done)**, debe satisfacer:

- [ ] La barra inferior renderiza exactamente 5 pestañas con iconos diferenciados para estados activo e inactivo.
- [ ] Cada pestaña de la barra inferior posee un área táctil mínima de $48 \times 48\text{ dp}$ y activa vibración háptica suave al pulsarse.
- [ ] El cambio entre pestañas es instantáneo (0 ms de transición perceptible).
- [ ] Un usuario invitado recién inicializado que abre la app por primera vez aterriza directamente en el contenido pedagógico activo, sin toparse con un Home en blanco.
- [ ] Un usuario con avance registrado aterriza en el Home contextual con su botón de *"Continuar"* apuntando exactamente a su última lección pendiente.
- [ ] La Top Bar adapta su título y controles según la pestaña seleccionada sin parpadeos de renderizado (*zero layout shift*).
- [ ] Si se pierde la conexión Wi-Fi, las pestañas de Inicio, Diccionario, Práctica y Perfil funcionan con normalidad sin alertas intrusivas ni errores no controlados.

