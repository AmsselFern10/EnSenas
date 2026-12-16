# Diagramas UML — Aplicación Móvil EnSeñas (Primer MVP)

Este documento consolida los **6 diagramas UML** de casos de uso, secuencia, componentes y despliegue del **Primer MVP** de *EnSeñas*.

**Cómo editar o exportar:** cada diagrama dispone de su código fuente editable `.mmd` y su exportación vectorial `.svg` en `diagramas/`. Pueden editarse en VS Code o en [Mermaid Live Editor](https://mermaid.live/).

---

## Cobertura de diagramas UML

| Diagrama | Archivo fuente / SVG | Alcance cubierto |
|---|---|---|
| **1. Casos de Uso UML** | [01_UML_Casos_de_Uso_MVP.mmd](diagramas/01_UML_Casos_de_Uso_MVP.mmd) · [SVG](diagramas/01_UML_Casos_de_Uso_MVP.svg) | Herencia Invitado $\rightarrow$ Registrado, gestión manual `service_role` (sin UI Admin en MVP), apps nativas (Google Maps/Teléfono), módulos canónicos M0–M5, 6 minijuegos con temporizador opcional, Cámara IA guiada (5 categorías) + Deletrear palabras (sin Modo Libre), Quiz cultural por apartado, Mapa ligero y Tutor LSN online (stateless) + Recursos. |
| **2. Secuencia: Acceso y Onboarding** | [02_UML_Secuencia_Acceso_y_Onboarding.mmd](diagramas/02_UML_Secuencia_Acceso_y_Onboarding.mmd) · [SVG](diagramas/02_UML_Secuencia_Acceso_y_Onboarding.svg) | Primera apertura vs. recurrente, *Saltar* onboarding, Invitado 1 toque (*Zero Dead Screens*), correo + **«¿Olvidó su contraseña?»**, **Google OAuth activo en MVP 1**, falta de red al registrarse, credencial expirada sin conexión y migración de historial local. |
| **3. Secuencia: Cámara Didáctica IA** | [03_UML_Secuencia_Camara_IA_Tiempo_Real.mmd](diagramas/03_UML_Secuencia_Camara_IA_Tiempo_Real.mmd) · [SVG](diagramas/03_UML_Secuencia_Camara_IA_Tiempo_Real.svg) | Modos **Por categoría (5 categorías)**, **desde Diccionario (`soporta_camara = true`)** y **Deletrear palabras** (sin Modo Libre), permiso de cámara denegado/concedido, respaldo automático al modelo empaquetado, alertas Ámbar, acierto sostenido (`1.5 s`, `≥ 85 %`) y privacidad estricta. |
| **4. Secuencia: Minijuegos y Quiz Cultural** | [04_UML_Secuencia_Minijuegos_y_Quiz_Cultural.mmd](diagramas/04_UML_Secuencia_Minijuegos_y_Quiz_Cultural.mmd) · [SVG](diagramas/04_UML_Secuencia_Minijuegos_y_Quiz_Cultural.svg) | Los 6 modos sin cámara con **temporizador opcional en todos (`con_temporizador`)**, pocas/cero favoritas al filtrar, 3 pares con imagen en *Encuentra el par*, salida anticipada, repaso directo a cámara IA (si `soporta_camara = true`), y Quiz cultural por apartado con progreso local. |
| **5. Componentes y Arquitectura UML** | [05_UML_Componentes_y_Arquitectura_MVP.mmd](diagramas/05_UML_Componentes_y_Arquitectura_MVP.mmd) · [SVG](diagramas/05_UML_Componentes_y_Arquitectura_MVP.svg) | Separación en 4 capas en Android (Presentación Expo Router, Dominio Zustand con 5 stores MVP, Edge AI nativo Vision Camera + MediaPipe + `104 / (30, 93)` + Fast TFLite, Datos Repository Pattern + SecureStore/AsyncStorage/FileSystem `80 MB`) y comunicación con Supabase BaaS (**18 tablas + Edge Function Tutor LSN**) y apps nativas. |
| **6. Diagrama de Despliegue UML** | [06_UML_Diagrama_de_Despliegue_MVP.mmd](diagramas/06_UML_Diagrama_de_Despliegue_MVP.mmd) · [SVG](diagramas/06_UML_Diagrama_de_Despliegue_MVP.svg) | Nodos físicos y entornos de ejecución (Teléfono Android del aprendiz, Infraestructura Supabase con 18 tablas + Edge Function Tutor LSN + 3 buckets, Entorno de entrenamiento IA offline `104 / (30, 93)`, Google Maps y Google OAuth activo). |

---

## 1. Diagrama de Casos de Uso (UML)

```mermaid
flowchart LR
    INV(["Aprendiz Invitado\n(100 % Offline)"])
    REG(["Aprendiz Registrado\n(Cuenta Supabase)"])
    ADM(["Gestion Manual Supabase\n(service_role, sin UI en MVP)"])
    EXT_SB(["Supabase BaaS\n(Auth, PostgreSQL 18 tablas,\nEdge Function Tutor, Storage)"])
    EXT_OS(["Apps Nativas Android\n(Google Maps / Telefono)"])

    REG -.->|"<<generalizacion>>"| INV

    subgraph SYS["Sistema EnSenas — Aplicacion Movil Android (Primer MVP)"]
        direction TB

        subgraph M0["Modulo 0, 0.5 y 1: Acceso e Inicio"]
            UC01(["CU-01: Completar o saltar Onboarding"])
            UC02(["CU-02: Entrar en Modo Invitado (1 toque)"])
            UC03(["CU-03: Entrar/registrar con correo, Google OAuth\no recuperar contrasena"])
            UC04(["CU-04: Migrar progreso local a cuenta"])
            UC05(["CU-05: Consultar Inicio, racha UTC-6\ny Sena del dia"])
        end

        subgraph M2["Modulo 2: Diccionario Visual (10 categorias)"]
            UC11(["CU-11: Explorar 10 categorias y buscar senas\n(filtros y favoritas)"])
            UC12(["CU-12: Ver ficha tecnica (Stokoe, definicion,\nuso, advertencia, Video/Avatar 1.0x/0.5x)"])
            UC13(["CU-13: Marcar o quitar sena favorita"])
        end

        subgraph M3["Modulo 3: Practica Interactiva (3A Juegos y 3B Camara IA)"]
            UC21(["CU-21: Jugar 6 minijuegos sin camara\n(con temporizador opcional en todos)"])
            UC22(["CU-22: Verificar sena o deletrear en Camara IA\n(5 categorias habilitadas, sin Modo Libre)"])
            UC23(["CU-23: Repasar senas falladas"])
            UC24(["CU-24: Recibir alerta de luz o encuadre"])
        end

        subgraph M4["Modulo 4: Comunidad, Cultura, Tutor LSN y Recursos"]
            UC41(["CU-41: Leer apartados culturales y legales"])
            UC42(["CU-42: Responder Quiz corto por apartado\n(progreso local)"])
            UC43(["CU-43: Consultar Mapa ligero local\ny directorio de apoyo"])
            UC44(["CU-44: Abrir ubicacion en Google Maps o llamar"])
            UC45(["CU-45: Consultar Tutor LSN online\n(RAG stateless, sin historial en BD)"])
            UC45B(["CU-45B: Consultar Recursos (PDFs)\ny FAQ 100 % offline"])
            UC46(["CU-46: Leer hilos y comentarios del Foro\n(online o cache)"])
            UC47(["CU-47: Publicar, comentar (2 niveles),\nvotar y eliminar contenido propio"])
            UC48(["CU-48: Reportar contenido inapropiado"])
            UC49(["CU-49: Ocultar preventivamente\nal 3.er reporte independiente"])
        end

        subgraph M5["Modulo 5: Perfil, Progreso y Ajustes"]
            UC51(["CU-51: Consultar 3 metricas reales\n(senas dominadas, racha activa, tiempo dedicado)"])
            UC52(["CU-52: Configurar camara y accesibilidad\n(tema, texto, alto contraste, haptica)"])
            UC53(["CU-53: Gestionar cache offline (80 MB)\ny descargar videos"])
            UC54(["CU-54: Sincronizar progreso,\ncatalogo y modelos de IA"])
            UC55(["CU-55: Publicar catalogo, recursos, modelos IA\ny restaurar hilos (manual via service_role)"])
        end
    end

    INV --> UC01
    INV --> UC02
    INV --> UC05
    INV --> UC11
    INV --> UC12
    INV --> UC13
    INV --> UC21
    INV --> UC22
    INV --> UC41
    INV --> UC43
    INV --> UC45B
    INV --> UC46
    INV --> UC51
    INV --> UC52
    INV --> UC53

    REG --> UC03
    REG --> UC47
    REG --> UC48

    ADM --> UC55

    INV --> UC45
    UC03 -.->|"<<extend>> si habia datos locales"| UC04
    UC12 -.->|"<<extend>> salto directo (si soporta_camara = true)"| UC22
    UC21 -.->|"<<extend>> ante fallo"| UC23
    UC22 -.->|"<<extend>> ante timeout o fallo"| UC23
    UC22 -.->|"<<extend>> mala luz o sin mano"| UC24
    UC41 -.->|"<<extend>> si el articulo incluye quiz"| UC42
    UC43 -.->|"<<extend>> accion externa"| UC44
    UC48 -.->|"<<extend>> 3.er reporte"| UC49
    UC04 -.->|"<<include>>"| UC54
    UC51 -.->|"<<extend>> con cuenta y red"| UC54

    UC03 --- EXT_SB
    UC45 --- EXT_SB
    UC47 --- EXT_SB
    UC48 --- EXT_SB
    UC54 --- EXT_SB
    UC55 --- EXT_SB
    UC44 --- EXT_OS
```

---

## 2. Diagrama de Secuencia UML — Acceso, Onboarding y Casos Borde

```mermaid
sequenceDiagram
    autonumber
    actor U as Aprendiz
    participant UI as Modulo de Acceso
    participant SES as Gestor de Sesion
    participant LOC as Almacenamiento Local Seguro
    participant NET as Detector de Conectividad
    participant AUTH as Servicio de Autenticacion
    participant SYNC as Motor de Sincronizacion

    U->>UI: Abre EnSenas
    UI->>LOC: Consulta estado de onboarding y sesion previa (timeout <= 2.0 s)

    alt Usuario recurrente con sesion previa
        alt Cuenta registrada autenticada
            UI->>NET: Verifica conectividad
            alt Con conexion
                UI->>AUTH: Valida o renueva credenciales de sesion
                alt Credencial valida
                    AUTH-->>UI: Sesion activa
                    UI->>SYNC: Inicia sincronizacion en segundo plano (progreso, catalogo y modelo)
                else Credencial expirada o revocada
                    UI->>LOC: Conserva datos locales y muestra aviso no bloqueante de reingreso
                end
            else Sin conexion (modo avion)
                UI->>SES: Continua sin conexion sin expulsar al usuario ni borrar datos
            end
        else Sesion local de invitado
            UI->>SES: Restaura identificador local de invitado de inmediato
        end
        UI-->>U: Abre pantalla de Inicio contextual

    else Primera apertura absoluta
        UI-->>U: Muestra Onboarding (3 laminas informativas)
        alt Usuario recorre laminas o pulsa Saltar
            UI->>LOC: Marca onboarding como completado
        end
        UI-->>U: Muestra pantalla de Acceso (Invitado / Correo + Recuperar clave / Google OAuth)

        alt Camino A: Entrar como invitado (1 toque, 100 % sin conexion)
            U->>UI: Toca Entrar como invitado
            UI->>SES: Genera identificador unico local de invitado
            SES->>LOC: Guarda sesion local de invitado
            UI-->>U: Abre Inicio sin pantallas vacias con invitacion a primera sena

        else Camino B: Continuar con correo (Entrar o Crear cuenta)
            U->>UI: Ingresa correo, contrasena y alias si es registro
            UI->>UI: Valida formato y longitud en el telefono
            alt Error de validacion
                UI-->>U: Muestra alerta inline accesible (color + icono + texto)
            else Datos validos
                UI->>NET: Verifica conectividad
                alt Sin internet
                    UI-->>U: Avisa que crear o entrar con correo requiere internet y ofrece modo invitado
                else Con internet
                    UI->>AUTH: Solicita registro o inicio de sesion
                    alt Credenciales invalidas o correo ya existente
                        AUTH-->>UI: Error controlado
                        UI-->>U: Mensaje claro sin borrar el formulario
                    else Acceso concedido
                        AUTH-->>UI: Devuelve credenciales de sesion e identificador de cuenta
                        UI->>LOC: Guarda credenciales cifradas en almacenamiento seguro del telefono
                        UI->>SES: Cambia la sesion a cuenta registrada
                        opt Existian practicas o favoritos locales de invitado
                            UI->>SYNC: Migra e integra el historial local hacia la cuenta en la nube
                        end
                        UI-->>U: Abre pantalla de Inicio
                    end
                end
            end

        else Camino C: Continuar con Google (activo en MVP 1)
            U->>UI: Toca Continuar con Google
            UI->>AUTH: Inicia flujo OAuth nativo y valida cuenta en el servidor
            Note right of AUTH: Crea perfil y preferencias iniciales si es primera vez
            AUTH-->>UI: Devuelve credenciales de sesion e identificador de cuenta
            UI->>LOC: Guarda credenciales cifradas y migra historial local si existe
            UI-->>U: Abre pantalla de Inicio
        end
    end

    opt Recuperacion de contrasena (desde pantalla Entrar, nuevo o recurrente)
        U->>UI: Toca Olvido su contrasena e ingresa su correo
        UI->>NET: Verifica conectividad
        alt Sin internet
            UI-->>U: Avisa que restablecer contrasena requiere internet
        else Con internet
            UI->>AUTH: Solicita enlace de restablecimiento (resetPasswordForEmail)
            AUTH-->>U: Envia correo de recuperacion y UI muestra confirmacion clara
        end
    end
```

---

## 3. Diagrama de Secuencia UML — Cámara Didáctica IA en Tiempo Real (Módulo 3B)

```mermaid
sequenceDiagram
    autonumber
    actor U as Aprendiz
    participant UI as Pantalla de Camara IA
    participant OS as Sistema Android (Permisos)
    participant CAM as Camara Frontal (480p @ 20-24 FPS)
    participant IA as Motor Edge AI (MediaPipe + TFLite)
    participant FB as Retroalimentacion Visual y Tactil
    participant LOC as Almacenamiento Local

    U->>UI: Entra a Camara IA (Por categoria [5 hab.], Diccionario, Repaso o Deletrear palabras)
    UI->>OS: Verifica permiso de camara
    alt Permiso denegado
        OS-->>UI: Denegado
        UI-->>U: Tarjeta recuperable con aviso de privacidad y boton para Ajustes Android
    else Permiso concedido
        UI->>IA: Carga modelos locales TFLite (estatico/dinamico) y listas de senas en memoria
        alt Modelos actualizados ausentes o danados
            IA->>IA: Usa automaticamente los modelos base incluidos en la aplicacion
        end
        UI->>CAM: Inicia camara frontal (480p) aplicando preferencias de espejo y guia visual
        Note over CAM,IA: Procesamiento 100 % en memoria RAM. Nunca se graba ni sube foto, video ni coordenadas.

        loop Cada fotograma mientras la sena objetivo esta activa
            CAM->>IA: Envia imagen de camara al procesador de fotogramas
            IA->>IA: MediaPipe Hands detecta la mano y extrae 21 puntos clave 3D

            alt Caso 1: Sin mano detectada, fuera de marco o poca luz
                IA-->>FB: Solicita ajuste (sin mano / poca luz / acerca tu mano)
                FB-->>U: Reinicia anillo de progreso y muestra indicador ambar con instruccion breve

            else Caso 2: Mano detectada correctamente
                IA->>IA: Normaliza (mcp_mean_3d, canonizacion, 104 est. / 30x93 din.)
                IA->>IA: Clasificador TFLite evalua la postura y calcula nivel de confianza

                alt Caso 2A: Coincide con la sena objetivo y supera umbral de confianza
                    IA-->>FB: Acumula tiempo sostenido segun configuracion del usuario
                    FB-->>U: Avanza anillo radial y porcentaje en pantalla

                    opt Tiempo sostenido completado (1.5 s por defecto)
                        FB-->>U: Destello verde + vibracion suave + sonido y mensaje de acierto
                        UI->>LOC: Registra acierto con marca temporal e identificador local
                        UI-->>U: Pasa a la siguiente sena o ofrece Repetir / Salir
                    end

                else Caso 2B: Confianza insuficiente o sena distinta
                    IA-->>FB: Reinicia contador de estabilidad sin penalizar al aprendiz
                    FB-->>U: Mantiene silueta de referencia y sugerencia visual neutra
                end
            end

            opt Caso 3: Tiempo agotado o usuario pulsa Saltar / Reintentar mas tarde
                FB-->>U: Mensaje constructivo sin castigo ni descuento de puntos
                UI->>LOC: Encola la sena para repaso posterior y guarda el intento en cola local
            end
        end

        U->>UI: Pulsa Salir o termina la serie de practica
        UI->>CAM: Libera la camara y detiene el procesamiento
        UI->>LOC: Guarda el resumen de la sesion en la cola local de sincronizacion
        Note over LOC: Si hay cuenta autenticada e internet, la sesion se sincroniza en segundo plano
    end
```

---

## 4. Diagrama de Secuencia UML — Minijuegos sin Cámara (6 Modos) y Quiz Cultural

```mermaid
sequenceDiagram
    autonumber
    actor U as Aprendiz
    participant UI as Pantalla de Practica o Cultura
    participant ENG as Motor de Practica (Offline)
    participant LOC as Almacenamiento Local
    participant SYNC as Motor de Sincronizacion

    rect rgb(235, 248, 246)
    Note over U,SYNC: Bloque A — Minijuegos sin Camara (6 modos activos 100 % sin conexion)
    U->>UI: Elige uno de los 6 minijuegos en el Hub de Practica
    UI-->>U: Abre selector pre-partida (categoria/general/Favoritas, 5 o 10 preguntas, temporizador opcional)
    U->>UI: Confirma filtro y pulsa Jugar ronda rapida
    UI->>ENG: Solicita preguntas usando el catalogo en cache y favoritas locales

    alt Favoritas insuficientes para armar la ronda
        ENG-->>UI: Aviso no bloqueante por falta de favoritas
        UI-->>U: Ofrece completar con todas las categorias o cambiar de filtro
    else Mazo listo (Empareja limitado a 3 pares para fluidez de 60 FPS)
        loop Cada pregunta de la ronda
            UI-->>U: Presenta estimulo (video con velocidad ajustable, imagen o tarjetas)
            alt Usuario responde
                U->>UI: Selecciona respuesta u ordena letras
                ENG->>ENG: Evalua respuesta y mide tiempo de respuesta
                alt Respuesta correcta
                    ENG->>ENG: Registra acierto de la sesion
                    UI-->>U: Feedback verde accesible + vibracion y avance de barra
                else Respuesta incorrecta
                    ENG->>ENG: Registra fallo sin vidas ni castigos
                    ENG->>LOC: Agrega la sena a la cola local de repaso
                    UI-->>U: Feedback constructivo mostrando la respuesta correcta
                end
            else Usuario pulsa Salir antes de terminar
                UI-->>U: Confirmacion suave para evitar perdida accidental
                opt Confirma salir
                    UI-->>U: Regresa al Hub de Practica
                end
            end
        end

        ENG->>LOC: Guarda sesion e intentos en cola de sincronizacion y actualiza racha local
        opt Cuenta registrada con conexion a internet
            ENG->>SYNC: Sincroniza sesion e intentos con la nube de forma idempotente
        end
        UI-->>U: Muestra resumen final (aciertos, exactitud y lista de repaso)
        opt Usuario toca practicar con Camara en una sena fallada (si soporta_camara = true)
            UI-->>U: Abre Camara IA con esa sena lista para practicar
        end
    end
    end

    rect rgb(238, 244, 252)
    Note over U,LOC: Bloque B — Quiz Cultural en Comunidad (progreso local separado de la practica LSN)
    U->>UI: Finaliza lectura de un articulo (Historia, Ley 675, Ley 763, Decalogo)
    UI->>LOC: Verifica si el articulo incluye cuestionario cultural
    opt Cuestionario disponible (3 a 5 preguntas)
        U->>UI: Responde preguntas de opcion multiple o verdadero y falso
        UI-->>U: Muestra explicacion educativa inmediata por cada respuesta
        UI->>LOC: Guarda puntaje del quiz unicamente en @cultural_quiz_progress (local)
        Note over LOC: No modifica estadisticas ni historial de senas practicadas en LSN
    end
    end
```

---

## 5. Diagrama de Componentes y Arquitectura (UML — Primer MVP)

Fuente editable: [05_UML_Componentes_y_Arquitectura_MVP.mmd](diagramas/05_UML_Componentes_y_Arquitectura_MVP.mmd) · SVG: [05_UML_Componentes_y_Arquitectura_MVP.svg](diagramas/05_UML_Componentes_y_Arquitectura_MVP.svg)

```mermaid
flowchart TB
    subgraph CLIENT["Dispositivo Android — Aplicacion Movil EnSenas (Expo Development Build / Hermes)"]
        direction TB

        subgraph UI["Capa de Presentacion (React Native + Expo Router + Reanimated + Phosphor/SVG + Plus Jakarta Sans)"]
            direction LR
            SHELL["AppShell\nBottomTabBar (5 Tabs, 0 ms)\nTopBar Contextual"]
            M0["Modulo 0\nSplash, Onboarding,\nInvitado/Correo/Google/Recuperar"]
            T1["M1 Inicio\nCategoria activa,\nRacha UTC-6, Sena del dia"]
            T2["M2 Diccionario\n10 Categorias, Buscador,\nFicha Stokoe y Visor 1.3B"]
            T3["M3 Practicar\n6 Minijuegos (temp. opc.) +\nCamara IA (5 cat. + Deletreo)"]
            T4["M4 Comunidad\nCultura+Quiz, Foro,\nMapa SVG, Tutor LSN + Recursos"]
            T5["M5 Perfil y Ajustes\n3 Metricas reales,\nAccesibilidad, Cache 80 MB"]
        end

        subgraph DOMAIN["Capa de Estado y Dominio (Zustand + Motores Puros)"]
            direction LR
            ST_SES["useSessionStore\nGuest UUID / Auth JWT"]
            ST_PREF["usePreferencesStore\nTema, Texto, Contraste,\nAjustes Camara"]
            ST_DIC["useDictionaryStore\n10 Categorias, Filtros,\nFavoritos, LRU"]
            ST_PRA["usePracticeStore\nMotor 6 Minijuegos (temp. opc.),\nRepaso FIFO, Racha,\nQuiz Cultural Local"]
            ST_SYN["useSyncStore\nNetInfo, Drenaje Cola,\nTombstones, SHA-256"]
        end

        subgraph EDGE["Capa Edge AI — Hilo Nativo C++/JSI (Cero imagenes/video a la nube)"]
            direction LR
            VCAM["react-native-vision-camera v4\n480p @ 20-24 FPS\n(Frame Processor Worklet)"]
            MP["MediaPipe Hands\nExtraccion 21 Landmarks 3D"]
            NORM["GeometricNormalizer\nMuneca (0), mcp_mean_3d,\nLateralidad -> 104 est. / (30, 93) din."]
            TFL["react-native-fast-tflite\nMLP + Conv1D+GRU Float16\nNNAPI/GPU (< 2 / < 6 ms)"]
            FILT["TemporalStabilityFilter\nConfianza >= 85 %\nSostenido 1.0/1.5/2.0 s"]
            VCAM --> MP --> NORM --> TFL --> FILT
        end

        subgraph DATA["Capa de Datos (Repository Pattern) y Servicios Nativos"]
            direction LR
            REPO["UnifiedRepository\nLectura local 0 ms +\nSincronizacion diferida"]
            SEC["Expo SecureStore\n(Android Keystore)\n@secure_auth_tokens"]
            ASYNC["AsyncStorage\nCaches JSON, Colas,\n@cultural_quiz_progress"]
            FS["Expo FileSystem\nCache LRU Videos/Recursos (80 MB)\n.tflite (PDFs base en assets/)"]
            NAT["Modulos Nativos Expo\nexpo-video, expo-audio,\nexpo-haptics, notifications,\nLinking (Google Maps/Tel)"]
        end
    end

    subgraph CLOUD["Backend en Nube — Supabase BaaS (Respaldo, Foro y Tutor LSN)"]
        direction LR
        AUTH["Supabase Auth\n(GoTrue JWT)\nCorreo, Google OAuth, Recuperar"]
        EDGE_FN["Supabase Edge Function\nTutor LSN Online (RAG)\nStateless, sin historial en BD"]
        PG["PostgREST + RPC\nPostgreSQL 15+\n18 Tablas 3FN + RLS\nVistas y Triggers"]
        STG["Supabase Storage CDN\nsenas-media, modelos-ia\ny recursos"]
    end

    EXT_OS(["Apps Nativas Android\nGoogle Maps y Marcador"])

    SHELL --> T1
    SHELL --> T2
    SHELL --> T3
    SHELL --> T4
    SHELL --> T5
    M0 --> ST_SES
    UI --> DOMAIN

    T3 <-->|"Control de sesion y Overlay"| EDGE
    FILT -->|"Evento acierto/fallo (solo metricas)"| ST_PRA

    ST_SES --> REPO
    ST_PREF --> REPO
    ST_DIC --> REPO
    ST_PRA --> REPO
    ST_SYN --> REPO

    REPO --> SEC
    REPO --> ASYNC
    REPO --> FS
    UI --> NAT
    FS -.->|"Carga modelo verificado"| TFL

    REPO <-->|"Login / Google / Refresh JWT"| AUTH
    REPO <-->|"Consulta online Tutor LSN (sin historial)"| EDGE_FN
    EDGE_FN -.->|"Lectura RAG verificada"| PG
    REPO <-->|"Delta updated_at, rpc sincronizar_sesion,\nresumen_perfil, Foro, Recursos"| PG
    REPO <-->|"Descarga videos, recursos y\nmodelos .tflite (SHA-256)"| STG
    NAT -->|"Coordenadas lat,lon / tel"| EXT_OS
```

---

## 6. Diagrama de Despliegue (UML — Nodos Físicos y Artefactos)

Fuente editable: [06_UML_Diagrama_de_Despliegue_MVP.mmd](diagramas/06_UML_Diagrama_de_Despliegue_MVP.mmd) · SVG: [06_UML_Diagrama_de_Despliegue_MVP.svg](diagramas/06_UML_Diagrama_de_Despliegue_MVP.svg)

```mermaid
flowchart TB
    subgraph DEV["<<device>> Telefono Android del Aprendiz"]
        direction TB
        subgraph RN["<<executionEnvironment>> Aplicacion Movil EnSenas (React Native / Expo)"]
            UI["<<component>> Interfaz y Modulos\n(Inicio, Diccionario, Practica, Comunidad, Perfil)"]
            AI["<<component>> Motor Edge AI Local\n(Vision Camera + MediaPipe Hands + TensorFlow Lite)"]
        end
        MOD["<<artifact>> Modelos LSN Locales\n(modelo_estatico.tflite + modelo_dinamico.tflite + labels)"]
        LOC["<<storage>> Persistencia en Dispositivo\n(AsyncStorage + SecureStore / Keystore + Cache Multimedia)"]
        UI --> LOC
        UI --> AI
        AI --> MOD
    end

    subgraph CLOUD["<<cloud>> Infraestructura Supabase (Nube Gestionada)"]
        direction TB
        AUTH["<<service>> Supabase Auth\n(Registro, Login, Google OAuth, Recuperar)"]
        EDGE_FN["<<service>> Edge Function Tutor LSN\n(RAG online stateless, sin historial)"]
        DB["<<database>> PostgreSQL + RLS (18 tablas)\n(Catalogo, Progreso, Foro, Cultura, FAQ, Recursos)"]
        STG["<<storage>> Supabase Storage / CDN\n(senas-media, modelos-ia, recursos)"]
    end

    subgraph TRAIN["<<workstation>> Entorno de Entrenamiento IA (Offline / Google Colab o PC)"]
        direction TB
        PY["<<artifact>> Pipeline Python de Entrenamiento\n(OpenCV + MediaPipe Hands + MLP / Conv1D+GRU)"]
        EXP["<<artifact>> Paquete Exportado\n(modelo_estatico/dinamico.tflite + SHA-256)"]
        PY --> EXP
    end

    subgraph EXT["<<external>> Servicios Externos / Nativos"]
        direction TB
        MAPS["<<app>> Aplicacion de Mapas Nativa\n(Google Maps / Navegador)"]
        OAUTH["<<service>> Google OAuth\n(Acceso activo con cuenta Google)"]
    end

    UI -->|"HTTPS / TLS (Autenticacion)"| AUTH
    UI -->|"HTTPS / Tutor LSN online (sin historial)"| EDGE_FN
    EDGE_FN -.->|"Consulta RAG"| DB
    UI -->|"HTTPS / PostgREST y RPC (Catalogo, Progreso, Foro)"| DB
    UI -->|"HTTPS / CDN (Descarga de multimedia, recursos y .tflite)"| STG
    UI -->|"Deep Link GPS (Abrir ruta)"| MAPS
    AUTH <-->|"OAuth 2.0 (Activo en MVP 1)"| OAUTH
    EXP -->|"Publicacion controlada de modelo"| STG
    EXP -->|"Registro de version vigente y hash"| DB
```
