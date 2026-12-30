import { useCallback, useMemo, useState } from 'react';
import { type LayoutChangeEvent, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SPACING } from '@/ui/tokens/spacing';

const HEADER_CHROME_ESTIMATE = 84;
const FOOTER_RESERVE_ESTIMATE = 168;
const TABLET_BREAKPOINT = 600;
const PHONE_MAX_BOARD_WIDTH = 460;
const TABLET_MAX_BOARD_WIDTH = 720;

export type CardSizeTier = 'compact' | 'normal' | 'wide';

export function getCardSizeTier(cardHeight: number): CardSizeTier {
  if (cardHeight < 92) return 'compact';
  if (cardHeight <= 125) return 'normal';
  return 'wide';
}

export interface BoardViewportResult {
  windowWidth: number;
  windowHeight: number;
  isWideLayout: boolean;
  isCompactHeight: boolean;
  gap: number;
  maxBoardWidth: number;
  measuredWidth: number;
  measuredGridWidth: number;
  measuredTopY: number;
  availableGridHeight: number;
  onContainerLayout: (event: LayoutChangeEvent) => void;
  onGridLayout: (event: LayoutChangeEvent) => void;
}

/**
 * Hook compartido para medir el espacio útil real en los tableros de 2.2 Juego Activo:
 * - Combina `useWindowDimensions()`, `useSafeAreaInsets()` y `onLayout`.
 * - Descuenta cabecera y reserva del pie formativo para evitar scroll forzado o solapamientos.
 */
export function useBoardViewport(isFeedbackPhase: boolean): BoardViewportResult {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [measuredContainerWidth, setMeasuredContainerWidth] = useState<
    number | null
  >(null);
  const [measuredGridWidth, setMeasuredGridWidth] = useState<number | null>(
    null,
  );
  const [measuredTopY, setMeasuredTopY] = useState<number>(112);

  const onContainerLayout = useCallback((event: LayoutChangeEvent) => {
    const nextW = Math.floor(event.nativeEvent.layout.width);
    if (nextW > 0) {
      setMeasuredContainerWidth((prev) => (prev === nextW ? prev : nextW));
    }
  }, []);

  const onGridLayout = useCallback((event: LayoutChangeEvent) => {
    const nextW = Math.floor(event.nativeEvent.layout.width);
    const nextY = Math.ceil(event.nativeEvent.layout.y);
    if (nextW > 0) {
      setMeasuredGridWidth((prev) => (prev === nextW ? prev : nextW));
    }
    if (nextY > 0) {
      setMeasuredTopY((prev) => (Math.abs(prev - nextY) > 2 ? nextY : prev));
    }
  }, []);

  return useMemo(() => {
    const isWideLayout =
      windowWidth >= TABLET_BREAKPOINT || windowWidth > windowHeight;
    const isCompactHeight =
      windowHeight < 680 || (windowWidth > windowHeight && windowHeight < 480);
    const gap = isCompactHeight ? SPACING.xs : SPACING.sm;
    const maxBoardWidth = isWideLayout
      ? TABLET_MAX_BOARD_WIDTH
      : PHONE_MAX_BOARD_WIDTH;

    const fallbackWidth = Math.max(
      180,
      Math.min(windowWidth - SPACING.lg * 2, maxBoardWidth),
    );
    const measuredWidth =
      measuredContainerWidth !== null && measuredContainerWidth > 0
        ? Math.min(measuredContainerWidth, maxBoardWidth)
        : fallbackWidth;
    const gridWidth =
      measuredGridWidth !== null && measuredGridWidth > 0
        ? Math.min(measuredGridWidth, maxBoardWidth)
        : measuredWidth;

    const headerHeightEstimate = insets.top + HEADER_CHROME_ESTIMATE;
    const bottomReserve = isFeedbackPhase
      ? FOOTER_RESERVE_ESTIMATE + Math.max(insets.bottom, SPACING.lg)
      : Math.max(insets.bottom, SPACING.lg);

    const availableGridHeight = Math.max(
      160,
      windowHeight -
        headerHeightEstimate -
        SPACING.md * 2 -
        measuredTopY -
        bottomReserve,
    );

    return {
      windowWidth,
      windowHeight,
      isWideLayout,
      isCompactHeight,
      gap,
      maxBoardWidth,
      measuredWidth,
      measuredGridWidth: gridWidth,
      measuredTopY,
      availableGridHeight,
      onContainerLayout,
      onGridLayout,
    };
  }, [
    insets.bottom,
    insets.top,
    isFeedbackPhase,
    measuredContainerWidth,
    measuredGridWidth,
    measuredTopY,
    onContainerLayout,
    onGridLayout,
    windowHeight,
    windowWidth,
  ]);
}
