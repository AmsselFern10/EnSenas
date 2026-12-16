# Pipeline de Inteligencia Artificial: Recolección, Curación del Dataset y Flujo de Entrenamiento para LSN

**Proyecto:** EnSeñas — Aplicación móvil para el aprendizaje del Lenguaje de Señas Nicaragüense (LSN)  
**Propósito:** Guía técnica del flujo de recolección documental y audiovisual, curación, preprocesamiento geométrico (`104` *floats* estático y `(30, 93)` dinámico), aumento de datos sintético, entrenamiento (`MLP Residual` + `Conv1D + GRU`) y exportación a TensorFlow Lite para las **5 categorías habilitadas en cámara del Primer MVP** (*Alfabeto, Números, Saludos y normas de cortesía, Estados y emociones, Colores*).  
**Fecha:** Diciembre 2026 (Actualización alineada a `Contrato_Landmarks_y_Datos_IA.md` y `Plan_Entrenamiento_IA_LSN.md`)  

---

## 1. Fase 1: Recolección de Información, Videos e Imágenes del LSN

Ante la ausencia histórica de repositorios digitales públicos y estandarizados del LSN en formatos de visión por computadora, la investigación implementa una **estrategia de levantamiento documental y audiovisual en tres fuentes primarias**:

```
┌────────────────────────────────────────────────────────────────────────┐
│             FUENTES DE INFORMACIÓN Y RECOLECCIÓN DEL LSN               │
├──────────────────────────┬─────────────────────────────────────────────┤
│ 1. Fuente Documental     │ • Diccionario Oficial de ANSNIC (1997)      │
│    Histórica de Referencia│ • Lámina Oficial del Alfabeto Manual ANSNIC │
├──────────────────────────┼─────────────────────────────────────────────┤
│ 2. Grabación Audiovisual │ • Sesiones de video controlado en campo     │
│    de Campo (Autóctona)  │ • Señantes y colaboradores del LSN          │
├──────────────────────────┼─────────────────────────────────────────────┤
│ 3. Datasets Homólogos    │ • Repositorios abiertos dactilológicos      │
│    Externos (Filtrados)  │ • Muestras estáticas homólogas (LSM/Latam)  │
└──────────────────────────┴─────────────────────────────────────────────┘
```

### 1.1 Fuente Documental e Histórica (El Estándar Lingüístico Oficial)
Para garantizar que ninguna seña sea inventada o distorsionada, el proyecto toma como estándar de oro dos documentos rectores:
1. **El *Diccionario del Idioma de Señas de Nicaragua* (ANSNIC, 1997):**  
   Documento fundacional publicado por la Asociación Nacional de Sordos de Nicaragua con mil variantes validadas. Este diccionario organiza el léxico a partir de la **configuración manual de origen (Handshape)**:
   * *Configuración H - N - U:* Contiene la seña oficial de **«UNIVERSIDAD»** (ejecutada con la letra U en la sien/oreja, pág. 141), **«PROFESOR/MAESTRO»** (pág. 142) y **«HONDURAS»** (pág. 140).
   * *Configuración I - J - Y:* Contiene la seña oficial de **«JINOTEPE»** (ejecutada con la configuración en la mejilla, pág. 167), **«IDIOMA»** (pág. 165) y **«AVIÓN»** (pág. 167).
   * *Configuración G - L - 7:* Contiene **«LENGUAJE»** (pág. 160), **«LUNES»** (pág. 160), **«MANAGUA»** (pág. 161) y **«DIRIAMBA»** (pág. 161).
   * *Configuraciones D, O, R, M-W-3, V, V Doblada, Medio Círculo:* Sirven de base anatómica para verificar la postura de cada seña que ingresará al prototipo.
2. **Lámina Oficial del *Alfabeto Manual de Nicaragua* (ANSNIC):**  
   Lámina de dactilología oficial con las **27 letras del alfabeto español más los 3 dígrafos tradicionales** (`CH, LL, RR`; 30 grafemas en total: `A, B, C, CH, D, E, F, G, H, I, J, K, L, LL, M, N, Ñ, O, P, Q, R, RR, S, T, U, V, W, X, Y, Z`). Define la postura anatómica exacta de los dedos, palma y pulgar.

### 1.2 Protocolo de Grabación Audiovisual de Campo en Nicaragua
Para las señas autóctonas y señas dinámicas de las **5 categorías habilitadas en Cámara IA** (*Alfabeto, Números, Saludos y normas de cortesía, Estados y emociones, Colores*), se ejecutan sesiones de grabación local controlada con colaboradores e intérpretes del LSN:
* **Dispositivo de captura:** Teléfono móvil de gama alta o cámara réflex sobre trípode fijo a resolución Full HD (1920 $\times$ 1080) a 30 fotogramas por segundo (FPS).
* **Condiciones ambientales:**
  * Iluminación frontal difusa para evitar sombras que confundan a MediaPipe en el espacio interdigital.
  * Fondo liso y monocromático (pared clara uniforme o tela neutra).
  * Encuadre en plano medio (desde el ombligo hasta 15 cm por encima de la cabeza), manteniendo las manos dentro del campo visual durante todo el ciclo del gesto.
* **Diversidad muestral:** Mínimo 20 repeticiones por seña realizadas por al menos 3 señantes diferentes, capturando variaciones naturales en el tono de piel, grosor de los dedos y velocidad del movimiento.

### 1.3 Búsqueda y Curación de Datasets Externos Homólogos
Para no perder semanas grabando cientos de veces la misma postura estática cuando ya existen datasets abiertos de visión artificial en América Latina:
* **Criterio de búsqueda:** Se rastrean repositorios abiertos en Zenodo, Kaggle y GitHub bajo términos como *«LSM Sign Language Dataset»*, *«Mexican Sign Language Alphabet»* o *«Latin American Dactylology»*.
* **Criterio estricto de inclusión:** Se descargan **única y exclusivamente** las muestras de aquellas letras donde la configuración manual de la lámina de ANSNIC es **100 % idéntica y homóloga** a la lámina de México (LSM):
  * **Aprobadas:** Letras **A, B, C, D, I, L, O, U, V, W, Y**.
* **Criterio de exclusión y veto:**  
  * Quedan **prohibidas** las muestras externas de letras con dinámicas de movimiento (J, Z, Ñ, LL, RR) o letras con ligeras variaciones de pulgar (K, P, Q, X, T).
  * Queda **estrictamente prohibido** usar muestras extranjeras para palabras o conceptos completos («HOLA», «GRACIAS», «MAMÁ»), ya que el léxico del LSN es autóctono e independiente.

### 1.4 Mecanismo de Validación Lingüística (Veto del Experto)
Ninguna muestra externa ni grabación local ingresa al proceso de entrenamiento sin pasar por la **Lista de Cotejo de Validación Lingüística**, donde el experto en LSN certifica de forma binaria (Cumple / No Cumple):
1. Configuración de la mano (Handshape) conforme a ANSNIC (1997).
2. Orientación de la palma de la mano respecto al lente.
3. Ubicación espacial respecto al cuerpo (en señas contextuales como Jinotepe o Universidad).

---

## 2. Fase 2: Preprocesamiento y Extracción Geométrica (MediaPipe + OpenCV)

Una vez curados los videos e imágenes, se descartan los píxeles crudos y se extraen los esqueletos matemáticos tridimensionales.

```
┌────────────────────────────────────────────────────────────────────────┐
│                    EXTRACCIÓN GEOMÉTRICA DE PUNTOS                     │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│   Video / Imagen          OpenCV                MediaPipe Hands        │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────────────────┐  │
│  │ Fotograma    │───►│ BGR a RGB    │───►│ 21 Puntos Tridimensionales│  │
│  │ 1080p @30fps │    │ Redimensionar│    │ (x, y, z) con confianza  │  │
│  └──────────────┘    └──────────────┘    └─────────────┬────────────┘  │
│                                                        │               │
│                                                        ▼               │
│                                            Vector Crudo [63 floats]    │
│                                            -> Contrato: 104 est. /     │
│                                               (30, 93) din.            │
└────────────────────────────────────────────────────────────────────────┘
```

1. **Lectura con OpenCV (`cv2`):** Cada video se descompone en fotogramas secuenciales. Se convierte el espacio de color de BGR a RGB.
2. **Detección con MediaPipe Hands:**
   * MediaPipe evalúa el frame buscando la presencia de una mano con un umbral de confianza mínimo de detección de `0.5` y de seguimiento de `0.5`.
   * Si la mano no está visible en el frame (por ejemplo, antes de que el señante levante el brazo), el fotograma se descarta automáticamente.
3. **Generación del Vector de Características (Contrato v1.1.0):**  
   De los 21 puntos anatómicos $(x, y, z)$ (`63` *floats* crudos) se derivan los tensores oficiales definidos en [Contrato_Landmarks_y_Datos_IA.md](Contrato_Landmarks_y_Datos_IA.md): **`104` *floats*** para señas estáticas y **`(30, 93)` *floats*** para señas dinámicas.

---

## 3. Fase 3: Normalización Matemática y Aumento Sintético de Datos

Para que el modelo reconozca la seña sin importar si el usuario tiene las manos grandes, pequeñas, o si está cerca o lejos de la cámara, los vectores se normalizan matemáticamente con paridad exacta Python $\leftrightarrow$ TypeScript ($< 10^{-5}$).

### 3.1 Algoritmo de Normalización Relativa y Rasgos Geométricos
1. **Canonización de lateralidad (`Left -> Right`) y Selector de Mano Activa:** se compensa el espejo de la cámara frontal, se canoniza la mano izquierda multiplicando `x` relativo por `-1.0` y, en señas unimanuales, se descarta la mano en reposo.
2. **Centrado en la Muñeca (Invariancia ante traslación):**  
   Se toma el Landmark `0` (muñeca) como origen cartesiano $(0, 0, 0)$: $\vec{p}_i^{\,\text{rel}} = \vec{p}_i - \vec{p}_0$.
3. **Escala Palmar Rígida (`mcp_mean_3d`):**  
   Se calcula el promedio de distancias euclidianas desde la muñeca (`0`) hacia los cuatro nudillos palmares `{5, 9, 13, 17}`:
   $$s = \frac{1}{4}\sum_{k \in \{5, 9, 13, 17\}} \|\vec{p}_k^{\,\text{rel}}\|_2, \qquad \vec{p}_i^{\,\text{norm}} = \frac{\vec{p}_i^{\,\text{rel}}}{s}$$
4. **Ingeniería de rasgos (104 estático / 30×93 dinámico):** sobre $\vec{p}_i^{\,\text{norm}}$ se concatenan los `15` cosenos articulares, `15` distancias clave (en estático), `6` componentes de orientación palmar ($\vec{v}, \vec{n}$) y `5` rasgos finos (o trayectoria y velocidades en la ventana recortada `T = 30` para dinámicas).

### 3.2 Data Augmentation Sintético en Python (*Landmark Augmentation*, solo en `Train`)
Las variaciones geométricas se aplican **exclusivamente sobre la partición de entrenamiento (`Train`)** tras dividir por `sujeto_id`/`ORIGEN` (nunca en `Validation` ni `Test`, para evitar *data leakage*):

```python
import numpy as np

def aumentar_muestra_landmarks(puntos_21x3):
    puntos = puntos_21x3.copy()
    # 1. Rotación leve en el plano XY (+/- 8 grados)
    angulo = np.radians(np.random.uniform(-8, 8))
    c, s = np.cos(angulo), np.sin(angulo)
    rot_mat = np.array([[c, -s], [s, c]])
    puntos[:, :2] = np.dot(puntos[:, :2], rot_mat)

    # 2. Escalamiento aleatorio (+/- 5 %)
    puntos *= np.random.uniform(0.95, 1.05)

    # 3. Ruido gaussiano sutil (micro-temblores musculares)
    puntos += np.random.normal(0, 0.003, puntos.shape)
    return puntos
```

*Tras el aumento sobre las coordenadas `(21, 3)` se recalcula el vector normalizado (`104` o `(30, 93)`) para preservar coherencia entre ángulos, distancias y orientación palmar.*

---

## 4. Fase 4: Arquitectura de Redes Neuronales y Modelado (MVP 1 vs. Fase 2)

Se definen dos arquitecturas ligeras desacopladas para el **Primer MVP** (cámara guiada por categoría en 5 categorías + deletreo de palabras; **sin Modo Libre**):

### 4.1 Submodelo A: Señas Estáticas y Dactilología (MLP Residual ligero)
* **Entrada:** Vector enriquecido de **`104` *floats*** (`input_shape=(104,)`).
* **Arquitectura:** Capas densas residuales con `BatchNormalization`/`LayerNormalization` y `Dropout` + salida `Dense(num_clases_estaticas, activation='softmax')`.
* **Tamaño en disco (Float16):** ~200–350 KB.
* **Tiempo de inferencia:** `< 2 ms` en teléfonos Android.

### 4.2 Submodelo B: Señas Dinámicas con Movimiento Temporal (`Conv1D + GRU`)
* **Entrada:** Ventana temporal activa recortada y remuestreada a **`T = 30` fotogramas $\times$ `93` características** (`input_shape=(30, 93)`).
* **Arquitectura en MVP 1:** Bloque convolucional temporal `Conv1D` + `GRU(64, unroll=True)` *(0 operaciones Flex en TFLite)* + cabeza `Dense` + `Softmax`.
* **Tamaño en disco (Float16):** ~500–850 KB.
* **Tiempo de inferencia:** `< 6 ms` en teléfonos Android.
* **Proyección Fase 2:** La arquitectura secuencial **LSTM extensa** y el contrato bimanual `(30, 160)` (junto con el Modo Libre y las 5 categorías restantes del diccionario) se reservan para la **Fase 2**.

---

## 5. Fase 5: Entorno y Proceso de Entrenamiento

### 5.1 ¿Dónde se entrena el modelo?

| Entorno de Cómputo | Rol en la Investigación | Recursos y Justificación |
|---|---|---|
| **Laptop Local del Investigador** | **Desarrollo principal.** | • VS Code, Jupyter Notebook, Python 3.10.<br>• Entrena el modelo estático MLP en **menos de 3 minutos** sobre CPU convencional sin requerir tarjeta gráfica dedicada. |
| **Google Colab (Cloud)** | **Entrenamientos pesados y auditoría.** | • GPU T4 gratuita en la nube.<br>• Cuaderno `.ipynb` conectado a Google Drive para entrenar secuencias LSTM dinámicas y generar los gráficos para la tesis. |

### 5.2 Estrategia de Validación y Callbacks
* **Partición del corpus:** 70 % para entrenamiento (*Train*), 15 % para validación (*Validation*) y 15 % para prueba ciega (*Test*).
* **Optimizador:** `Adam(learning_rate=0.001)`.
* **Función de pérdida:** `categorical_crossentropy`.
* **Callbacks de control:**
  * `EarlyStopping(monitor='val_loss', patience=10, restore_best_weights=True)`: Detiene el proceso en la época óptima antes de que el modelo comience a sobreajustarse.
  * `ReduceLROnPlateau(monitor='val_loss', factor=0.5, patience=5)`: Reduce la tasa de aprendizaje a la mitad si el modelo entra en una meseta de pérdida.

---

## 6. Fase 6: Evaluación y Métricas Científicas para la Tesis

Para reportar la calidad del modelo en el **Capítulo IV** bajo estándares rigurosos de ingeniería de software:

1. **Matriz de Confusión:**  
   Calculada sobre el conjunto de prueba independiente para verificar que no existan confusiones morfológicas críticas (por ejemplo, diferenciar con precisión entre la letra **M** y la **N**, o entre **U** y **V**).
2. **Reporte Formal de Clasificación:**
   * **Accuracy:** Porcentaje global de aciertos del clasificador.
   * **Precision:** Capacidad del modelo de no etiquetar como positiva una seña errónea.
   * **Recall (Sensibilidad):** Capacidad del modelo de detectar todas las muestras positivas reales.
   * **F1-Score:** Media armónica balanceada entre precisión y sensibilidad (umbral mínimo para tesis: $F1 \ge 0.85$).
3. **Prueba de Latencia:**  
   Medición estadística de los milisegundos por inferencia en dispositivos reales para comprobar que corre en tiempo real a $\ge 25\text{ FPS}$.

---

## 7. Fase 7: Conversión a TensorFlow Lite y Despliegue Móvil

El modelo final entrenado en Keras (`.keras`) se convierte a un formato binario optimizado para procesadores móviles:

```python
import tensorflow as tf

# Cargar modelo entrenado
modelo = tf.keras.models.load_model('modelo_lsn_estatico.keras')

# Inicializar convertidor TFLite
converter = tf.lite.TFLiteConverter.from_keras_model(modelo)

# Aplicar cuantización de rango dinámico Float16
converter.optimizations = [tf.lite.Optimize.DEFAULT]
converter.target_spec.supported_types = [tf.float16]

# Convertir y guardar binario ligero
modelo_tflite = converter.convert()
with open('modelo_lsn.tflite', 'wb') as f:
    f.write(modelo_tflite)
```

### Protocolo de Despliegue en la Aplicación:
1. Los archivos exportados (`modelo_estatico.tflite`, `modelo_dinamico.tflite`, `labels_estatico.txt`, `labels_dinamico.txt`, `feature_contract.json` y `golden_vectors.json`) se empaquetan en el directorio de activos del futuro proyecto móvil (`assets/models/`).
2. Una copia versionada con su hash **SHA-256** se publica en el bucket `modelos-ia` de **Supabase Storage** y se registra en `public.versiones_modelo_ia` (`es_vigente = true`), habilitando la actualización segura sin recompilar el APK.

---

## 8. Estructura de Carpetas del Workspace de Entrenamiento (`Dataset_LSN/`)

```text
Dataset_LSN/
│
├── 00_Crudo/                  <-- Grabaciones autóctonas y fuentes externas homologadas
├── 01_Anotaciones_Segmentos/  <-- Manifests y recortes temporales validados
├── 02_Corpus_Depurado/        <-- CSVs de 21 landmarks crudos (5 categorías MVP cámara)
├── scripts/                   <-- Extracción, normalización (104 / 30x93), splits sin fuga y entrenamiento
└── artefactos_exportados/     <-- modelo_estatico.tflite, modelo_dinamico.tflite,
                                   labels_estatico.txt, labels_dinamico.txt,
                                   feature_contract.json, golden_vectors.json
```

---

> Este documento consolida la estrategia integral de ingeniería de datos y aprendizaje automático del proyecto, garantizando el respeto cultural al LSN y la eficiencia técnica en la plataforma móvil.
