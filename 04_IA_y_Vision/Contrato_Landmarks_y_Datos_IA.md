# Contrato Técnico de *Landmarks* y Datos de IA — Proyecto EnSeñas (LSN)

**Proyecto:** *EnSeñas* — Aplicación móvil para el aprendizaje del Lenguaje de Señas Nicaragüense (LSN)  
**Versión del contrato:** `1.1.0`  
**Propósito:** Especificar de forma exacta e inequívoca el formato de los `21` *landmarks* de **MediaPipe Hands**, sus fórmulas de normalización, la estructura índice por índice de los tensores de entrada (**`104`** estático y **`(30, 93)`** dinámico) y los archivos del paquete de despliegue `.tflite` para garantizar paridad matemática absoluta ($< 10^{-5}$) entre Python y TypeScript en Android, en los modos de **Cámara guiada por categoría** (5 categorías habilitadas), **desde ficha del Diccionario** y **Deletrear palabras con cámara** (sin Modo Libre en MVP 1).

---

## 1. Mapa Anatómico de los 21 *Landmarks* de MediaPipe Hands

MediaPipe Hands entrega `21` puntos tridimensionales `(x, y, z)` por mano detectada (`63` *floats* crudos), donde `x` e `y` están normalizados al marco del fotograma (`[0.0, 1.0]`) y `z` representa la profundidad relativa respecto a la muñeca (`0`).

| Índice | Nombre MediaPipe | Nombre anatómico (español) | Rol en normalización y pares confusables LSN |
|---:|---|---|---|
| `0` | `WRIST` | Muñeca | **Origen cartesiano `(0, 0, 0)`**, cálculo de trayectoria $\vec{T}(t)$ y velocidad $\Delta\vec{T}(t)$. |
| `1` | `THUMB_CMC` | Carpometacarpiano del pulgar | Base del primer rayo; ángulo MCP del pulgar. |
| `2` | `THUMB_MCP` | Metacarpofalángico del pulgar | Articulación proximal del pulgar. |
| `3` | `THUMB_IP` | Interfalángico del pulgar | Flexión intermedia del pulgar. |
| `4` | `THUMB_TIP` | Yema del pulgar | **Crítico** para distinguir `A, S, E, T, M, N`, `C vs. O` y `F vs. 9`. |
| `5` | `INDEX_FINGER_MCP` | Nudillo del índice | **Ancla palmar rígida** (`mcp_mean_3d`), eje $\vec{u}_{\text{palma}}$ y normal $\vec{n}$. |
| `6` | `INDEX_FINGER_PIP` | Articulación proximal del índice | Referencia de posición del pulgar en `T`, `M`, `N`, `E`. |
| `7` | `INDEX_FINGER_DIP` | Articulación distal del índice | Curvatura de garra (`E`, `C`, `X`). |
| `8` | `INDEX_FINGER_TIP` | Yema del índice | **Crítico** en `R vs. U`, `C vs. O`, `D vs. 1`, velocidad $\Delta\vec{p}_8$. |
| `9` | `MIDDLE_FINGER_MCP` | Nudillo del medio | **Ancla palmar rígida** (`mcp_mean_3d`) y eje longitudinal $\vec{v} = \widehat{\vec{p}_9 - \vec{p}_0}$. |
| `10` | `MIDDLE_FINGER_PIP` | Articulación proximal del medio | Referencia del pulgar oculto en `M`, `N`. |
| `11` | `MIDDLE_FINGER_DIP` | Articulación distal del medio | Curvatura de garra y cruce. |
| `12` | `MIDDLE_FINGER_TIP` | Yema del medio | **Crítico** en cruce `R vs. U` ($z_{12}-z_8$ y proyección lateral) y `C vs. O`. |
| `13` | `RING_FINGER_MCP` | Nudillo del anular | **Ancla palmar rígida** (`mcp_mean_3d`); referencia del pulgar en `M`. |
| `14` | `RING_FINGER_PIP` | Articulación proximal del anular | Referencia de cierre del pulgar en `M`. |
| `15` | `RING_FINGER_DIP` | Articulación distal del anular | Flexión en `6, 7, 8, 9` y `W`. |
| `16` | `RING_FINGER_TIP` | Yema del anular | Distingue `W/3` (`6`) de `V/2` y `7/8/9`. |
| `17` | `PINKY_MCP` | Nudillo del meñique | **Ancla palmar rígida** (`mcp_mean_3d`), eje $\vec{u}_{\text{palma}}$ y normal $\vec{n}$. |
| `18` | `PINKY_PIP` | Articulación proximal del meñique | Flexión del meñique. |
| `19` | `PINKY_DIP` | Articulación distal del meñique | Curvatura en `I`, `J`, `Y`. |
| `20` | `PINKY_TIP` | Yema del meñique | **Crítico** en `I/J`, `Y`, `6–9` y velocidad $\Delta\vec{p}_{20}$. |

---

## 2. Reglas de Preprocesamiento Obligatorias (Python y TypeScript)

Todo vector que entra a entrenamiento o a inferencia en Android debe aplicar exactamente estos cinco pasos en el mismo orden:

1. **Compensación de cámara frontal y canonización de lateralidad (`Left -> Right`):**
   - En Android (`react-native-vision-camera`), MediaPipe Hands debe procesar el fotograma **sin espejo de visualización** (orientación real de la cámara frontal) o invertir la etiqueta `Left`/`Right` si el buffer ya venía espejado, evitando doble inversión.
   - En modo estático: si `handedness == 'Left'`, multiplicar `x` relativo por `-1.0`.
   - En modo dinámico: decidir si espejar el clip completo mediante **voto mayoritario** de `handedness` en la ventana (evita saltos espejo entre fotogramas).
2. **Selector de Mano Activa (en señas unimanuales):**
   - Si MediaPipe detecta `2` manos (ruido frecuente de la mano en reposo en el tercio inferior del encuadre), se conserva únicamente la mano con mayor puntuación de actividad: menor coordenada $y$ promedio (más arriba en imagen) y mayor varianza espacial/cinética en la ventana. Resuelve el error `m2_mas_arriba`.
3. **Traslación a muñeca `0` y escala palmar rígida `mcp_mean_3d`:**
   - Sea $\vec{p}_i^{\,\text{rel}} = \vec{p}_i - \vec{p}_0$ (tras canonización de `x`), la escala palmar es:
     $$s = \frac{1}{4}\sum_{k \in \{5, 9, 13, 17\}} \|\vec{p}_k^{\,\text{rel}}\|_2$$
   - Si $s < 10^{-4}$, el fotograma se descarta como inválido. En caso contrario, $\vec{p}_i^{\,\text{norm}} = \vec{p}_i^{\,\text{rel}} / s$ y se fija $\vec{p}_0^{\,\text{norm}} = (0, 0, 0)$.
4. **Marco ortonormal y eje lateral de la palma:**
   - $\vec{v} = \text{norm}(\vec{p}_9^{\,\text{norm}})$ (muñeca hacia nudillo medio).
   - $\vec{u}_{\text{palma}} = \text{norm}(\vec{p}_{17}^{\,\text{norm}} - \vec{p}_5^{\,\text{norm}})$ (borde radial a ulnar).
   - $\vec{n} = \text{norm}(\vec{p}_5^{\,\text{norm}} \times \vec{p}_{17}^{\,\text{norm}})$ (normal saliente de la palma).
5. **Tratamiento temporal (solo dinámicas):**
   - Recorte de pausas muertas (*idle*) usando energía cinética $E(t) < 0.08 \cdot \max(E)$ con margen de `3` fotogramas, interpolación lineal de huecos internos $\le 5$ frames y remuestreo uniforme a **`T = 30` fotogramas**.
   - Trayectoria relativa de muñeca: $\vec{T}(t) = (\vec{p}_0(t) - \vec{p}_0(t_0)) / s_{\text{med}}$, donde $s_{\text{med}}$ es la mediana de $s$ en la ventana activa.

---

## 3. Estructura Exacta del Vector Estático (`104` *floats*)

Tipo de dato en `.tflite`: `float32[1, 104]`. Todos los cálculos internos se ejecutan en `float64` (Python) / `number` IEEE-754 (TypeScript) antes de empaquetar en `Float32Array`.

| Rango de índices | Dimensión | Nombre del bloque | Definición exacta |
|---|---:|---|---|
| `0 .. 62` | `63` | `coords_norm` | Aplanado `[x0, y0, z0, x1, y1, z1, ..., x20, y20, z20]` de $\vec{p}_i^{\,\text{norm}}$ (`0..2` siempre `0.0`). |
| `63 .. 77` | `15` | `cos_angulos_dedos` | Coseno del ángulo interior $\cos\theta = \frac{\vec{a}\cdot\vec{b}}{\|\vec{a}\|\|\vec{b}\|+\epsilon}$ en las `3` articulaciones (`MCP, PIP, DIP`) por cada dedo en orden: **Pulgar** `(0-1-2, 1-2-3, 2-3-4)`, **Índice** `(0-5-6, 5-6-7, 6-7-8)`, **Medio** `(0-9-10, 9-10-11, 10-11-12)`, **Anular** `(0-13-14, 13-14-15, 14-15-16)`, **Meñique** `(0-17-18, 17-18-19, 18-19-20)`. |
| `78 .. 92` | `15` | `distancias_clave` | `15` distancias euclidianas normalizadas en orden exacto:<br>`[78..81]` `d(4,8), d(4,12), d(4,16), d(4,20)` (pulgar a yemas)<br>`[82..88]` `d(4,5), d(4,6), d(4,9), d(4,10), d(4,13), d(4,14), d(4,17)` (pulgar a nudillos/falanges)<br>`[89..92]` `d(8,12), d(12,16), d(16,20), d(8,20)` (separación entre yemas). |
| `93 .. 98` | `6` | `orientacion_palma` | `[vx, vy, vz, nx, ny, nz]` correspondientes a $\vec{v}$ y $\vec{n}$ unitarios. |
| `99 .. 103` | `5` | `rasgos_finos` | `99`: cruce lateral $(\vec{p}_{12}^{\,\text{norm}} - \vec{p}_8^{\,\text{norm}}) \cdot \vec{u}_{\text{palma}}$ (`R vs. U`)<br>`100`: profundidad relativa $z_{12}^{\,\text{norm}} - z_8^{\,\text{norm}}$ (`R vs. U`)<br>`101`: posición lateral del pulgar $(\vec{p}_4^{\,\text{norm}} - \vec{p}_5^{\,\text{norm}}) \cdot \vec{u}_{\text{palma}}$ (`A/E/T/M/N`)<br>`102`: profundidad relativa del pulgar $z_4^{\,\text{norm}} - z_6^{\,\text{norm}}$<br>`103`: razón de apertura $d(4,8) / (d(5,8) + 10^{-4})$ (`C vs. O`). |

---

## 4. Estructura Exacta del Tensor Dinámico (`(30, 93)` *floats*)

Tipo de dato en `.tflite`: `float32[1, 30, 93]`. Por cada paso temporal $t \in [0, 29]$:

| Rango de índices | Dimensión | Nombre del bloque | Definición exacta |
|---|---:|---|---|
| `0 .. 62` | `63` | `coords_norm` | Igual que en el vector estático para el frame $t$. |
| `63 .. 77` | `15` | `cos_angulos_dedos` | Igual que en el vector estático para el frame $t$. |
| `78 .. 83` | `6` | `orientacion_palma` | `[vx, vy, vz, nx, ny, nz]` en el frame $t$. |
| `84 .. 86` | `3` | `trayectoria_muneca` | $\vec{T}(t) = (\vec{p}_0(t) - \vec{p}_0(t_0)) / s_{\text{med}}$ (`(0,0,0)` en $t=0$). |
| `87 .. 89` | `3` | `velocidad_muneca` | $\Delta\vec{T}(t) = \vec{T}(t) - \vec{T}(t-1)$ (`(0,0,0)` en $t=0$). |
| `90 .. 92` | `3` | `velocidad_yemas` | `[ ||p8_norm(t) - p8_norm(t-1)||_2, ||p20_norm(t) - p20_norm(t-1)||_2, ||p4_norm(t) - p4_norm(t-1)||_2 ]` (`0` en $t=0$). |

### Alcance por categorías en MVP 1 y extensión bimanual prevista para Fase 2 (`(30, 160)` *floats*)
En el **Primer MVP**, la Cámara Didáctica IA (`soporta_camara = true`) cubre únicamente **5 de las 10 categorías canónicas** del diccionario: **Alfabeto**, **Números**, **Saludos y normas de cortesía**, **Estados y emociones**, y **Colores** (en práctica guiada por categoría, desde ficha y deletreo de palabras; **Modo Libre queda para Fase 2**).

Cuando las 5 categorías restantes del diccionario (**Configuración de mano**, **Familia**, **Lugares y orientación**, **Transporte** y **Aula y clases**) superen el umbral mínimo de muestras por clase en **Fase 2**, el contrato dinámico bimanual (`contract_version = "2.0.0"`) concatenará tras los `93` *floats* de la mano dominante:
- `[93..155]` (`63` *floats*): coordenadas normalizadas de la **mano de apoyo** (ceros si es unimanual).
- `[156..159]` (`4` *floats*): vector relativo entre muñecas `(p0_apoyo - p0_dom) / s_dom` (`3`) + distancia normalizada entre centros palmares (`1`).

---

## 5. Artefactos del Paquete de Despliegue y Validación de Paridad

Cada versión publicada en el bucket `modelos-ia` y registrada en la tabla `versiones_modelo_ia` debe incluir:

### 5.1 `feature_contract.json`
```json
{
  "contract_version": "1.0.0",
  "min_app_version": "1.0.0",
  "mediapipe_version": "0.10.35",
  "scale_method": "mcp_mean_3d",
  "mcp_indices": [5, 9, 13, 17],
  "canonize_left_to_right": true,
  "epsilon": 1e-4,
  "static_input_dim": 104,
  "dynamic_window_frames": 30,
  "dynamic_input_dim": 93,
  "inference_thresholds": {
    "confidence_min": 0.85,
    "ema_alpha": 0.35,
    "top1_top2_margin": 0.15,
    "default_hold_time_ms": 1500
  }
}
```

### 5.2 `labels_estatico.txt` y `labels_dinamico.txt`
- Texto plano (`UTF-8`, `text/plain`), una **glosa en MAYÚSCULAS** por línea en el orden exacto del índice de salida Softmax (`0..C-1`).
- Sin líneas vacías al final ni caracteres especiales (por ejemplo, `ENE` para `Ñ`).

### 5.3 `golden_vectors.json` (Prueba de Paridad Python $\leftrightarrow$ TypeScript)
Archivo de `50` casos de prueba exportados automáticamente tras cada entrenamiento con:
- `raw_landmarks_21x3`: coordenadas crudas de entrada.
- `handedness`: `'Right'` o `'Left'`.
- `expected_features`: vector calculado en Python (`104` o `30×93`).
- `expected_probs`: salida Softmax exacta del `.tflite`.

**Criterio de aceptación antes de compilar la aplicación móvil:** el módulo `GeometricNormalizer` en TypeScript debe reproducir `expected_features` en los `50` casos con error absoluto máximo $< 10^{-5}$.
