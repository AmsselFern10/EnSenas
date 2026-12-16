# Diagramas de Base de Datos — EnSeñas v3.1 (Primer MVP)

Este documento reúne los diagramas completos del esquema depurado v3.1 (**18 tablas en 5 dominios**, **PostgreSQL 15+ / Supabase**): ERD lógico, esquema físico, 4 secuencias de operaciones de datos, 3 máquinas de estados, mapa *Offline-First* Local $\leftrightarrow$ Nube y capas de seguridad RLS.

**Cómo editar o exportar los diagramas:**
- **Código fuente Mermaid (`.mmd`):** cada diagrama cuenta con su archivo independiente en la carpeta `diagramas/`, válido y pre-renderizado a `.svg`. Puede editarse directamente en VS Code (extensión *Markdown Preview Mermaid Support*) o en [Mermaid Live Editor](https://mermaid.live/) para exportar a SVG/PNG de alta resolución.
- **Esquema físico editable en DBML:** [02_Esquema_fisico_postgres.dbml](diagramas/02_Esquema_fisico_postgres.dbml) puede pegarse directamente en [dbdiagram.io](https://dbdiagram.io) para reorganizar los 5 dominios (`TableGroup`), exportar a PNG/PDF o generar SQL alternativo.
- **Fuente DDL ejecutable:** [001_esquema_mvp_up.sql](001_esquema_mvp_up.sql) y [001_esquema_mvp_down.sql](001_esquema_mvp_down.sql).

---

## Resumen de agrupación por dominios funcionales (18 tablas)

| Dominio | Tablas incluidas | Vistas / Funciones asociadas |
|---|---|---|
| **1. Identidad y Preferencias** | `perfiles`, `preferencias_usuario` | `handle_new_user()` |
| **2. Catálogo Léxico del LSN** | `categorias`, `senas`, `multimedia_senas` | — |
| **3. Práctica, Progreso e IA Local** | `tipos_actividad`, `versiones_modelo_ia`, `favoritos`, `sesiones_practica`, `intentos_sena` | `v_progreso_senas`, `resumen_perfil()`, `sincronizar_sesion()` |
| **4. Comunidad y Moderación** | `hilos_foro`, `comentarios_foro`, `votos_foro`, `reportes_moderacion` | `v_hilos_foro`, `eliminar_propio_hilo()`, `eliminar_propio_comentario()` |
| **5. Cultura, Tutor y Recursos** | `articulos_culturales`, `directorio_apoyo`, `preguntas_frecuentes`, `recursos` | — *(Tutor LSN online es stateless, sin historial en BD)* |

---

## 1. Diagrama Entidad-Relación (ERD Conceptual / Lógico)

Fuente editable: [01_ERD_conceptual_logico.mmd](diagramas/01_ERD_conceptual_logico.mmd) · SVG exportado: [01_ERD_conceptual_logico.svg](diagramas/01_ERD_conceptual_logico.svg)

```mermaid
erDiagram
    %% Diagrama 1 - ERD conceptual/logico EnSenas v3.1 (Primer MVP, 18 entidades)
    %% Notacion crow's foot: ||--|| 1:1 | ||--o{ 1:N | |o--o{ 0..1:N (relacion opcional)
    %% Dominios: IDENTIDAD | CATALOGO | PRACTICA_IA | COMUNIDAD | CULTURA

    %% ---------------- IDENTIDAD ----------------
    AUTH_USER ||--o| PERFIL : "1 cuenta registrada tiene 0..1 perfil"
    PERFIL ||--|| PREFERENCIAS_USUARIO : "configura"

    %% ---------------- CATALOGO LEXICO ----------------
    CATEGORIA ||--o{ SENA : "agrupa"
    SENA ||--o{ RECURSO_MULTIMEDIA : "se muestra con"
    PERFIL ||--o{ FAVORITO : "marca"
    SENA ||--o{ FAVORITO : "es marcada"

    %% ---------------- PRACTICA E IA LOCAL ----------------
    TIPO_ACTIVIDAD ||--o{ SESION_PRACTICA : "clasifica"
    PERFIL ||--o{ SESION_PRACTICA : "realiza"
    CATEGORIA |o--o{ SESION_PRACTICA : "delimita (opcional)"
    SESION_PRACTICA ||--o{ INTENTO_SENA : "registra"
    SENA ||--o{ INTENTO_SENA : "se evalua en"
    VERSION_MODELO_IA |o--o{ INTENTO_SENA : "clasifico (solo camara)"

    %% ---------------- COMUNIDAD ----------------
    PERFIL ||--o{ HILO_FORO : "publica"
    HILO_FORO ||--o{ COMENTARIO_FORO : "contiene"
    PERFIL ||--o{ COMENTARIO_FORO : "escribe"
    COMENTARIO_FORO |o--o{ COMENTARIO_FORO : "responde a (max 2 niveles)"
    PERFIL ||--o{ VOTO_FORO : "emite"
    HILO_FORO |o--o{ VOTO_FORO : "recibe (hilo XOR comentario)"
    COMENTARIO_FORO |o--o{ VOTO_FORO : "recibe"
    PERFIL ||--o{ REPORTE_MODERACION : "denuncia"
    HILO_FORO |o--o{ REPORTE_MODERACION : "es denunciado (hilo XOR comentario)"
    COMENTARIO_FORO |o--o{ REPORTE_MODERACION : "es denunciado"

    %% ---------------- CULTURA Y RECURSOS ----------------
    SENA |o--o{ PREGUNTA_FRECUENTE : "enlaza (a lo sumo 1 destino)"
    ARTICULO_CULTURAL |o--o{ PREGUNTA_FRECUENTE : "enlaza"
    INSTITUCION_APOYO |o--o{ PREGUNTA_FRECUENTE : "enlaza"
    RECURSO |o--o{ PREGUNTA_FRECUENTE : "enlaza"

    AUTH_USER {
        uuid id PK "Supabase Auth (externa)"
    }
    PERFIL {
        uuid id PK "= auth.users.id"
        string alias "publico, 2-40 car."
        timestamp consentimiento_datos_en "pendiente de decision"
    }
    PREFERENCIAS_USUARIO {
        uuid usuario_id PK "FK perfil"
        string tema "SISTEMA CLARO OSCURO"
        string text_scale "NORMAL GRANDE EXTRA_GRANDE"
        boolean high_contrast
        int camera_hold_time_ms "1000 1500 2000"
    }
    CATEGORIA {
        uuid id PK
        string nombre UK
        string grupo "BASICAS INTERACCION ENTORNO"
    }
    SENA {
        uuid id PK
        string glosa UK "MAYUSCULAS"
        string tipo "ESTATICA DINAMICA"
        string definicion "opcional"
        string contexto_uso "opcional"
        string parametros_stokoe "4 parametros"
        string advertencia "opcional"
        boolean soporta_camara "5 categorias MVP"
        date validada_en
    }
    RECURSO_MULTIMEDIA {
        uuid id PK
        string tipo_recurso "VIDEO AVATAR IMAGEN"
        boolean es_referencial
        int tamano_bytes
    }
    FAVORITO {
        uuid usuario_id PK "FK"
        uuid sena_id PK "FK"
    }
    TIPO_ACTIVIDAD {
        string codigo PK
        boolean requiere_camara
        boolean activo
    }
    SESION_PRACTICA {
        uuid id PK "UUID del cliente"
        timestamp ocurrio_en
        date fecha_local "UTC-6 derivada"
        int duracion_segundos
        boolean con_temporizador "opcional en los 6 juegos"
    }
    INTENTO_SENA {
        uuid id PK "UUID del cliente"
        string resultado "ACIERTO FALLO TIMEOUT"
        real confianza_ia "solo camara"
        int tiempo_ms
    }
    VERSION_MODELO_IA {
        uuid id PK
        string version_codigo UK
        string modelo_sha256
        boolean es_vigente "uno solo"
    }
    HILO_FORO {
        uuid id PK
        string etiqueta
        string estado "ACTIVO OCULTO_PREVENTIVO ELIMINADO"
        int votos_count "desnormalizado controlado"
    }
    COMENTARIO_FORO {
        uuid id PK
        string estado
        int votos_count
    }
    VOTO_FORO {
        uuid id PK
        string tipo_voto "UP DOWN"
    }
    REPORTE_MODERACION {
        uuid id PK
        string motivo
    }
    ARTICULO_CULTURAL {
        uuid id PK
        string slug UK
        string tipo
        jsonb quiz_jsonb "opcional, 3-5 preguntas"
        date revisado_en
    }
    INSTITUCION_APOYO {
        uuid id PK
        string tipo
        decimal latitud_longitud "numericos atomicos"
        date verificado_en
    }
    PREGUNTA_FRECUENTE {
        uuid id PK
        string tema
    }
    RECURSO {
        uuid id PK
        string slug UK "kebab-case"
        string titulo
        string tipo_recurso "DEFAULT DOCUMENTO (PDF, guia, etc.)"
        boolean es_local_bundle
    }
```

---

## 2. Diagrama Relacional (Esquema Físico PostgreSQL / Supabase)

Fuente editable: [02_Esquema_fisico_postgres.mmd](diagramas/02_Esquema_fisico_postgres.mmd) · DBML con `TableGroup` por dominios: [02_Esquema_fisico_postgres.dbml](diagramas/02_Esquema_fisico_postgres.dbml) · SVG exportado: [02_Esquema_fisico_postgres.svg](diagramas/02_Esquema_fisico_postgres.svg)

> *Nota de sintaxis Mermaid:* los tipos parametrizados se escriben con guion bajo (`varchar_40` equivale a `varchar(40)`). Todas las columnas son `NOT NULL` salvo las anotadas como `NULL`.

```mermaid
erDiagram
    %% Diagrama 2 - Esquema fisico PostgreSQL/Supabase v3.1 (18 tablas). Fuente: 001_esquema_mvp_up.sql
    %% PK = clave primaria | FK = clave foranea | UK = unica | todas las columnas son NOT NULL salvo las marcadas "NULL"
    %% Dominio 1 IDENTIDAD: perfiles, preferencias_usuario
    %% Dominio 2 CATALOGO: categorias, senas, multimedia_senas
    %% Dominio 3 PRACTICA E IA: tipos_actividad, versiones_modelo_ia, favoritos, sesiones_practica, intentos_sena
    %% Dominio 4 COMUNIDAD: hilos_foro, comentarios_foro, votos_foro, reportes_moderacion
    %% Dominio 5 CULTURA Y RECURSOS: articulos_culturales, directorio_apoyo, preguntas_frecuentes, recursos

    perfiles ||--|| preferencias_usuario : "1:1"
    categorias ||--o{ senas : "categoria_id"
    senas ||--o{ multimedia_senas : "sena_id"
    perfiles ||--o{ favoritos : "usuario_id"
    senas ||--o{ favoritos : "sena_id"
    tipos_actividad ||--o{ sesiones_practica : "tipo_actividad"
    perfiles ||--o{ sesiones_practica : "usuario_id"
    categorias |o--o{ sesiones_practica : "categoria_id"
    sesiones_practica ||--o{ intentos_sena : "(sesion_id, usuario_id)"
    senas ||--o{ intentos_sena : "sena_id"
    versiones_modelo_ia |o--o{ intentos_sena : "version_modelo_id"
    perfiles ||--o{ hilos_foro : "usuario_id"
    hilos_foro ||--o{ comentarios_foro : "hilo_id"
    comentarios_foro |o--o{ comentarios_foro : "comentario_padre_id"
    perfiles ||--o{ comentarios_foro : "usuario_id"
    perfiles ||--o{ votos_foro : "usuario_id"
    hilos_foro |o--o{ votos_foro : "hilo_id"
    comentarios_foro |o--o{ votos_foro : "comentario_id"
    perfiles ||--o{ reportes_moderacion : "usuario_reporta_id"
    hilos_foro |o--o{ reportes_moderacion : "hilo_id"
    comentarios_foro |o--o{ reportes_moderacion : "comentario_id"
    senas |o--o{ preguntas_frecuentes : "sena_id"
    articulos_culturales |o--o{ preguntas_frecuentes : "articulo_id"
    directorio_apoyo |o--o{ preguntas_frecuentes : "institucion_id"
    recursos |o--o{ preguntas_frecuentes : "recurso_id"

    perfiles {
        uuid id PK "FK auth.users ON DELETE CASCADE"
        varchar_40 alias "CHECK 2-40 caracteres"
        timestamptz consentimiento_datos_en "NULL"
        timestamptz created_at
        timestamptz updated_at
    }
    preferencias_usuario {
        uuid usuario_id PK "FK perfiles"
        varchar_10 tema "SISTEMA CLARO OSCURO"
        boolean camera_mirror_mode
        boolean camera_ghost_overlay
        boolean camera_show_landmarks
        smallint camera_hold_time_ms "1000 1500 2000"
        varchar_12 text_scale "NORMAL GRANDE EXTRA_GRANDE"
        boolean high_contrast
        boolean haptics_enabled
        boolean sound_effects_enabled
        boolean recordatorio_racha
        timestamptz updated_at
    }
    categorias {
        uuid id PK
        varchar_60 nombre UK
        varchar_12 grupo "BASICAS INTERACCION ENTORNO"
        varchar_50 icono
        smallint orden
        boolean activo
        timestamptz created_at
        timestamptz updated_at
    }
    senas {
        uuid id PK
        uuid categoria_id FK "RESTRICT"
        varchar_60 glosa UK "CHECK glosa = upper(glosa)"
        varchar_80 nombre_comun
        varchar_10 tipo "ESTATICA DINAMICA"
        text definicion "NULL"
        text contexto_uso "NULL"
        text advertencia "NULL"
        varchar_80 configuracion_mano
        varchar_80 punto_articulacion
        varchar_80 orientacion_palma
        varchar_120 movimiento_trazo
        smallint orden_en_categoria
        boolean soporta_camara "DEFAULT false"
        date validada_en "NULL"
        boolean activo
        timestamptz created_at
        timestamptz updated_at
    }
    multimedia_senas {
        uuid id PK
        uuid sena_id FK "CASCADE; UK (sena_id, orden)"
        varchar_10 tipo_recurso "VIDEO AVATAR IMAGEN"
        varchar_40 etiqueta
        text storage_path "ruta en bucket senas-media"
        integer duracion_ms "NULL; NULL si IMAGEN"
        integer tamano_bytes "CHECK mayor que 0"
        boolean es_referencial
        boolean es_principal "unico por sena (indice parcial)"
        smallint orden
        boolean activo
        timestamptz created_at
        timestamptz updated_at
    }
    tipos_actividad {
        varchar_30 codigo PK
        varchar_60 nombre
        boolean requiere_camara
        boolean activo
        smallint orden
    }
    versiones_modelo_ia {
        uuid id PK
        varchar_20 version_codigo UK
        text modelo_path
        char_64 modelo_sha256 "CHECK hex minuscula"
        text labels_path
        smallint num_clases "CHECK mayor que 0"
        integer tamano_bytes "CHECK mayor que 0"
        boolean es_vigente "UNIQUE parcial: solo uno true"
        timestamptz created_at
        timestamptz updated_at
    }
    favoritos {
        uuid usuario_id PK "FK perfiles CASCADE"
        uuid sena_id PK "FK senas CASCADE"
        timestamptz created_at
    }
    sesiones_practica {
        uuid id PK "UUID generado en el cliente"
        uuid usuario_id FK "CASCADE; UK (id, usuario_id)"
        varchar_30 tipo_actividad FK "tipos_actividad"
        uuid categoria_id FK "NULL; SET NULL"
        timestamptz ocurrio_en "trigger: no futuro"
        integer duracion_segundos "CHECK 0-7200"
        boolean con_temporizador "DEFAULT false"
        varchar_80 dispositivo_modelo "NULL"
        date fecha_local "GENERATED STORED America/Managua"
        timestamptz created_at
    }
    intentos_sena {
        uuid id PK "UUID generado en el cliente"
        uuid sesion_id FK "compuesta (sesion_id, usuario_id)"
        uuid usuario_id FK "compuesta; CASCADE"
        uuid sena_id FK "RESTRICT"
        varchar_10 resultado "ACIERTO FALLO TIMEOUT"
        integer tiempo_ms "CHECK mayor o igual a 0"
        real confianza_ia "NULL; CHECK 0-1"
        uuid version_modelo_id FK "NULL; RESTRICT"
        timestamptz ocurrio_en "trigger: no futuro"
        timestamptz created_at
    }
    hilos_foro {
        uuid id PK
        uuid usuario_id FK "CASCADE"
        varchar_150 titulo
        text cuerpo "CHECK 1-5000"
        varchar_20 etiqueta "COMUNIDAD DUDAS_SENAS CONSEJOS EXPERIENCIAS"
        integer votos_count "trigger; sin GRANT al cliente"
        varchar_20 estado "ACTIVO OCULTO_PREVENTIVO ELIMINADO"
        timestamptz created_at
        timestamptz updated_at
    }
    comentarios_foro {
        uuid id PK
        uuid hilo_id FK "CASCADE"
        uuid comentario_padre_id FK "NULL; max 2 niveles (trigger)"
        uuid usuario_id FK "CASCADE"
        text contenido "CHECK 1-2000"
        integer votos_count "trigger"
        varchar_20 estado "ACTIVO OCULTO_PREVENTIVO ELIMINADO"
        timestamptz created_at
        timestamptz updated_at
    }
    votos_foro {
        uuid id PK
        uuid usuario_id FK "UK (usuario_id, hilo_id) y (usuario_id, comentario_id)"
        uuid hilo_id FK "NULL; XOR con comentario_id"
        uuid comentario_id FK "NULL"
        varchar_4 tipo_voto "UP DOWN; UPDATE solo esta columna"
        timestamptz created_at
    }
    reportes_moderacion {
        uuid id PK
        uuid usuario_reporta_id FK "UK por destino"
        uuid hilo_id FK "NULL; XOR con comentario_id"
        uuid comentario_id FK "NULL"
        varchar_20 motivo "LENGUAJE_OFENSIVO SPAM DESINFORMACION_LSN OTRO"
        timestamptz created_at
    }
    articulos_culturales {
        uuid id PK
        varchar_60 slug UK "CHECK kebab-case"
        varchar_20 tipo "HISTORIA MARCO_LEGAL MITOS_REALIDADES CONVIVENCIA"
        varchar_150 titulo
        varchar_200 subtitulo "NULL"
        text cuerpo_markdown
        text portada_path "NULL"
        text fuente_referencia "NULL"
        jsonb quiz_jsonb "NULL; array 3-5 preguntas"
        date revisado_en "NULL"
        smallint orden
        boolean activo
        timestamptz created_at
        timestamptz updated_at
    }
    directorio_apoyo {
        uuid id PK
        varchar_120 nombre
        varchar_20 tipo "ASOCIACION_SORDOS ESCUELA_ESPECIAL INSTITUCION_APOYO"
        varchar_40 departamento
        varchar_60 municipio
        text direccion
        varchar_30 telefono "NULL"
        numeric latitud "NULL; numeric(9,6)"
        numeric longitud "NULL; numeric(9,6)"
        date verificado_en "NULL"
        boolean activo
        timestamptz created_at
        timestamptz updated_at
    }
    preguntas_frecuentes {
        uuid id PK
        varchar_40 tema
        text pregunta
        text respuesta
        uuid sena_id FK "NULL; SET NULL"
        uuid articulo_id FK "NULL; SET NULL"
        uuid institucion_id FK "NULL; SET NULL"
        uuid recurso_id FK "NULL; SET NULL; a lo sumo 1 destino"
        smallint orden
        boolean activo
        timestamptz created_at
        timestamptz updated_at
    }
    recursos {
        uuid id PK
        varchar_60 slug UK "CHECK kebab-case"
        varchar_150 titulo
        text descripcion "NULL"
        varchar_20 tipo_recurso "DEFAULT DOCUMENTO"
        text storage_path "NULL; ruta en bucket recursos"
        text url_externa "NULL"
        boolean es_local_bundle "DEFAULT false"
        integer tamano_bytes "NULL; CHECK mayor que 0"
        smallint orden
        boolean activo
        timestamptz created_at
        timestamptz updated_at
    }
```

---

## 3. Diagramas de Secuencia (UML de operaciones de datos)

### 3A. Migración de invitado a cuenta y sincronización idempotente de práctica
Fuente: [03A_Secuencia_migracion_y_sincronizacion.mmd](diagramas/03A_Secuencia_migracion_y_sincronizacion.mmd) · SVG: [03A_Secuencia_migracion_y_sincronizacion.svg](diagramas/03A_Secuencia_migracion_y_sincronizacion.svg)

```mermaid
sequenceDiagram
    autonumber
    actor U as Aprendiz
    participant APP as Aplicacion movil
    participant LOC as AsyncStorage y SecureStore
    participant AUTH as Supabase Auth
    participant API as PostgREST y RPC
    participant DB as PostgreSQL con RLS

    Note over U,LOC: Modo invitado, 100 por ciento sin conexion
    U->>APP: Practica (juego o camara)
    APP->>LOC: Guarda sesion e intentos en @offline_sync_queue con UUID del cliente
    U->>APP: Toca Vincular cuenta (Correo o Google OAuth)
    APP->>AUTH: signUp / OAuth(correo o Google, alias)
    AUTH->>DB: INSERT auth.users
    DB->>DB: Trigger handle_new_user crea perfiles y preferencias_usuario
    AUTH-->>APP: access_token y refresh_token
    APP->>LOC: Tokens a SecureStore (Android Keystore) y sesion tipo auth

    loop Cada sesion pendiente en orden de ocurrio_en
        APP->>API: rpc sincronizar_sesion(sesion, intentos)
        API->>DB: INSERT sesiones_practica ON CONFLICT DO NOTHING
        DB->>DB: Trigger valida ocurrio_en y fecha_local se genera en UTC-6
        API->>DB: INSERT intentos_sena ON CONFLICT DO NOTHING
        DB-->>API: OK (misma transaccion)
        API-->>APP: 200
        APP->>LOC: Elimina de la cola solo tras la confirmacion
    end

    APP->>API: upsert favoritos y preferencias_usuario del dispositivo
    API->>DB: INSERT con RLS (auth.uid igual a usuario_id)
    DB-->>APP: OK
    APP->>API: rpc resumen_perfil()
    API->>DB: Calcula senas dominadas, racha (America/Managua) y tiempo dedicado
    DB-->>APP: Metricas para la pantalla 5.0
    Note over APP,DB: Si la red cae a mitad, la cola conserva lo no confirmado. El reintento no duplica porque el UUID es la clave primaria.
```

### 3B. Actualización del modelo TensorFlow Lite y registro de verificación en cámara
Fuente: [03B_Secuencia_modelo_y_camara.mmd](diagramas/03B_Secuencia_modelo_y_camara.mmd) · SVG: [03B_Secuencia_modelo_y_camara.svg](diagramas/03B_Secuencia_modelo_y_camara.svg)

```mermaid
sequenceDiagram
    autonumber
    participant APP as Aplicacion movil
    participant FS as Sistema de archivos local
    participant API as PostgREST
    participant ST as Supabase Storage (modelos-ia)
    participant DB as PostgreSQL

    Note over APP,DB: Al abrir la aplicacion con conexion
    APP->>API: GET versiones_modelo_ia donde es_vigente es true
    API->>DB: SELECT (RLS: lectura publica)
    DB-->>APP: version_codigo, modelo_path, modelo_sha256, tamano_bytes
    alt La version vigente es mayor que la local
        APP->>ST: GET modelo_path (modelo_estatico.tflite / modelo_dinamico.tflite) + labels_*.txt + feature_contract.json
        ST-->>APP: Binarios .tflite y contrato
        APP->>APP: Calcula SHA-256 y compara con modelo_sha256
        alt Hash coincide y tamano coincide
            APP->>FS: Reemplaza modelo_estatico.tflite / modelo_dinamico.tflite y guarda version local
        else Hash distinto
            APP->>FS: Descarta la descarga y conserva los modelos anteriores
        end
    end

    Note over APP,FS: Practica con camara: todo local, no se guarda imagen ni video
    APP->>APP: MediaPipe Hands extrae 21 landmarks y TensorFlow Lite clasifica
    APP->>APP: Confianza mayor o igual a 85 por ciento durante 1.5 s
    APP->>FS: Encola intento con UUID, sena_id, resultado, confianza_ia y version_modelo_id
    APP->>API: rpc sincronizar_sesion al recuperar red
    API->>DB: INSERT idempotente con RLS
    DB-->>APP: OK
```

### 3C. Foro comunitario: publicación, votación, reportes y moderación preventiva
Fuente: [03C_Secuencia_foro_y_moderacion.mmd](diagramas/03C_Secuencia_foro_y_moderacion.mmd) · SVG: [03C_Secuencia_foro_y_moderacion.svg](diagramas/03C_Secuencia_foro_y_moderacion.svg)

```mermaid
sequenceDiagram
    autonumber
    actor A as Autor (cuenta)
    actor R as Lectores (3 cuentas distintas)
    participant APP as Aplicacion movil
    participant DB as PostgreSQL con RLS y triggers

    A->>APP: Nuevo hilo (titulo, cuerpo, etiqueta)
    APP->>DB: INSERT hilos_foro (usuario_id, titulo, cuerpo, etiqueta)
    Note right of DB: Solo esas 4 columnas tienen GRANT. votos_count y estado no son editables por el cliente.
    DB-->>APP: Hilo ACTIVO visible para todos (incluye invitados en solo lectura)

    R->>APP: Voto Me gusta o No me gusta
    APP->>DB: INSERT o UPDATE tipo_voto en votos_foro
    DB->>DB: Trigger sync_votos ajusta votos_count (+1, -1, +2 o -2)

    R->>APP: Reportar contenido
    APP->>DB: INSERT reportes_moderacion
    DB->>DB: validar_reporte rechaza el reporte del propio autor
    DB->>DB: UNIQUE impide reportar dos veces el mismo contenido
    DB->>DB: aplicar_moderacion_preventiva cuenta reportes
    alt Tercer reporte independiente
        DB->>DB: estado pasa de ACTIVO a OCULTO_PREVENTIVO
        DB-->>APP: El contenido deja de verse para terceros
        Note over A,DB: El autor lo sigue viendo. La restauracion es manual (service_role). No hay interfaz de administracion en el MVP.
    else Menos de 3 reportes
        DB-->>APP: Sin cambios de estado
    end

    A->>APP: Eliminar mi hilo
    APP->>DB: rpc eliminar_propio_hilo(id)
    DB->>DB: estado pasa a ELIMINADO (terminal) y el hilo deja de ser visible para todos
```

### 3D. Sincronización incremental del catálogo (*tombstones*) y caché LRU de `80 MB`
Fuente: [03D_Secuencia_catalogo_tombstones_cache.mmd](diagramas/03D_Secuencia_catalogo_tombstones_cache.mmd) · SVG: [03D_Secuencia_catalogo_tombstones_cache.svg](diagramas/03D_Secuencia_catalogo_tombstones_cache.svg)

```mermaid
sequenceDiagram
    autonumber
    actor U as Aprendiz (Invitado o Cuenta)
    participant APP as Aplicacion movil
    participant LOC as AsyncStorage y FileSystem
    participant NET as NetInfo
    participant API as PostgREST (Supabase)
    participant ST as Supabase Storage (senas-media)
    participant DB as PostgreSQL (RLS publica)

    Note over U,LOC: Arranque 100 por ciento offline (0 ms)
    U->>APP: Abre Diccionario o Comunidad
    APP->>LOC: Lee @dictionary_cache, @directory_cache, @faq_local, @recursos_cache (y PDFs empaquetados) y articulos (con quiz_jsonb)
    alt Primera apertura sin cache previa
        APP->>LOC: Carga copia inicial empaquetada en JSON dentro del APK
    end
    LOC-->>APP: Entrega catalogo filtrado por activo igual a true (0 ms)

    Note over APP,DB: Sincronizacion incremental en segundo plano
    NET-->>APP: Hay Wi-Fi o datos moviles
    APP->>API: GET categorias, senas, multimedia_senas, tipos_actividad, articulos, directorio, faq, recursos donde updated_at mayor que ultima_sync
    API->>DB: SELECT (politica USING true incluye filas inactivas como tombstones)
    DB-->>API: Delta de altas, ediciones y bajas (activo igual a false)
    APP->>LOC: Aplica cambios locales y retira de la vista los registros con activo igual a false
    APP->>LOC: Elimina del disco videos cuya multimedia paso a activo igual a false
    APP->>LOC: Actualiza timestamp ultima_sync

    Note over U,ST: Reproduccion, recursos y politica de cache LRU (cuota 80 MB)
    U->>APP: Abre ficha de sena (1.3), descarga paquete (5.1) o abre un recurso remoto (4.0)
    APP->>LOC: Busca archivo en Expo FileSystem por storage_path (o bundle local si es_local_bundle)
    alt Archivo ya en cache local o empaquetado
        LOC-->>APP: Abre o reproduce en 0 ms y actualiza marca de uso reciente (LRU)
    else No esta en disco y hay conexion
        APP->>ST: Descarga storage_path desde senas-media o recursos (valida tamano_bytes)
        ST-->>APP: Archivo MP4, WebP o PDF/Guia
        opt Espacio ocupado mas tamano_bytes supera 80 MB
            APP->>LOC: Desaloja archivos menos usados recientemente (LRU)
        end
        APP->>LOC: Guarda archivo en cache local y reproduce
    else Sin conexion y no descargado
        APP-->>U: Muestra ilustracion referencial empaquetada y parametros de Stokoe sin bloquear
    end
```

---

## 4. Diagramas de Estados (State Machine Diagrams)

### 4A. Ciclo de vida de una publicación o comentario del foro
Fuente: [04A_Estados_contenido_foro.mmd](diagramas/04A_Estados_contenido_foro.mmd) · SVG: [04A_Estados_contenido_foro.svg](diagramas/04A_Estados_contenido_foro.svg)

```mermaid
stateDiagram-v2
    [*] --> ACTIVO : El autor crea la publicacion o comentario
    ACTIVO --> OCULTO_PREVENTIVO : Acumula tres reportes de usuarios distintos
    ACTIVO --> ELIMINADO : El autor decide eliminarlo
    OCULTO_PREVENTIVO --> ACTIVO : El administrador revisa y restaura el contenido
    OCULTO_PREVENTIVO --> ELIMINADO : El autor elimina o el administrador confirma la falta
    ELIMINADO --> [*]

    note right of ACTIVO
        Visible para toda la comunidad, incluidos invitados.
        Admite comentarios y votos.
    end note
    note right of OCULTO_PREVENTIVO
        Visible solo para el autor durante la revision.
        No admite comentarios nuevos.
    end note
    note right of ELIMINADO
        Estado final. Ya no se muestra en la aplicacion.
    end note
```

### 4B. Ciclo de vida de un registro de práctica guardado sin conexión
Fuente: [04B_Estados_evento_de_practica_offline.mmd](diagramas/04B_Estados_evento_de_practica_offline.mmd) · SVG: [04B_Estados_evento_de_practica_offline.svg](diagramas/04B_Estados_evento_de_practica_offline.svg)

```mermaid
stateDiagram-v2
    [*] --> CREADO_LOCAL : Termina la sesion de practica o minijuego
    CREADO_LOCAL --> EN_COLA : Se guarda localmente en el telefono
    EN_COLA --> ENVIANDO : Hay internet y sesion autenticada
    ENVIANDO --> SINCRONIZADO : El servidor confirma el guardado
    ENVIANDO --> REINTENTO : Falla temporal de red o servidor
    REINTENTO --> EN_COLA : Espera automatica antes de reintentar
    ENVIANDO --> EN_CUARENTENA : Datos invalidos rechazados por el servidor
    EN_CUARENTENA --> EN_COLA : Se corrige el dato en el dispositivo
    EN_CUARENTENA --> DESCARTADO : Pasan mas de 30 dias o no es recuperable
    SINCRONIZADO --> PURGADO : Se limpia de la cola local
    PURGADO --> [*]
    DESCARTADO --> [*]

    note right of EN_COLA
        Si un invitado crea cuenta nueva,
        su historial acumulado entra aqui para subir a la nube.
    end note
```

### 4C. Ciclo de vida de una versión del modelo de IA
Fuente: [04C_Estados_version_modelo_ia.mmd](diagramas/04C_Estados_version_modelo_ia.mmd) · SVG: [04C_Estados_version_modelo_ia.svg](diagramas/04C_Estados_version_modelo_ia.svg)

```mermaid
stateDiagram-v2
    [*] --> ENTRENADO : Entrenamiento y exportacion completados
    ENTRENADO --> SUBIDO : Archivo subido al almacenamiento en la nube
    SUBIDO --> PUBLICADO : Version registrada en el catalogo (aun inactiva)
    PUBLICADO --> VIGENTE : Activada como version oficial para la app
    VIGENTE --> RETIRADO : Se activa una version posterior
    RETIRADO --> [*] : Se conserva el registro historico de sesiones

    note right of VIGENTE
        Solo puede haber una version activa a la vez.
        La app verifica su integridad antes de reemplazar el modelo local.
    end note
```

---

## 5. Mapa *Offline-First*: Persistencia Local (Android) $\leftrightarrow$ Nube (Supabase)

Fuente: [05_Mapa_Local_vs_Nube_Offline_First.mmd](diagramas/05_Mapa_Local_vs_Nube_Offline_First.mmd) · SVG: [05_Mapa_Local_vs_Nube_Offline_First.svg](diagramas/05_Mapa_Local_vs_Nube_Offline_First.svg)

```mermaid
flowchart LR
    subgraph PHONE["Dispositivo Android (100 % Offline-First)"]
        direction TB
        subgraph SEC["SecureStore (Android Keystore)"]
            TOK["@secure_auth_tokens\n(JWT access y refresh cifrados)"]
        end
        subgraph ASYNC["AsyncStorage (Estado y Cache JSON)"]
            SES["@ensenas_user_session\n(guest UUID local o auth)"]
            PREF["@app_preferences\n(tema, camara, accesibilidad)"]
            CAT_L["@dictionary_cache\n@directory_cache\n@faq_local, @recursos_cache y articulos"]
            FAV_L["@favorites_cache"]
            SYNCQ["@offline_sync_queue\n(sesiones e intentos con UUID)"]
            ONLY_L["100 % SOLO LOCAL (nunca sube)\n• @failed_signs_queue (repaso)\n• @cultural_quiz_progress (quiz cultural)\n• @onboarding_seen\n• @forum_recent_cache (lectura)\n• Tutor LSN: online sin historial en BD"]
        end
        subgraph FS["Expo FileSystem y Edge AI"]
            LRU["Cache LRU multimedia y descargas\n(cuota max. 80 MB; PDFs base en bundle)"]
            TFL["modelo_estatico.tflite + modelo_dinamico.tflite\nlabels_*.txt + feature_contract.json (SHA-256)"]
            CAM["Camara frontal -> MediaPipe -> TFLite\n(en memoria: cero video o imagen guardada)"]
        end
    end

    subgraph CLOUD["Supabase Nube (Respaldo, Actualizacion, Foro y Tutor LSN)"]
        direction TB
        AUTH["Supabase Auth (auth.users)\nCorreo, Google OAuth y Recuperar clave"]
        EDGE["Supabase Edge Function (Tutor LSN)\nRAG online sobre catalogo (stateless, sin historial)"]
        subgraph PG["PostgreSQL 15+ (18 tablas con RLS)"]
            D1["Dominio 1: Identidad\nperfiles, preferencias_usuario"]
            D2["Dominio 2: Catalogo\ncategorias, senas, multimedia_senas"]
            D3["Dominio 3: Practica e IA\ntipos_actividad, versiones_modelo_ia,\nfavoritos, sesiones_practica, intentos_sena"]
            D4["Dominio 4: Comunidad\nhilos_foro, comentarios_foro,\nvotos_foro, reportes_moderacion"]
            D5["Dominio 5: Cultura, Tutor y Recursos\narticulos_culturales (quiz_jsonb),\ndirectorio_apoyo, preguntas_frecuentes, recursos"]
        end
        subgraph STG["Supabase Storage (CDN)"]
            B_MED["Bucket senas-media\n(MP4, WebP, PNG <= 15 MB)"]
            B_IA["Bucket modelos-ia\n(.tflite, labels_estatico/dinamico.txt <= 10 MB)"]
            B_REC["Bucket recursos\n(PDF, PNG, WebP, TXT <= 15 MB)"]
        end
    end

    TOK <-->|"Login / Google / renovacion JWT"| AUTH
    AUTH -->|"Trigger handle_new_user"| D1
    PREF <-->|"Solo cuenta autenticada"| D1
    FAV_L <-->|"Solo cuenta autenticada"| D3
    SYNCQ -->|"rpc sincronizar_sesion (idempotente)"| D3
    CAM -->|"Solo metrica numerica (sin imagen/video)"| SYNCQ

    D2 -->|"Delta updated_at + tombstones (publico)"| CAT_L
    D5 -->|"Delta updated_at + tombstones (publico)"| CAT_L
    D3 -->|"tipos_actividad y versiones_modelo_ia"| TFL
    D4 <-->|"Lectura todos; escritura solo cuenta"| ONLY_L
    ONLY_L <-->|"Consulta online sin guardar chat"| EDGE
    EDGE -.->|"Lectura RAG de fuentes verificadas"| D2
    EDGE -.->|"Lectura RAG de cultura, FAQ y directorio"| D5

    B_MED -->|"Descarga bajo demanda / paquete"| LRU
    B_IA -->|"Descarga + verificacion SHA-256"| TFL
    B_REC -->|"Descarga de PDFs y guias"| LRU
```

---

## 6. Capas de Seguridad y Matriz de Acceso en Supabase (`anon` / `authenticated` / `service_role`)

Fuente: [06_Capas_seguridad_RLS_Supabase.mmd](diagramas/06_Capas_seguridad_RLS_Supabase.mmd) · SVG: [06_Capas_seguridad_RLS_Supabase.svg](diagramas/06_Capas_seguridad_RLS_Supabase.svg)

```mermaid
flowchart TD
    subgraph ROLES["1. Origen y Rol de la Peticion"]
        R_ANON["Invitado sin cuenta\nRol: anon (sin JWT)"]
        R_AUTH["Aprendiz registrado\nRol: authenticated (JWT auth.uid)"]
        R_ADM["Administracion / Validador\nRol: service_role (servidor / panel)"]
    end

    API["2. Capa de Entrada: PostgREST / RPC\n(REVOKE ALL + ALTER DEFAULT PRIVILEGES\nsobre tablas y funciones futuras)"]

    subgraph GRANT_L["3. Privilegios Granulares por Tabla y Columna (GRANT)"]
        G_ANON["anon:\n• SELECT en catalogos, foro, v_hilos_foro\n• SELECT (id, alias) en perfiles\n• CERO INSERT / UPDATE / DELETE / RPC"]
        G_AUTH["authenticated:\n• UPDATE (alias, consentimiento_datos_en) en perfiles\n• INSERT/SELECT en sesiones_practica e intentos_sena\n• INSERT sin contadores/estado en hilos y comentarios\n• UPDATE (tipo_voto) solamente en votos_foro\n• EXECUTE en 4 RPC autorizadas"]
        G_ADM["service_role (BYPASSRLS):\n• Publica senas, multimedia, articulos, modelos IA\n• Restaura o elimina contenido en OCULTO_PREVENTIVO"]
    end

    subgraph RLS_L["4. Row Level Security (18 de 18 tablas protegidas)"]
        RLS1["Catalogos, Cultura y Recursos (9 tablas):\nSELECT USING true (incluye tombstones)"]
        RLS2["Datos privados (preferencias, favoritos, sesiones, intentos):\n(SELECT auth.uid()) = usuario_id\n(eventos sin UPDATE ni DELETE)"]
        RLS3["Foro (hilos y comentarios):\nSELECT estado = ACTIVO\nOR (OCULTO_PREVENTIVO AND autor)\n(ELIMINADO invisible para todos)"]
    end

    subgraph TRG_L["5. Integridad, Triggers y RPC (SECURITY DEFINER, search_path vacio)"]
        T1["CHECK y UNIQUE:\nglosa MAYUSCULAS, SHA-256 hex, XOR voto/reporte,\nquiz_jsonb array, un solo modelo vigente"]
        T2["Triggers de negocio:\n• validar_ocurrio_en (anti-futuro)\n• check_comentario (hilo ACTIVO, max 2 niveles)\n• sync_votos (contadores sin escritura del cliente)\n• validar_reporte (sin autorreporte) + 3 strikes\n• validar_transicion_estado (ELIMINADO terminal)"]
        T3["RPC seguras:\n• sincronizar_sesion (idempotente ON CONFLICT)\n• resumen_perfil (racha UTC-6 y progreso derivados)\n• eliminar_propio_hilo / eliminar_propio_comentario"]
    end

    R_ANON --> API
    R_AUTH --> API
    R_ADM --> API

    API --> G_ANON
    API --> G_AUTH
    API --> G_ADM

    G_ANON --> RLS1
    G_ANON --> RLS3
    G_AUTH --> RLS1
    G_AUTH --> RLS2
    G_AUTH --> RLS3

    RLS2 --> T1
    RLS3 --> T1
    T1 --> T2
    T2 --> T3
    G_ADM --> T1
```
