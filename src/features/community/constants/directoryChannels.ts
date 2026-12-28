import type { DirectorySocialChannel } from '../utils/directoryMap';

/**
 * Mapa opcional local de canales digitales / redes sociales oficiales por ID
 * o slug normalizado de nombre, sin modificar `src/data/supabase/types.ts` ni SQL.
 * Nunca se registran enlaces no verificados ni de origen inseguro.
 */
export const DIRECTORY_SOCIAL_ENRICHMENT: Readonly<
  Record<string, readonly DirectorySocialChannel[]>
> = {};

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface NicaraguaMapLabel {
  id: string;
  label: string;
  lat: number;
  lng: number;
  /** 1 = visible en zoom medio (>= 1.25x), 2 = visible en zoom alto (>= 1.75x). */
  tier: 1 | 2;
}

export const NICARAGUA_OUTLINE_GEO: readonly GeoPoint[] = [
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

export const LAKE_MANAGUA_GEO: readonly GeoPoint[] = [
  { lat: 12.53, lng: -86.62 },
  { lat: 12.58, lng: -86.38 },
  { lat: 12.45, lng: -86.18 },
  { lat: 12.22, lng: -86.19 },
  { lat: 12.16, lng: -86.35 },
  { lat: 12.33, lng: -86.58 },
];

export const LAKE_NICARAGUA_GEO: readonly GeoPoint[] = [
  { lat: 12.12, lng: -85.94 },
  { lat: 12.04, lng: -85.56 },
  { lat: 11.68, lng: -85.08 },
  { lat: 11.28, lng: -84.85 },
  { lat: 11.06, lng: -85.22 },
  { lat: 11.35, lng: -85.65 },
  { lat: 11.75, lng: -85.9 },
];

export const PACIFIC_HIGHWAY_GEO: readonly GeoPoint[] = [
  { lat: 12.63, lng: -87.13 },
  { lat: 12.43, lng: -86.88 },
  { lat: 12.136, lng: -86.251 },
  { lat: 11.97, lng: -86.09 },
  { lat: 11.85, lng: -86.2 },
  { lat: 11.44, lng: -85.83 },
];

/**
 * Trazos internos simplificados de grandes regiones/departamentos para
 * brindar orientación geográfica sutil sin saturar el mapa vectorial.
 */
export const NICARAGUA_REGION_LINES_GEO: readonly (readonly GeoPoint[])[] = [
  // Límite aproximado Caribe (RACCN / RACCS)
  [
    { lat: 14.3, lng: -85.05 },
    { lat: 13.7, lng: -85.0 },
    { lat: 13.0, lng: -84.95 },
    { lat: 12.3, lng: -84.75 },
    { lat: 11.7, lng: -84.55 },
    { lat: 11.15, lng: -84.45 },
  ],
  // Separación horizontal aproximada RACCN / RACCS
  [
    { lat: 13.08, lng: -84.95 },
    { lat: 13.15, lng: -84.25 },
    { lat: 13.1, lng: -83.52 },
  ],
  // Separación Norte (Jinotega / Matagalpa / Nueva Segovia - Estelí)
  [
    { lat: 13.55, lng: -86.95 },
    { lat: 13.48, lng: -86.35 },
    { lat: 13.38, lng: -85.75 },
    { lat: 13.45, lng: -85.0 },
  ],
  // Separación Centro (Matagalpa / Boaco - Chontales)
  [
    { lat: 12.6, lng: -86.18 },
    { lat: 12.55, lng: -85.6 },
    { lat: 12.42, lng: -84.82 },
  ],
  // Separación León / Managua
  [
    { lat: 12.22, lng: -86.88 },
    { lat: 12.52, lng: -86.62 },
  ],
  // Separación Managua / Masaya - Granada - Carazo
  [
    { lat: 11.88, lng: -86.58 },
    { lat: 12.02, lng: -86.16 },
    { lat: 12.08, lng: -85.94 },
  ],
  // Separación Carazo - Granada / Rivas
  [
    { lat: 11.65, lng: -86.35 },
    { lat: 11.68, lng: -85.88 },
  ],
];

/**
 * Etiquetas geográficas progresivas (Nivel de Detalle — LOD) para orientar
 * al usuario al acercar el mapa sin saturar la vista inicial ni duplicar
 * departamento y cabecera en la misma coordenada.
 */
export const NICARAGUA_MAP_LABELS_GEO: readonly NicaraguaMapLabel[] = [
  { id: 'lbl-managua', label: 'Managua', lat: 12.14, lng: -86.25, tier: 1 },
  { id: 'lbl-leon', label: 'León', lat: 12.43, lng: -86.88, tier: 1 },
  { id: 'lbl-esteli', label: 'Estelí', lat: 13.09, lng: -86.35, tier: 1 },
  { id: 'lbl-matagalpa', label: 'Matagalpa', lat: 12.92, lng: -85.92, tier: 1 },
  { id: 'lbl-jinotega', label: 'Jinotega', lat: 13.48, lng: -85.85, tier: 1 },
  { id: 'lbl-juigalpa', label: 'Juigalpa', lat: 12.11, lng: -85.36, tier: 1 },
  { id: 'lbl-bluefields', label: 'Bluefields', lat: 12.01, lng: -83.76, tier: 1 },
  { id: 'lbl-raccn', label: 'RACCN', lat: 14.0, lng: -84.2, tier: 1 },
  { id: 'lbl-rivas', label: 'Rivas', lat: 11.44, lng: -85.83, tier: 1 },
  { id: 'lbl-carazo', label: 'Carazo', lat: 11.78, lng: -86.22, tier: 2 },
  { id: 'lbl-granada', label: 'Granada', lat: 11.93, lng: -85.96, tier: 2 },
  { id: 'lbl-masaya', label: 'Masaya', lat: 11.97, lng: -86.09, tier: 2 },
  { id: 'lbl-chinandega', label: 'Chinandega', lat: 12.63, lng: -87.13, tier: 2 },
  { id: 'lbl-dario', label: 'Ciudad Darío', lat: 12.73, lng: -86.12, tier: 2 },
  { id: 'lbl-bilwi', label: 'Bilwi', lat: 14.03, lng: -83.39, tier: 2 },
];
