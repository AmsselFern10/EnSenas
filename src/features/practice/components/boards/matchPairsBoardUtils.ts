import {
  formatPairSummary,
  type MatchPairEntry,
  type MatchRoundType,
} from '../../engines/matchPairsEngine';
import type { CardSizeTier } from '../../hooks/useBoardViewport';

export const MISMATCH_HOLD_MS = 750;
export const HINT_HIGHLIGHT_MS = 1500;
export const LIVE_NOTICE_MS = 2200;

export const MIN_CARD_HEIGHT = 96;
export const LIVE_BANNER_HEIGHT = 54;

export type CardVisualState =
  | 'hidden'
  | 'selected'
  | 'mismatch'
  | 'matched'
  | 'timeout_revealed';

export interface GridLayoutGeometry {
  cols: number;
  rows: number;
  gap: number;
  maxBoardWidth: number;
  cardWidth: number;
  cardHeight: number;
  cardTier: CardSizeTier;
}

export function resolveGridColumns(
  totalCards: number,
  windowWidth: number,
  isWideLayout: boolean,
): { cols: number; rows: number } {
  const safeTotal = Math.max(2, totalCards);

  if (!isWideLayout) {
    const cols = 2;
    return {
      cols,
      rows: Math.ceil(safeTotal / cols),
    };
  }

  let cols: number;
  if (safeTotal <= 4) {
    // En tablet (portrait 8″) 2×2 ofrece cartas más grandes y legibles que 4×1
    cols = windowWidth >= 900 ? 4 : 2;
  } else if (safeTotal <= 6) {
    cols = 3;
  } else if (safeTotal <= 8) {
    cols = windowWidth >= 540 ? 4 : 3;
  } else {
    cols = windowWidth >= 680 ? 5 : 4;
  }

  return {
    cols,
    rows: Math.ceil(safeTotal / cols),
  };
}

export function getRoundInstruction(roundType: MatchRoundType): string {
  return roundType === 'media-media'
    ? 'Encuentra las dos señas iguales.'
    : 'Toca una seña y luego su palabra.';
}

export function buildMatchFoundMessage(pair: MatchPairEntry): string {
  return `Par encontrado: ${formatPairSummary(pair.labelTexts)}`;
}

