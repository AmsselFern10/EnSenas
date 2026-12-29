import React from 'react';
import {
  Platform,
  requireNativeComponent,
  StyleSheet,
  UIManager,
  View,
  type NativeSyntheticEvent,
  type ViewProps,
} from 'react-native';
import type { DetectedHand } from '@/ai/normalizer';

export interface HandsDetectedPayload {
  hands: DetectedHand[];
  /** Marca de tiempo de captura (uptime ms nativo). */
  timestampMs: number;
  /** Dimensiones del frame analizado ya en vertical (para canonizar el aspecto). */
  frameWidth?: number;
  frameHeight?: number;
  /** Latencia nativa captura→resultado en ms. */
  nativeLatencyMs?: number;
}

export interface CameraErrorPayload {
  message: string;
}

interface NativeHandCameraProps extends ViewProps {
  isActive: boolean;
  facing: 'front' | 'back';
  mirror: boolean;
  showLandmarks: boolean;
  confirmed: boolean;
  numHands: number;
  onHandsDetected?: (event: NativeSyntheticEvent<HandsDetectedPayload>) => void;
  onCameraError?: (event: NativeSyntheticEvent<CameraErrorPayload>) => void;
}

const NATIVE_VIEW_NAME = 'EnSenasHandCameraView';

export function isNativeHandCameraAvailable(): boolean {
  if (Platform.OS !== 'android') return false;
  try {
    return Boolean(UIManager.getViewManagerConfig?.(NATIVE_VIEW_NAME));
  } catch {
    return false;
  }
}

const NativeEnSenasHandCamera = isNativeHandCameraAvailable()
  ? requireNativeComponent<NativeHandCameraProps>(NATIVE_VIEW_NAME)
  : null;

export interface HandCameraViewProps extends ViewProps {
  isActive: boolean;
  facing?: 'front' | 'back';
  mirror?: boolean;
  showLandmarks?: boolean;
  confirmed?: boolean;
  numHands?: 1 | 2;
  onHandsDetected?: (payload: HandsDetectedPayload) => void;
  onCameraError?: (message: string) => void;
}

/**
 * Vista de cámara en vivo con MediaPipe Hand Landmarker en RAM.
 * Usa `numHands = 1` en modos unimanuales (Alfabeto/Deletreo) para activar ROI
 * tracking rápido en gama baja y `numHands = 2` solo en Números/bimanuales.
 * Si el binario nativo aún no ha sido recompilado, renderiza un contenedor
 * neutro sin lanzar excepciones.
 */
export function HandCameraView({
  isActive,
  facing = 'front',
  mirror = true,
  showLandmarks = true,
  confirmed = false,
  numHands = 2,
  onHandsDetected,
  onCameraError,
  style,
  ...rest
}: HandCameraViewProps) {
  if (!NativeEnSenasHandCamera) {
    return <View style={[styles.fallback, style]} {...rest} />;
  }

  return (
    <NativeEnSenasHandCamera
      style={[styles.native, style]}
      isActive={isActive}
      facing={facing}
      mirror={mirror}
      showLandmarks={showLandmarks}
      confirmed={confirmed}
      numHands={numHands}
      onHandsDetected={
        onHandsDetected
          ? (event) => onHandsDetected(event.nativeEvent)
          : undefined
      }
      onCameraError={
        onCameraError
          ? (event) => onCameraError(event.nativeEvent.message)
          : undefined
      }
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  native: {
    flex: 1,
  },
  fallback: {
    flex: 1,
  },
});
