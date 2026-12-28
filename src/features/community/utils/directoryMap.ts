import type { DirectorioApoyo, TipoInstitucionApoyo } from '@/data/supabase/types';
import { normalizeSearchText } from '@/utils/text';

export type SocialChannelPlatform = 'facebook' | 'instagram' | 'web';

export interface DirectorySocialChannel {
  platform: SocialChannelPlatform;
  label: string;
  url: string;
}

export interface DirectoryInstitutionExtended extends DirectorioApoyo {
  socialChannels: readonly DirectorySocialChannel[];
  hasValidCoordinates: boolean;
}

export interface DirectoryInstitutionWithDistance {
  institution: DirectoryInstitutionExtended;
  distanceKm: number | null;
  distanceLabel: string | null;
  isNearest: boolean;
}

export type DirectoryTypeFilter = 'ALL' | TipoInstitucionApoyo;

export interface GeoBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

/**
 * Límites geográficos de Nicaragua utilizados para proyectar coordenadas reales
 * sobre el lienzo vectorial sin depender de mapas externos.
 */
export const NICARAGUA_BOUNDS: GeoBounds = {
  minLat: 10.7,
  maxLat: 15.05,
  minLng: -87.75,
  maxLng: -83.1,
};

export const MAP_VIEWBOX_WIDTH = 360;
export const MAP_VIEWBOX_HEIGHT = 300;
export const MAP_PROJECTION_PADDING = 24;
export const MAP_CLUSTER_RADIUS_PX = 48;
export const MAP_MIN_ZOOM = 1;
export const MAP_MAX_ZOOM = 3.6;
export const MAP_ZOOM_STEP = 0.5;
export const MAP_PIN_MIN_SEPARATION_PX = 52;
/** Área visual y táctil constante de pines/clústeres, independiente del zoom (>= 48 dp). */
export const MAP_PIN_HIT_SIZE = 48;
export const MAP_SPIDERFY_RADIUS_PX = 38;
export const MAP_CLUSTER_TARGET_SPREAD_PX = 58;

const NICARAGUA_COS_LAT = Math.cos((12.875 * Math.PI) / 180);

export interface MapFitFrame {
  viewportWidth: number;
  viewportHeight: number;
  scale: number;
  originX: number;
  originY: number;
  drawWidth: number;
  drawHeight: number;
  bounds: GeoBounds;
}

export interface MapFitPadding {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

/**
 * Calcula un encuadre responsivo (fit-to-bounds) de Nicaragua dentro de las
 * dimensiones reales del contenedor, compensando la relación cos(lat) para
 * evitar deformación y eliminando franjas muertas superiores o inferiores.
 */
export function computeMapFitFrame(
  viewportWidth: number,
  viewportHeight: number,
  padding: MapFitPadding = {},
  bounds: GeoBounds = NICARAGUA_BOUNDS,
): MapFitFrame {
  const safeW = Math.max(120, viewportWidth);
  const safeH = Math.max(120, viewportHeight);
  const padTop = padding.top ?? 18;
  const padRight = padding.right ?? 58;
  const padBottom = padding.bottom ?? 18;
  const padLeft = padding.left ?? 18;

  const usableW = Math.max(40, safeW - padLeft - padRight);
  const usableH = Math.max(40, safeH - padTop - padBottom);

  const geoW = Math.max(0.01, (bounds.maxLng - bounds.minLng) * NICARAGUA_COS_LAT);
  const geoH = Math.max(0.01, bounds.maxLat - bounds.minLat);

  const scale = Math.min(usableW / geoW, usableH / geoH);
  const drawWidth = geoW * scale;
  const drawHeight = geoH * scale;
  const originX = padLeft + (usableW - drawWidth) / 2;
  const originY = padTop + (usableH - drawHeight) / 2;

  return {
    viewportWidth: safeW,
    viewportHeight: safeH,
    scale,
    originX,
    originY,
    drawWidth,
    drawHeight,
    bounds,
  };
}

export function projectGeoToViewport(
  lat: number,
  lng: number,
  frame: MapFitFrame,
): ProjectedMapPoint {
  const x =
    frame.originX + (lng - frame.bounds.minLng) * NICARAGUA_COS_LAT * frame.scale;
  const y = frame.originY + (frame.bounds.maxLat - lat) * frame.scale;
  return { x, y };
}

export const DIRECTORY_TYPE_LABELS: Readonly<Record<TipoInstitucionApoyo, string>> = {
  ASOCIACION_SORDOS: 'Asociación',
  ESCUELA_ESPECIAL: 'Escuela',
  INSTITUCION_APOYO: 'Centro de apoyo',
};

export const DIRECTORY_TYPE_FILTER_CHIPS: readonly {
  value: DirectoryTypeFilter;
  label: string;
}[] = [
  { value: 'ALL', label: 'Todas' },
  { value: 'ESCUELA_ESPECIAL', label: 'Escuelas' },
  { value: 'ASOCIACION_SORDOS', label: 'Asociaciones' },
  { value: 'INSTITUCION_APOYO', label: 'Apoyo' },
];

/**
 * Formatea municipio y departamento evitando repeticiones como
 * "Granada, Granada" o "Estelí, Estelí".
 */
export function formatDirectoryLocation(
  municipio: string | null | undefined,
  departamento: string | null | undefined,
): string {
  const mun = typeof municipio === 'string' ? municipio.trim() : '';
  const dep = typeof departamento === 'string' ? departamento.trim() : '';
  if (!mun) return dep;
  if (!dep) return mun;
  if (normalizeDirectoryText(mun) === normalizeDirectoryText(dep)) {
    return mun;
  }
  return `${mun}, ${dep}`;
}

export function getDepartmentCounts(
  entries: readonly DirectoryInstitutionExtended[],
): Record<string, number> {
  const counts: Record<string, number> = { ALL: entries.length };
  for (const item of entries) {
    const clean = item.departamento.trim();
    if (!clean) continue;
    counts[clean] = (counts[clean] ?? 0) + 1;
  }
  return counts;
}

export function normalizeDirectoryText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return normalizeSearchText(raw);
}

export function slugifyInstitutionName(raw: unknown): string {
  return normalizeDirectoryText(raw)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getDirectoryTypeLabel(tipo: unknown): string {
  if (
    tipo === 'ASOCIACION_SORDOS' ||
    tipo === 'ESCUELA_ESPECIAL' ||
    tipo === 'INSTITUCION_APOYO'
  ) {
    return DIRECTORY_TYPE_LABELS[tipo];
  }
  return 'Centro de apoyo';
}

function isValidInstitutionType(value: unknown): value is TipoInstitucionApoyo {
  return (
    value === 'ASOCIACION_SORDOS' ||
    value === 'ESCUELA_ESPECIAL' ||
    value === 'INSTITUCION_APOYO'
  );
}

/**
 * Valida estrictamente latitud y longitud finitas dentro de rango real,
 * rechazando texto, NaN, Infinity y el punto nulo (0, 0) en el océano.
 */
export function isValidGeoCoordinate(lat: unknown, lng: unknown): boolean {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (Math.abs(lat) < 1e-6 && Math.abs(lng) < 1e-6) return false;
  return true;
}

export function isWithinNicaraguaBounds(
  lat: unknown,
  lng: unknown,
  bounds: GeoBounds = NICARAGUA_BOUNDS,
): boolean {
  if (!isValidGeoCoordinate(lat, lng)) return false;
  const safeLat = lat as number;
  const safeLng = lng as number;
  return (
    safeLat >= bounds.minLat &&
    safeLat <= bounds.maxLat &&
    safeLng >= bounds.minLng &&
    safeLng <= bounds.maxLng
  );
}

/**
 * Conserva únicamente teléfonos con dígitos, prefijo +, espacios y guiones.
 * Rechaza esquemas `tel:`, letras u otros caracteres de inyección.
 */
export function sanitizePhoneNumber(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\+?[0-9][0-9\s-]*$/.test(trimmed)) return null;
  const cleaned = trimmed.replace(/\s+/g, ' ').trim();
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  return cleaned;
}

/**
 * Valida un enlace `tel:` ya construido contra esquemas y caracteres inseguros.
 */
export function sanitizeTelUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^tel:/i.test(trimmed)) return null;
  const payload = trimmed.slice(4);
  const phone = sanitizePhoneNumber(payload);
  if (!phone) return null;
  const normalizedDigits = `${phone.trim().startsWith('+') ? '+' : ''}${phone.replace(/\D/g, '')}`;
  return `tel:${normalizedDigits}`;
}

export function buildTelUrlFromPhone(rawPhone: unknown): string | null {
  const phone = sanitizePhoneNumber(rawPhone);
  if (!phone) return null;
  return sanitizeTelUrl(`tel:${phone}`);
}

/**
 * Escapa comodines y delimitadores antes de construir filtros PostgREST.
 */
export function escapePostgrestFilter(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_')
    .replace(/,/g, '\\,')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Valida estrictamente URLs externas permitiendo únicamente esquema `https://`
 * con host real y sin caracteres de control o esquemas inseguros (`javascript:`, `http://`, `data:`).
 */
export function sanitizeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || /[\s\u0000-\u001F]/.test(trimmed)) return null;
  if (!/^https:\/\//i.test(trimmed)) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeSocialChannels(
  channels: readonly DirectorySocialChannel[] | undefined,
): DirectorySocialChannel[] {
  if (!Array.isArray(channels)) return [];
  const valid: DirectorySocialChannel[] = [];
  const seenUrls = new Set<string>();

  for (const ch of channels) {
    if (!ch || typeof ch !== 'object') continue;
    const safeUrl = sanitizeHttpsUrl(ch.url);
    if (!safeUrl || seenUrls.has(safeUrl)) continue;
    seenUrls.add(safeUrl);
    const platform: SocialChannelPlatform =
      ch.platform === 'facebook' ||
      ch.platform === 'instagram' ||
      ch.platform === 'web'
        ? ch.platform
        : 'web';
    const defaultLabel =
      platform === 'facebook'
        ? 'Facebook'
        : platform === 'instagram'
          ? 'Instagram'
          : 'Sitio web';
    valid.push({
      platform,
      label:
        typeof ch.label === 'string' && ch.label.trim().length > 0
          ? ch.label.trim()
          : defaultLabel,
      url: safeUrl,
    });
  }
  return valid;
}

export function sanitizeDirectoryEntries(
  rawEntries: unknown,
  socialEnrichmentMap: Readonly<Record<string, readonly DirectorySocialChannel[]>> = {},
): DirectoryInstitutionExtended[] {
  if (!Array.isArray(rawEntries)) return [];
  const byId = new Map<string, DirectoryInstitutionExtended>();
  const nowIso = new Date().toISOString();

  for (const item of rawEntries) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Partial<DirectorioApoyo>;
    const id = typeof row.id === 'string' ? row.id.trim() : '';
    if (!id || byId.has(id)) continue;
    if (row.activo !== true) continue;

    const nombre =
      typeof row.nombre === 'string' && row.nombre.trim().length > 0
        ? row.nombre.trim()
        : 'Institución de apoyo LSN';
    const departamento =
      typeof row.departamento === 'string' && row.departamento.trim().length > 0
        ? row.departamento.trim()
        : 'Nicaragua';
    const municipio =
      typeof row.municipio === 'string' && row.municipio.trim().length > 0
        ? row.municipio.trim()
        : departamento;
    const direccion =
      typeof row.direccion === 'string' && row.direccion.trim().length > 0
        ? row.direccion.trim()
        : 'Dirección pendiente de confirmar';
    const tipo: TipoInstitucionApoyo = isValidInstitutionType(row.tipo)
      ? row.tipo
      : 'INSTITUCION_APOYO';

    const hasValidCoordinates = isValidGeoCoordinate(row.latitud, row.longitud);
    const latitud = hasValidCoordinates ? (row.latitud as number) : null;
    const longitud = hasValidCoordinates ? (row.longitud as number) : null;

    const nameSlug = slugifyInstitutionName(nombre);
    const rawChannels =
      socialEnrichmentMap[id] ??
      (nameSlug ? socialEnrichmentMap[nameSlug] : undefined);

    byId.set(id, {
      id,
      nombre,
      tipo,
      departamento,
      municipio,
      direccion,
      telefono: sanitizePhoneNumber(row.telefono),
      latitud,
      longitud,
      verificado_en:
        typeof row.verificado_en === 'string' && row.verificado_en.trim().length > 0
          ? row.verificado_en.trim()
          : null,
      activo: true,
      created_at:
        typeof row.created_at === 'string' && row.created_at.trim().length > 0
          ? row.created_at
          : nowIso,
      updated_at:
        typeof row.updated_at === 'string' && row.updated_at.trim().length > 0
          ? row.updated_at
          : nowIso,
      hasValidCoordinates,
      socialChannels: sanitizeSocialChannels(rawChannels),
    });
  }

  return Array.from(byId.values());
}

/**
 * Construye el enlace externo seguro hacia Google Maps usando coordenadas válidas
 * o, en su ausencia, la dirección completa codificada.
 */
export function buildGoogleMapsDirectionsUrl(
  institution: Pick<
    DirectoryInstitutionExtended,
    'latitud' | 'longitud' | 'hasValidCoordinates' | 'nombre' | 'direccion' | 'municipio' | 'departamento'
  >,
): string | null {
  if (
    institution.hasValidCoordinates &&
    isValidGeoCoordinate(institution.latitud, institution.longitud)
  ) {
    const query = `${institution.latitud},${institution.longitud}`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  }

  const parts = [
    institution.direccion,
    institution.municipio,
    institution.departamento,
    'Nicaragua',
  ]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter((part) => part.length > 0);

  if (parts.length <= 1) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parts.join(', '))}`;
}

export function calculateHaversineKm(
  fromLat: number,
  fromLng: number,
  toLat: unknown,
  toLng: unknown,
): number | null {
  if (
    !isValidGeoCoordinate(fromLat, fromLng) ||
    !isValidGeoCoordinate(toLat, toLng)
  ) {
    return null;
  }

  const targetLat = toLat as number;
  const targetLng = toLng as number;
  const earthRadiusKm = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(targetLat - fromLat);
  const dLng = toRad(targetLng - fromLng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(fromLat)) *
      Math.cos(toRad(targetLat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const km = earthRadiusKm * c;
  return Number.isFinite(km) ? km : null;
}

export function formatApproxDistance(km: number | null): string | null {
  if (typeof km !== 'number' || !Number.isFinite(km) || km < 0) {
    return null;
  }
  if (km < 1) {
    return '< 1 km aprox.';
  }
  return `${km.toFixed(1)} km aprox.`;
}

export interface ProjectedMapPoint {
  x: number;
  y: number;
}

/**
 * Proyecta coordenadas reales de Nicaragua al plano vectorial manteniendo
 * márgenes seguros para no cortar pines en los bordes.
 */
export function projectGeoToMapPoint(
  lat: number,
  lng: number,
  width: number = MAP_VIEWBOX_WIDTH,
  height: number = MAP_VIEWBOX_HEIGHT,
  padding: number = MAP_PROJECTION_PADDING,
  bounds: GeoBounds = NICARAGUA_BOUNDS,
): ProjectedMapPoint {
  const safeWidth = Math.max(padding * 2 + 1, width);
  const safeHeight = Math.max(padding * 2 + 1, height);
  const spanLng = Math.max(0.01, bounds.maxLng - bounds.minLng);
  const spanLat = Math.max(0.01, bounds.maxLat - bounds.minLat);

  const normX = Math.max(0, Math.min(1, (lng - bounds.minLng) / spanLng));
  const normY = Math.max(0, Math.min(1, (bounds.maxLat - lat) / spanLat));

  const usableW = safeWidth - padding * 2;
  const usableH = safeHeight - padding * 2;

  return {
    x: padding + normX * usableW,
    y: padding + normY * usableH,
  };
}

export interface PositionedMapPin {
  institution: DirectoryInstitutionExtended;
  x: number;
  y: number;
}

/**
 * Separa de forma determinista pines coincidentes o muy cercanos dentro del lienzo
 * para que cada área táctil (>= 48 dp) permanezca visible y tocable.
 */
export function separateNearbyMapPins(
  rawPins: readonly PositionedMapPin[],
  minSeparationPx: number = MAP_PIN_MIN_SEPARATION_PX,
  width: number = MAP_VIEWBOX_WIDTH,
  height: number = MAP_VIEWBOX_HEIGHT,
  edgePadding: number = 28,
): PositionedMapPin[] {
  if (rawPins.length <= 1) {
    return rawPins.map((pin) => ({
      ...pin,
      x: Math.max(edgePadding, Math.min(width - edgePadding, pin.x)),
      y: Math.max(edgePadding, Math.min(height - edgePadding, pin.y)),
    }));
  }

  const placed: PositionedMapPin[] = [];
  const goldenAngle = 2.399963229728653;

  for (const pin of rawPins) {
    let candidateX = Math.max(edgePadding, Math.min(width - edgePadding, pin.x));
    let candidateY = Math.max(edgePadding, Math.min(height - edgePadding, pin.y));

    const hasCollision = (cx: number, cy: number) =>
      placed.some((other) => {
        const dx = cx - other.x;
        const dy = cy - other.y;
        return Math.hypot(dx, dy) < minSeparationPx;
      });

    if (hasCollision(candidateX, candidateY)) {
      let resolved = false;
      for (let step = 1; step <= 24 && !resolved; step += 1) {
        const radius = minSeparationPx * (0.65 + step * 0.22);
        for (let angleStep = 0; angleStep < 12; angleStep += 1) {
          const angle = angleStep * ((Math.PI * 2) / 12) + step * goldenAngle;
          const testX = Math.max(
            edgePadding,
            Math.min(width - edgePadding, pin.x + Math.cos(angle) * radius),
          );
          const testY = Math.max(
            edgePadding,
            Math.min(height - edgePadding, pin.y + Math.sin(angle) * radius),
          );
          if (!hasCollision(testX, testY)) {
            candidateX = testX;
            candidateY = testY;
            resolved = true;
            break;
          }
        }
      }
    }

    placed.push({
      institution: pin.institution,
      x: candidateX,
      y: candidateY,
    });
  }

  return placed;
}

export interface MapPinCluster {
  id: string;
  x: number;
  y: number;
  items: PositionedMapPin[];
}

/**
 * Agrupa pines usando distancia en píxeles de pantalla:
 * `Math.hypot((x1 - x2) * scale, (y1 - y2) * scale) < radiusPx`.
 * Ejecuta una fusión iterativa de centroides cercanos para garantizar que
 * dos burbujas visibles nunca se solapen tras agrupar puntos.
 */
export function clusterNearbyMapPins(
  pins: readonly PositionedMapPin[],
  radiusPx: number = MAP_CLUSTER_RADIUS_PX,
  scale: number = 1,
): MapPinCluster[] {
  const safeRadius =
    Number.isFinite(radiusPx) && radiusPx > 0 ? radiusPx : MAP_CLUSTER_RADIUS_PX;
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const clusters: MapPinCluster[] = [];
  for (const pin of pins) {
    let matched: MapPinCluster | null = null;
    for (const cluster of clusters) {
      const screenDistance = Math.hypot(
        (pin.x - cluster.x) * safeScale,
        (pin.y - cluster.y) * safeScale,
      );
      if (screenDistance < safeRadius) {
        matched = cluster;
        break;
      }
    }
    if (matched) {
      matched.items.push(pin);
      const count = matched.items.length;
      matched.x =
        matched.items.reduce((sum, item) => sum + item.x, 0) / count;
      matched.y =
        matched.items.reduce((sum, item) => sum + item.y, 0) / count;
    } else {
      clusters.push({
        id: pin.institution.id,
        x: pin.x,
        y: pin.y,
        items: [pin],
      });
    }
  }

  // Pasada iterativa para fusionar centroides que quedaron demasiado cerca
  // tras promediar las posiciones de los ítems incorporados.
  let merged = true;
  while (merged && clusters.length > 1) {
    merged = false;
    for (let i = 0; i < clusters.length && !merged; i += 1) {
      for (let j = i + 1; j < clusters.length; j += 1) {
        const a = clusters[i]!;
        const b = clusters[j]!;
        const dist = Math.hypot(
          (a.x - b.x) * safeScale,
          (a.y - b.y) * safeScale,
        );
        if (dist < safeRadius) {
          const combined = [...a.items, ...b.items];
          const count = combined.length;
          a.items = combined;
          a.x = combined.reduce((sum, item) => sum + item.x, 0) / count;
          a.y = combined.reduce((sum, item) => sum + item.y, 0) / count;
          clusters.splice(j, 1);
          merged = true;
          break;
        }
      }
    }
  }

  return clusters;
}

export interface MapClusterFocusResult {
  target: MapTransform;
  canSeparateByZoom: boolean;
}

/**
 * Calcula el zoom/pan animado hacia el bounding box de un clúster.
 * Si ni siquiera en zoom máximo los puntos alcanzan separación táctil
 * (coordenadas idénticas o casi idénticas), indica que debe usarse spiderfy.
 */
export function computeMapClusterFocus(
  cluster: MapPinCluster,
  viewportWidth: number,
  viewportHeight: number,
  currentZoom: number = MAP_MIN_ZOOM,
): MapClusterFocusResult {
  const safeW = Math.max(1, viewportWidth);
  const safeH = Math.max(1, viewportHeight);
  const safeCurrentZoom =
    Number.isFinite(currentZoom) && currentZoom > 0 ? currentZoom : MAP_MIN_ZOOM;

  if (cluster.items.length === 0) {
    return {
      target: clampMapTransform(
        { zoom: safeCurrentZoom, panX: 0, panY: 0 },
        safeW,
        safeH,
      ),
      canSeparateByZoom: false,
    };
  }

  let minX = cluster.items[0].x;
  let maxX = cluster.items[0].x;
  let minY = cluster.items[0].y;
  let maxY = cluster.items[0].y;
  for (const pin of cluster.items) {
    minX = Math.min(minX, pin.x);
    maxX = Math.max(maxX, pin.x);
    minY = Math.min(minY, pin.y);
    maxY = Math.max(maxY, pin.y);
  }

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const maxSpan = Math.max(spanX, spanY);
  const separableAtMaxZoom =
    maxSpan > 0.5 &&
    maxSpan * MAP_MAX_ZOOM >= MAP_CLUSTER_RADIUS_PX + 2;

  const desiredSpread = MAP_CLUSTER_TARGET_SPREAD_PX;
  const neededZoom =
    maxSpan > 0.5 ? desiredSpread / maxSpan : MAP_MAX_ZOOM;
  const targetZoom = Math.max(
    MAP_MIN_ZOOM,
    Math.min(
      MAP_MAX_ZOOM,
      Math.max(safeCurrentZoom * 1.6, neededZoom),
    ),
  );

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const target = clampMapTransform(
    {
      zoom: targetZoom,
      panX: (safeW / 2 - centerX) * targetZoom,
      panY: (safeH / 2 - centerY) * targetZoom,
    },
    safeW,
    safeH,
  );

  return {
    target,
    canSeparateByZoom: separableAtMaxZoom,
  };
}

export interface MapSpiderfyOffset {
  dx: number;
  dy: number;
}

/**
 * Distribución radial (~36 px) para desplegar instituciones que comparten
 * exactamente la misma coordenada o que ya están en zoom máximo.
 */
export function buildMapSpiderfyOffsets(
  count: number,
  radiusPx: number = MAP_SPIDERFY_RADIUS_PX,
): MapSpiderfyOffset[] {
  const safeCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  const safeRadius =
    Number.isFinite(radiusPx) && radiusPx > 0 ? radiusPx : MAP_SPIDERFY_RADIUS_PX;
  if (safeCount <= 1) {
    return Array.from({ length: safeCount }, () => ({ dx: 0, dy: 0 }));
  }
  const startAngle = -Math.PI / 2;
  return Array.from({ length: safeCount }, (_, index) => {
    const angle = startAngle + (index * Math.PI * 2) / safeCount;
    return {
      dx: Math.cos(angle) * safeRadius,
      dy: Math.sin(angle) * safeRadius,
    };
  });
}

export interface MapTransform {
  zoom: number;
  panX: number;
  panY: number;
}

export function clampMapTransform(
  transform: MapTransform,
  viewportWidth: number,
  viewportHeight: number,
  extraBottomPan: number = 0,
): MapTransform {
  const safeZoom = Number.isFinite(transform.zoom)
    ? Math.max(MAP_MIN_ZOOM, Math.min(MAP_MAX_ZOOM, transform.zoom))
    : MAP_MIN_ZOOM;

  const maxPanX = Math.max(0, ((safeZoom - 1) * Math.max(1, viewportWidth)) / 2);
  const maxPanYTop = Math.max(0, ((safeZoom - 1) * Math.max(1, viewportHeight)) / 2);
  const maxPanYBottom = maxPanYTop + Math.max(0, extraBottomPan);

  const safePanX = Number.isFinite(transform.panX)
    ? Math.max(-maxPanX, Math.min(maxPanX, transform.panX))
    : 0;
  const safePanY = Number.isFinite(transform.panY)
    ? Math.max(-maxPanYBottom, Math.min(maxPanYTop, transform.panY))
    : 0;

  return {
    zoom: Number(safeZoom.toFixed(3)),
    panX: Math.round(safePanX) || 0,
    panY: Math.round(safePanY) || 0,
  };
}

export function getDynamicDepartmentOptions(
  entries: readonly DirectoryInstitutionExtended[],
): string[] {
  const departments = new Map<string, string>();
  for (const item of entries) {
    const clean = item.departamento.trim();
    const key = normalizeDirectoryText(clean);
    if (key && !departments.has(key)) {
      departments.set(key, clean);
    }
  }
  const sorted = Array.from(departments.values()).sort((a, b) =>
    a.localeCompare(b, 'es'),
  );
  return ['ALL', ...sorted];
}

export interface FilterDirectoryInput {
  entries: readonly DirectoryInstitutionExtended[];
  typeFilter: DirectoryTypeFilter;
  departmentFilter: string;
  query: string;
  userLocation: { latitude: number; longitude: number } | null;
}

export interface FilterDirectoryResult {
  items: DirectoryInstitutionWithDistance[];
  nearestInstitutionId: string | null;
}

export function filterAndSortDirectoryEntries({
  entries,
  typeFilter,
  departmentFilter,
  query,
  userLocation,
}: FilterDirectoryInput): FilterDirectoryResult {
  const normQuery = normalizeDirectoryText(query);
  const normDept = normalizeDirectoryText(departmentFilter);
  const hasValidUserLoc = Boolean(
    userLocation &&
      isValidGeoCoordinate(userLocation.latitude, userLocation.longitude),
  );

  const filtered = entries.filter((entry) => {
    if (typeFilter !== 'ALL' && entry.tipo !== typeFilter) {
      return false;
    }
    if (
      departmentFilter !== 'ALL' &&
      normDept.length > 0 &&
      normalizeDirectoryText(entry.departamento) !== normDept
    ) {
      return false;
    }
    if (!normQuery) {
      return true;
    }
    const searchableAddress =
      normalizeDirectoryText(entry.direccion) === 'direccion pendiente de confirmar'
        ? ''
        : entry.direccion;
    const haystack = normalizeDirectoryText(
      `${entry.nombre} ${entry.municipio} ${entry.departamento} ${searchableAddress} ${getDirectoryTypeLabel(entry.tipo)}`,
    );
    return haystack.includes(normQuery);
  });

  const withDistances: DirectoryInstitutionWithDistance[] = filtered.map(
    (institution) => {
      const distanceKm =
        hasValidUserLoc &&
        userLocation &&
        institution.hasValidCoordinates &&
        institution.latitud !== null &&
        institution.longitud !== null
          ? calculateHaversineKm(
              userLocation.latitude,
              userLocation.longitude,
              institution.latitud,
              institution.longitud,
            )
          : null;

      return {
        institution,
        distanceKm,
        distanceLabel: formatApproxDistance(distanceKm),
        isNearest: false,
      };
    },
  );

  if (hasValidUserLoc) {
    withDistances.sort((a, b) => {
      if (a.distanceKm !== null && b.distanceKm !== null) {
        return a.distanceKm - b.distanceKm;
      }
      if (a.distanceKm !== null) return -1;
      if (b.distanceKm !== null) return 1;
      return a.institution.nombre.localeCompare(b.institution.nombre, 'es');
    });

    const firstWithDistance = withDistances.find((item) => item.distanceKm !== null);
    if (firstWithDistance) {
      firstWithDistance.isNearest = true;
      return {
        items: withDistances,
        nearestInstitutionId: firstWithDistance.institution.id,
      };
    }
  } else {
    withDistances.sort((a, b) => {
      const deptCmp = a.institution.departamento.localeCompare(
        b.institution.departamento,
        'es',
      );
      if (deptCmp !== 0) return deptCmp;
      return a.institution.nombre.localeCompare(b.institution.nombre, 'es');
    });
  }

  return {
    items: withDistances,
    nearestInstitutionId: null,
  };
}
