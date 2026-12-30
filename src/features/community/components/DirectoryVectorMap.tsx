import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path, Polygon } from 'react-native-svg';
import { Crosshair, Minus, Plus } from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { MOTION_DURATION, MOTION_EASING } from '@/ui/tokens/motion';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';
import {
  type GeoPoint,
  LAKE_MANAGUA_GEO,
  LAKE_NICARAGUA_GEO,
  NICARAGUA_MAP_LABELS_GEO,
  NICARAGUA_OUTLINE_GEO,
  NICARAGUA_REGION_LINES_GEO,
  PACIFIC_HIGHWAY_GEO,
} from '../constants/directoryChannels';
import {
  buildMapSpiderfyOffsets,
  clampMapTransform,
  clusterNearbyMapPins,
  computeMapClusterFocus,
  computeMapFitFrame,
  type DirectoryInstitutionWithDistance,
  formatDirectoryLocation,
  getDirectoryTypeLabel,
  isWithinNicaraguaBounds,
  type MapFitFrame,
  type MapPinCluster,
  type MapSpiderfyOffset,
  type MapTransform,
  MAP_CLUSTER_RADIUS_PX,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  MAP_PIN_HIT_SIZE,
  MAP_SPIDERFY_RADIUS_PX,
  MAP_ZOOM_STEP,
  type PositionedMapPin,
  projectGeoToViewport,
} from '../utils/directoryMap';
import {
  DirectoryTypeIcon,
  getDirectoryTypeColors,
} from './DirectoryTypeIcon';

const LABEL_TIER_1_MIN_ZOOM = 1.35;
const LABEL_TIER_2_MIN_ZOOM = 2.15;
const MAP_BOTTOM_CONTROLS_INSET = 68;
const MAP_EDGE_PADDING = 16;
const LABEL_OFFSET_BELOW_PIN_PX = 25;
const LABEL_HEIGHT_PX = 18;
const BUBBLE_COLLISION_RADIUS_PX = 24;

function geoPointsToViewportPolygon(
  points: readonly GeoPoint[],
  frame: MapFitFrame,
): string {
  return points
    .map((pt) => {
      const projected = projectGeoToViewport(pt.lat, pt.lng, frame);
      return `${projected.x.toFixed(1)},${projected.y.toFixed(1)}`;
    })
    .join(' ');
}

function geoPointsToViewportPath(
  points: readonly GeoPoint[],
  frame: MapFitFrame,
): string {
  return points
    .map((pt, index) => {
      const projected = projectGeoToViewport(pt.lat, pt.lng, frame);
      return `${index === 0 ? 'M' : 'L'}${projected.x.toFixed(1)},${projected.y.toFixed(1)}`;
    })
    .join(' ');
}

interface MapBaseSvgProps {
  frame: MapFitFrame;
  landFill: string;
  landStroke: string;
  regionStroke: string;
  waterFill: string;
  waterStroke: string;
  corridorStroke: string;
}

const MapBaseSvg = memo(function MapBaseSvg({
  frame,
  landFill,
  landStroke,
  regionStroke,
  waterFill,
  waterStroke,
  corridorStroke,
}: MapBaseSvgProps) {
  const shapes = useMemo(
    () => ({
      country: geoPointsToViewportPolygon(NICARAGUA_OUTLINE_GEO, frame),
      lakeManagua: geoPointsToViewportPolygon(LAKE_MANAGUA_GEO, frame),
      lakeNicaragua: geoPointsToViewportPolygon(LAKE_NICARAGUA_GEO, frame),
      corridor: geoPointsToViewportPath(PACIFIC_HIGHWAY_GEO, frame),
      regionLines: NICARAGUA_REGION_LINES_GEO.map((line) =>
        geoPointsToViewportPath(line, frame),
      ),
    }),
    [frame],
  );

  return (
    <Svg
      width={frame.viewportWidth}
      height={frame.viewportHeight}
      viewBox={`0 0 ${frame.viewportWidth} ${frame.viewportHeight}`}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Polygon
        points={shapes.country}
        fill={landFill}
        stroke={landStroke}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      {shapes.regionLines.map((d, index) => (
        <Path
          key={`reg-${index}`}
          d={d}
          fill="none"
          stroke={regionStroke}
          strokeWidth={0.9}
          strokeDasharray="3 3"
          strokeLinejoin="round"
        />
      ))}
      <Polygon
        points={shapes.lakeManagua}
        fill={waterFill}
        stroke={waterStroke}
        strokeWidth={1}
        strokeLinejoin="round"
      />
      <Polygon
        points={shapes.lakeNicaragua}
        fill={waterFill}
        stroke={waterStroke}
        strokeWidth={1}
        strokeLinejoin="round"
      />
      <Path
        d={shapes.corridor}
        fill="none"
        stroke={corridorStroke}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
});

interface MapGeoLabelProps {
  label: string;
  baseX: number;
  baseY: number;
  viewportWidth: number;
  viewportHeight: number;
  zoom: SharedValue<number>;
  panX: SharedValue<number>;
  panY: SharedValue<number>;
}

const MapGeoLabel = memo(function MapGeoLabel({
  label,
  baseX,
  baseY,
  viewportWidth,
  viewportHeight,
  zoom,
  panX,
  panY,
}: MapGeoLabelProps) {
  const { colors, scaleFont } = useAppTheme();
  const fontSize = Math.min(13, scaleFont(BASE_FONT_SIZES.label - 1, 'label'));
  const lineHeight = getLineHeightForFontSize(fontSize, 1.2);

  const animatedPositionStyle = useAnimatedStyle(() => {
    const screenX =
      (baseX - viewportWidth / 2) * zoom.value + viewportWidth / 2 + panX.value;
    const screenY =
      (baseY - viewportHeight / 2) * zoom.value + viewportHeight / 2 + panY.value;
    return {
      transform: [
        { translateX: screenX - 44 },
        { translateY: screenY + LABEL_OFFSET_BELOW_PIN_PX },
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.geoLabelWrap, animatedPositionStyle]}
    >
      <Text
        numberOfLines={1}
        style={[
          styles.geoLabelText,
          {
            color: colors.textSecondary,
            backgroundColor: colors.surface,
            fontSize,
            lineHeight,
          },
        ]}
      >
        {label}
      </Text>
    </Animated.View>
  );
});

interface DirectoryVectorMapProps {
  items: readonly DirectoryInstitutionWithDistance[];
  selectedId: string | null;
  onSelectInstitution: (id: string) => void;
  onClearSelection?: () => void;
  bottomControlsOffset?: number;
  /** Altura reservada por una hoja inferior abierta al centrar un pin seleccionado. */
  focusBottomInset?: number;
}

interface MapPinMarkerProps {
  item: DirectoryInstitutionWithDistance;
  baseX: number;
  baseY: number;
  viewportWidth: number;
  viewportHeight: number;
  zoom: SharedValue<number>;
  panX: SharedValue<number>;
  panY: SharedValue<number>;
  offsetX?: number;
  offsetY?: number;
  selected: boolean;
  onPress: (id: string) => void;
}

const MapPinMarker = memo(function MapPinMarker({
  item,
  baseX,
  baseY,
  viewportWidth,
  viewportHeight,
  zoom,
  panX,
  panY,
  offsetX = 0,
  offsetY = 0,
  selected,
  onPress,
}: MapPinMarkerProps) {
  const { colors, borderWidth, triggerSelectionHaptic } = useAppTheme();
  const [focused, setFocused] = useState(false);

  const animatedPositionStyle = useAnimatedStyle(() => {
    const screenX =
      (baseX - viewportWidth / 2) * zoom.value +
      viewportWidth / 2 +
      panX.value +
      offsetX;
    const screenY =
      (baseY - viewportHeight / 2) * zoom.value +
      viewportHeight / 2 +
      panY.value +
      offsetY;
    return {
      transform: [
        { translateX: screenX - MAP_PIN_HIT_SIZE / 2 },
        { translateY: screenY - MAP_PIN_HIT_SIZE / 2 },
        { scale: selected ? 1.08 : 1 },
      ],
    };
  });

  const inst = item.institution;
  const locationLabel = formatDirectoryLocation(
    inst.municipio,
    inst.departamento,
  );
  const { accent: accentColor, soft: softColor } = getDirectoryTypeColors(
    inst.tipo,
    colors,
  );

  return (
    <Animated.View
      style={[
        styles.pinWrapper,
        {
          width: MAP_PIN_HIT_SIZE,
          height: MAP_PIN_HIT_SIZE,
          zIndex: selected ? 8 : 4,
        },
        animatedPositionStyle,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={`${inst.nombre}, ${getDirectoryTypeLabel(inst.tipo)}${locationLabel ? ` en ${locationLabel}` : ''}${item.isNearest && item.distanceLabel ? `, más cercana, ${item.distanceLabel}` : ''}`}
        accessibilityHint="Abre el detalle de esta institución"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPress={() => {
          triggerSelectionHaptic();
          onPress(inst.id);
        }}
        style={styles.pinPressable}
      >
        {selected ? (
          <View
            pointerEvents="none"
            style={[
              styles.selectedRing,
              {
                borderColor: accentColor,
                backgroundColor: softColor,
              },
            ]}
          />
        ) : null}
        <View
          style={[
            styles.pinBubble,
            {
              backgroundColor: selected ? accentColor : softColor,
              borderColor: focused
                ? colors.textPrimary
                : selected
                  ? colors.surface
                  : accentColor,
              borderWidth: focused || selected ? Math.max(borderWidth, 2) : Math.max(borderWidth, 1.5),
            },
          ]}
        >
          <DirectoryTypeIcon
            tipo={inst.tipo}
            color={selected ? colors.onPrimary : accentColor}
            size={18}
            weight="fill"
          />
        </View>
      </Pressable>
    </Animated.View>
  );
});

interface MapClusterMarkerProps {
  cluster: MapPinCluster;
  baseX: number;
  baseY: number;
  viewportWidth: number;
  viewportHeight: number;
  zoom: SharedValue<number>;
  panX: SharedValue<number>;
  panY: SharedValue<number>;
  onPress: (cluster: MapPinCluster) => void;
}

const MapClusterMarker = memo(function MapClusterMarker({
  cluster,
  baseX,
  baseY,
  viewportWidth,
  viewportHeight,
  zoom,
  panX,
  panY,
  onPress,
}: MapClusterMarkerProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [focused, setFocused] = useState(false);
  const count = cluster.items.length;

  const animatedPositionStyle = useAnimatedStyle(() => {
    const screenX =
      (baseX - viewportWidth / 2) * zoom.value +
      viewportWidth / 2 +
      panX.value;
    const screenY =
      (baseY - viewportHeight / 2) * zoom.value +
      viewportHeight / 2 +
      panY.value;
    return {
      transform: [
        { translateX: screenX - MAP_PIN_HIT_SIZE / 2 },
        { translateY: screenY - MAP_PIN_HIT_SIZE / 2 },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        styles.pinWrapper,
        {
          width: MAP_PIN_HIT_SIZE,
          height: MAP_PIN_HIT_SIZE,
          zIndex: 5,
        },
        animatedPositionStyle,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Grupo de ${count} instituciones cercanas. Toca para acercar o separar.`}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPress={() => {
          triggerSelectionHaptic();
          onPress(cluster);
        }}
        style={styles.pinPressable}
      >
        <View
          style={[
            styles.clusterBubble,
            {
              backgroundColor: colors.primary,
              borderColor: focused ? colors.textPrimary : colors.surface,
              borderWidth: focused
                ? Math.max(borderWidth, 2)
                : Math.max(borderWidth, 1.5),
            },
          ]}
        >
          <Text
            style={[
              styles.clusterCount,
              {
                color: colors.onPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              },
            ]}
          >
            {String(count)}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
});

interface SpiderfyState {
  clusterId: string;
  offsets: Record<string, MapSpiderfyOffset>;
}

/**
 * Mapa vectorial local de Nicaragua (100 % offline):
 * - Encuadre dinámico fit-to-bounds según dimensiones reales del contenedor.
 * - Paneo y pinch-to-zoom nativos con SharedValues (sin re-renderizar SVG por frame).
 * - Orientación geográfica progresiva (LOD) con líneas regionales y etiquetas por zoom.
 * - Pines y controles táctiles constantes de 48 × 48 dp.
 */
export const DirectoryVectorMap = memo(function DirectoryVectorMap({
  items,
  selectedId,
  onSelectInstitution,
  onClearSelection,
  bottomControlsOffset = 0,
  focusBottomInset = 0,
}: DirectoryVectorMapProps) {
  const { colors, borderWidth, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();

  const [viewportSize, setViewportSize] = useState({ width: 328, height: 420 });
  const [transform, setTransform] = useState<MapTransform>({
    zoom: 1,
    panX: 0,
    panY: 0,
  });
  const [focusedControl, setFocusedControl] = useState<string | null>(null);
  const [spiderfy, setSpiderfy] = useState<SpiderfyState | null>(null);

  const viewportWidth = viewportSize.width;
  const viewportHeight = viewportSize.height;

  const zoomSv = useSharedValue<number>(1);
  const panXSv = useSharedValue<number>(0);
  const panYSv = useSharedValue<number>(0);

  const transformRef = useRef<MapTransform>(transform);
  transformRef.current = transform;
  const panOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pinchStartRef = useRef<{ distance: number; zoom: number } | null>(null);

  const applyTransform = useCallback(
    (next: MapTransform, animate: boolean) => {
      const clamped = clampMapTransform(
        next,
        viewportWidth,
        viewportHeight,
        focusBottomInset,
      );
      setSpiderfy(null);
      transformRef.current = clamped;
      setTransform(clamped);
      if (animate && !reducedMotion) {
        zoomSv.value = withTiming(clamped.zoom, {
          duration: MOTION_DURATION.togglePill,
          easing: MOTION_EASING.easeOut,
        });
        panXSv.value = withTiming(clamped.panX, {
          duration: MOTION_DURATION.togglePill,
          easing: MOTION_EASING.easeOut,
        });
        panYSv.value = withTiming(clamped.panY, {
          duration: MOTION_DURATION.togglePill,
          easing: MOTION_EASING.easeOut,
        });
      } else {
        zoomSv.value = clamped.zoom;
        panXSv.value = clamped.panX;
        panYSv.value = clamped.panY;
      }
    },
    [
      focusBottomInset,
      panXSv,
      panYSv,
      reducedMotion,
      viewportHeight,
      viewportWidth,
      zoomSv,
    ],
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (evt, gesture) => {
          const touches = evt.nativeEvent.touches;
          if (touches && touches.length >= 2) return true;
          return (
            transformRef.current.zoom > 1.01 &&
            (Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4)
          );
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) => {
          panOriginRef.current = {
            x: transformRef.current.panX,
            y: transformRef.current.panY,
          };
          const touches = evt.nativeEvent.touches;
          if (touches && touches.length >= 2) {
            const dx = touches[0].pageX - touches[1].pageX;
            const dy = touches[0].pageY - touches[1].pageY;
            pinchStartRef.current = {
              distance: Math.max(12, Math.hypot(dx, dy)),
              zoom: transformRef.current.zoom,
            };
          } else {
            pinchStartRef.current = null;
          }
          setSpiderfy(null);
        },
        onPanResponderMove: (evt, gesture) => {
          const touches = evt.nativeEvent.touches;
          if (touches && touches.length >= 2) {
            const dx = touches[0].pageX - touches[1].pageX;
            const dy = touches[0].pageY - touches[1].pageY;
            const distance = Math.max(12, Math.hypot(dx, dy));
            if (!pinchStartRef.current) {
              pinchStartRef.current = {
                distance,
                zoom: transformRef.current.zoom,
              };
            }
            const nextZoom =
              pinchStartRef.current.zoom *
              (distance / pinchStartRef.current.distance);
            const next = clampMapTransform(
              {
                zoom: nextZoom,
                panX: panOriginRef.current.x + gesture.dx,
                panY: panOriginRef.current.y + gesture.dy,
              },
              viewportWidth,
              viewportHeight,
              focusBottomInset,
            );
            transformRef.current = next;
            zoomSv.value = next.zoom;
            panXSv.value = next.panX;
            panYSv.value = next.panY;
            return;
          }

          pinchStartRef.current = null;
          const next = clampMapTransform(
            {
              zoom: transformRef.current.zoom,
              panX: panOriginRef.current.x + gesture.dx,
              panY: panOriginRef.current.y + gesture.dy,
            },
            viewportWidth,
            viewportHeight,
            focusBottomInset,
          );
          transformRef.current = next;
          zoomSv.value = next.zoom;
          panXSv.value = next.panX;
          panYSv.value = next.panY;
        },
        onPanResponderRelease: () => {
          pinchStartRef.current = null;
          setTransform(transformRef.current);
        },
        onPanResponderTerminate: () => {
          pinchStartRef.current = null;
          setTransform(transformRef.current);
        },
      }),
    [focusBottomInset, panXSv, panYSv, viewportHeight, viewportWidth, zoomSv],
  );

  const fitFrame = useMemo(
    () =>
      computeMapFitFrame(viewportWidth, viewportHeight, {
        top: MAP_EDGE_PADDING,
        right: MAP_EDGE_PADDING,
        bottom: MAP_BOTTOM_CONTROLS_INSET,
        left: MAP_EDGE_PADDING,
      }),
    [viewportHeight, viewportWidth],
  );

  const mappableItems = useMemo(
    () =>
      items.filter(
        (entry) =>
          entry.institution.hasValidCoordinates &&
          isWithinNicaraguaBounds(
            entry.institution.latitud,
            entry.institution.longitud,
          ),
      ),
    [items],
  );

  const projectedPins = useMemo<PositionedMapPin[]>(
    () =>
      mappableItems.map((entry) => {
        const point = projectGeoToViewport(
          entry.institution.latitud as number,
          entry.institution.longitud as number,
          fitFrame,
        );
        return {
          institution: entry.institution,
          x: point.x,
          y: point.y,
        };
      }),
    [fitFrame, mappableItems],
  );

  const clusters = useMemo(
    () =>
      clusterNearbyMapPins(
        projectedPins,
        MAP_CLUSTER_RADIUS_PX,
        transform.zoom,
      ),
    [projectedPins, transform.zoom],
  );

  const visibleLabels = useMemo(() => {
    if (transform.zoom < LABEL_TIER_1_MIN_ZOOM) return [];
    const maxTier = transform.zoom >= LABEL_TIER_2_MIN_ZOOM ? 2 : 1;
    const zoom = transform.zoom;
    const panX = transform.panX;
    const panY = transform.panY;

    const toScreen = (x: number, y: number) => ({
      sx: (x - viewportWidth / 2) * zoom + viewportWidth / 2 + panX,
      sy: (y - viewportHeight / 2) * zoom + viewportHeight / 2 + panY,
    });

    // Burbujas activas (pines y clústeres) en coordenadas de pantalla.
    const bubbleRects = clusters.map((cluster) => {
      const { sx, sy } = toScreen(cluster.x, cluster.y);
      return {
        left: sx - BUBBLE_COLLISION_RADIUS_PX,
        right: sx + BUBBLE_COLLISION_RADIUS_PX,
        top: sy - BUBBLE_COLLISION_RADIUS_PX,
        bottom: sy + BUBBLE_COLLISION_RADIUS_PX,
      };
    });

    const controlsTop = viewportHeight - (bottomControlsOffset + 64);
    const controlsLeft = viewportWidth - 176;

    const overlaps = (
      a: { left: number; right: number; top: number; bottom: number },
      b: { left: number; right: number; top: number; bottom: number },
    ) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);

    const placedRects: Array<{ left: number; right: number; top: number; bottom: number }> = [];
    const accepted: Array<{ id: string; label: string; x: number; y: number }> = [];

    const candidates = NICARAGUA_MAP_LABELS_GEO.filter((lbl) => lbl.tier <= maxTier)
      .slice()
      .sort((a, b) => a.tier - b.tier);

    for (const lbl of candidates) {
      const pt = projectGeoToViewport(lbl.lat, lbl.lng, fitFrame);
      const { sx, sy } = toScreen(pt.x, pt.y);
      const halfW = Math.max(24, lbl.label.length * 3.8 + 6);
      const rect = {
        left: sx - halfW,
        right: sx + halfW,
        top: sy + LABEL_OFFSET_BELOW_PIN_PX,
        bottom: sy + LABEL_OFFSET_BELOW_PIN_PX + LABEL_HEIGHT_PX,
      };

      // Excluir etiquetas fuera del viewport o detrás de los controles.
      if (
        rect.left < 4 ||
        rect.right > viewportWidth - 4 ||
        rect.top < 4 ||
        rect.bottom > viewportHeight - 4
      ) {
        continue;
      }
      if (rect.right > controlsLeft && rect.bottom > controlsTop) {
        continue;
      }

      // Evitar colisión contra pines/clústeres y etiquetas previas.
      if (bubbleRects.some((b) => overlaps(rect, b))) {
        continue;
      }
      if (placedRects.some((p) => overlaps(rect, p))) {
        continue;
      }

      placedRects.push(rect);
      accepted.push({ id: lbl.id, label: lbl.label, x: pt.x, y: pt.y });
    }

    return accepted;
  }, [
    bottomControlsOffset,
    clusters,
    fitFrame,
    transform.panX,
    transform.panY,
    transform.zoom,
    viewportHeight,
    viewportWidth,
  ]);

  const entryById = useMemo(
    () => new Map(mappableItems.map((entry) => [entry.institution.id, entry])),
    [mappableItems],
  );

  useEffect(() => {
    setSpiderfy(null);
  }, [projectedPins]);

  const lastCenteredKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedId) {
      lastCenteredKeyRef.current = null;
      return;
    }
    const key = `${selectedId}|${focusBottomInset}`;
    if (
      lastCenteredKeyRef.current === key ||
      viewportWidth <= 0 ||
      viewportHeight <= 0
    ) {
      return;
    }
    const pin = projectedPins.find((p) => p.institution.id === selectedId);
    if (!pin) return;
    lastCenteredKeyRef.current = key;

    const targetZoom = Math.max(transformRef.current.zoom, 1.6);
    const visibleHeight = Math.max(120, viewportHeight - focusBottomInset);
    const targetScreenY = visibleHeight * 0.48;
    const desiredPanX = -(pin.x - viewportWidth / 2) * targetZoom;
    const desiredPanY =
      targetScreenY -
      viewportHeight / 2 -
      (pin.y - viewportHeight / 2) * targetZoom;

    applyTransform(
      {
        zoom: targetZoom,
        panX: desiredPanX,
        panY: desiredPanY,
      },
      true,
    );
  }, [
    applyTransform,
    focusBottomInset,
    projectedPins,
    selectedId,
    viewportHeight,
    viewportWidth,
  ]);

  const handleClusterPress = useCallback(
    (cluster: MapPinCluster) => {
      const currentZoom = transformRef.current.zoom;
      const focus = computeMapClusterFocus(
        cluster,
        viewportWidth,
        viewportHeight,
        currentZoom,
      );
      if (focus.canSeparateByZoom && focus.target.zoom > currentZoom + 0.01) {
        applyTransform(focus.target, true);
        return;
      }

      const offsetsList = buildMapSpiderfyOffsets(
        cluster.items.length,
        MAP_SPIDERFY_RADIUS_PX,
      );
      const offsets: Record<string, MapSpiderfyOffset> = {};
      cluster.items.forEach((pin, index) => {
        offsets[pin.institution.id] = offsetsList[index] ?? { dx: 0, dy: 0 };
      });
      setSpiderfy({ clusterId: cluster.id, offsets });
    },
    [applyTransform, viewportHeight, viewportWidth],
  );

  const handleZoomIn = useCallback(() => {
    triggerSelectionHaptic();
    applyTransform(
      {
        zoom: transformRef.current.zoom + MAP_ZOOM_STEP,
        panX: transformRef.current.panX,
        panY: transformRef.current.panY,
      },
      true,
    );
  }, [applyTransform, triggerSelectionHaptic]);

  const handleZoomOut = useCallback(() => {
    triggerSelectionHaptic();
    applyTransform(
      {
        zoom: transformRef.current.zoom - MAP_ZOOM_STEP,
        panX: transformRef.current.panX,
        panY: transformRef.current.panY,
      },
      true,
    );
  }, [applyTransform, triggerSelectionHaptic]);

  const handleResetView = useCallback(() => {
    triggerSelectionHaptic();
    applyTransform({ zoom: 1, panX: 0, panY: 0 }, true);
  }, [applyTransform, triggerSelectionHaptic]);

  const handleBackgroundPress = useCallback(() => {
    setSpiderfy(null);
    onClearSelection?.();
  }, [onClearSelection]);

  const canvasAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: panXSv.value },
      { translateY: panYSv.value },
      { scale: zoomSv.value },
    ],
  }));

  const canZoomIn = transform.zoom < MAP_MAX_ZOOM - 0.01;
  const canZoomOut = transform.zoom > MAP_MIN_ZOOM + 0.01;
  const isAtDefaultView =
    transform.zoom <= MAP_MIN_ZOOM + 0.02 &&
    Math.abs(transform.panX) <= 2 &&
    Math.abs(transform.panY) <= 2;

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: colors.secondarySoft,
          borderColor: colors.border,
          borderWidth,
        },
      ]}
    >
      <View
        onLayout={(event) => {
          const nextWidth = Math.floor(event.nativeEvent.layout.width);
          const nextHeight = Math.floor(event.nativeEvent.layout.height);
          if (
            nextWidth > 0 &&
            nextHeight > 0 &&
            (nextWidth !== viewportWidth || nextHeight !== viewportHeight)
          ) {
            setViewportSize({ width: nextWidth, height: nextHeight });
          }
        }}
        style={[styles.mapViewport, { backgroundColor: colors.secondarySoft }]}
        {...panResponder.panHandlers}
      >
        <Pressable
          accessible={false}
          onPress={handleBackgroundPress}
          style={StyleSheet.absoluteFill}
        />

        <Animated.View
          pointerEvents="none"
          style={[
            styles.transformedCanvas,
            {
              width: viewportWidth,
              height: viewportHeight,
            },
            canvasAnimatedStyle,
          ]}
        >
          <MapBaseSvg
            frame={fitFrame}
            landFill={colors.background}
            landStroke={colors.border}
            regionStroke={colors.border}
            waterFill={colors.secondarySoft}
            waterStroke={colors.secondaryBorder}
            corridorStroke={colors.primarySoft}
          />
        </Animated.View>

        {visibleLabels.length > 0 ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {visibleLabels.map((lbl) => (
              <MapGeoLabel
                key={lbl.id}
                label={lbl.label}
                baseX={lbl.x}
                baseY={lbl.y}
                viewportWidth={viewportWidth}
                viewportHeight={viewportHeight}
                zoom={zoomSv}
                panX={panXSv}
                panY={panYSv}
              />
            ))}
          </View>
        ) : null}

        <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
          {clusters.map((cluster) => {
            const activeSpiderfy =
              spiderfy && spiderfy.clusterId === cluster.id ? spiderfy : null;

            if (cluster.items.length > 1 && !activeSpiderfy) {
              return (
                <MapClusterMarker
                  key={`cluster-${cluster.id}`}
                  cluster={cluster}
                  baseX={cluster.x}
                  baseY={cluster.y}
                  viewportWidth={viewportWidth}
                  viewportHeight={viewportHeight}
                  zoom={zoomSv}
                  panX={panXSv}
                  panY={panYSv}
                  onPress={handleClusterPress}
                />
              );
            }

            if (activeSpiderfy) {
              return cluster.items.map((pin) => {
                const entry = entryById.get(pin.institution.id);
                if (!entry) return null;
                const offset = activeSpiderfy.offsets[pin.institution.id] ?? {
                  dx: 0,
                  dy: 0,
                };
                return (
                  <MapPinMarker
                    key={pin.institution.id}
                    item={entry}
                    baseX={pin.x}
                    baseY={pin.y}
                    viewportWidth={viewportWidth}
                    viewportHeight={viewportHeight}
                    zoom={zoomSv}
                    panX={panXSv}
                    panY={panYSv}
                    offsetX={offset.dx}
                    offsetY={offset.dy}
                    selected={pin.institution.id === selectedId}
                    onPress={onSelectInstitution}
                  />
                );
              });
            }

            const pin = cluster.items[0];
            const entry = entryById.get(pin.institution.id);
            if (!entry) return null;
            return (
              <MapPinMarker
                key={pin.institution.id}
                item={entry}
                baseX={pin.x}
                baseY={pin.y}
                viewportWidth={viewportWidth}
                viewportHeight={viewportHeight}
                zoom={zoomSv}
                panX={panXSv}
                panY={panYSv}
                selected={pin.institution.id === selectedId}
                onPress={onSelectInstitution}
              />
            );
          })}
        </View>

        <View
          pointerEvents="box-none"
          style={[
            styles.controlsOverlay,
            { bottom: bottomControlsOffset + SPACING.sm },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Acercar mapa"
            accessibilityState={{ disabled: !canZoomIn }}
            disabled={!canZoomIn}
            onFocus={() => setFocusedControl('zoom-in')}
            onBlur={() => setFocusedControl(null)}
            onPress={handleZoomIn}
            style={({ pressed }) => [
              styles.controlBtn,
              {
                backgroundColor: colors.surface,
                borderColor:
                  focusedControl === 'zoom-in' ? colors.primary : colors.border,
                borderWidth:
                  focusedControl === 'zoom-in'
                    ? Math.max(borderWidth, 2)
                    : borderWidth,
                opacity: !canZoomIn ? 0.42 : pressed ? 0.78 : 1,
              },
            ]}
          >
            <Plus size={18} color={colors.textPrimary} weight="bold" />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Alejar mapa"
            accessibilityState={{ disabled: !canZoomOut }}
            disabled={!canZoomOut}
            onFocus={() => setFocusedControl('zoom-out')}
            onBlur={() => setFocusedControl(null)}
            onPress={handleZoomOut}
            style={({ pressed }) => [
              styles.controlBtn,
              {
                backgroundColor: colors.surface,
                borderColor:
                  focusedControl === 'zoom-out' ? colors.primary : colors.border,
                borderWidth:
                  focusedControl === 'zoom-out'
                    ? Math.max(borderWidth, 2)
                    : borderWidth,
                opacity: !canZoomOut ? 0.42 : pressed ? 0.78 : 1,
              },
            ]}
          >
            <Minus size={18} color={colors.textPrimary} weight="bold" />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Centrar mapa"
            accessibilityState={{ disabled: isAtDefaultView }}
            disabled={isAtDefaultView}
            onFocus={() => setFocusedControl('reset')}
            onBlur={() => setFocusedControl(null)}
            onPress={handleResetView}
            style={({ pressed }) => [
              styles.controlBtn,
              styles.centerBtn,
              {
                backgroundColor: isAtDefaultView
                  ? colors.surface
                  : colors.primarySoft,
                borderColor:
                  focusedControl === 'reset'
                    ? colors.primary
                    : isAtDefaultView
                      ? colors.border
                      : colors.primary,
                borderWidth:
                  focusedControl === 'reset'
                    ? Math.max(borderWidth, 2)
                    : borderWidth,
                opacity: isAtDefaultView ? 0.42 : pressed ? 0.78 : 1,
              },
            ]}
          >
            <Crosshair
              size={16}
              color={isAtDefaultView ? colors.textSecondary : colors.primary}
              weight="bold"
            />
            <Text
              numberOfLines={1}
              style={[
                styles.centerBtnText,
                {
                  color: isAtDefaultView
                    ? colors.textSecondary
                    : colors.primary,
                  fontSize: Math.min(11, scaleFont(BASE_FONT_SIZES.label - 2, 'label')),
                },
              ]}
            >
              Centrar
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    minHeight: 260,
    borderRadius: RADII.card,
    overflow: 'hidden',
  },
  mapViewport: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
  },
  transformedCanvas: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  geoLabelWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 88,
    alignItems: 'center',
  },
  geoLabelText: {
    fontFamily: FONT_FAMILY.semiBold,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
    overflow: 'hidden',
    textAlign: 'center',
    opacity: 0.92,
  },
  pinWrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinPressable: {
    width: MAP_PIN_HIT_SIZE,
    height: MAP_PIN_HIT_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedRing: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: RADII.pill,
    borderWidth: 2,
    opacity: 0.55,
  },
  pinBubble: {
    width: 36,
    height: 36,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clusterBubble: {
    width: 40,
    height: 40,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clusterCount: {
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
  },
  controlsOverlay: {
    position: 'absolute',
    right: SPACING.sm,
    flexDirection: 'row',
    gap: SPACING.sm,
    alignItems: 'center',
    zIndex: 12,
  },
  controlBtn: {
    width: TOUCH_TARGET.minSize,
    height: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBtn: {
    gap: 1,
  },
  centerBtnText: {
    fontFamily: FONT_FAMILY.bold,
  },
});
