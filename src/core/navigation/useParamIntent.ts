import { useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';

export interface UseParamIntentOptions<TValue> {
  /** Firma determinista que identifica el intent; `''` indica ausencia de parámetros. */
  signature: string;
  /** Parámetros a limpiar mediante `router.setParams` tras consumir el intent. */
  clearParams: Parameters<typeof router.setParams>[0];
  /** Calcula el valor de estado que se pasará a la pantalla destino. */
  resolveValue: () => TValue;
}

export interface ParamIntentState<TValue> {
  key: number;
  value: TValue;
}

/**
 * Consume parámetros de navegación en rutas de pestañas una sola vez,
 * incrementando `key` únicamente cuando cambia la firma del intent y
 * limpiando los query params para evitar reprocesamiento al volver a la pestaña.
 */
export function useParamIntent<TValue>({
  signature,
  clearParams,
  resolveValue,
}: UseParamIntentOptions<TValue>): ParamIntentState<TValue> {
  const [intent, setIntent] = useState<ParamIntentState<TValue>>(() => ({
    key: 0,
    value: resolveValue(),
  }));
  const lastSignatureRef = useRef<string>(signature);
  const resolveValueRef = useRef(resolveValue);
  const clearParamsRef = useRef(clearParams);
  resolveValueRef.current = resolveValue;
  clearParamsRef.current = clearParams;

  useEffect(() => {
    if (!signature) {
      lastSignatureRef.current = '';
      return;
    }
    if (signature !== lastSignatureRef.current) {
      lastSignatureRef.current = signature;
      setIntent((prev) => ({
        key: prev.key + 1,
        value: resolveValueRef.current(),
      }));
    }
    if (typeof router.setParams === 'function') {
      router.setParams(clearParamsRef.current);
    }
  }, [signature]);

  return intent;
}
