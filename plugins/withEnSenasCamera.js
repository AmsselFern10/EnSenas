const fs = require('fs');
const path = require('path');
const {
  withAppBuildGradle,
  withDangerousMod,
  withGradleProperties,
  withMainApplication,
} = require('expo/config-plugins');

const NO_COMPRESS_MARKER = '// EnSenas: noCompress tflite and task';
const PICK_FIRSTS_MARKER = '// EnSenas: jniLibs pickFirsts';
const MEDIAPIPE_DEPS_MARKER = '// EnSenas: MediaPipe Hand Landmarker + CameraX';
const PACKAGE_IMPORT_LINE = 'import com.ensenas.lsn.camera.EnSenasHandCameraPackage';
const PACKAGE_ADD_LINE = 'add(EnSenasHandCameraPackage())';

const HAND_CAMERA_VIEW_KT = `package com.ensenas.lsn.camera

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Rect
import android.os.SystemClock
import android.util.Log
import android.util.Size
import android.widget.FrameLayout
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.events.Event
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.core.Delegate
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.handlandmarker.HandLandmarker
import com.google.mediapipe.tasks.vision.handlandmarker.HandLandmarkerResult
import java.nio.ByteBuffer
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Vista nativa CameraX + MediaPipe Hand Landmarker (numHands = 2) optimizada:
 * - Resolución de análisis 480x360 con estrategia keep-only-latest.
 * - Delegado GPU con fallback automático a CPU.
 * - Rotación + espejo de Bitmap en ring buffer reutilizable antes de detectAsync,
 *   de modo que result.landmarks() llegue SIEMPRE en espacio vertical y espejado
 *   (paridad exacta con \`cv2.flip(frame, 1)\` en \`probar_camara_lsn.py\`).
 * - Compuerta anti-cola (isInferenceInFlight).
 * - Esqueleto dibujado directamente en \`dispatchDraw\` con compensación FILL_CENTER.
 *
 * Todo el procesamiento ocurre exclusivamente en memoria RAM:
 * nunca graba video ni escribe frames en almacenamiento.
 */
class EnSenasHandCameraView(context: Context) : FrameLayout(context) {
  private val previewView = PreviewView(context).apply {
    layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
    scaleType = PreviewView.ScaleType.FILL_CENTER
  }

  private val backgroundExecutor: ExecutorService = Executors.newSingleThreadExecutor()
  private val isDisposed = AtomicBoolean(false)
  private val isInferenceInFlight = AtomicBoolean(false)
  @Volatile private var inFlightStartedMs = 0L

  private var cameraProvider: ProcessCameraProvider? = null
  private val landmarkerLock = Any()
  @Volatile private var handLandmarker: HandLandmarker? = null
  @Volatile private var maxNumHands = 2
  @Volatile private var pendingNumHandsRebuild = false
  @Volatile private var pipelineStarted = false
  @Volatile private var lastSubmittedTsMs = 0L
  @Volatile private var fallbackTriggered = false
  private var lastEmptyEmitMs = 0L

  private val rawRing = arrayOfNulls<Bitmap>(RING_SIZE)
  private val cropRing = arrayOfNulls<Bitmap>(RING_SIZE)
  private val cropCanvas = arrayOfNulls<Canvas>(RING_SIZE)
  private val uprightRing = arrayOfNulls<Bitmap>(RING_SIZE)
  private val uprightCanvas = arrayOfNulls<Canvas>(RING_SIZE)
  private val transformMatrix = Matrix()
  private val srcRect = Rect()
  private val dstRect = Rect()
  private var ringIdx = 0

  @Volatile private var analyzedUprightWidth = 360
  @Volatile private var analyzedUprightHeight = 480
  @Volatile private var lastRotationDegrees = 0

  // Estado del overlay de esqueleto dibujado en dispatchDraw.
  @Volatile private var handsSnapshot: List<FloatArray> = emptyList()
  @Volatile private var overlaySrcWidth = 360
  @Volatile private var overlaySrcHeight = 480
  @Volatile private var showLandmarks = true
  @Volatile private var confirmed = false
  private var loggedFirstHand = false
  private var loggedFirstDraw = false

  private val density = context.resources.displayMetrics.density
  private val tipRadius = 5.5f * density
  private val jointRadius = 3.5f * density

  private val linePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeWidth = 3f * density
    strokeCap = Paint.Cap.ROUND
    color = COLOR_PRIMARY
  }

  private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.FILL
    color = Color.WHITE
  }

  private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeWidth = 1.5f * density
    color = COLOR_PRIMARY
  }

  // Modo ahorro: sin manos durante un rato se analiza a menor cadencia (menos calor/batería).
  @Volatile private var hasHandsNow = false
  @Volatile private var noHandSinceMs = 0L
  private var lastAnalyzeMs = 0L

  @Volatile private var isCameraActive = false
  @Volatile private var isFrontCamera = true
  @Volatile private var mirrorOutput = true
  private var lastResultTsMs = 0L

  private val measureAndLayout = Runnable {
    if (width <= 0 || height <= 0 || isDisposed.get()) return@Runnable
    previewView.forceLayout()
    previewView.measure(
      MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
      MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY),
    )
    previewView.layout(0, 0, width, height)
    applyPreviewMirror()
    postInvalidate()
  }

  init {
    setWillNotDraw(false)
    addView(previewView)
    applyPreviewMirror()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    if (isCameraActive && !isDisposed.get()) {
      post(measureAndLayout)
      if (!pipelineStarted || cameraProvider == null) {
        startPipeline()
      }
    }
  }

  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    val w = MeasureSpec.getSize(widthMeasureSpec)
    val h = MeasureSpec.getSize(heightMeasureSpec)
    if (w > 0 && h > 0) {
      previewView.measure(
        MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY),
        MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY),
      )
      setMeasuredDimension(w, h)
    } else {
      super.onMeasure(widthMeasureSpec, heightMeasureSpec)
    }
  }

  private fun applyPreviewMirror() {
    val targetScaleX = if (isFrontCamera && !mirrorOutput) -1f else 1f
    post {
      if (previewView.scaleX != targetScaleX) {
        previewView.scaleX = targetScaleX
      }
    }
  }

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    val w = r - l
    val h = b - t
    if (w > 0 && h > 0) {
      previewView.measure(
        MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY),
        MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY),
      )
      previewView.layout(0, 0, w, h)
      applyPreviewMirror()
    }
  }

  override fun requestLayout() {
    super.requestLayout()
    post(measureAndLayout)
  }

  override fun dispatchDraw(canvas: Canvas) {
    super.dispatchDraw(canvas)
    drawSkeleton(canvas)
  }

  private fun clearSkeleton() {
    if (handsSnapshot.isEmpty()) return
    handsSnapshot = emptyList()
    postInvalidate()
  }

  private fun drawSkeleton(canvas: Canvas) {
    if (!showLandmarks) return
    val snapshot = handsSnapshot
    if (snapshot.isEmpty() || width <= 0 || height <= 0) return
    if (!loggedFirstDraw) {
      loggedFirstDraw = true
      Log.i(TAG, "Skeleton dibujando: \${width}x\${height}, fuente \${overlaySrcWidth}x\${overlaySrcHeight}")
    }

    val imgW = overlaySrcWidth.toFloat().coerceAtLeast(1f)
    val imgH = overlaySrcHeight.toFloat().coerceAtLeast(1f)
    val scale = maxOf(width.toFloat() / imgW, height.toFloat() / imgH)
    val scaledW = imgW * scale
    val scaledH = imgH * scale
    val offsetX = (width - scaledW) * 0.5f
    val offsetY = (height - scaledH) * 0.5f

    if (confirmed) {
      linePaint.color = COLOR_SUCCESS
      fillPaint.color = COLOR_SUCCESS
      strokePaint.color = Color.WHITE
    } else {
      linePaint.color = COLOR_PRIMARY
      fillPaint.color = Color.WHITE
      strokePaint.color = COLOR_PRIMARY
    }

    for (pts in snapshot) {
      val count = pts.size / 2
      if (count < 21) continue

      for (conn in HAND_CONNECTIONS) {
        val a = conn[0]
        val b = conn[1]
        val ax = pts[a * 2] * scaledW + offsetX
        val ay = pts[a * 2 + 1] * scaledH + offsetY
        val bx = pts[b * 2] * scaledW + offsetX
        val by = pts[b * 2 + 1] * scaledH + offsetY
        canvas.drawLine(ax, ay, bx, by, linePaint)
      }

      for (idx in 0 until count) {
        val cx = pts[idx * 2] * scaledW + offsetX
        val cy = pts[idx * 2 + 1] * scaledH + offsetY
        val radius = if (idx == 0 || idx == 4 || idx == 8 || idx == 12 || idx == 16 || idx == 20) {
          tipRadius
        } else {
          jointRadius
        }
        canvas.drawCircle(cx, cy, radius, fillPaint)
        canvas.drawCircle(cx, cy, radius, strokePaint)
      }
    }
  }

  fun setActive(active: Boolean) {
    if (isCameraActive == active) {
      if (active && isAttachedToWindow && (!pipelineStarted || cameraProvider == null)) {
        startPipeline()
      }
      return
    }
    isCameraActive = active
    if (active) {
      startPipeline()
    } else {
      pipelineStarted = false
      clearSkeleton()
      stopCamera()
    }
  }

  fun setNumHands(numHands: Int) {
    val clamped = numHands.coerceIn(1, 2)
    if (maxNumHands == clamped) return
    maxNumHands = clamped
    Log.i(TAG, "setNumHands=$clamped")
    if (handLandmarker != null && !isDisposed.get()) {
      pendingNumHandsRebuild = true
      backgroundExecutor.execute {
        if (!isDisposed.get() && pendingNumHandsRebuild) {
          rebuildLandmarker()
        }
      }
    }
  }

  fun setFacing(facing: String?) {
    val nextFront = facing != "back"
    if (isFrontCamera == nextFront) return
    isFrontCamera = nextFront
    applyPreviewMirror()
    clearSkeleton()
    if (isCameraActive) {
      bindCameraUseCases()
    }
  }

  fun setMirror(mirror: Boolean) {
    if (mirrorOutput == mirror) return
    mirrorOutput = mirror
    applyPreviewMirror()
    postInvalidate()
  }

  fun setShowLandmarks(show: Boolean) {
    Log.i(TAG, "setShowLandmarks=$show")
    if (showLandmarks == show) return
    showLandmarks = show
    postInvalidate()
  }

  fun setConfirmed(isConfirmed: Boolean) {
    if (confirmed == isConfirmed) return
    confirmed = isConfirmed
    postInvalidate()
  }

  private fun buildLandmarker(delegate: Delegate, numHands: Int, useBuffer: Boolean = false): HandLandmarker {
    val baseOptionsBuilder = BaseOptions.builder().setDelegate(delegate)
    if (useBuffer) {
      val bytes = context.assets.open("models/hand_landmarker.task").use { it.readBytes() }
      val directBuffer = ByteBuffer.allocateDirect(bytes.size)
      directBuffer.put(bytes)
      directBuffer.rewind()
      baseOptionsBuilder.setModelAssetBuffer(directBuffer)
    } else {
      baseOptionsBuilder.setModelAssetPath("models/hand_landmarker.task")
    }
    val baseOptions = baseOptionsBuilder.build()

    val options = HandLandmarker.HandLandmarkerOptions.builder()
      .setBaseOptions(baseOptions)
      .setNumHands(numHands)
      .setMinHandDetectionConfidence(0.40f)
      .setMinHandPresenceConfidence(0.40f)
      .setMinTrackingConfidence(0.35f)
      .setRunningMode(RunningMode.LIVE_STREAM)
      .setResultListener { result, _ -> emitHandsResult(result) }
      .setErrorListener { error ->
        isInferenceInFlight.set(false)
        Log.w(TAG, "Error en stream de MediaPipe ($delegate)", error)
        if (delegate == Delegate.GPU && !isDisposed.get() && !fallbackTriggered) {
          fallbackTriggered = true
          gpuDelegateSupported = false
          Log.w(TAG, "Cambiando automáticamente de GPU a CPU tras error en frame")
          backgroundExecutor.execute {
            if (!isDisposed.get()) {
              rebuildLandmarker()
            }
          }
        }
      }
      .build()

    return HandLandmarker.createFromOptions(context, options)
  }

  private fun createLandmarkerWithFallback(numHands: Int): HandLandmarker? {
    val preferGpu = gpuDelegateSupported != false
    if (preferGpu) {
      try {
        val lm = buildLandmarker(Delegate.GPU, numHands, false)
        gpuDelegateSupported = true
        Log.i(TAG, "HandLandmarker inicializado con delegado GPU (numHands=$numHands)")
        return lm
      } catch (gpuErr: Throwable) {
        gpuDelegateSupported = false
        Log.w(TAG, "Delegado GPU no disponible, recordando fallback CPU", gpuErr)
      }
    }
    try {
      val lm = buildLandmarker(Delegate.CPU, numHands, false)
      Log.i(TAG, "HandLandmarker inicializado con delegado CPU (numHands=$numHands)")
      return lm
    } catch (cpuErr: Throwable) {
      Log.w(TAG, "Delegado CPU assetPath falló, probando assetBuffer", cpuErr)
    }
    return try {
      val lm = buildLandmarker(Delegate.CPU, numHands, true)
      Log.i(TAG, "HandLandmarker inicializado con delegado CPU assetBuffer (numHands=$numHands)")
      lm
    } catch (bufferErr: Throwable) {
      Log.e(TAG, "No se pudo inicializar HandLandmarker", bufferErr)
      val detail = " (\${bufferErr.javaClass.simpleName}: \${bufferErr.message?.take(90) ?: "sin detalle"})"
      emitError("No se pudo iniciar la detección de manos en este dispositivo.$detail")
      null
    }
  }

  private fun ensureLandmarker(): Boolean {
    synchronized(landmarkerLock) {
      if (handLandmarker != null && !pendingNumHandsRebuild) return true
    }
    return rebuildLandmarker()
  }

  private fun rebuildLandmarker(): Boolean {
    val targetHands = maxNumHands
    pendingNumHandsRebuild = false
    val created = createLandmarkerWithFallback(targetHands) ?: return false
    val old: HandLandmarker?
    synchronized(landmarkerLock) {
      old = handLandmarker
      handLandmarker = created
      lastSubmittedTsMs = 0L
      fallbackTriggered = false
      isInferenceInFlight.set(false)
    }
    try {
      old?.close()
    } catch (_: Throwable) {
      // Ignorar al reemplazar
    }
    return true
  }

  private fun startPipeline() {
    if (isDisposed.get()) return
    pipelineStarted = true
    backgroundExecutor.execute {
      if (!ensureLandmarker()) {
        pipelineStarted = false
        return@execute
      }
      ContextCompat.getMainExecutor(context).execute {
        if (!isDisposed.get() && isCameraActive) {
          bindCameraUseCases()
        }
      }
    }
  }

  private fun bindCameraUseCases() {
    val reactContext = context as? ReactContext ?: return
    val lifecycleOwner = reactContext.currentActivity as? LifecycleOwner ?: run {
      emitError("No se pudo vincular la cámara al ciclo de vida de la pantalla.")
      return
    }

    val future = ProcessCameraProvider.getInstance(context)
    future.addListener({
      if (isDisposed.get() || !isCameraActive) return@addListener
      try {
        val provider = future.get()
        cameraProvider = provider
        provider.unbindAll()

        val preview = Preview.Builder()
          .build()
          .also { it.setSurfaceProvider(previewView.surfaceProvider) }

        val resolutionSelector = ResolutionSelector.Builder()
          .setResolutionStrategy(
            ResolutionStrategy(
              Size(480, 360),
              ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER,
            ),
          )
          .build()

        val analyzer = ImageAnalysis.Builder()
          .setResolutionSelector(resolutionSelector)
          .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
          .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
          .build()
          .also {
            it.setAnalyzer(backgroundExecutor) { imageProxy ->
              analyzeFrame(imageProxy)
            }
          }

        val preferredSelector = if (isFrontCamera) {
          CameraSelector.DEFAULT_FRONT_CAMERA
        } else {
          CameraSelector.DEFAULT_BACK_CAMERA
        }
        val selector = when {
          provider.hasCamera(preferredSelector) -> preferredSelector
          provider.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA) -> {
            isFrontCamera = false
            applyPreviewMirror()
            CameraSelector.DEFAULT_BACK_CAMERA
          }
          provider.hasCamera(CameraSelector.DEFAULT_FRONT_CAMERA) -> {
            isFrontCamera = true
            applyPreviewMirror()
            CameraSelector.DEFAULT_FRONT_CAMERA
          }
          else -> {
            emitError("Este dispositivo no tiene una cámara disponible.")
            return@addListener
          }
        }

        provider.bindToLifecycle(lifecycleOwner, selector, preview, analyzer)
        post(measureAndLayout)
      } catch (err: Throwable) {
        Log.e(TAG, "Error iniciando CameraX", err)
        emitError("No se pudo abrir la cámara en este dispositivo.")
      }
    }, ContextCompat.getMainExecutor(context))
  }

  private fun acquireRawBitmap(slot: Int, bitmapWidth: Int, height: Int): Bitmap {
    val existing = rawRing[slot]
    if (existing != null && !existing.isRecycled && existing.width == bitmapWidth && existing.height == height) {
      return existing
    }
    if (existing != null && !existing.isRecycled) existing.recycle()
    return Bitmap.createBitmap(bitmapWidth, height, Bitmap.Config.ARGB_8888).also {
      rawRing[slot] = it
    }
  }

  private fun acquireCropBitmap(slot: Int, width: Int, height: Int): Pair<Bitmap, Canvas> {
    val existing = cropRing[slot]
    val existingCanvas = cropCanvas[slot]
    if (
      existing != null &&
      existingCanvas != null &&
      !existing.isRecycled &&
      existing.width == width &&
      existing.height == height
    ) {
      return existing to existingCanvas
    }
    if (existing != null && !existing.isRecycled) existing.recycle()
    val created = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(created)
    cropRing[slot] = created
    cropCanvas[slot] = canvas
    return created to canvas
  }

  private fun acquireUprightBitmap(slot: Int, width: Int, height: Int): Pair<Bitmap, Canvas> {
    val existing = uprightRing[slot]
    val existingCanvas = uprightCanvas[slot]
    if (
      existing != null &&
      existingCanvas != null &&
      !existing.isRecycled &&
      existing.width == width &&
      existing.height == height
    ) {
      return existing to existingCanvas
    }
    if (existing != null && !existing.isRecycled) existing.recycle()
    val created = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(created)
    uprightRing[slot] = created
    uprightCanvas[slot] = canvas
    return created to canvas
  }

  @SuppressLint("UnsafeOptInUsageError")
  private fun analyzeFrame(imageProxy: ImageProxy) {
    try {
      if (isDisposed.get() || !isCameraActive) return
      val landmarker = synchronized(landmarkerLock) { handLandmarker } ?: return

      val nowMs = SystemClock.uptimeMillis()
      if (isInferenceInFlight.get()) {
        if (nowMs - inFlightStartedMs < INFLIGHT_TIMEOUT_MS) {
          return
        }
        isInferenceInFlight.set(false)
      }

      val idleMode = !hasHandsNow && noHandSinceMs > 0L && nowMs - noHandSinceMs > IDLE_AFTER_MS
      if (idleMode && nowMs - lastAnalyzeMs < IDLE_INTERVAL_MS) {
        return
      }
      lastAnalyzeMs = nowMs

      val plane = imageProxy.planes.firstOrNull() ?: return
      val buffer = plane.buffer
      val width = imageProxy.width
      val height = imageProxy.height
      if (width <= 0 || height <= 0) return

      val rowStride = plane.rowStride
      val pixelStride = plane.pixelStride
      val rowPadding = rowStride - pixelStride * width
      val bitmapWidth = width + if (rowPadding > 0 && pixelStride > 0) rowPadding / pixelStride else 0

      val slot = ringIdx
      ringIdx = (ringIdx + 1) % RING_SIZE

      val rawBitmap = acquireRawBitmap(slot, bitmapWidth, height)
      buffer.rewind()
      rawBitmap.copyPixelsFromBuffer(buffer)

      val inputBitmap = if (bitmapWidth != width) {
        val (cropped, canvas) = acquireCropBitmap(slot, width, height)
        srcRect.set(0, 0, width, height)
        dstRect.set(0, 0, width, height)
        canvas.drawBitmap(rawBitmap, srcRect, dstRect, null)
        cropped
      } else {
        rawBitmap
      }

      val rotationDegrees = imageProxy.imageInfo.rotationDegrees
      val uprightW = if (rotationDegrees % 180 != 0) height else width
      val uprightH = if (rotationDegrees % 180 != 0) width else height
      // Paridad matemática invariante con entrenamiento (cv2.flip(frame, 1)):
      // la cámara frontal SIEMPRE entrega el bitmap espejado a MediaPipe/TFLite.
      // mirrorOutput controla únicamente la capa visual (previewView + esqueleto).
      val shouldMirrorForModel = isFrontCamera

      val (uprightBitmap, uCanvas) = acquireUprightBitmap(slot, uprightW, uprightH)
      transformMatrix.reset()
      transformMatrix.postTranslate(-width / 2f, -height / 2f)
      transformMatrix.postRotate(rotationDegrees.toFloat())
      if (shouldMirrorForModel) {
        transformMatrix.postScale(-1f, 1f)
      }
      transformMatrix.postTranslate(uprightW / 2f, uprightH / 2f)
      uCanvas.drawBitmap(inputBitmap, transformMatrix, null)

      analyzedUprightWidth = uprightW
      analyzedUprightHeight = uprightH
      lastRotationDegrees = rotationDegrees

      val mpImage = BitmapImageBuilder(uprightBitmap).build()

      val frameTsMs = maxOf(nowMs, lastSubmittedTsMs + 1L)
      lastSubmittedTsMs = frameTsMs
      inFlightStartedMs = nowMs
      isInferenceInFlight.set(true)
      try {
        landmarker.detectAsync(mpImage, frameTsMs)
      } catch (detectErr: Throwable) {
        isInferenceInFlight.set(false)
        throw detectErr
      }
    } catch (err: Throwable) {
      Log.w(TAG, "Frame descartado en análisis", err)
    } finally {
      imageProxy.close()
    }
  }

  private fun emitHandsResult(result: HandLandmarkerResult) {
    isInferenceInFlight.set(false)
    if (isDisposed.get()) return
    val nowMs = SystemClock.uptimeMillis()
    // Marca de tiempo de CAPTURA (la misma que se pasó a detectAsync), no la de entrega.
    val captureMs = result.timestampMs()
    val nativeLatencyMs = (nowMs - captureMs).coerceAtLeast(0L)

    val landmarksList = result.landmarks()
    val handednessList = result.handedness()
    val hadHandsBefore = hasHandsNow

    if (landmarksList.isNotEmpty()) {
      hasHandsNow = true
      noHandSinceMs = 0L
    } else {
      if (hasHandsNow || noHandSinceMs == 0L) noHandSinceMs = nowMs
      hasHandsNow = false
    }

    val flatHands = ArrayList<FloatArray>(landmarksList.size)
    val handsArray = Arguments.createArray()

    for (i in landmarksList.indices) {
      val handMap = Arguments.createMap()
      val rawHandedness = handednessList.getOrNull(i)?.firstOrNull()?.categoryName() ?: "Right"
      val resolvedHandedness = if (rawHandedness.equals("Left", ignoreCase = true)) "Left" else "Right"
      handMap.putString("handedness", resolvedHandedness)

      val lms = landmarksList[i]
      val flat = FloatArray(lms.size * 2)
      val ptsArray = Arguments.createArray()
      for (j in lms.indices) {
        val lm = lms[j]
        val x = lm.x().toDouble()
        val y = lm.y().toDouble()
        val drawX = if (isFrontCamera && !mirrorOutput) 1f - lm.x() else lm.x()
        val drawY = lm.y()
        flat[j * 2] = drawX
        flat[j * 2 + 1] = drawY

        val pt = Arguments.createMap()
        pt.putDouble("x", x)
        pt.putDouble("y", y)
        pt.putDouble("z", lm.z().toDouble())
        ptsArray.pushMap(pt)
      }
      if (!loggedFirstHand && lms.size > 9) {
        loggedFirstHand = true
        val wrist = lms[0]
        val midMcp = lms[9]
        Log.i(
          TAG,
          "Primera mano: rot=$lastRotationDegrees upright=\${analyzedUprightWidth}x\${analyzedUprightHeight} " +
            "handedness=$resolvedHandedness wrist=(\${wrist.x()},\${wrist.y()}) midMcp=(\${midMcp.x()},\${midMcp.y()})",
        )
      }
      flatHands.add(flat)
      handMap.putArray("landmarks", ptsArray)
      handsArray.pushMap(handMap)
    }

    handsSnapshot = flatHands
    if (analyzedUprightWidth > 0 && analyzedUprightHeight > 0) {
      overlaySrcWidth = analyzedUprightWidth
      overlaySrcHeight = analyzedUprightHeight
    }
    postInvalidate()

    if (landmarksList.isEmpty()) {
      if (!hadHandsBefore && nowMs - lastEmptyEmitMs < EMPTY_EMIT_INTERVAL_MS) {
        return
      }
      lastEmptyEmitMs = nowMs
    } else {
      if (nowMs - lastResultTsMs < 16L) return
    }
    lastResultTsMs = nowMs

    val payload = Arguments.createMap()
    payload.putArray("hands", handsArray)
    payload.putDouble("timestampMs", captureMs.toDouble())
    payload.putInt("frameWidth", analyzedUprightWidth)
    payload.putInt("frameHeight", analyzedUprightHeight)
    payload.putDouble("nativeLatencyMs", nativeLatencyMs.toDouble())

    val reactContext = context as? ReactContext ?: return
    val surfaceId = UIManagerHelper.getSurfaceId(this)
    reactContext.runOnUiQueueThread {
      if (!isDisposed.get()) {
        UIManagerHelper.getEventDispatcher(reactContext)
          ?.dispatchEvent(SimpleDirectEvent(surfaceId, id, "onHandsDetected", payload))
      }
    }
  }

  private fun emitError(message: String) {
    val reactContext = context as? ReactContext ?: return
    val payload = Arguments.createMap()
    payload.putString("message", message)
    val surfaceId = UIManagerHelper.getSurfaceId(this)
    reactContext.runOnUiQueueThread {
      if (!isDisposed.get()) {
        UIManagerHelper.getEventDispatcher(reactContext)
          ?.dispatchEvent(SimpleDirectEvent(surfaceId, id, "onCameraError", payload))
      }
    }
  }

  private class SimpleDirectEvent(
    surfaceId: Int,
    viewTag: Int,
    private val name: String,
    private val payload: WritableMap,
  ) : Event<SimpleDirectEvent>(surfaceId, viewTag) {
    override fun getEventName(): String = name
    override fun getEventData(): WritableMap = payload
  }

  private fun stopCamera() {
    isInferenceInFlight.set(false)
    ContextCompat.getMainExecutor(context).execute {
      try {
        cameraProvider?.unbindAll()
      } catch (_: Throwable) {
        // Ignorar al desmontar
      }
    }
  }

  private fun recycleBitmaps() {
    for (i in 0 until RING_SIZE) {
      rawRing[i]?.let { if (!it.isRecycled) it.recycle() }
      rawRing[i] = null
      cropRing[i]?.let { if (!it.isRecycled) it.recycle() }
      cropRing[i] = null
      cropCanvas[i] = null
      uprightRing[i]?.let { if (!it.isRecycled) it.recycle() }
      uprightRing[i] = null
      uprightCanvas[i] = null
    }
  }

  fun dispose() {
    if (!isDisposed.compareAndSet(false, true)) return
    isCameraActive = false
    clearSkeleton()
    stopCamera()
    backgroundExecutor.execute {
      val toClose: HandLandmarker?
      synchronized(landmarkerLock) {
        toClose = handLandmarker
        handLandmarker = null
      }
      try {
        toClose?.close()
      } catch (_: Throwable) {
        // Ignorar al cerrar
      } finally {
        recycleBitmaps()
      }
    }
    backgroundExecutor.shutdown()
  }

  override fun onDetachedFromWindow() {
    dispose()
    super.onDetachedFromWindow()
  }

  companion object {
    private const val TAG = "EnSenasHandCamera"
    private const val RING_SIZE = 3
    private const val INFLIGHT_TIMEOUT_MS = 350L
    private const val IDLE_AFTER_MS = 1200L
    private const val IDLE_INTERVAL_MS = 80L
    private const val EMPTY_EMIT_INTERVAL_MS = 100L
    @Volatile private var gpuDelegateSupported: Boolean? = null
    private val COLOR_PRIMARY = Color.argb(230, 45, 212, 191) // #2DD4BF
    private val COLOR_SUCCESS = Color.argb(240, 34, 197, 94)  // #22C55E
    private val HAND_CONNECTIONS = arrayOf(
      intArrayOf(0, 1), intArrayOf(1, 2), intArrayOf(2, 3), intArrayOf(3, 4),
      intArrayOf(0, 5), intArrayOf(5, 6), intArrayOf(6, 7), intArrayOf(7, 8),
      intArrayOf(0, 9), intArrayOf(9, 10), intArrayOf(10, 11), intArrayOf(11, 12),
      intArrayOf(0, 13), intArrayOf(13, 14), intArrayOf(14, 15), intArrayOf(15, 16),
      intArrayOf(0, 17), intArrayOf(17, 18), intArrayOf(18, 19), intArrayOf(19, 20),
      intArrayOf(5, 9), intArrayOf(9, 13), intArrayOf(13, 17),
    )
  }
}
`;

const HAND_CAMERA_VIEW_MANAGER_KT = `package com.ensenas.lsn.camera

import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

class EnSenasHandCameraViewManager : SimpleViewManager<EnSenasHandCameraView>() {
  override fun getName(): String = "EnSenasHandCameraView"

  override fun createViewInstance(reactContext: ThemedReactContext): EnSenasHandCameraView {
    return EnSenasHandCameraView(reactContext)
  }

  override fun onDropViewInstance(view: EnSenasHandCameraView) {
    view.dispose()
    super.onDropViewInstance(view)
  }

  @ReactProp(name = "isActive", defaultBoolean = false)
  fun setIsActive(view: EnSenasHandCameraView, active: Boolean) {
    view.setActive(active)
  }

  @ReactProp(name = "facing")
  fun setFacing(view: EnSenasHandCameraView, facing: String?) {
    view.setFacing(facing)
  }

  @ReactProp(name = "mirror", defaultBoolean = true)
  fun setMirror(view: EnSenasHandCameraView, mirror: Boolean) {
    view.setMirror(mirror)
  }

  @ReactProp(name = "showLandmarks", defaultBoolean = true)
  fun setShowLandmarks(view: EnSenasHandCameraView, show: Boolean) {
    view.setShowLandmarks(show)
  }

  @ReactProp(name = "confirmed", defaultBoolean = false)
  fun setConfirmed(view: EnSenasHandCameraView, confirmed: Boolean) {
    view.setConfirmed(confirmed)
  }

  @ReactProp(name = "numHands", defaultInt = 2)
  fun setNumHands(view: EnSenasHandCameraView, numHands: Int) {
    view.setNumHands(numHands)
  }

  override fun getExportedCustomDirectEventTypeConstants(): MutableMap<String, Any> {
    return mutableMapOf(
      "onHandsDetected" to mapOf("registrationName" to "onHandsDetected"),
      "onCameraError" to mapOf("registrationName" to "onCameraError"),
    )
  }
}
`;

const HAND_CAMERA_PACKAGE_KT = `package com.ensenas.lsn.camera

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class EnSenasHandCameraPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> {
    return emptyList()
  }

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> {
    return listOf(EnSenasHandCameraViewManager())
  }
}
`;

function withEnSenasCamera(expoConfig) {
  let config = withAppBuildGradle(expoConfig, (cfg) => {
    if (cfg.modResults.language !== 'groovy') return cfg;
    let contents = cfg.modResults.contents;

    if (!contents.includes(NO_COMPRESS_MARKER)) {
      contents = contents.replace(
        /(androidResources\s*\{)/,
        `$1\n        ${NO_COMPRESS_MARKER}\n        noCompress += ['tflite', 'task']`,
      );
    }

    if (!contents.includes(PICK_FIRSTS_MARKER) && contents.includes('packagingOptions {')) {
      contents = contents.replace(
        /(packagingOptions\s*\{)/,
        `$1\n        ${PICK_FIRSTS_MARKER}\n        jniLibs {\n            pickFirsts += ['**/libtensorflowlite_jni.so', '**/libtensorflowlite_gpu_jni.so', '**/libmediapipe_tasks_vision_jni.so']\n        }`,
      );
    }

    if (!contents.includes(MEDIAPIPE_DEPS_MARKER)) {
      const depsBlock = `    ${MEDIAPIPE_DEPS_MARKER}
    implementation("com.google.mediapipe:tasks-vision:0.10.21")
    implementation("androidx.camera:camera-core:1.4.1")
    implementation("androidx.camera:camera-camera2:1.4.1")
    implementation("androidx.camera:camera-lifecycle:1.4.1")
    implementation("androidx.camera:camera-view:1.4.1")
`;
      contents = contents.replace(
        /(implementation\("com\.facebook\.react:react-android"\))/,
        `$1\n\n${depsBlock}`,
      );
    }

    cfg.modResults.contents = contents;
    return cfg;
  });

  config = withMainApplication(config, (cfg) => {
    if (cfg.modResults.language !== 'kt') return cfg;
    let contents = cfg.modResults.contents;

    if (!contents.includes(PACKAGE_IMPORT_LINE)) {
      contents = contents.replace(
        /(import expo\.modules\.ExpoReactHostFactory)/,
        `$1\n${PACKAGE_IMPORT_LINE}`,
      );
    }

    if (!contents.includes(PACKAGE_ADD_LINE)) {
      contents = contents.replace(
        /(PackageList\(this\)\.packages\.apply\s*\{)/,
        `$1\n          ${PACKAGE_ADD_LINE}`,
      );
    }

    cfg.modResults.contents = contents;
    return cfg;
  });

  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const projectRoot = cfg.modRequest.projectRoot;
      const platformRoot = cfg.modRequest.platformProjectRoot;

      // 1. Escribir archivos Kotlin del módulo CameraX + MediaPipe Hands
      const cameraDir = path.join(
        platformRoot,
        'app/src/main/java/com/ensenas/lsn/camera',
      );
      fs.mkdirSync(cameraDir, { recursive: true });
      fs.writeFileSync(
        path.join(cameraDir, 'EnSenasHandCameraView.kt'),
        HAND_CAMERA_VIEW_KT,
        'utf8',
      );
      fs.writeFileSync(
        path.join(cameraDir, 'EnSenasHandCameraViewManager.kt'),
        HAND_CAMERA_VIEW_MANAGER_KT,
        'utf8',
      );
      fs.writeFileSync(
        path.join(cameraDir, 'EnSenasHandCameraPackage.kt'),
        HAND_CAMERA_PACKAGE_KT,
        'utf8',
      );

      // 2. Copiar hand_landmarker.task y modelos .tflite embebidos a assets/models/ dentro de Android
      const dstAssets = path.join(platformRoot, 'app/src/main/assets/models');
      fs.mkdirSync(dstAssets, { recursive: true });
      const bundledModelFiles = [
        'hand_landmarker.task',
        'modelo_estatico_alfabeto_fp16.tflite',
        'modelo_estatico_numeros_fp16.tflite',
        'modelo_dinamico_fp16.tflite',
      ];
      for (const fileName of bundledModelFiles) {
        const srcFile = path.join(projectRoot, 'assets/models', fileName);
        if (fs.existsSync(srcFile)) {
          fs.copyFileSync(srcFile, path.join(dstAssets, fileName));
        }
      }

      // 3. Asegurar reglas ProGuard/R8 para MediaPipe, Protobuf, Nitro/FastTFLite y cámara nativa
      const proguardPath = path.join(platformRoot, 'app/proguard-rules.pro');
      const proguardMarker = '# EnSenas: MediaPipe Tasks Vision + Protobuf + Nitro/FastTFLite + Camera';
      if (fs.existsSync(proguardPath)) {
        const currentProguard = fs.readFileSync(proguardPath, 'utf8');
        if (!currentProguard.includes(proguardMarker)) {
          const extraRules = [
            '',
            proguardMarker,
            '-keep class com.google.mediapipe.** { *; }',
            '-keep interface com.google.mediapipe.** { *; }',
            '-keep class com.google.protobuf.** { *; }',
            '-keep class com.margelo.nitro.** { *; }',
            '-keep interface com.margelo.nitro.** { *; }',
            '-keep class org.tensorflow.lite.** { *; }',
            '-keep class com.google.ai.edge.litert.** { *; }',
            '-keep class com.mrousavy.camera.** { *; }',
            '-keep class com.ensenas.lsn.camera.** { *; }',
            '-dontwarn com.google.mediapipe.**',
            '-dontwarn org.tensorflow.lite.**',
            '-dontwarn com.google.ai.edge.litert.**',
            '',
          ].join('\n');
          fs.writeFileSync(proguardPath, `${currentProguard.trimEnd()}\n${extraRules}`, 'utf8');
        }
      }

      return cfg;
    },
  ]);

  config = withGradleProperties(config, (cfg) => {
    const existing = cfg.modResults.find(
      (item) => item.type === 'property' && item.key === 'android.enableMinifyInReleaseBuilds',
    );
    if (existing) {
      existing.value = 'false';
    } else {
      cfg.modResults.push({
        type: 'property',
        key: 'android.enableMinifyInReleaseBuilds',
        value: 'false',
      });
    }
    return cfg;
  });

  return config;
}

module.exports = withEnSenasCamera;
