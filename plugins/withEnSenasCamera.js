const fs = require('fs');
const path = require('path');
const {
  withAppBuildGradle,
  withDangerousMod,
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
import android.graphics.Paint
import android.graphics.Rect
import android.os.SystemClock
import android.util.Log
import android.util.Size
import android.view.View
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
import com.facebook.react.uimanager.events.RCTEventEmitter
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.core.Delegate
import com.google.mediapipe.tasks.vision.core.ImageProcessingOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.handlandmarker.HandLandmarker
import com.google.mediapipe.tasks.vision.handlandmarker.HandLandmarkerResult
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Vista nativa CameraX + MediaPipe Hand Landmarker (numHands = 2) optimizada:
 * - Resolución de análisis 480x360 con estrategia keep-only-latest.
 * - Delegado GPU con fallback automático a CPU.
 * - Cero rotación/espejado de Bitmap en CPU (rotación nativa vía ImageProcessingOptions).
 * - Ring buffer de 3 Bitmaps reutilizables + compuerta anti-cola (isInferenceInFlight).
 * - Overlay nativo de esqueleto (60 FPS) con compensación exacta FILL_CENTER.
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

  private val skeletonOverlay = HandSkeletonOverlayView(context).apply {
    layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
    setWillNotDraw(false)
    isClickable = false
    isFocusable = false
    elevation = 4f * context.resources.displayMetrics.density
  }

  private val backgroundExecutor: ExecutorService = Executors.newSingleThreadExecutor()
  private val isDisposed = AtomicBoolean(false)
  private val isInferenceInFlight = AtomicBoolean(false)
  @Volatile private var inFlightStartedMs = 0L

  private var cameraProvider: ProcessCameraProvider? = null
  private var handLandmarker: HandLandmarker? = null

  private val rawRing = arrayOfNulls<Bitmap>(RING_SIZE)
  private val cropRing = arrayOfNulls<Bitmap>(RING_SIZE)
  private val cropCanvas = arrayOfNulls<Canvas>(RING_SIZE)
  private val srcRect = Rect()
  private val dstRect = Rect()
  private var ringIdx = 0

  @Volatile private var analyzedUprightWidth = 360
  @Volatile private var analyzedUprightHeight = 480

  // Modo ahorro: sin manos durante un rato se analiza a menor cadencia (menos calor/batería).
  @Volatile private var hasHandsNow = false
  @Volatile private var noHandSinceMs = 0L
  private var lastAnalyzeMs = 0L

  @Volatile private var isCameraActive = false
  @Volatile private var isFrontCamera = true
  @Volatile private var mirrorOutput = true
  private var lastResultTsMs = 0L

  private val measureAndLayout = Runnable {
    measure(
      MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
      MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY),
    )
    layout(left, top, right, bottom)
  }

  init {
    addView(previewView)
    addView(skeletonOverlay)
    skeletonOverlay.bringToFront()
  }

  /**
   * React Native solo posiciona la vista raíz; los hijos nativos internos deben
   * ocupar explícitamente todo el contenedor (si no, el overlay queda 0×0).
   */
  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    val w = r - l
    val h = b - t
    previewView.layout(0, 0, w, h)
    skeletonOverlay.layout(0, 0, w, h)
    skeletonOverlay.bringToFront()
  }

  override fun requestLayout() {
    super.requestLayout()
    post(measureAndLayout)
  }

  fun setActive(active: Boolean) {
    if (isCameraActive == active) return
    isCameraActive = active
    if (active) {
      startPipeline()
    } else {
      skeletonOverlay.clear()
      stopCamera()
    }
  }

  fun setFacing(facing: String?) {
    val nextFront = facing != "back"
    if (isFrontCamera == nextFront) return
    isFrontCamera = nextFront
    skeletonOverlay.clear()
    if (isCameraActive) {
      bindCameraUseCases()
    }
  }

  fun setMirror(mirror: Boolean) {
    mirrorOutput = mirror
  }

  fun setShowLandmarks(show: Boolean) {
    skeletonOverlay.setShowLandmarks(show)
  }

  fun setConfirmed(confirmed: Boolean) {
    skeletonOverlay.setConfirmed(confirmed)
  }

  private fun buildLandmarker(delegate: Delegate): HandLandmarker {
    val baseOptions = BaseOptions.builder()
      .setModelAssetPath("models/hand_landmarker.task")
      .setDelegate(delegate)
      .build()

    val options = HandLandmarker.HandLandmarkerOptions.builder()
      .setBaseOptions(baseOptions)
      .setNumHands(2)
      .setMinHandDetectionConfidence(0.40f)
      .setMinHandPresenceConfidence(0.40f)
      .setMinTrackingConfidence(0.35f)
      .setRunningMode(RunningMode.LIVE_STREAM)
      .setResultListener { result, _ -> emitHandsResult(result) }
      .setErrorListener { error ->
        isInferenceInFlight.set(false)
        emitError(error.message ?: "Error en MediaPipe Hands")
      }
      .build()

    return HandLandmarker.createFromOptions(context, options)
  }

  private fun ensureLandmarker(): Boolean {
    if (handLandmarker != null) return true
    return try {
      handLandmarker = buildLandmarker(Delegate.GPU)
      Log.i(TAG, "HandLandmarker inicializado con delegado GPU")
      true
    } catch (gpuErr: Throwable) {
      Log.w(TAG, "Delegado GPU no disponible, usando CPU", gpuErr)
      try {
        handLandmarker = buildLandmarker(Delegate.CPU)
        Log.i(TAG, "HandLandmarker inicializado con delegado CPU")
        true
      } catch (cpuErr: Throwable) {
        Log.e(TAG, "No se pudo inicializar HandLandmarker", cpuErr)
        emitError("No se pudo iniciar la detección de manos en este dispositivo.")
        false
      }
    }
  }

  private fun startPipeline() {
    if (isDisposed.get()) return
    backgroundExecutor.execute {
      if (!ensureLandmarker()) return@execute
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

        val selector = if (isFrontCamera) {
          CameraSelector.DEFAULT_FRONT_CAMERA
        } else {
          CameraSelector.DEFAULT_BACK_CAMERA
        }

        provider.bindToLifecycle(lifecycleOwner, selector, preview, analyzer)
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

  @SuppressLint("UnsafeOptInUsageError")
  private fun analyzeFrame(imageProxy: ImageProxy) {
    try {
      if (isDisposed.get() || !isCameraActive) return
      val landmarker = handLandmarker ?: return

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
      if (rotationDegrees % 180 != 0) {
        analyzedUprightWidth = height
        analyzedUprightHeight = width
      } else {
        analyzedUprightWidth = width
        analyzedUprightHeight = height
      }

      val mpImage = BitmapImageBuilder(inputBitmap).build()
      val processingOptions = ImageProcessingOptions.builder()
        .setRotationDegrees(rotationDegrees)
        .build()

      inFlightStartedMs = nowMs
      isInferenceInFlight.set(true)
      try {
        landmarker.detectAsync(mpImage, processingOptions, nowMs)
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

    val shouldMirror = isFrontCamera && mirrorOutput
    val landmarksList = result.landmarks()
    val handednessList = result.handedness()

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
      val isRawLeft = rawHandedness.equals("Left", ignoreCase = true)
      val resolvedIsLeft = if (shouldMirror) !isRawLeft else isRawLeft
      handMap.putString("handedness", if (resolvedIsLeft) "Left" else "Right")

      val lms = landmarksList[i]
      val flat = FloatArray(lms.size * 2)
      val ptsArray = Arguments.createArray()
      for (j in lms.indices) {
        val lm = lms[j]
        val x = if (shouldMirror) 1.0 - lm.x().toDouble() else lm.x().toDouble()
        val y = lm.y().toDouble()
        flat[j * 2] = x.toFloat()
        flat[j * 2 + 1] = y.toFloat()

        val pt = Arguments.createMap()
        pt.putDouble("x", x)
        pt.putDouble("y", y)
        pt.putDouble("z", lm.z().toDouble())
        ptsArray.pushMap(pt)
      }
      flatHands.add(flat)
      handMap.putArray("landmarks", ptsArray)
      handsArray.pushMap(handMap)
    }

    skeletonOverlay.updateHands(flatHands, analyzedUprightWidth, analyzedUprightHeight)

    if (nowMs - lastResultTsMs < 16L) return
    lastResultTsMs = nowMs

    val payload = Arguments.createMap()
    payload.putArray("hands", handsArray)
    payload.putDouble("timestampMs", captureMs.toDouble())
    payload.putInt("frameWidth", analyzedUprightWidth)
    payload.putInt("frameHeight", analyzedUprightHeight)
    payload.putDouble("nativeLatencyMs", nativeLatencyMs.toDouble())

    val reactContext = context as? ReactContext ?: return
    reactContext.runOnUiQueueThread {
      if (!isDisposed.get()) {
        reactContext.getJSModule(RCTEventEmitter::class.java)
          .receiveEvent(id, "onHandsDetected", payload)
      }
    }
  }

  private fun emitError(message: String) {
    val reactContext = context as? ReactContext ?: return
    val payload = Arguments.createMap()
    payload.putString("message", message)
    reactContext.runOnUiQueueThread {
      if (!isDisposed.get()) {
        reactContext.getJSModule(RCTEventEmitter::class.java)
          .receiveEvent(id, "onCameraError", payload)
      }
    }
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
    }
  }

  fun dispose() {
    if (!isDisposed.compareAndSet(false, true)) return
    isCameraActive = false
    skeletonOverlay.clear()
    stopCamera()
    backgroundExecutor.execute {
      try {
        handLandmarker?.close()
      } catch (_: Throwable) {
        // Ignorar al cerrar
      } finally {
        handLandmarker = null
        recycleBitmaps()
      }
    }
    backgroundExecutor.shutdown()
  }

  override fun onDetachedFromWindow() {
    dispose()
    super.onDetachedFromWindow()
  }

  /**
   * Overlay nativo a 60 FPS que dibuja los 21 landmarks con la misma
   * proyección \`FILL_CENTER\` que \`PreviewView\`.
   */
  private class HandSkeletonOverlayView(context: Context) : View(context) {
    @Volatile private var handsSnapshot: List<FloatArray> = emptyList()
    @Volatile private var srcWidth = 360
    @Volatile private var srcHeight = 480
    @Volatile private var showLandmarks = true
    @Volatile private var confirmed = false
    private var loggedFirstDraw = false

    private val density = context.resources.displayMetrics.density
    private val tipRadius = 5f * density
    private val jointRadius = 3.5f * density

    private val linePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      strokeWidth = 2.5f * density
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

    fun setShowLandmarks(show: Boolean) {
      if (showLandmarks == show) return
      showLandmarks = show
      postInvalidate()
    }

    fun setConfirmed(isConfirmed: Boolean) {
      if (confirmed == isConfirmed) return
      confirmed = isConfirmed
      postInvalidate()
    }

    fun updateHands(hands: List<FloatArray>, imgW: Int, imgH: Int) {
      handsSnapshot = hands
      if (imgW > 0 && imgH > 0) {
        srcWidth = imgW
        srcHeight = imgH
      }
      postInvalidate()
    }

    fun clear() {
      if (handsSnapshot.isEmpty()) return
      handsSnapshot = emptyList()
      postInvalidate()
    }

    override fun onDraw(canvas: Canvas) {
      super.onDraw(canvas)
      if (!showLandmarks) return
      val snapshot = handsSnapshot
      if (snapshot.isEmpty() || width <= 0 || height <= 0) return
      if (!loggedFirstDraw) {
        loggedFirstDraw = true
        Log.d(TAG_OVERLAY, "Overlay dibujando: \${width}x\${height}, fuente \${srcWidth}x\${srcHeight}")
      }

      val imgW = srcWidth.toFloat().coerceAtLeast(1f)
      val imgH = srcHeight.toFloat().coerceAtLeast(1f)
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

    companion object {
      private const val TAG_OVERLAY = "EnSenasHandCamera"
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

  companion object {
    private const val TAG = "EnSenasHandCamera"
    private const val RING_SIZE = 3
    private const val INFLIGHT_TIMEOUT_MS = 350L
    private const val IDLE_AFTER_MS = 1200L
    private const val IDLE_INTERVAL_MS = 80L
  }
}
`;

const HAND_CAMERA_VIEW_MANAGER_KT = `package com.ensenas.lsn.camera

import com.facebook.react.common.MapBuilder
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

  override fun getExportedCustomDirectEventTypeConstants(): MutableMap<String, Any> {
    return MapBuilder.builder<String, Any>()
      .put("onHandsDetected", MapBuilder.of("registrationName", "onHandsDetected"))
      .put("onCameraError", MapBuilder.of("registrationName", "onCameraError"))
      .build()
      .toMutableMap()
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

      // 2. Copiar hand_landmarker.task a assets/models/ dentro de Android
      const srcTask = path.join(projectRoot, 'assets/models/hand_landmarker.task');
      if (fs.existsSync(srcTask)) {
        const dstAssets = path.join(platformRoot, 'app/src/main/assets/models');
        fs.mkdirSync(dstAssets, { recursive: true });
        fs.copyFileSync(srcTask, path.join(dstAssets, 'hand_landmarker.task'));
      }

      return cfg;
    },
  ]);

  return config;
}

module.exports = withEnSenasCamera;
