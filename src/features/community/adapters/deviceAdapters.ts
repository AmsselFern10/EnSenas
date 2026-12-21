import type * as ClipboardModule from 'expo-clipboard';
import { Linking } from 'react-native';
import type * as ExpoLocationModule from 'expo-location';
import {
  buildTelUrlFromPhone,
  isValidGeoCoordinate,
  sanitizeHttpsUrl,
  sanitizeTelUrl,
} from '../utils/directoryMap';

let cachedLocationModule: typeof ExpoLocationModule | null | undefined;
let cachedClipboardModule: typeof ClipboardModule | null | undefined;

function getExpoLocationModule(): typeof ExpoLocationModule | null {
  if (cachedLocationModule !== undefined) {
    return cachedLocationModule;
  }
  try {
    cachedLocationModule = require('expo-location') as typeof ExpoLocationModule;
  } catch {
    cachedLocationModule = null;
  }
  return cachedLocationModule;
}

function getExpoClipboardModule(): typeof ClipboardModule | null {
  if (cachedClipboardModule !== undefined) {
    return cachedClipboardModule;
  }
  try {
    cachedClipboardModule = require('expo-clipboard') as typeof ClipboardModule;
  } catch {
    cachedClipboardModule = null;
  }
  return cachedClipboardModule;
}

export const DEFAULT_LOCATION_TIMEOUT_MS = 10_000;

export interface DeviceCoordinates {
  latitude: number;
  longitude: number;
}

export type LocationPermissionResolution =
  | { state: 'granted' }
  | { state: 'undetermined' }
  | { state: 'denied_temp' }
  | { state: 'denied_permanent' }
  | { state: 'services_disabled' }
  | { state: 'unavailable' };

export type LocationLookupResult =
  | {
      status: 'granted';
      coords: DeviceCoordinates;
    }
  | {
      status:
        | 'undetermined'
        | 'denied_temp'
        | 'denied_permanent'
        | 'services_disabled'
        | 'timeout'
        | 'error'
        | 'unavailable';
      message: string;
    };

export interface LocationProvider {
  requestPermission: () => Promise<LocationPermissionResolution>;
  getCurrentCoordinates: (timeoutMs: number) => Promise<DeviceCoordinates | null>;
}

interface NavigatorGeolocationPosition {
  coords?: {
    latitude?: unknown;
    longitude?: unknown;
  };
}

interface NavigatorGeolocationError {
  code?: number;
  message?: string;
}

interface NavigatorGeolocationLike {
  getCurrentPosition?: (
    success: (position: NavigatorGeolocationPosition) => void,
    error?: (err: NavigatorGeolocationError) => void,
    options?: {
      enableHighAccuracy?: boolean;
      timeout?: number;
      maximumAge?: number;
    },
  ) => void;
}

function getRuntimeNavigatorGeolocation(): NavigatorGeolocationLike | null {
  const nav = (globalThis as { navigator?: { geolocation?: NavigatorGeolocationLike } })
    .navigator;
  if (nav?.geolocation && typeof nav.geolocation.getCurrentPosition === 'function') {
    return nav.geolocation;
  }
  return null;
}

function hasNativeExpoLocation(
  ExpoLocation: typeof ExpoLocationModule | null = getExpoLocationModule(),
): ExpoLocation is typeof ExpoLocationModule {
  return Boolean(
    ExpoLocation &&
      typeof ExpoLocation.getForegroundPermissionsAsync === 'function' &&
      typeof ExpoLocation.requestForegroundPermissionsAsync === 'function' &&
      typeof ExpoLocation.getCurrentPositionAsync === 'function',
  );
}

function mapExpoPermissionStatus(
  status: string | undefined,
  canAskAgain: boolean | undefined,
): LocationPermissionResolution {
  if (status === 'granted') return { state: 'granted' };
  if (status === 'undetermined') return { state: 'undetermined' };
  if (status === 'denied') {
    return canAskAgain === false
      ? { state: 'denied_permanent' }
      : { state: 'denied_temp' };
  }
  return { state: 'unavailable' };
}

/**
 * Consulta el estado real del permiso de ubicación sin solicitar diálogo.
 * Se usa al volver de Ajustes del sistema (AppState === 'active').
 */
export async function getCurrentLocationPermissionState(): Promise<LocationPermissionResolution> {
  const ExpoLocation = getExpoLocationModule();
  if (!hasNativeExpoLocation(ExpoLocation)) {
    return { state: 'unavailable' };
  }
  try {
    if (typeof ExpoLocation.hasServicesEnabledAsync === 'function') {
      const servicesEnabled =
        await ExpoLocation.hasServicesEnabledAsync().catch(() => true);
      if (!servicesEnabled) {
        return { state: 'services_disabled' };
      }
    }
    const permission = await ExpoLocation.getForegroundPermissionsAsync();
    return mapExpoPermissionStatus(
      permission.status,
      permission.canAskAgain,
    );
  } catch {
    return { state: 'unavailable' };
  }
}

/**
 * Adaptador nativo real con expo-location (Android/iOS) y respaldo web por
 * `navigator.geolocation` cuando el entorno no expone el módulo nativo.
 */
export function createDefaultLocationProvider(): LocationProvider | null {
  const ExpoLocation = getExpoLocationModule();
  if (hasNativeExpoLocation(ExpoLocation)) {
    return {
      requestPermission: async () => {
        try {
          if (typeof ExpoLocation.hasServicesEnabledAsync === 'function') {
            const servicesEnabled =
              await ExpoLocation.hasServicesEnabledAsync().catch(() => true);
            if (!servicesEnabled) {
              return { state: 'services_disabled' };
            }
          }
          const current = await ExpoLocation.getForegroundPermissionsAsync();
          if (current.status === 'granted') {
            return { state: 'granted' };
          }
          if (current.status === 'denied' && current.canAskAgain === false) {
            return { state: 'denied_permanent' };
          }
          const requested =
            await ExpoLocation.requestForegroundPermissionsAsync();
          return mapExpoPermissionStatus(
            requested.status,
            requested.canAskAgain,
          );
        } catch {
          return { state: 'unavailable' };
        }
      },
      getCurrentCoordinates: async () => {
        const position = await ExpoLocation.getCurrentPositionAsync({
          accuracy: ExpoLocation.Accuracy.Balanced,
          mayShowUserSettingsDialog: true,
        });
        const coords = position?.coords;
        if (!coords) return null;
        if (!isValidGeoCoordinate(coords.latitude, coords.longitude)) {
          return null;
        }
        return {
          latitude: coords.latitude,
          longitude: coords.longitude,
        };
      },
    };
  }

  const geolocation = getRuntimeNavigatorGeolocation();
  if (!geolocation || !geolocation.getCurrentPosition) {
    return null;
  }

  return {
    requestPermission: async () => ({ state: 'undetermined' }),
    getCurrentCoordinates: (timeoutMs: number) =>
      new Promise<DeviceCoordinates | null>((resolve, reject) => {
        geolocation.getCurrentPosition?.(
          (position) => {
            const lat = position.coords?.latitude;
            const lng = position.coords?.longitude;
            if (isValidGeoCoordinate(lat, lng)) {
              resolve({ latitude: lat as number, longitude: lng as number });
              return;
            }
            resolve(null);
          },
          (err) => {
            const code = err?.code;
            if (code === 1) {
              reject(new Error('PERMISSION_DENIED'));
              return;
            }
            if (code === 3) {
              reject(new Error('TIMEOUT'));
              return;
            }
            reject(new Error('POSITION_UNAVAILABLE'));
          },
          {
            enableHighAccuracy: false,
            timeout: timeoutMs,
            maximumAge: 30_000,
          },
        );
      }),
  };
}

export async function requestCurrentLocationOnce(
  provider?: LocationProvider | null,
  options?: {
    timeoutMs?: number;
    isCancelled?: () => boolean;
  },
): Promise<LocationLookupResult> {
  const isCancelled = options?.isCancelled ?? (() => false);
  const timeoutMs =
    typeof options?.timeoutMs === 'number' &&
    Number.isFinite(options.timeoutMs) &&
    options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_LOCATION_TIMEOUT_MS;

  const activeProvider =
    provider === undefined ? createDefaultLocationProvider() : provider;

  if (!activeProvider) {
    return {
      status: 'unavailable',
      message:
        'La ubicación del dispositivo no está disponible en este momento. Puedes filtrar por departamento o municipio.',
    };
  }

  let timerHandle: ReturnType<typeof setTimeout> | null = null;
  try {
    const permission = await activeProvider.requestPermission();
    if (isCancelled()) {
      return {
        status: 'error',
        message: 'Búsqueda de ubicación cancelada.',
      };
    }

    if (permission.state === 'undetermined') {
      return {
        status: 'undetermined',
        message:
          'Aún no has autorizado el permiso de ubicación. Toca «Cerca de mí» para permitirlo.',
      };
    }
    if (permission.state === 'denied_temp') {
      return {
        status: 'denied_temp',
        message:
          'No autorizaste el permiso de ubicación. Puedes intentarlo de nuevo o filtrar por departamento.',
      };
    }
    if (permission.state === 'denied_permanent') {
      return {
        status: 'denied_permanent',
        message:
          'El permiso de ubicación está desactivado para EnSeñas. Puedes activarlo desde Ajustes o buscar manualmente.',
      };
    }
    if (permission.state === 'services_disabled') {
      return {
        status: 'services_disabled',
        message:
          'La ubicación del teléfono está apagada. Enciéndela o busca por departamento.',
      };
    }
    if (permission.state === 'unavailable') {
      return {
        status: 'unavailable',
        message:
          'La ubicación no está disponible en este teléfono. Puedes filtrar por departamento o municipio.',
      };
    }

    const timeoutPromise = new Promise<'__TIMEOUT__'>((resolve) => {
      timerHandle = setTimeout(() => {
        resolve('__TIMEOUT__');
      }, timeoutMs);
    });

    const outcome = await Promise.race([
      activeProvider.getCurrentCoordinates(timeoutMs),
      timeoutPromise,
    ]);

    if (timerHandle !== null) {
      clearTimeout(timerHandle);
      timerHandle = null;
    }

    if (isCancelled()) {
      return {
        status: 'error',
        message: 'Búsqueda de ubicación cancelada.',
      };
    }

    if (outcome === '__TIMEOUT__') {
      return {
        status: 'timeout',
        message:
          'No pudimos obtener tu ubicación a tiempo. Puedes intentarlo de nuevo o usar los filtros.',
      };
    }

    if (!outcome || !isValidGeoCoordinate(outcome.latitude, outcome.longitude)) {
      return {
        status: 'error',
        message:
          'No pudimos leer una ubicación válida en este momento. Puedes filtrar por departamento.',
      };
    }

    return {
      status: 'granted',
      coords: {
        latitude: outcome.latitude,
        longitude: outcome.longitude,
      },
    };
  } catch (err) {
    if (timerHandle !== null) {
      clearTimeout(timerHandle);
      timerHandle = null;
    }
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'PERMISSION_DENIED') {
      return {
        status: 'denied_temp',
        message:
          'No autorizaste el permiso de ubicación. Puedes intentarlo de nuevo o filtrar por departamento.',
      };
    }
    if (msg === 'TIMEOUT') {
      return {
        status: 'timeout',
        message:
          'No pudimos obtener tu ubicación a tiempo. Puedes intentarlo de nuevo o usar los filtros.',
      };
    }
    return {
      status: 'error',
      message:
        'Ocurrió un problema al consultar tu ubicación. Seguimos mostrando todas las instituciones.',
    };
  } finally {
    if (timerHandle !== null) {
      clearTimeout(timerHandle);
    }
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  const clean = typeof text === 'string' ? text.trim() : '';
  if (!clean) return false;
  const Clipboard = getExpoClipboardModule();
  if (!Clipboard || typeof Clipboard.setStringAsync !== 'function') {
    return false;
  }
  try {
    await Clipboard.setStringAsync(clean);
    return true;
  } catch {
    return false;
  }
}

export async function openSafeExternalUrl(
  rawUrl: unknown,
): Promise<{ ok: boolean; errorMessage?: string }> {
  const safeUrl = sanitizeHttpsUrl(rawUrl);
  if (!safeUrl) {
    return {
      ok: false,
      errorMessage: 'Este enlace no está disponible o no es seguro.',
    };
  }

  try {
    const supported = await Linking.canOpenURL(safeUrl);
    if (!supported) {
      return {
        ok: false,
        errorMessage: 'No encontramos una aplicación para abrir este enlace.',
      };
    }
    await Linking.openURL(safeUrl);
    return { ok: true };
  } catch {
    return {
      ok: false,
      errorMessage: 'No fue posible abrir este enlace en tu teléfono.',
    };
  }
}

export async function openSafeTelUrl(
  rawPhoneOrTelUrl: unknown,
): Promise<{ ok: boolean; errorMessage?: string }> {
  const raw =
    typeof rawPhoneOrTelUrl === 'string' ? rawPhoneOrTelUrl.trim() : '';
  const safeUrl = /^tel:/i.test(raw)
    ? sanitizeTelUrl(raw)
    : buildTelUrlFromPhone(raw);
  if (!safeUrl) {
    return {
      ok: false,
      errorMessage: 'Este número de teléfono no está disponible o no es válido.',
    };
  }
  try {
    const supported = await Linking.canOpenURL(safeUrl);
    if (!supported) {
      return {
        ok: false,
        errorMessage: 'No encontramos una aplicación para llamar en este teléfono.',
      };
    }
    await Linking.openURL(safeUrl);
    return { ok: true };
  } catch {
    return {
      ok: false,
      errorMessage: 'No fue posible iniciar la llamada en tu teléfono.',
    };
  }
}

export async function openDeviceSettingsSafe(): Promise<boolean> {
  try {
    await Linking.openSettings();
    return true;
  } catch {
    return false;
  }
}
