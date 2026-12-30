import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createFastTfliteRunner,
  DEFAULT_MODEL_LOAD_TIMEOUT_MS,
  resolveFastTfliteSource,
} from '@/ai/fastTfliteRunner';
import {
  createLsnRecognizerFromRunners,
  type LsnRecognizer,
} from '@/ai/frameProcessor';
import type { ModelKind, TfliteInferenceRunner } from '@/ai/tfliteRunner';
import {
  aiModelsRepository,
  type ResolvedAiModel,
} from '@/data/repositories/aiModelsRepository';
import {
  formatModelSourceBadge,
  type CameraModelPlan,
} from '@/features/practice/utils/cameraSessionConfig';

export type CameraModelsStatus = 'loading' | 'ready' | 'error' | 'unavailable';

export interface CameraAiModelsReadyInfo {
  recognizer: LsnRecognizer;
  staticRunner: TfliteInferenceRunner;
  dynamicRunner?: TfliteInferenceRunner;
  staticResolved: ResolvedAiModel;
}

export interface UseCameraAiModelsCallbacks {
  onLoadStart?: () => void;
  onReady?: (info: CameraAiModelsReadyInfo) => void;
  onCleanup?: () => void;
}

export interface UseCameraAiModelsOptions {
  enabled: boolean;
  modelPlan: CameraModelPlan | null;
  onInference?: (kind: ModelKind, latencyMs: number) => void;
  callbacks: UseCameraAiModelsCallbacks;
}

function formatModelLoadError(raw: string | null): string {
  if (raw && /tiempo agotado|timeout/i.test(raw)) {
    return 'La carga de los modelos tardó demasiado. Toca «Reintentar carga» para intentarlo de nuevo.';
  }
  return 'No se pudieron cargar los modelos de reconocimiento en este dispositivo.';
}

/**
 * Carga selectiva de modelos TFLite según modo/categoría y liberación al
 * salir o cambiar el plan. Incluye timeout, manejo de errores y reintento
 * para evitar que la cámara quede bloqueada indefinidamente en «loading».
 */
export function useCameraAiModels({
  enabled,
  modelPlan,
  onInference,
  callbacks,
}: UseCameraAiModelsOptions) {
  const [modelsStatus, setModelsStatus] = useState<CameraModelsStatus>('loading');
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [modelBadge, setModelBadge] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const recognizerRef = useRef<LsnRecognizer | null>(null);
  const runnersRef = useRef<TfliteInferenceRunner[]>([]);
  const modelVersionIdRef = useRef<string | null>(null);
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;
  const onInferenceRef = useRef(onInference);
  onInferenceRef.current = onInference;

  const planDomain = modelPlan?.domain ?? null;
  const planStaticKind = modelPlan?.staticKind ?? null;
  const planNeedsDynamic = modelPlan?.needsDynamic ?? false;
  const planActivityCode = modelPlan?.activityCode ?? null;
  const planNumHands: 1 | 2 = modelPlan?.numHands ?? 2;

  const retryLoadModels = useCallback(() => {
    setRetryTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (
      !enabled ||
      !planDomain ||
      !planStaticKind ||
      !planActivityCode
    ) {
      return;
    }

    let cancelled = false;
    const plan: CameraModelPlan = {
      domain: planDomain,
      staticKind: planStaticKind,
      needsDynamic: planNeedsDynamic,
      activityCode: planActivityCode,
      numHands: planNumHands,
    };
    setModelsStatus('loading');
    setModelsError(null);
    callbacksRef.current.onLoadStart?.();

    const loadModels = async () => {
      try {
        const [staticResolved, dynamicResolved] = await Promise.all([
          aiModelsRepository.resolveModelForInference(plan.staticKind),
          plan.needsDynamic
            ? aiModelsRepository.resolveModelForInference('dynamic')
            : Promise.resolve(null),
        ]);

        if (cancelled) return;

        let staticLoadError: string | null = null;
        let dynamicLoadError: string | null = null;

        const [staticRunner, dynamicRunner] = await Promise.all([
          createFastTfliteRunner({
            kind: plan.staticKind,
            source: resolveFastTfliteSource(plan.staticKind, staticResolved),
            labels: staticResolved.labels,
            timeoutMs: DEFAULT_MODEL_LOAD_TIMEOUT_MS,
            onError: (msg) => {
              staticLoadError = msg;
            },
          }),
          dynamicResolved
            ? createFastTfliteRunner({
                kind: 'dynamic',
                source: resolveFastTfliteSource('dynamic', dynamicResolved),
                labels: dynamicResolved.labels,
                timeoutMs: DEFAULT_MODEL_LOAD_TIMEOUT_MS,
                onError: (msg) => {
                  dynamicLoadError = msg;
                },
              })
            : Promise.resolve(undefined),
        ]);

        if (cancelled) {
          staticRunner.dispose();
          dynamicRunner?.dispose();
          return;
        }

        if (!staticRunner.isReady) {
          staticRunner.dispose();
          dynamicRunner?.dispose();
          setModelBadge(null);
          if (staticResolved.source === 'unavailable') {
            setModelsError(null);
            setModelsStatus('unavailable');
          } else {
            setModelsError(formatModelLoadError(staticLoadError));
            setModelsStatus('error');
          }
          return;
        }

        if (dynamicLoadError && __DEV__) {
          // eslint-disable-next-line no-console
          console.warn('[useCameraAiModels] Dinámico no disponible:', dynamicLoadError);
        }

        const loadedRunners: TfliteInferenceRunner[] = [staticRunner];
        if (dynamicRunner) loadedRunners.push(dynamicRunner);
        runnersRef.current = loadedRunners;
        modelVersionIdRef.current = staticResolved.versionId;

        const recognizer = createLsnRecognizerFromRunners({
          staticAlphabetRunner:
            plan.staticKind === 'static_alphabet' ? staticRunner : undefined,
          staticNumbersRunner:
            plan.staticKind === 'static_numbers' ? staticRunner : undefined,
          dynamicRunner,
          onInference: (kind, ms) => onInferenceRef.current?.(kind, ms),
        });
        recognizerRef.current = recognizer;

        setModelBadge(formatModelSourceBadge(staticResolved.source));
        setModelsError(null);
        setModelsStatus('ready');
        callbacksRef.current.onReady?.({
          recognizer,
          staticRunner,
          dynamicRunner,
          staticResolved,
        });
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : null;
        if (__DEV__) {
          // eslint-disable-next-line no-console
          console.warn('[useCameraAiModels] Fallo inesperado al cargar modelos:', err);
        }
        setModelBadge(null);
        setModelsError(formatModelLoadError(msg));
        setModelsStatus('error');
      }
    };

    void loadModels();

    return () => {
      cancelled = true;
      callbacksRef.current.onCleanup?.();
      recognizerRef.current = null;
      for (const runner of runnersRef.current) {
        runner.dispose();
      }
      runnersRef.current = [];
    };
  }, [
    enabled,
    planDomain,
    planStaticKind,
    planNeedsDynamic,
    planActivityCode,
    planNumHands,
    retryTick,
  ]);

  return {
    modelsStatus,
    modelsError,
    retryLoadModels,
    modelBadge,
    recognizerRef,
    modelVersionIdRef,
    runnersRef,
  };
}
