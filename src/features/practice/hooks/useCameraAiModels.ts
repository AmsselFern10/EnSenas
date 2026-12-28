import { useEffect, useRef, useState } from 'react';
import {
  createFastTfliteRunner,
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

/**
 * Carga selectiva de modelos TFLite según modo/categoría y liberación al
 * salir o cambiar el plan. Mantiene las referencias sincrónicas que usa el
 * bucle de frames (`recognizerRef`, `modelVersionIdRef`) y expone el estado
 * de carga y la insignia de origen del modelo.
 */
export function useCameraAiModels({
  enabled,
  modelPlan,
  onInference,
  callbacks,
}: UseCameraAiModelsOptions) {
  const [modelsStatus, setModelsStatus] = useState<
    'loading' | 'ready' | 'unavailable'
  >('loading');
  const [modelBadge, setModelBadge] = useState<string | null>(null);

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
    };
    setModelsStatus('loading');
    callbacksRef.current.onLoadStart?.();

    const loadModels = async () => {
      const [staticResolved, dynamicResolved] = await Promise.all([
        aiModelsRepository.resolveModelForInference(plan.staticKind),
        plan.needsDynamic
          ? aiModelsRepository.resolveModelForInference('dynamic')
          : Promise.resolve(null),
      ]);

      const staticRunner = await createFastTfliteRunner({
        kind: plan.staticKind,
        source: resolveFastTfliteSource(plan.staticKind, staticResolved),
        labels: staticResolved.labels,
      });

      const dynamicRunner = dynamicResolved
        ? await createFastTfliteRunner({
            kind: 'dynamic',
            source: resolveFastTfliteSource('dynamic', dynamicResolved),
            labels: dynamicResolved.labels,
          })
        : undefined;

      if (cancelled) {
        staticRunner.dispose();
        dynamicRunner?.dispose();
        return;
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
      setModelsStatus(staticRunner.isReady ? 'ready' : 'unavailable');
      callbacksRef.current.onReady?.({
        recognizer,
        staticRunner,
        dynamicRunner,
        staticResolved,
      });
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
  }, [enabled, planDomain, planStaticKind, planNeedsDynamic, planActivityCode]);

  return {
    modelsStatus,
    modelBadge,
    recognizerRef,
    modelVersionIdRef,
    runnersRef,
  };
}
