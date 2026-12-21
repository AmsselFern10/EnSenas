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
import Svg, { Line, Path, Polygon, Rect } from 'react-native-svg';
import { Crosshair, Minus, Plus } from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { MOTION_DURATION, MOTION_EASING } from '@/ui/tokens/motion';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import { NICARAGUA_VECTOR_GEOMETRY } from '../constants/directoryChannels';
import {
  buildMapSpiderfyOffsets,
  clampMapTransform,
  clusterNearbyMapPins,
  computeMapClusterFocus,
  type DirectoryInstitutionWithDistance,
  getDirectoryTypeLabel,
  isWithinNicaraguaBounds,
  type MapPinCluster,
  type MapSpiderfyOffset,
  type MapTransform,
  MAP_CLUSTER_RADIUS_PX,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  MAP_PIN_HIT_SIZE,
  MAP_PROJECTION_PADDING,
  MAP_SPIDERFY_RADIUS_PX,
  MAP_VIEWBOX_HEIGHT,
  MAP_VIEWBOX_WIDTH,
  MAP_ZOOM_STEP,
  type PositionedMapPin,
  projectGeoToMapPoint,
} from '../utils/directoryMap';
import {
  DirectoryTypeIcon,
  getDirectoryTypeColors,
} from './DirectoryTypeIcon';

interface DirectoryVectorMapProps {
  items: readonly DirectoryInstitutionWithDistance[];
  selectedId: string | null;
  onSelectInstitution: (id: string) => void;
  onClearSelection?: () => void;
  bottomControlsOffset?: number;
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
      ],
    };
  });

  const inst = item.institution;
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
          zIndex: selected ? 6 : 4,
        },
        animatedPositionStyle,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={`${inst.nombre}, ${getDirectoryTypeLabel(inst.tipo)} en ${inst.municipio}, ${inst.departamento}${item.isNearest && item.distanceLabel ? `, más cercana, ${item.distanceLabel}` : ''}`}
        accessibilityHint="Selecciona esta institución para ver su detalle abajo"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPress={() => {
          triggerSelectionHaptic();
          onPress(inst.id);
        }}
        style={styles.pinPressable}
      >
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
              borderWidth: focused || selected ? Math.max(borderWidth, 2) : 1.5,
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
 * Mapa vectorial local con pines de 44 × 44 dp constantes (independientes del
 * zoom), clustering por distancia en píxeles de pantalla, zoom animado al
 * bounding box y spiderfy radial cuando los puntos no se pueden separar más.
 */
export const DirectoryVectorMap = memo(function DirectoryVectorMap({
  items,
  selectedId,
  onSelectInstitution,
  onClearSelection,
  bottomControlsOffset = 0,
}: DirectoryVectorMapProps) {
  const { colors, borderWidth, reducedMotion, scaleFont, triggerSelectionHaptic } =
    useAppTheme();

  const [viewportSize, setViewportSize] = useState({ width: 320, height: 300 });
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

  const applyTransform = useCallback(
    (next: MapTransform, animate: boolean) => {
      const clamped = clampMapTransform(next, viewportWidth, viewportHeight);
      setSpiderfy(null);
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
        onMoveShouldSetPanResponder: (_, gesture) =>
          transformRef.current.zoom > 1.01 &&
          (Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4),
        onPanResponderGrant: () => {
          panOriginRef.current = {
            x: transformRef.current.panX,
            y: transformRef.current.panY,
          };
          setSpiderfy(null);
        },
        onPanResponderMove: (_, gesture) => {
          const next = clampMapTransform(
            {
              zoom: transformRef.current.zoom,
              panX: panOriginRef.current.x + gesture.dx,
              panY: panOriginRef.current.y + gesture.dy,
            },
            viewportWidth,
            viewportHeight,
          );
          setTransform(next);
          zoomSv.value = next.zoom;
          panXSv.value = next.panX;
          panYSv.value = next.panY;
        },
      }),
    [panXSv, panYSv, viewportHeight, viewportWidth, zoomSv],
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

  const mapFit = useMemo(() => {
    const scale = Math.min(
      viewportWidth / MAP_VIEWBOX_WIDTH,
      viewportHeight / MAP_VIEWBOX_HEIGHT,
    );
    return {
      scale,
      offsetX: (viewportWidth - MAP_VIEWBOX_WIDTH * scale) / 2,
      offsetY: (viewportHeight - MAP_VIEWBOX_HEIGHT * scale) / 2,
    };
  }, [viewportHeight, viewportWidth]);

  const projectedPins = useMemo<PositionedMapPin[]>(
    () =>
      mappableItems.map((entry) => {
        const point = projectGeoToMapPoint(
          entry.institution.latitud as number,
          entry.institution.longitud as number,
          MAP_VIEWBOX_WIDTH,
          MAP_VIEWBOX_HEIGHT,
          MAP_PROJECTION_PADDING,
        );
        return {
          institution: entry.institution,
          x: mapFit.offsetX + point.x * mapFit.scale,
          y: mapFit.offsetY + point.y * mapFit.scale,
        };
      }),
    [mapFit, mappableItems],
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

  const entryById = useMemo(
    () => new Map(mappableItems.map((entry) => [entry.institution.id, entry])),
    [mappableItems],
  );

  useEffect(() => {
    setSpiderfy(null);
  }, [projectedPins]);

  const handleClusterPress = useCallback(
    (cluster: MapPinCluster) => {
      const currentZoom = transformRef.current.zoom;
      const focus = computeMapClusterFocus(
        cluster,
        viewportWidth,
        viewportHeight,
        currentZoom,
      );
      if (
        focus.canSeparateByZoom &&
        focus.target.zoom > currentZoom + 0.01
      ) {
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

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: colors.surface,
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
        style={[
          styles.mapViewport,
          { backgroundColor: colors.secondarySoft },
        ]}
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
          <Svg
            width={viewportWidth}
            height={viewportHeight}
            viewBox={`0 0 ${MAP_VIEWBOX_WIDTH} ${MAP_VIEWBOX_HEIGHT}`}
            preserveAspectRatio="xMidYMid meet"
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Rect
              x={0}
              y={0}
              width={MAP_VIEWBOX_WIDTH}
              height={MAP_VIEWBOX_HEIGHT}
              fill={colors.secondarySoft}
            />
            {[60, 120, 180, 240].map((yPos) => (
              <Line
                key={`grid-h-${yPos}`}
                x1={0}
                y1={yPos}
                x2={MAP_VIEWBOX_WIDTH}
                y2={yPos}
                stroke={colors.border}
                strokeWidth={0.7}
                strokeDasharray="4 4"
              />
            ))}
            {[72, 144, 216, 288].map((xPos) => (
              <Line
                key={`grid-v-${xPos}`}
                x1={xPos}
                y1={0}
                x2={xPos}
                y2={MAP_VIEWBOX_HEIGHT}
                stroke={colors.border}
                strokeWidth={0.7}
                strokeDasharray="4 4"
              />
            ))}
            <Polygon
              points={NICARAGUA_VECTOR_GEOMETRY.countryPolygonPoints}
              fill={colors.background}
              stroke={colors.border}
              strokeWidth={2}
              strokeLinejoin="round"
            />
            <Polygon
              points={NICARAGUA_VECTOR_GEOMETRY.lakeManaguaPoints}
              fill={colors.secondarySoft}
              stroke={colors.secondaryBorder}
              strokeWidth={1.2}
            />
            <Polygon
              points={NICARAGUA_VECTOR_GEOMETRY.lakeNicaraguaPoints}
              fill={colors.secondarySoft}
              stroke={colors.secondaryBorder}
              strokeWidth={1.2}
            />
            <Path
              d={NICARAGUA_VECTOR_GEOMETRY.pacificCorridorPath}
              fill="none"
              stroke={colors.primarySoft}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </Animated.View>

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
            onFocus={() => setFocusedControl('reset')}
            onBlur={() => setFocusedControl(null)}
            onPress={handleResetView}
            style={({ pressed }) => [
              styles.centerBtn,
              {
                backgroundColor: colors.primarySoft,
                borderColor:
                  focusedControl === 'reset' ? colors.primary : colors.border,
                borderWidth:
                  focusedControl === 'reset'
                    ? Math.max(borderWidth, 2)
                    : borderWidth,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <Crosshair size={15} color={colors.primary} weight="bold" />
            <Text
              numberOfLines={1}
              style={[
                styles.centerBtnText,
                {
                  color: colors.primary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label - 2, 'label'),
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
    minHeight: 280,
    marginBottom: SPACING.lg,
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
    gap: SPACING.sm,
    alignItems: 'center',
    zIndex: 12,
  },
  controlBtn: {
    width: TOUCH_TARGET.segmentedHeight,
    height: TOUCH_TARGET.segmentedHeight,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBtn: {
    width: TOUCH_TARGET.segmentedHeight,
    height: TOUCH_TARGET.segmentedHeight,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  centerBtnText: {
    fontFamily: FONT_FAMILY.bold,
  },
});
