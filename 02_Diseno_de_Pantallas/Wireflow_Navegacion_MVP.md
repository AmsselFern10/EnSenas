# Diagrama de Navegación (*Wireflow* Global — Primer MVP)

Fuente editable: [diagramas/Wireflow_Navegacion_MVP.mmd](diagramas/Wireflow_Navegacion_MVP.mmd) · SVG: [diagramas/Wireflow_Navegacion_MVP.svg](diagramas/Wireflow_Navegacion_MVP.svg)

```mermaid
flowchart TD
    subgraph M0["Flujo de Entrada — Stack Auth (sin BottomTabBar)"]
        direction LR
        S01("0.1 Splash\n<= 2.0 s")
        CHK{"¿Tiene sesion previa?"}
        S02("0.2 Onboarding\n3 laminas + Saltar")
        S03("0.3 Acceso\nInvitado 1 toque / Correo /\nGoogle OAuth activo")
        S03BC("0.3B Entrar / 0.3C Crear cuenta\n+ Olvido su contrasena")

        S01 --> CHK
        CHK -->|"No (primera vez)"| S02 --> S03
        S03 -->|"Continuar con correo"| S03BC
    end

    SHELL["APP SHELL — BottomTabBar Fija de 5 Pestanas (transicion 0 ms)\nInicio | Diccionario | Practicar | Comunidad | Perfil\n(Boton Atras en tabs 2-5 vuelve a Inicio antes de salir)"]

    CHK -->|"Si (Invitado o Cuenta)"| T1
    S03 -->|"Invitado (Zero Dead Screens)"| T1
    S03 -->|"Google OAuth"| T1
    S03BC -->|"Auth OK + migracion"| T1

    subgraph TAB1["Tab 1 — Inicio (Modulo 1)"]
        T1["1.0 Inicio Contextual\nCabecera curva + Racha UTC-6\nCategoria activa + Sena del dia + 4 accesos"]
        BS_DIA{"Bottom Sheet:\nHoja Rapida Sena del Dia"}
        T1 -->|"Toca Sena del dia"| BS_DIA
    end

    subgraph TAB2["Tab 2 — Diccionario Visual (Modulo 2)"]
        D11["1.1 Indice de 10 Categorias\nBuscador + Todas / Favoritas /\nBasicas / Interaccion / Entorno"]
        D12["1.2 Interior de Categoria\nLista vertical + Favorito + Camara (si aplica)"]
        D13("1.3 Ficha de Sena\nStokoe + Definicion/Uso/Advertencia\nVideo/Avatar 1.0x/0.5x")
        D13B("1.3B Visor Pantalla Completa\nSuperficie #0B1120")

        D11 --> D12 --> D13 -->|"Pantalla completa"| D13B
        D13B -.->|"Cerrar X / Escape"| D13
    end

    subgraph TAB3["Tab 3 — Practicar Dual (Modulo 3)"]
        P20["2.0 Hub Practicar\nSegmentedControl: Actividades | Lecciones"]
        P20B["2.0B Lecciones (Pronto · Fase 2)\nVista previa -> CTA volver a Actividades"]
        BS_CAT{"Bottom Sheet 2.0C:\nElegir Categoria (5 habilitadas en Camara)"}
        BS_PRE{"Bottom Sheet 2.1:\nSelector Pre-Partida\n(Categoria/General/Favoritas, 5/10 preg.,\nTemporizador opcional en los 6 juegos)"}
        P22("2.2 Juego Activo\n6 modos sin camara\nSalida X con confirmacion inline")
        P23("2.3 Resumen de Resultados\nAciertos, Exactitud %\ny Senas para repasar hoy")
        P24("2.4 Camara Didactica IA\nSuperficie fija #0B1120\nAnillo 1.5 s >= 85 % + Pill multicanal")

        P20 <-->|"SegmentedControl"| P20B
        P20 -->|"Camara: Por categoria (5 hab.)"| BS_CAT --> P24
        P20 -->|"Camara: Deletrear palabras"| P24
        P20 -->|"Toca 1 de los 6 minijuegos"| BS_PRE --> P22 --> P23
        P23 -->|"Jugar otra vez"| P22
        P23 -->|"Volver a Practica"| P20
        P23 -->|"Repasar sena fallada (si soporta camara)"| P24
    end

    subgraph TAB4["Tab 4 — Comunidad (Modulo 4)"]
        C40["4.0 Portal Comunidad\nSelector: Cultura | Foro | Mapa | Tutor y Recursos"]
        C41("4.1 Lector Editorial\nHistoria, Leyes 675/763, Mitos, Decalogo\n+ Quiz corto por apartado")
        C42("4.2 Detalle de Hilo del Foro\nVotos, Reportar 3 strikes,\nComentarios 2 niveles")
        BS_HILO{"Bottom Sheet 4.0E:\nNuevo Hilo (solo cuenta)\nInvitado -> Modal Solo lectura"}
        EXT_MAP(["Google Maps Nativo /\nLlamar / Copiar"])
        C40_REC(["Recursos (PDFs locales/bucket)\ny FAQ offline"])

        C40 -->|"Cultura: abrir apartado"| C41
        C40 -->|"Foro: abrir hilo"| C42
        C40 -->|"Foro: + Nuevo hilo"| BS_HILO
        C40 -->|"Mapa SVG: accion externa"| EXT_MAP
        C40 -->|"Tutor y Recursos: abrir guia/FAQ"| C40_REC
    end

    subgraph TAB5["Tab 5 — Perfil y Ajustes (Modulo 5)"]
        U50["5.0 Mi Perfil\nAlias, Banner Invitado,\n3 Metricas (Dominadas, Racha, Tiempo)"]
        U51("5.1 Ajustes y Preferencias\nCamara IA, Tema/Accesibilidad,\nCache 80 MB, Privacidad")
        BS_VINC{"Bottom Sheet:\nVincular cuenta (Correo/Google)"}
        MODAL_OUT{"Confirmacion 2 pasos:\nCerrar sesion"}

        U50 -->|"Ajustes"| U51
        U50 -->|"Invitado: Vincular cuenta"| BS_VINC
        U50 -->|"Cerrar sesion"| MODAL_OUT
    end

    SHELL --- T1
    SHELL --- D11
    SHELL --- P20
    SHELL --- C40
    SHELL --- U50

    T1 -->|"Continuar practica"| P20
    BS_DIA -->|"Practicar ahora"| P24
    T1 -->|"Accesos Cultura / Mapa"| C40
    D12 -->|"Acceso directo Camara"| P24
    D13 -->|"Practicar esta sena con camara"| P24
    C40 -->|"Tutor/FAQ -> tarjeta a Diccionario"| D13
    C40 -->|"Tutor/FAQ -> tarjeta a Cultura"| C41
    C40 -->|"Tutor -> tarjeta a Camara IA"| P24
    MODAL_OUT -->|"Confirmado"| S03
```
