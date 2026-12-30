import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import type { DetectedHand } from '@/ai/normalizer';
import { useAppTheme } from '@/ui/theme/ThemeProvider';

export const HAND_CONNECTIONS: readonly (readonly [number, number])[] = [
  // Pulgar
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  // Índice
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  // Medio
  [0, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  // Anular
  [0, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  // Meñique
  [0, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  // Puente palmar
  [5, 9],
  [9, 13],
  [13, 17],
];

export interface HandLandmarksOverlayProps {
  hands: readonly DetectedHand[];
  mirror: boolean;
  showLandmarks: boolean;
  showGhost: boolean;
  width: number;
  height: number;
  confirmed?: boolean;
}

/**
 * Dibuja los 21 landmarks de hasta 2 manos y opcionalmente una guía sutil de
 * encuadre (`camera_ghost_overlay`). Usa únicamente `react-native-svg`.
 */
export function HandLandmarksOverlay({
  hands,
  mirror,
  showLandmarks,
  showGhost,
  width,
  height,
  confirmed = false,
}: HandLandmarksOverlayProps) {
  const { colors } = useAppTheme();

  const shouldShowGhost = showGhost && hands.length === 0;
  const lineColor = confirmed ? colors.success : colors.primary;
  const jointColor = confirmed ? colors.success : colors.onHeader;

  const renderedHands = useMemo(() => {
    if (!showLandmarks || width <= 0 || height <= 0) return [];
    return hands.map((hand) =>
      hand.landmarks.map((lm) => ({
        x: (mirror ? 1 - lm.x : lm.x) * width,
        y: lm.y * height,
      })),
    );
  }, [hands, height, mirror, showLandmarks, width]);

  if (width <= 0 || height <= 0) return null;
  if (!shouldShowGhost && renderedHands.length === 0) return null;

  const cx = width * 0.5;
  const cy = height * 0.48;
  const guideW = Math.min(width * 0.62, 260);
  const guideH = Math.min(height * 0.42, 300);

  const guidePath = `M ${cx - guideW * 0.36} ${cy - guideH * 0.48}
                C ${cx - guideW * 0.52} ${cy - guideH * 0.48},
                  ${cx - guideW * 0.52} ${cy - guideH * 0.2},
                  ${cx - guideW * 0.52} ${cy - guideH * 0.1}
                L ${cx - guideW * 0.52} ${cy + guideH * 0.12}
                C ${cx - guideW * 0.52} ${cy + guideH * 0.34},
                  ${cx - guideW * 0.36} ${cy + guideH * 0.46},
                  ${cx - guideW * 0.16} ${cy + guideH * 0.46}
                L ${cx + guideW * 0.16} ${cy + guideH * 0.46}
                C ${cx + guideW * 0.36} ${cy + guideH * 0.46},
                  ${cx + guideW * 0.52} ${cy + guideH * 0.34},
                  ${cx + guideW * 0.52} ${cy + guideH * 0.12}
                L ${cx + guideW * 0.52} ${cy - guideH * 0.1}
                C ${cx + guideW * 0.52} ${cy - guideH * 0.2},
                  ${cx + guideW * 0.52} ${cy - guideH * 0.48},
                  ${cx + guideW * 0.36} ${cy - guideH * 0.48}`;

  const guideTransform = mirror
    ? `translate(${cx * 2}, 0) scale(-1, 1)`
    : undefined;

  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={width} height={height}>
        {shouldShowGhost ? (
          <>
            <Path
              d={guidePath}
              transform={guideTransform}
              fill="none"
              stroke="rgba(0, 0, 0, 0.45)"
              strokeWidth={5}
              strokeDasharray="10,8"
            />
            <Path
              d={guidePath}
              transform={guideTransform}
              fill="none"
              stroke={colors.onHeader}
              strokeWidth={2.5}
              strokeDasharray="10,8"
              opacity={0.85}
            />
          </>
        ) : null}

        {renderedHands.map((pts, handIdx) => (
          <React.Fragment key={`hand-${handIdx}`}>
            {HAND_CONNECTIONS.map(([a, b]) => {
              const pa = pts[a];
              const pb = pts[b];
              if (!pa || !pb) return null;
              return (
                <Line
                  key={`b-${handIdx}-${a}-${b}`}
                  x1={pa.x}
                  y1={pa.y}
                  x2={pb.x}
                  y2={pb.y}
                  stroke={lineColor}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  opacity={0.9}
                />
              );
            })}
            {pts.map((p, idx) => (
              <Circle
                key={`p-${handIdx}-${idx}`}
                cx={p.x}
                cy={p.y}
                r={idx === 0 || idx === 4 || idx === 8 || idx === 12 || idx === 16 || idx === 20 ? 5 : 3.5}
                fill={jointColor}
                stroke={lineColor}
                strokeWidth={1.5}
              />
            ))}
          </React.Fragment>
        ))}
      </Svg>
    </View>
  );
}
