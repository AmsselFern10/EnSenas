import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, ShieldCheck, WarningCircle } from 'phosphor-react-native';
import { useCameraPermission } from 'react-native-vision-camera';
import type { CameraPracticeMode } from '@/ai/contract';
import { canonicalizeHands, HandStreamResampler } from '@/ai/handStream';
import {
  canonGlosa,
  type LsnEngineState,
  type LsnMode,
  type LsnStepResult,
} from '@/ai/lsnGeometry';
import { PipelineMetrics } from '@/ai/pipelineMetrics';
import {
  TARGET_REPS_GOAL,
  TargetSignSession,
  type TargetSessionSnapshot,
} from '@/ai/targetSignSession';
import type { OfflineAttemptItem } from '@/data/sync/syncWorker';
import { resolveSignSiblings } from '@/features/dictionary/utils/signDetailMedia';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { usePracticeStore } from '@/store/usePracticeStore';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { useSessionStore } from '@/store/useSessionStore';
import { MetaChip } from '@/ui/components/MetaChip';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { resolveManaguaDateKey } from '@/utils/dates';
import { triggerSuccessHaptic } from '@/utils/haptics';
import { generateUuidV4 } from '@/utils/uuid';
import { CameraHudOverlay } from '../components/CameraHudOverlay';
import { ConfidenceProgressBar } from '../components/ConfidenceProgressBar';
import {
  HandCameraView,
  isNativeHandCameraAvailable,
  type HandsDetectedPayload,
} from '../components/HandCameraView';
import { HandLandmarksOverlay } from '../components/HandLandmarksOverlay';
import { SpellingBufferBar } from '../components/SpellingBufferBar';
import { TargetSignPanel } from '../components/TargetSignPanel';
import {
  useCameraAiModels,
  type CameraAiModelsReadyInfo,
} from '../hooks/useCameraAiModels';
import {
  formatCameraModeSubtitle,
  formatDisplayGlosa,
  normalizeGlosaForMatch,
  resolveCameraModelPlan,
  resolveEngineMode,
  resolveTargetKind,
} from '../utils/cameraSessionConfig';
import { getTargetGuidance } from '../utils/signGuidance';
import { buildCameraHref, resolveCameraAccess } from '../utils/preGameConfig';

export interface CameraPracticeScreenProps {
  mode?: string;
  categoryId?: string;
  senaId?: string;
  glosa?: string;
}

interface HudSnapshot {
  engineState: LsnEngineState;
  activeGlosa: string;
  confidence: number;
  progress: number;
  confirmedLabel: string | null;
  confirmedConfidence: number | null;
  spellingText: string;
}

const INITIAL_HUD: HudSnapshot = {
  engineState: 'SIN_MANO',
  activeGlosa: '',
  confidence: 0,
  progress: 0,
  confirmedLabel: null,
  confirmedConfidence: null,
  spellingText: '',
};

function getBlockedMessage(reason: string, mode: CameraPracticeMode): string {
  switch (reason) {
    case 'category_not_enabled':
      return mode === 'spelling'
        ? 'El deletreo con cámara requiere la categoría Alfabeto habilitada en el catálogo local.'
        : 'La práctica con cámara solo está habilitada para las 5 categorías oficiales: Alfabeto, Números, Familia y personas, Estados de ánimo y Saludos y normas de cortesía.';
    case 'category_no_camera_signs':
      return 'Esta categoría todavía no tiene señas activas habilitadas para cámara. Puedes practicar con los minijuegos sin cámara.';
    case 'category_not_found':
      return 'No encontramos la categoría solicitada en el catálogo local. Vuelve al Diccionario o a Práctica para elegir una opción disponible.';
    case 'sign_not_enabled':
    case 'sign_not_found':
      return 'Esta seña no está habilitada para práctica con cámara. Puedes consultarla en el Diccionario o practicarla en los minijuegos.';
    default:
      return 'No fue posible abrir esta práctica con cámara. Vuelve al Diccionario o a Práctica para continuar.';
  }
}

/**
 * Pantalla real de práctica con cámara en tiempo real (Fase 5):
 * - MediaPipe Hands (`numHands = 2`) nativo en RAM vía `EnSenasHandCameraView`.
 * - Modelos `.tflite` FP16 especializados vía `react-native-fast-tflite`.
 * - Máquina de estados `LsnRecognizer` 100 % offline en TypeScript.
 * - Registro de intentos con `version_modelo_id` en la cola offline.
 */
export function CameraPracticeScreen({
  mode,
  categoryId,
  senaId,
  glosa,
}: CameraPracticeScreenProps) {
  const { colors, borderWidth, scaleFont, hapticsEnabled, triggerSoundCue } =
    useAppTheme();
  const { hasPermission, canRequestPermission, requestPermission } =
    useCameraPermission();

  const senas = useDictionaryStore((s) => s.senas);
  const categorias = useDictionaryStore((s) => s.categorias);
  const hydrated = useDictionaryStore((s) => s.hydrated);
  const hydrateCatalog = useDictionaryStore((s) => s.hydrateCatalog);
  const preferences = usePreferencesStore((s) => s.preferences);
  const recordSession = usePracticeStore((s) => s.recordSession);
  const session = useSessionStore((s) => s.session);

  const [isFocused, setIsFocused] = useState(true);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [hasHands, setHasHands] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [targetUi, setTargetUi] = useState<TargetSessionSnapshot | null>(null);
  const [referenceOpen, setReferenceOpen] = useState(false);
  // Estado efímero local de la sesión de cámara: nunca sobrescribe el ajuste global de Perfil.
  const [sessionShowLandmarks, setSessionShowLandmarks] = useState(
    preferences.camera_show_landmarks,
  );

  useEffect(() => {
    setSessionShowLandmarks(preferences.camera_show_landmarks);
  }, [preferences.camera_show_landmarks]);

  const resamplerRef = useRef(new HandStreamResampler(30));
  const metricsRef = useRef(new PipelineMetrics());
  const targetSessionRef = useRef<TargetSignSession | null>(null);
  const engineModeRef = useRef<LsnMode>('AUTO');
  const sessionCompletedRef = useRef(false);
  const repsRef = useRef(0);
  const targetUiKeyRef = useRef('');
  const guidanceTipRef = useRef<string | null>(null);
  const lastMetricsLogRef = useRef(0);
  const lastLoggedRejectedTsRef = useRef(-Infinity);
  const lastLoggedIssueRef = useRef('');
  const multimedia = useDictionaryStore((s) => s.multimedia);

  const sessionStartedAtRef = useRef<number>(Date.now());
  const sessionIdRef = useRef<string>(generateUuidV4());
  const attemptsRef = useRef<OfflineAttemptItem[]>([]);
  const lastHudEmitRef = useRef<number>(0);
  const lastConfirmedClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const flushedRef = useRef<boolean>(false);

  const nativeCameraAvailable = useMemo(() => isNativeHandCameraAvailable(), []);

  useEffect(() => {
    if (!hydrated) {
      void hydrateCatalog().catch(() => {});
    }
  }, [hydrateCatalog, hydrated]);

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      setCameraError(null);
      return () => {
        setIsFocused(false);
      };
    }, []),
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      const active = next === 'active';
      setAppActive(active);
      if (active) {
        setCameraError(null);
      }
    });
    return () => sub.remove();
  }, []);

  const access = useMemo(
    () =>
      resolveCameraAccess({
        mode,
        categoryId,
        senaId,
        glosa,
        categorias,
        senas,
        hydrated,
      }),
    [categorias, categoryId, glosa, hydrated, mode, senaId, senas],
  );

  const modelPlan = useMemo(
    () =>
      access.allowed
        ? resolveCameraModelPlan(
            access.mode,
            access.category.nombre,
            access.mode === 'sign' && access.sign
              ? { glosa: access.sign.glosa, tipo: access.sign.tipo }
              : undefined,
          )
        : null,
    [access],
  );

  const categorySignsByGlosa = useMemo(() => {
    const map = new Map<string, string>();
    if (!access.allowed) return map;
    for (const s of senas) {
      if (s.activo && s.categoria_id === access.category.id) {
        map.set(normalizeGlosaForMatch(s.glosa), s.id);
      }
    }
    return map;
  }, [access, senas]);

  const flushPracticeSession = useCallback(() => {
    if (flushedRef.current || attemptsRef.current.length === 0 || !modelPlan || !access.allowed) {
      return;
    }
    const allAttempts = [...attemptsRef.current];
    attemptsRef.current = [];
    flushedRef.current = true;
    const nowIso = new Date().toISOString();
    const durationSeconds = Math.max(
      1,
      Math.min(7200, Math.round((Date.now() - sessionStartedAtRef.current) / 1000)),
    );
    const isAuth = session?.mode === 'auth' && !session.needsReauth;
    const MAX_ATTEMPTS_PER_SESSION = 200;
    for (let i = 0; i < allAttempts.length; i += MAX_ATTEMPTS_PER_SESSION) {
      const chunk = allAttempts.slice(i, i + MAX_ATTEMPTS_PER_SESSION);
      const chunkSessionId =
        i === 0 ? sessionIdRef.current : generateUuidV4();
      void recordSession(
        {
          id: chunkSessionId,
          tipo_actividad: modelPlan.activityCode,
          categoria_id: access.category.id,
          ocurrio_en: nowIso,
          fecha_local: resolveManaguaDateKey(nowIso),
          duracion_segundos: i === 0 ? durationSeconds : 0,
          con_temporizador: false,
          dispositivo_modelo: null,
          intentos: chunk,
        },
        isAuth,
      ).catch(() => {});
    }
    sessionIdRef.current = generateUuidV4();
    sessionStartedAtRef.current = Date.now();
  }, [access, modelPlan, recordSession, session?.mode, session?.needsReauth]);

  const flushPracticeSessionRef = useRef(flushPracticeSession);
  flushPracticeSessionRef.current = flushPracticeSession;

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      setAppActive(next === 'active');
      if (next === 'background' || next === 'inactive') {
        flushPracticeSessionRef.current();
      } else if (next === 'active') {
        flushedRef.current = false;
      }
    });
    return () => sub.remove();
  }, []);

  const handleModelsLoadStart = useCallback(() => {
    setCameraError(null);
    sessionStartedAtRef.current = Date.now();
    sessionIdRef.current = generateUuidV4();
    attemptsRef.current = [];
    flushedRef.current = false;
  }, []);

  const handleModelsReady = useCallback(
    ({ recognizer, staticRunner, dynamicRunner }: CameraAiModelsReadyInfo) => {
      resamplerRef.current.reset();
      metricsRef.current.reset();
      sessionCompletedRef.current = false;
      repsRef.current = 0;
      targetUiKeyRef.current = '';
      setReferenceOpen(false);

      recognizer.setHoldTimeMs(
        usePreferencesStore.getState().preferences.camera_hold_time_ms,
      );
      if (access.allowed && access.mode === 'sign') {
        // Filtro estricto de seña objetivo única + meta de repeticiones.
        const targetGlosa = canonGlosa(access.sign?.glosa ?? access.displayGlosa);
        const kind = resolveTargetKind(
          targetGlosa,
          staticRunner.labels,
          dynamicRunner?.labels ?? [],
        );
        engineModeRef.current = resolveEngineMode(kind);
        recognizer.setTarget(kind === 'unsupported' ? null : targetGlosa);
        const guidance = getTargetGuidance(targetGlosa, kind === 'dynamic');
        guidanceTipRef.current = guidance.generalTip;
        const currentHoldMs =
          usePreferencesStore.getState().preferences.camera_hold_time_ms;
        targetSessionRef.current = new TargetSignSession({
          targetGlosa,
          guidance,
          minRepGapS: currentHoldMs === 350 ? 0.5 : 0.9,
          unsupported: kind === 'unsupported',
        });
        setTargetUi({
          reps: 0,
          goal: TARGET_REPS_GOAL,
          completed: false,
          confusedWith: null,
          feedback:
            kind === 'unsupported'
              ? {
                  kind: 'unsupported',
                  tone: 'neutral',
                  message:
                    'Esta seña todavía no está en el modelo de cámara (disponible: Alfabeto y Números).',
                  tip: 'Puedes verla en el Diccionario y practicarla en los minijuegos.',
                }
              : {
                  kind: 'waiting_hand',
                  tone: 'neutral',
                  message: `Muestra tu mano para hacer «${targetGlosa}».`,
                  tip: guidance.generalTip,
                },
        });
      } else {
        engineModeRef.current = 'AUTO';
        targetSessionRef.current = null;
        guidanceTipRef.current = null;
        setTargetUi(null);
      }
    },
    [access],
  );

  const handleModelsCleanup = useCallback(() => {
    flushPracticeSession();
    if (lastConfirmedClearTimerRef.current) {
      clearTimeout(lastConfirmedClearTimerRef.current);
      lastConfirmedClearTimerRef.current = null;
    }
  }, [flushPracticeSession]);

  // Carga selectiva de modelos TFLite y liberación al salir/cambiar de plan.
  const {
    modelsStatus,
    modelsError,
    retryLoadModels,
    modelBadge,
    recognizerRef,
    modelVersionIdRef,
  } = useCameraAiModels({
    enabled: access.allowed && hasPermission && nativeCameraAvailable,
    modelPlan,
    onInference: (_kind, ms) => metricsRef.current.recordInference(ms),
    callbacks: {
      onLoadStart: handleModelsLoadStart,
      onReady: handleModelsReady,
      onCleanup: handleModelsCleanup,
    },
  });

  // Propaga en vivo el tiempo de confirmación elegido en Ajustes a los 3 modos.
  useEffect(() => {
    recognizerRef.current?.setHoldTimeMs(preferences.camera_hold_time_ms);
  }, [preferences.camera_hold_time_ms, recognizerRef]);

  // Panel de seña objetivo visible de inmediato (aún cargando o ante fallo de carga).
  const preparedTargetUi = useMemo<TargetSessionSnapshot | null>(() => {
    if (access.mode !== 'sign' || !access.allowed || !access.sign) return null;
    const preparingMessage =
      modelsStatus === 'error' || modelsStatus === 'unavailable'
        ? 'No se pudieron cargar los modelos'
        : 'Preparando modelos de reconocimiento…';
    return {
      reps: 0,
      goal: TARGET_REPS_GOAL,
      completed: false,
      confusedWith: null,
      feedback: {
        kind: 'waiting_hand',
        tone: modelsStatus === 'error' || modelsStatus === 'unavailable' ? 'adjust' : 'neutral',
        message: preparingMessage,
        tip: null,
      },
    };
  }, [access, modelsStatus]);
  const displayedTargetUi = targetUi ?? preparedTargetUi;

  const signSiblings = useMemo(() => {
    if (access.mode !== 'sign' || !access.allowed || !access.sign) return null;
    const currentSign = access.sign;
    const cameraPool = senas.filter(
      (s) =>
        s.activo &&
        s.categoria_id === currentSign.categoria_id &&
        s.soporta_camara === true,
    );
    return resolveSignSiblings(currentSign, senas, cameraPool);
  }, [access, senas]);

  const nextSign = useMemo(() => {
    if (!signSiblings?.nextSignId) return null;
    return senas.find((s) => s.id === signSiblings.nextSignId) ?? null;
  }, [senas, signSiblings]);

  const handleNextSign = useCallback(() => {
    if (access.allowed && access.mode === 'sign' && nextSign) {
      router.replace(
        buildCameraHref({
          mode: 'sign',
          senaId: nextSign.id,
          categoryId: nextSign.categoria_id,
          glosa: nextSign.glosa.trim().toUpperCase(),
        }) as Href,
      );
      return;
    }
    router.replace('/(tabs)/dictionary');
  }, [access, nextSign]);

  const handlePracticeAgain = useCallback(() => {
    const recognizer = recognizerRef.current;
    const targetSession = targetSessionRef.current;
    if (
      !recognizer ||
      !targetSession ||
      !access.allowed ||
      access.mode !== 'sign' ||
      !access.sign
    ) {
      return;
    }
    if (lastConfirmedClearTimerRef.current) {
      clearTimeout(lastConfirmedClearTimerRef.current);
      lastConfirmedClearTimerRef.current = null;
    }
    recognizer.reset(false);
    resamplerRef.current.reset();
    targetSession.reset();
    sessionCompletedRef.current = false;
    repsRef.current = 0;
    targetUiKeyRef.current = '';
    lastLoggedRejectedTsRef.current = -Infinity;
    lastLoggedIssueRef.current = '';
    setHud(INITIAL_HUD);
    setHasHands(false);
    setTargetUi({
      reps: 0,
      goal: TARGET_REPS_GOAL,
      completed: false,
      confusedWith: null,
      feedback: {
        kind: 'waiting_hand',
        tone: 'neutral',
        message: `Muestra tu mano para hacer «${targetSession.targetGlosa}».`,
        tip: guidanceTipRef.current,
      },
    });
  }, [access, recognizerRef]);

  const recordAttempt = useCallback(
    (glosa: string, confidence: number) => {
      if (!access.allowed) return;
      const matchedSignId =
        access.sign?.id ??
        categorySignsByGlosa.get(normalizeGlosaForMatch(glosa)) ??
        null;
      if (!matchedSignId) return;
      attemptsRef.current.push({
        id: generateUuidV4(),
        sena_id: matchedSignId,
        resultado: 'ACIERTO',
        tiempo_ms: Math.max(0, Math.round(Date.now() - sessionStartedAtRef.current)),
        confianza_ia: Number(confidence.toFixed(4)),
        version_modelo_id: modelVersionIdRef.current,
        ocurrio_en: new Date().toISOString(),
      });
      flushedRef.current = false;
      if (attemptsRef.current.length >= 200) {
        flushPracticeSessionRef.current();
      }
    },
    [access, categorySignsByGlosa],
  );

  const handleHandsDetected = useCallback(
    (payload: HandsDetectedPayload) => {
      const rawHands = Array.isArray(payload.hands) ? payload.hands : [];
      const recognizer = recognizerRef.current;
      if (!recognizer || !modelPlan || !access.allowed) {
        const nextHasHands = rawHands.length > 0;
        setHasHands((prev) => (prev === nextHasHands ? prev : nextHasHands));
        return;
      }

      const tsMs = Number.isFinite(payload.timestampMs)
        ? payload.timestampMs
        : Date.now();

      const metrics = metricsRef.current;
      metrics.recordFrame(tsMs, rawHands.length);
      metrics.recordNativeLatency(payload.nativeLatencyMs);
      if (__DEV__ && tsMs - lastMetricsLogRef.current >= 5000) {
        lastMetricsLogRef.current = tsMs;
        // eslint-disable-next-line no-console
        console.log('[EnSenasCam]', JSON.stringify(metrics.snapshot()));
      }

      const isSign = access.mode === 'sign';
      const session = targetSessionRef.current;
      // Al completar la meta (3 de 3) se pausa la inferencia hasta reiniciar.
      if (isSign && session && sessionCompletedRef.current) return;

      // 1) Aspecto canónico 4:3 (paridad geométrica con el corpus) y
      // 2) remuestreo a 30 Hz fijo (paridad temporal con el entrenamiento).
      const canonical = canonicalizeHands(
        rawHands,
        payload.frameWidth,
        payload.frameHeight,
      );
      const frames = resamplerRef.current.push(canonical, tsMs / 1000);
      if (frames.length === 0) return;

      const engineMode = engineModeRef.current;

      let confirmedLabel: string | null = null;
      let confirmedConfidence: number | null = null;
      let lastResult: LsnStepResult | null = null;
      let snapshot: TargetSessionSnapshot | null = null;

      for (const frame of frames) {
        if (isSign && session && sessionCompletedRef.current) break;
        const result = recognizer.processHands(
          frame.hands,
          modelPlan.domain,
          engineMode,
          frame.tsS,
        );
        lastResult = result;

        if (isSign && session) {
          const dinMatch =
            canonGlosa(result.dinTop) === session.targetGlosa ? result.dinConf : 0;
          snapshot = session.update({
            nowS: frame.tsS,
            result,
            handsCount: frame.hands.length,
            targetProb: Math.max(recognizer.targetProb, dinMatch),
            rejected: recognizer.lastRejected,
            lockedForTarget: recognizer.isStaticLocked(session.targetGlosa),
          });
          if (snapshot.reps > repsRef.current) {
            repsRef.current = snapshot.reps;
            confirmedLabel = session.targetGlosa;
            const hitConf = result.emittedEvent?.confidence ?? result.confidence;
            confirmedConfidence = hitConf;
            if (__DEV__) {
              // eslint-disable-next-line no-console
              console.log(
                '[EnSenasEval]',
                JSON.stringify({
                  event: 'HIT',
                  mode: 'sign',
                  target: session.targetGlosa,
                  predicted: session.targetGlosa,
                  confidence: Number(hitConf.toFixed(4)),
                  branch: result.emittedEvent?.branch ?? result.branch,
                  reps: snapshot.reps,
                }),
              );
            }
            triggerSuccessHaptic(hapticsEnabled);
            triggerSoundCue('success');
            recordAttempt(session.targetGlosa, hitConf);
          } else if (snapshot.reps < repsRef.current) {
            repsRef.current = snapshot.reps; // reinicio limpio por pérdida de mano
          }

          if (
            __DEV__ &&
            recognizer.lastRejected &&
            recognizer.lastRejected.ts > lastLoggedRejectedTsRef.current
          ) {
            lastLoggedRejectedTsRef.current = recognizer.lastRejected.ts;
            // eslint-disable-next-line no-console
            console.log(
              '[EnSenasEval]',
              JSON.stringify({
                event: 'REJECT',
                mode: 'sign',
                target: session.targetGlosa,
                predicted: recognizer.lastRejected.glosa,
                confidence: Number(recognizer.lastRejected.confidence.toFixed(4)),
              }),
            );
          }

          if (__DEV__) {
            const kind = snapshot.feedback.kind;
            const isIssue =
              kind === 'unstable_tracking' ||
              kind === 'hand_out_of_frame' ||
              kind === 'raise_hand' ||
              kind === 'need_motion' ||
              kind === 'reset_lost';
            if (isIssue && kind !== lastLoggedIssueRef.current) {
              lastLoggedIssueRef.current = kind;
              // eslint-disable-next-line no-console
              console.log(
                '[EnSenasEval]',
                JSON.stringify({
                  event: 'ISSUE',
                  mode: 'sign',
                  target: session.targetGlosa,
                  kind,
                }),
              );
            } else if (!isIssue) {
              lastLoggedIssueRef.current = '';
            }
          }

          if (snapshot.completed) {
            sessionCompletedRef.current = true;
            break;
          }
        } else if (result.emittedEvent) {
          confirmedLabel = result.emittedEvent.glosa;
          confirmedConfidence = result.emittedEvent.confidence;
          if (__DEV__) {
            // eslint-disable-next-line no-console
            console.log(
              '[EnSenasEval]',
              JSON.stringify({
                event: 'EMIT',
                mode: access.mode,
                predicted: result.emittedEvent.glosa,
                confidence: Number(result.emittedEvent.confidence.toFixed(4)),
                branch: result.emittedEvent.branch,
              }),
            );
          }
          triggerSuccessHaptic(hapticsEnabled);
          triggerSoundCue('success');
          recordAttempt(result.emittedEvent.glosa, result.emittedEvent.confidence);
        }
      }

      if (confirmedLabel !== null) {
        if (lastConfirmedClearTimerRef.current) {
          clearTimeout(lastConfirmedClearTimerRef.current);
        }
        lastConfirmedClearTimerRef.current = setTimeout(() => {
          setHud((prev) => ({
            ...prev,
            confirmedLabel: null,
            confirmedConfidence: null,
          }));
        }, 1400);
      }

      if (snapshot) {
        const key = `${snapshot.reps}|${snapshot.feedback.kind}|${snapshot.feedback.message}|${snapshot.feedback.tip ?? ''}`;
        if (key !== targetUiKeyRef.current) {
          targetUiKeyRef.current = key;
          setTargetUi(snapshot);
        }
      }

      // Throttle controlado para evitar re-renders excesivos en dispositivos económicos.
      const result = lastResult;
      if (!result) return;
      const shouldEmit =
        confirmedLabel !== null || tsMs - lastHudEmitRef.current >= 66;
      if (!shouldEmit) return;
      lastHudEmitRef.current = tsMs;

      const nextHasHands = rawHands.length > 0;
      setHasHands((prev) => (prev === nextHasHands ? prev : nextHasHands));

      const nextConf = Math.round(result.confidence * 100) / 100;
      const nextProgress = Math.round(result.progress * 100) / 100;
      const nextActiveGlosa = formatDisplayGlosa(result.activeGlosa);
      const nextSpelling =
        modelPlan.domain === 'DELETREO' ? recognizer.spelling.currentText : null;

      setHud((prev) => {
        const nextConfirmed = confirmedLabel ?? prev.confirmedLabel;
        const nextConfirmedConfidence =
          confirmedConfidence ?? prev.confirmedConfidence;
        const resolvedSpelling = nextSpelling ?? prev.spellingText;
        if (
          prev.engineState === result.state &&
          prev.activeGlosa === nextActiveGlosa &&
          Math.round(prev.confidence * 100) / 100 === nextConf &&
          Math.round(prev.progress * 100) / 100 === nextProgress &&
          prev.confirmedLabel === nextConfirmed &&
          prev.confirmedConfidence === nextConfirmedConfidence &&
          prev.spellingText === resolvedSpelling
        ) {
          return prev;
        }
        return {
          engineState: result.state,
          activeGlosa: nextActiveGlosa,
          confidence: result.confidence,
          progress: result.progress,
          confirmedLabel: nextConfirmed,
          confirmedConfidence: nextConfirmedConfidence,
          spellingText: resolvedSpelling,
        };
      });
    },
    [access, hapticsEnabled, modelPlan, recordAttempt, triggerSoundCue],
  );

  const handleBack = useCallback(() => {
    flushPracticeSession();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(
        access.mode === 'sign' ? '/(tabs)/dictionary' : '/(tabs)/practice',
      );
    }
  }, [access.mode, flushPracticeSession]);

  const handleToggleLandmarks = useCallback(() => {
    setSessionShowLandmarks((prev) => !prev);
  }, []);

  const handleViewportLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setViewport({ width, height });
  }, []);

  const handleSpellingSpace = useCallback(() => {
    const recognizer = recognizerRef.current;
    if (!recognizer) return;
    recognizer.spelling.addSpace();
    setHud((prev) => ({
      ...prev,
      spellingText: recognizer.spelling.currentText,
    }));
  }, []);

  const handleSpellingBackspace = useCallback(() => {
    const recognizer = recognizerRef.current;
    if (!recognizer) return;
    recognizer.spelling.deleteLast();
    setHud((prev) => ({
      ...prev,
      spellingText: recognizer.spelling.currentText,
    }));
  }, []);

  const handleSpellingClear = useCallback(() => {
    const recognizer = recognizerRef.current;
    if (!recognizer) return;
    recognizer.spelling.clear();
    setHud((prev) => ({ ...prev, spellingText: '' }));
  }, []);

  const displayGlosa = access.allowed
    ? formatDisplayGlosa(access.displayGlosa) || access.displayGlosa
    : access.mode === 'spelling'
      ? 'DELETREO LSN'
      : 'PRÁCTICA CON CÁMARA';
  const subtitle = access.allowed
    ? access.mode === 'category'
      ? formatCameraModeSubtitle('category')
      : access.category.nombre
    : formatCameraModeSubtitle(access.mode);

  const showLiveCamera =
    access.allowed && hasPermission && nativeCameraAvailable && !cameraError;
  const cameraActive = showLiveCamera && isFocused && appActive;

  // Estados de bloqueo, carga, permiso o compilación nativa pendiente.
  if (!access.allowed || !hasPermission || !nativeCameraAvailable) {
    const isChecking = !access.allowed && access.reason === 'loading';
    const needsPermission = access.allowed && !hasPermission;
    const needsRebuild = access.allowed && hasPermission && !nativeCameraAvailable;

    const heading = isChecking
      ? 'Verificando práctica con cámara…'
      : needsPermission
        ? 'Activa el permiso de cámara'
        : needsRebuild
          ? 'Recompila la app para activar la cámara IA'
          : 'Práctica con cámara no disponible';

    const description = isChecking
      ? 'Estamos cargando el catálogo local para confirmar las categorías y señas habilitadas.'
      : needsPermission
        ? 'Usamos la cámara únicamente en memoria para detectar tus señas de LSN sin grabar ni enviar video.'
        : needsRebuild
          ? 'Los modelos de reconocimiento ya están integrados, pero esta compilación aún no incluye el módulo nativo de cámara y MediaPipe Hands.'
          : getBlockedMessage(
              !access.allowed ? access.reason : 'not_enabled',
              access.mode,
            );

    return (
      <SafeAreaView
        style={[styles.screen, { backgroundColor: colors.cameraBackground }]}
        edges={['top', 'bottom', 'left', 'right']}
      >
        <StatusBar style="light" />
        <CameraHudOverlay
          title={displayGlosa}
          subtitle={subtitle}
          onBack={handleBack}
          showControls={false}
        />

        <ScrollView
          style={styles.stateScroll}
          contentContainerStyle={styles.stateContent}
          showsVerticalScrollIndicator={false}
        >
          <View
            style={[
              styles.iconCircle,
              {
                backgroundColor: colors.headerGlassBg,
                borderColor: colors.headerGlassBorder,
                borderWidth,
              },
            ]}
          >
            {needsPermission || isChecking ? (
              <Camera size={42} color={colors.onHeader} weight="duotone" />
            ) : (
              <WarningCircle size={42} color={colors.warning} weight="duotone" />
            )}
          </View>

          <MetaChip
            label={
              needsPermission
                ? 'Permiso requerido'
                : needsRebuild
                  ? 'Compilación nativa'
                  : 'Cámara LSN'
            }
          />

          <Text
            accessibilityRole="header"
            style={[
              styles.stateHeading,
              {
                color: colors.onHeader,
                fontSize: scaleFont(BASE_FONT_SIZES.h1Hero, 'h1'),
              },
            ]}
          >
            {heading}
          </Text>

          <Text
            style={[
              styles.stateDescription,
              {
                color: colors.headerSubtleText,
                fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
              },
            ]}
          >
            {description}
          </Text>

          <View
            style={[
              styles.privacyCard,
              {
                backgroundColor: colors.headerGlassBg,
                borderColor: colors.headerGlassBorder,
                borderWidth,
              },
            ]}
          >
            <ShieldCheck size={20} color={colors.headerStatusDot} weight="fill" />
            <Text
              style={[
                styles.privacyCardText,
                {
                  color: colors.onHeader,
                  fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                },
              ]}
            >
              Todo ocurre en memoria en tu teléfono. Nunca se graba ni envía video.
            </Text>
          </View>

          <View style={styles.stateActions}>
            {needsPermission ? (
              canRequestPermission ? (
                <PrimaryButton
                  label="Permitir cámara"
                  onPress={() => {
                    void requestPermission();
                  }}
                />
              ) : (
                <PrimaryButton
                  label="Abrir ajustes del teléfono"
                  onPress={() => {
                    void Linking.openSettings();
                  }}
                />
              )
            ) : null}
            <SecondaryButton label="Volver" onPress={handleBack} />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: colors.cameraBackground }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <StatusBar style="light" />
      <View style={styles.cameraContainer} onLayout={handleViewportLayout}>
        <HandCameraView
          style={StyleSheet.absoluteFill}
          isActive={cameraActive}
          facing={facing}
          mirror={facing === 'front' ? preferences.camera_mirror_mode : false}
          showLandmarks={sessionShowLandmarks}
          confirmed={Boolean(hud.confirmedLabel)}
          numHands={modelPlan?.numHands ?? 2}
          onHandsDetected={handleHandsDetected}
          onCameraError={(msg) => setCameraError(msg)}
        />

        {preferences.camera_ghost_overlay && !hasHands ? (
          <HandLandmarksOverlay
            hands={[]}
            mirror={facing === 'front' ? preferences.camera_mirror_mode : false}
            showLandmarks={false}
            showGhost
            width={viewport.width}
            height={viewport.height}
            confirmed={false}
          />
        ) : null}

        <CameraHudOverlay
          title={displayGlosa}
          subtitle={subtitle}
          modelSourceLabel={modelBadge}
          landmarksEnabled={sessionShowLandmarks}
          onBack={handleBack}
          onToggleLandmarks={handleToggleLandmarks}
          onToggleCamera={() => {
            setCameraError(null);
            setFacing((prev) => (prev === 'front' ? 'back' : 'front'));
          }}
        >
          {cameraError ? (
            <View style={styles.modelErrorBox}>
              <MultichannelFeedback tone="error" message={cameraError} />
              <SecondaryButton
                label="Reintentar cámara"
                onPress={() => setCameraError(null)}
              />
            </View>
          ) : modelsStatus === 'error' || modelsStatus === 'unavailable' ? (
            <View style={styles.modelErrorBox}>
              <MultichannelFeedback
                tone={modelsStatus === 'error' ? 'error' : 'warning'}
                message={
                  modelsError ??
                  'No se pudieron cargar los modelos de reconocimiento en este dispositivo.'
                }
              />
              {modelsStatus === 'error' ? (
                <SecondaryButton
                  label="Reintentar carga"
                  onPress={retryLoadModels}
                />
              ) : null}
            </View>
          ) : null}

          {access.mode === 'sign' && access.sign && displayedTargetUi ? (
            <TargetSignPanel
              snapshot={displayedTargetUi}
              glosa={access.sign.glosa}
              sign={access.sign}
              multimedia={multimedia}
              wifiOnly={Boolean(preferences.wifi_only_downloads)}
              referenceOpen={referenceOpen}
              onToggleReference={() => setReferenceOpen((v) => !v)}
              progress={
                displayedTargetUi.completed
                  ? 1
                  : displayedTargetUi.feedback.kind === 'holding' ||
                      displayedTargetUi.feedback.kind === 'rep_done'
                    ? hud.progress
                    : 0
              }
              holdTimeMs={preferences.camera_hold_time_ms}
              isLoadingModels={modelsStatus === 'loading'}
              nextActionLabel={
                nextSign ? 'Siguiente seña' : 'Volver al Diccionario'
              }
              onNextSign={handleNextSign}
              onPracticeAgain={handlePracticeAgain}
            />
          ) : null}

          {access.mode === 'spelling' ? (
            <SpellingBufferBar
              text={hud.spellingText}
              disabled={modelsStatus !== 'ready'}
              onSpace={handleSpellingSpace}
              onBackspace={handleSpellingBackspace}
              onClear={handleSpellingClear}
            />
          ) : null}

          {access.mode !== 'sign' ? (
            <ConfidenceProgressBar
              engineState={hud.engineState}
              activeGlosa={hud.activeGlosa}
              confidence={hud.confidence}
              progress={hud.progress}
              holdTimeMs={preferences.camera_hold_time_ms}
              targetGlosa={null}
              confirmedLabel={hud.confirmedLabel}
              confirmedConfidence={hud.confirmedConfidence}
              modelsStatus={modelsStatus}
            />
          ) : null}
        </CameraHudOverlay>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  cameraContainer: {
    flex: 1,
    position: 'relative',
  },
  stateScroll: {
    flex: 1,
  },
  stateContent: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    paddingHorizontal: SPACING.xl,
    paddingTop: 88,
    paddingBottom: SPACING.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  iconCircle: {
    width: 84,
    height: 84,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateHeading: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.hero,
  },
  stateDescription: {
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.body,
  },
  privacyCard: {
    width: '100%',
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 2,
  },
  privacyCardText: {
    flex: 1,
    fontFamily: FONT_FAMILY.medium,
    lineHeight: LINE_HEIGHTS.body,
  },
  stateActions: {
    width: '100%',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  modelErrorBox: {
    gap: SPACING.sm,
  },
});
