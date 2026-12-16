# Diagramas de Inteligencia Artificial y Visión por Computadora — EnSeñas (LSN)

Este documento reúne los diagramas del componente de visión artificial (*Edge AI*) de *EnSeñas*.

---

## 1. Diagrama del Pipeline de IA (Entrenamiento e Inferencia *Edge AI*)

Fuente editable: [diagramas/Pipeline_IA_Entrenamiento_e_Inferencia.mmd](diagramas/Pipeline_IA_Entrenamiento_e_Inferencia.mmd) · SVG: [diagramas/Pipeline_IA_Entrenamiento_e_Inferencia.svg](diagramas/Pipeline_IA_Entrenamiento_e_Inferencia.svg)

```mermaid
flowchart TB
    subgraph TRAIN["1. Entorno de Entrenamiento Offline (Python venv_lsn_train / Dataset_LSN)"]
        direction TB
        C_RAW["02_Corpus_Depurado\n(5 categorias MVP camara: Alfabeto, Numeros,\nSaludos/Cortesia, Estados/Emociones, Colores)"]
        C_AUD["1. Auditoria y Seleccion\n(>= 15 muestras LSN, limpieza anomalias)"]
        C_SPL["2. Splits Sin Fuga\n(sujeto_id, origen; EXT solo en Train;\nVal y Test 100 % LSN autoctono)"]
        C_FEA["3. Preprocesamiento y Rasgos\n(mcp_mean_3d, canonizacion derecha,\nSelector Mano Activa, recorte E(t), T=30\n-> 104 est. / (30, 93) din.)"]
        C_AUG["4. Augmentation Seguro (solo Train)\n(ruido, rot XY +-8 deg, 3D +-6 deg,\nescalado +-5 %, frame drop, time-warp)"]
        M_EST["5A. Submodelo Estatico\nMLP Residual ligero\nInput (104)"]
        M_DIN["5B. Submodelo Dinamico\nConv1D + GRU(64, unroll=True)\nInput (30, 93)"]
        C_EVAL["6. Evaluacion\n(Macro-F1 >= 0.90, Matriz Confusion\npares criticos, ECE <= 0.05)"]
        C_EXP["7. Exportacion TFLite Float16\n(0 ops Flex + paridad Keras/TFLite\n+ golden_vectors.json + SHA-256)"]

        C_RAW --> C_AUD --> C_SPL --> C_FEA --> C_AUG
        C_AUG --> M_EST --> C_EVAL
        C_AUG --> M_DIN --> C_EVAL
        C_EVAL --> C_EXP
    end

    CLOUD["Supabase BaaS\nTabla versiones_modelo_ia + Bucket modelos-ia\n(modelo_estatico.tflite, modelo_dinamico.tflite,\nlabels_estatico/dinamico.txt, feature_contract.json, golden_vectors.json)"]

    subgraph EDGE["2. Inferencia en Vivo sin Conexion (Android Edge AI / App_EnSenas)"]
        direction TB
        E_UPD["Verificacion SHA-256 + contract_version\n(fallback al modelo empaquetado en APK)"]
        E_CAM["Vision Camera v4\n480p @ 20-24 FPS, Worklet nativo\n(cero video o imagen guardada)"]
        E_GRD["Guardias Preventivas Ambar\n(luminancia < 45, mcp_mean_3d < 0.06,\nbordes < 0.04 o > 0.96, mano > 500 ms)"]
        E_MP["MediaPipe Hands\nExtraccion 21 Landmarks 3D"]
        E_NORM["GeometricNormalizer TS\n(paridad < 1e-5 con Python -> 104 o 30x93)"]
        E_TFL["Fast TFLite NNAPI/GPU\n(< 2 ms est. / < 6 ms din.)\nModos: Guiado por categoria / Ficha / Deletreo\n(Sin Modo Libre en MVP 1)"]
        E_POST["Post-procesamiento\n(EMA alpha=0.35, margen >= 0.15,\nStabilityRing 1.5 s >= 85 % c/ tolerancia)"]
        E_RES["Resultado Didactico\nPill multicanal + Haptics + Audio\n+ solo metrica a @offline_sync_queue"]

        E_UPD --> E_TFL
        E_CAM --> E_GRD
        E_CAM --> E_MP --> E_NORM --> E_TFL --> E_POST --> E_RES
        E_GRD -.->|"Pausa anillo si hay alerta"| E_POST
    end

    C_EXP -->|"Publicacion versionada\n(es_vigente = true)"| CLOUD
    CLOUD -->|"Descarga con red\n(cuando hay nueva version)"| E_UPD
```

---

## 2. Diagrama del Contrato de *Landmarks* y Vector de Características

Fuente editable: [diagramas/Contrato_Landmarks_y_Vector_Caracteristicas.mmd](diagramas/Contrato_Landmarks_y_Vector_Caracteristicas.mmd) · SVG: [diagramas/Contrato_Landmarks_y_Vector_Caracteristicas.svg](diagramas/Contrato_Landmarks_y_Vector_Caracteristicas.svg)

```mermaid
flowchart LR
    subgraph RAW["1. Entrada Cruda MediaPipe Hands (21 Landmarks 3D = 63 floats)"]
        direction TB
        L0["L0: Muneca (origen 0,0,0)"]
        L1["L1-L4: Pulgar (CMC, MCP, IP, TIP)"]
        L2["L5-L8: Indice (MCP*, PIP, DIP, TIP)"]
        L3["L9-L12: Medio (MCP*, PIP, DIP, TIP)"]
        L4["L13-L16: Anular (MCP*, PIP, DIP, TIP)"]
        L5["L17-L20: Menique (MCP*, PIP, DIP, TIP)"]
        N_PRE["Reglas de Preprocesamiento:\n• Escala rigida mcp_mean_3d sobre {5, 9, 13, 17}\n• Canonizacion Left -> Right (compensa espejo frontal)\n• Selector de Mano Activa (neutraliza mano en reposo)"]
    end

    subgraph EST["2. Vector Estatico (104 floats — MLP Residual)"]
        direction TB
        E1["[0..62] 63 Coords normalizadas (x, y, z)"]
        E2["[63..77] 15 Cosenos articulares (MCP, PIP, DIP x 5 dedos)"]
        E3["[78..92] 15 Distancias clave (pulgar a falanges/yemas + interdigitales)"]
        E4["[93..98] 6 Orientacion palma (vector eje v + normal n -> G/Q, K/P, H/U)"]
        E5["[99..103] 5 Rasgos firmados finos (cruce R/U, pulgar M/N/T/A/E, C/O)"]
    end

    subgraph DIN["3. Tensor Dinamico (30 x 93 floats — Conv1D + GRU)"]
        direction TB
        D1["[0..83] 84 Base por frame (63 Coords + 15 Cosenos + 6 Orientacion)"]
        D2["[84..86] 3 Trayectoria relativa muneca T(t) respecto a t0"]
        D3["[87..89] 3 Velocidad muneca delta T(t)"]
        D4["[90..92] 3 Velocidad yemas clave (indice p8 / menique p20 / pulgar p4)"]
        D5["Proyeccion Fase 2: Bimanual (30 x 160)\n+ LSTM extenso + Modo Libre + 5 categorias restantes"]
    end

    RAW -->|"Fotograma unico\n(senas estaticas)"| EST
    RAW -->|"Ventana activa recortada E(t)\nremuestreada a T=30 frames"| DIN
```
