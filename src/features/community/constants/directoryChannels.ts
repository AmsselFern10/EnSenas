import {
  type DirectorySocialChannel,
  MAP_PROJECTION_PADDING,
  MAP_VIEWBOX_HEIGHT,
  MAP_VIEWBOX_WIDTH,
  projectGeoToMapPoint,
} from '../utils/directoryMap';

/**
 * Mapa opcional local de canales digitales / redes sociales oficiales por ID
 * o slug normalizado de nombre, sin modificar `src/data/supabase/types.ts` ni SQL.
 * Nunca se registran enlaces no verificados ni de origen inseguro.
 */
export const DIRECTORY_SOCIAL_ENRICHMENT: Readonly<
  Record<string, readonly DirectorySocialChannel[]>
> = {};

interface GeoPoint {
  lat: number;
  lng: number;
}

const NICARAGUA_OUTLINE_GEO: readonly GeoPoint[] = [
  { lat: 15.0, lng: -83.15 },
  { lat: 14.4, lng: -83.23 },
  { lat: 13.7, lng: -83.48 },
  { lat: 12.9, lng: -83.52 },
  { lat: 12.0, lng: -83.7 },
  { lat: 11.4, lng: -83.82 },
  { lat: 10.93, lng: -83.7 },
  { lat: 10.75, lng: -84.2 },
  { lat: 11.0, lng: -84.8 },
  { lat: 11.12, lng: -85.45 },
  { lat: 11.2, lng: -85.82 },
  { lat: 11.55, lng: -86.25 },
  { lat: 11.9, lng: -86.65 },
  { lat: 12.45, lng: -87.15 },
  { lat: 12.95, lng: -87.66 },
  { lat: 13.28, lng: -87.15 },
  { lat: 13.75, lng: -86.75 },
  { lat: 14.08, lng: -86.25 },
  { lat: 14.05, lng: -85.65 },
  { lat: 14.4, lng: -84.9 },
  { lat: 14.78, lng: -84.2 },
];

const LAKE_MANAGUA_GEO: readonly GeoPoint[] = [
  { lat: 12.53, lng: -86.62 },
  { lat: 12.58, lng: -86.38 },
  { lat: 12.45, lng: -86.18 },
  { lat: 12.22, lng: -86.19 },
  { lat: 12.16, lng: -86.35 },
  { lat: 12.33, lng: -86.58 },
];

const LAKE_NICARAGUA_GEO: readonly GeoPoint[] = [
  { lat: 12.12, lng: -85.94 },
  { lat: 12.04, lng: -85.56 },
  { lat: 11.68, lng: -85.08 },
  { lat: 11.28, lng: -84.85 },
  { lat: 11.06, lng: -85.22 },
  { lat: 11.35, lng: -85.65 },
  { lat: 11.75, lng: -85.9 },
];

const PACIFIC_HIGHWAY_GEO: readonly GeoPoint[] = [
  { lat: 12.63, lng: -87.13 },
  { lat: 12.43, lng: -86.88 },
  { lat: 12.136, lng: -86.251 },
  { lat: 11.97, lng: -86.09 },
  { lat: 11.85, lng: -86.2 },
  { lat: 11.44, lng: -85.83 },
];

function geoPointsToSvgPoints(points: readonly GeoPoint[]): string {
  return points
    .map((pt) => {
      const projected = projectGeoToMapPoint(
        pt.lat,
        pt.lng,
        MAP_VIEWBOX_WIDTH,
        MAP_VIEWBOX_HEIGHT,
        MAP_PROJECTION_PADDING,
      );
      return `${projected.x.toFixed(1)},${projected.y.toFixed(1)}`;
    })
    .join(' ');
}

function geoPointsToSvgPath(points: readonly GeoPoint[]): string {
  return points
    .map((pt, index) => {
      const projected = projectGeoToMapPoint(
        pt.lat,
        pt.lng,
        MAP_VIEWBOX_WIDTH,
        MAP_VIEWBOX_HEIGHT,
        MAP_PROJECTION_PADDING,
      );
      return `${index === 0 ? 'M' : 'L'}${projected.x.toFixed(1)},${projected.y.toFixed(1)}`;
    })
    .join(' ');
}

export const NICARAGUA_VECTOR_GEOMETRY = {
  countryPolygonPoints: geoPointsToSvgPoints(NICARAGUA_OUTLINE_GEO),
  lakeManaguaPoints: geoPointsToSvgPoints(LAKE_MANAGUA_GEO),
  lakeNicaraguaPoints: geoPointsToSvgPoints(LAKE_NICARAGUA_GEO),
  pacificCorridorPath: geoPointsToSvgPath(PACIFIC_HIGHWAY_GEO),
} as const;
