# Plan de Entrenamiento e Inferencia de IA — Proyecto EnSeñas (LSN)

**Proyecto:** *EnSeñas* — Aplicación móvil para el aprendizaje del Lenguaje de Señas Nicaragüense (LSN)  
**Versión:** `1.1.0` (Alineado al alcance canónico del Primer MVP)  
**Propósito:** Definir la estrategia operativa de entrenamiento, partición sin *data leakage*, evaluación y despliegue *Edge AI* (`.tflite`) de los submodelos **Estático (`104` *floats*)** y **Dinámico (`(30, 93)` con `Conv1D + GRU`)** para el Módulo 3B (Cámara Didáctica IA) del Primer MVP.

---

## 1. Alcance del Primer MVP: Categorías con Cámara IA vs. Catálogo del Diccionario

El Diccionario Visual (Módulo 2) comprende **10 categorías canónicas** del LSN. En el Primer MVP, la Cámara Didáctica IA (Módulo 3B) se habilita **exclusivamente en 5 categorías** (`senas.soporta_camara = true`), mientras que las 5 categorías restantes permanecen disponibles en el Diccionario Visual y en los 6 minijuegos sin cámara (`senas.soporta_camara = false`):

| Categoría canónica del Diccionario | `soporta_camara` (MVP 1) | Uso principal en el MVP 1 |
|---|---|---|
| **1. Alfabeto** *(dactilología)* | **Sí (`true`)** | Diccionario, Minijuegos, Cámara guiada y **Deletrear palabras con cámara** |
| **2. Números** | **Sí (`true`)** | Diccionario, Minijuegos y Cámara guiada |
| **3. Saludos y normas de cortesía** | **Sí (`true`)** | Diccionario, Minijuegos y Cámara guiada |
| **4. Estados y emociones** | **Sí (`true`)** | Diccionario, Minijuegos y Cámara guiada |
| **5. Colores** | **Sí (`true`)** | Diccionario, Minijuegos y Cámara guiada |
| 6. Configuración de mano | No (`false`) | Diccionario y Minijuegos sin cámara *(extensión a cámara en Fase 2)* |
| 7. Familia | No (`false`) | Diccionario y Minijuegos sin cámara *(extensión bimanual en Fase 2)* |
| 8. Lugares y orientación | No (`false`) | Diccionario y Minijuegos sin cámara *(extensión en Fase 2)* |
| 9. Transporte | No (`false`) | Diccionario y Minijuegos sin cámara *(extensión en Fase 2)* |
| 10. Aula y clases | No (`false`) | Diccionario y Minijuegos sin cámara *(extensión en Fase 2)* |

### Modos de operación de Cámara IA en MVP 1 (sin Modo Libre)
- **Práctica guiada por categoría (`CAMARA`):** el aprendiz selecciona una de las 5 categorías habilitadas y ejecuta las señas solicitadas; se aplica una máscara de dominio al vector Softmax sobre las clases activas de la categoría.
- **Práctica desde ficha del Diccionario (`CAMARA`):** el botón «Practicar esta seña con cámara» se muestra únicamente cuando `soporta_camara = true` y verifica la glosa objetivo.
- **Deletrear palabras con cámara (`CAMARA_DELETREO`):** valida letra por letra una palabra objetivo utilizando el submodelo estático (y dinámico para letras con trazo como `J`, `Z`, `Ñ`, `LL`, `RR`) en secuencia guiada.
- **Fuera de MVP 1 (Fase 2):** **Modo Libre** sin guía previa y pipeline secuencial **LSTM extenso** / bimanual `(30, 160)` para el resto del diccionario.

---

## 2. Contrato de Entrada y Arquitecturas Oficiales (MVP 1)

La especificación matemática índice por índice se rige por [Contrato_Landmarks_y_Datos_IA.md](Contrato_Landmarks_y_Datos_IA.md). Ambos submodelos consumen únicamente coordenadas derivadas de los `21` *landmarks* 3D de **MediaPipe Hands** (cero imágenes o video almacenados).

| Submodelo | Tensor de entrada | Arquitectura Keras (MVP 1) | Clases objetivo | Latencia meta (Android) |
|---|---|---|---|---|
| **A. Estático** (`modelo_estatico.tflite`) | `float32[1, 104]` | **MLP Residual ligero** (`Dense` + `LayerNorm`/`BatchNorm` + `Dropout`) | Posturas estáticas de las 5 categorías habilitadas (alfabeto estático, números, colores y señas estáticas) | `< 2 ms` |
| **B. Dinámico** (`modelo_dinamico.tflite`) | `float32[1, 30, 93]` | **`Conv1D` + `GRU(64, unroll=True)`** + cabeza `Dense` | Señas con trazo/movimiento dentro de las 5 categorías (`J, Z, Ñ, LL, RR`, saludos, cortesía, estados/emociones, colores dinámicos) | `< 6 ms` |

> **Nota sobre Fase 2:** La arquitectura secuencial **LSTM extensa** y el contrato bimanual `(30, 160)` quedan reservados para la Fase 2, cuando se incorporen las categorías bimanuales y el Modo Libre.

---

## 3. Estrategia de Partición Sin *Data Leakage* y *Augmentation*

1. **Criterio de inclusión mínima por clase:** mínimo `15` muestras válidas de LSN autóctono por glosa tras auditoría de anomalías (`s < 1e-4`, manos truncadas o `m2_mas_arriba`).
2. **Splits agrupados (`GroupShuffleSplit` / `StratifiedGroupKFold`):**
   - Agrupación estricta por `sujeto_id` y `ORIGEN` (ningún clip, fotograma ni réplica aumentada de un mismo señante/sesión puede aparecer en dos particiones).
   - Muestras homólogas externas (`EXT`, solo alfabeto estático validado contra ANSNIC) entran **únicamente en `Train`**.
   - `Validation` (15 %) y `Test` (15 %) contienen **100 % muestras autóctonas de LSN**.
3. ***Landmark Augmentation* (exclusivamente sobre `Train`, nunca en `Val`/`Test`):**
   - Rotación 2D/3D controlada ($\pm 8^\circ$ en XY, $\pm 6^\circ$ en 3D), escalado leve ($\pm 5\%$) y ruido gaussiano sutil ($\sigma = 0.003$).
   - En secuencias dinámicas: *time-warp* moderado y *frame drop* controlado con re-interpolación a `T = 30`.

---

## 4. Entrenamiento, Calibración y Métricas de Aceptación

- **Optimizador y pérdida:** `AdamW` / `Adam(lr=1e-3)` con `categorical_crossentropy` (y *label smoothing* `0.05` para calibrar confianza).
- **Callbacks:** `EarlyStopping(monitor='val_loss', patience=12, restore_best_weights=True)` y `ReduceLROnPlateau(factor=0.5, patience=5)`.
- **Criterios cuantitativos mínimos para liberar una versión a `versiones_modelo_ia`:**
  1. **Macro-F1 $\ge 0.90$** en `Test` (umbral mínimo exigible de tesis: $F1 \ge 0.85$).
  2. **Matriz de confusión auditada** en pares morfológicos críticos (`M/N`, `R/U`, `C/O`, `A/S/E/T`, `D/1`, `F/9`).
  3. **Calibración (ECE $\le 0.05$):** garantiza que el umbral de confianza `≥ 85 %` durante `1.5 s` en cámara sea confiable.
  4. **Paridad Keras $\leftrightarrow$ TFLite Float16:** `0` operaciones Flex y discrepancia máxima $< 10^{-4}$ en probabilidades.
  5. **Paridad Python $\leftrightarrow$ TypeScript:** `50/50` casos de `golden_vectors.json` con error absoluto $< 10^{-5}$.

---

## 5. Ciclo de Exportación, Versionado y Despliegue *Offline-First*

1. **Exportación:** conversión a `modelo_estatico.tflite` y `modelo_dinamico.tflite` en **Float16**, generación de `labels_estatico.txt`, `labels_dinamico.txt`, `feature_contract.json`, `golden_vectors.json` y cálculo de hash **SHA-256** en minúsculas.
2. **Publicación en Supabase:** subida al bucket `modelos-ia` y registro en `public.versiones_modelo_ia` marcando `es_vigente = true` (el índice único parcial garantiza una única versión vigente).
3. **Verificación en Android:** la aplicación empaqueta una versión base en el APK para arranque 100 % sin conexión. Con red, consulta la versión vigente, descarga el paquete, valida **SHA-256** y `contract_version`, y aplica el reemplazo atómico sin interrumpir al usuario.
4. **Inferencia guiada en tiempo real:** `480p @ 20–24 FPS`, guardias preventivas ámbar (iluminación, distancia, bordes), suavizado **EMA ($\alpha = 0.35$)**, margen Top-1/Top-2 $\ge 0.15$ y anillo de estabilidad de `1.5 s` (`≥ 85 %`). Nunca se almacenan ni transmiten imágenes, video ni *landmarks*.
