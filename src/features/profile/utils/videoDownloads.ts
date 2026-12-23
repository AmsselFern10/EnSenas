import { MAX_LRU_CACHE_BYTES } from '@/data/local/lruVideoCache';
import { checkIsWifiConnection } from '@/data/local/networkAdapter';
import { dictionaryRepository } from '@/data/repositories/dictionaryRepository';
import type { MultimediaSena } from '@/data/supabase/types';

export interface VideoDownloadEligibilityInput {
  isOnline: boolean;
  isWifi: boolean | null;
  wifiOnly: boolean;
}

export interface VideoDownloadEligibilityResult {
  allowed: boolean;
  message?: string;
}

export const OFFLINE_DOWNLOAD_MESSAGE =
  'No tienes conexión a internet en este momento. Conéctate para descargar los videos.';

export const WIFI_REQUIRED_MESSAGE =
  'Estás usando datos móviles. Conecta tu teléfono a Wi-Fi o desactiva «Descargar solo con Wi-Fi».';

export const WIFI_UNKNOWN_MESSAGE =
  'No pudimos comprobar tu conexión. Conéctate a Wi-Fi o desactiva «Descargar solo con Wi-Fi».';

export const NO_VIDEOS_AVAILABLE_MESSAGE =
  'Todavía no hay videos disponibles para descargar. Cuando el catálogo los tenga, podrás guardarlos aquí para verlos sin internet.';

export function evaluateVideoDownloadEligibility(
  input: VideoDownloadEligibilityInput,
): VideoDownloadEligibilityResult {
  if (!input.isOnline) {
    return { allowed: false, message: OFFLINE_DOWNLOAD_MESSAGE };
  }
  if (input.wifiOnly) {
    if (input.isWifi === null) {
      return { allowed: false, message: WIFI_UNKNOWN_MESSAGE };
    }
    if (!input.isWifi) {
      return { allowed: false, message: WIFI_REQUIRED_MESSAGE };
    }
  }
  return { allowed: true };
}

export function selectDownloadableVideos(
  multimedia: readonly MultimediaSena[],
): MultimediaSena[] {
  if (!Array.isArray(multimedia)) return [];
  return multimedia.filter(
    (item) =>
      item &&
      item.activo &&
      (item.tipo_recurso === 'VIDEO' || item.tipo_recurso === 'AVATAR') &&
      typeof item.tamano_bytes === 'number' &&
      Number.isFinite(item.tamano_bytes) &&
      item.tamano_bytes > 0 &&
      item.tamano_bytes <= MAX_LRU_CACHE_BYTES,
  );
}

export interface DownloadAllVideosInput extends VideoDownloadEligibilityInput {
  multimedia: readonly MultimediaSena[];
  resolveMediaUri?: (media: MultimediaSena) => Promise<string | null>;
  checkWifi?: () => Promise<boolean | null>;
}

export interface DownloadAllVideosResult {
  attempted: number;
  downloaded: number;
  failed: number;
  message: string;
}

/**
 * Descarga secuencialmente los videos del catálogo respetando conectividad,
 * la preferencia de Wi-Fi y `tamano_bytes`. Nunca simula descargas falsas.
 */
export async function downloadAllVideos(
  input: DownloadAllVideosInput,
): Promise<DownloadAllVideosResult> {
  const eligibility = evaluateVideoDownloadEligibility(input);
  if (!eligibility.allowed) {
    return {
      attempted: 0,
      downloaded: 0,
      failed: 0,
      message: eligibility.message ?? OFFLINE_DOWNLOAD_MESSAGE,
    };
  }

  const candidates = selectDownloadableVideos(input.multimedia);
  if (candidates.length === 0) {
    return {
      attempted: 0,
      downloaded: 0,
      failed: 0,
      message: NO_VIDEOS_AVAILABLE_MESSAGE,
    };
  }

  const resolver =
    input.resolveMediaUri ??
    ((media: MultimediaSena) =>
      dictionaryRepository.resolveMediaUri(media, { allowNetwork: true }));

  const checkWifi = input.checkWifi;
  let downloaded = 0;
  let failed = 0;
  for (const media of candidates) {
    if (input.wifiOnly && checkWifi) {
      const isWifiNow = await checkWifi().catch(() => null);
      if (isWifiNow !== true) {
        failed += candidates.length - downloaded - failed;
        break;
      }
    }
    try {
      const resolved = await resolver(media);
      if (resolved) {
        downloaded += 1;
      } else {
        failed += 1;
      }
    } catch {
      failed += 1;
    }
  }

  if (downloaded > 0 && failed === 0) {
    return {
      attempted: candidates.length,
      downloaded,
      failed,
      message: `Se guardaron ${downloaded} ${
        downloaded === 1 ? 'video' : 'videos'
      } para verlos sin internet.`,
    };
  }
  if (downloaded > 0) {
    return {
      attempted: candidates.length,
      downloaded,
      failed,
      message: `Se guardaron ${downloaded} de ${candidates.length} videos. Algunos no se pudieron descargar; puedes intentarlo de nuevo.`,
    };
  }
  return {
    attempted: candidates.length,
    downloaded: 0,
    failed,
    message:
      'No pudimos descargar los videos en este momento. Es posible que los archivos aún no estén disponibles; inténtalo más tarde.',
  };
}
