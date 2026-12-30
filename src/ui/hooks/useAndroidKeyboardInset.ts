import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, type LayoutChangeEvent, Platform } from 'react-native';

export interface UseAndroidKeyboardInsetOptions {
  /** Activa los listeners solo mientras la pantalla o modal esté visible. */
  enabled?: boolean;
  /** Inset inferior de safe area ya aplicado al contenedor (para no duplicarlo). */
  bottomInset?: number;
  /**
   * En Android un `<Modal statusBarTranslucent>` nunca recibe `adjustResize`,
   * por lo que siempre debe aplicarse la altura completa del teclado.
   */
  isModal?: boolean;
}

export interface UseAndroidKeyboardInsetResult {
  keyboardBottomInset: number;
  keyboardVisible: boolean;
  onContainerLayout: ((event: LayoutChangeEvent) => void) | undefined;
}

/**
 * Calcula de forma segura el relleno inferior necesario en Android cuando el
 * teclado está abierto (especialmente con `edgeToEdgeEnabled=true` y en modales
 * translúcidos donde `windowSoftInputMode="adjustResize"` no encoge la ventana).
 */
export function useAndroidKeyboardInset(
  options: UseAndroidKeyboardInsetOptions = {},
): UseAndroidKeyboardInsetResult {
  const { enabled = true, bottomInset = 0, isModal = false } = options;
  const active = Platform.OS === 'android' && enabled;

  const [rawKeyboardHeight, setRawKeyboardHeight] = useState(0);
  const [containerHeight, setContainerHeight] = useState(0);
  const baselineHeightRef = useRef(0);

  useEffect(() => {
    if (!active) {
      setRawKeyboardHeight(0);
      return undefined;
    }
    if (!Keyboard || typeof Keyboard.addListener !== 'function') {
      return undefined;
    }

    const showSub = Keyboard.addListener('keyboardDidShow', (event) => {
      const nextHeight = event?.endCoordinates?.height;
      setRawKeyboardHeight(
        typeof nextHeight === 'number' && Number.isFinite(nextHeight) && nextHeight > 0
          ? nextHeight
          : 0,
      );
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setRawKeyboardHeight(0);
    });

    return () => {
      showSub?.remove?.();
      hideSub?.remove?.();
    };
  }, [active]);

  const onContainerLayout = useCallback(
    (event: LayoutChangeEvent) => {
      if (!active) return;
      const nextH = event?.nativeEvent?.layout?.height ?? 0;
      if (!Number.isFinite(nextH) || nextH <= 0) return;
      setContainerHeight(nextH);
      if (rawKeyboardHeight === 0) {
        baselineHeightRef.current = Math.max(baselineHeightRef.current, nextH);
      }
    },
    [active, rawKeyboardHeight],
  );

  if (!active || rawKeyboardHeight <= 0) {
    return {
      keyboardBottomInset: 0,
      keyboardVisible: false,
      onContainerLayout: active ? onContainerLayout : undefined,
    };
  }

  if (isModal) {
    return {
      keyboardBottomInset: rawKeyboardHeight,
      keyboardVisible: true,
      onContainerLayout,
    };
  }

  const baseline = baselineHeightRef.current;
  const alreadyShrunk =
    baseline > 0 && containerHeight > 0
      ? Math.max(0, baseline - containerHeight)
      : 0;
  const safeBottom =
    Number.isFinite(bottomInset) && bottomInset > 0 ? bottomInset : 0;

  return {
    keyboardBottomInset: Math.max(0, rawKeyboardHeight - alreadyShrunk - safeBottom),
    keyboardVisible: true,
    onContainerLayout,
  };
}
