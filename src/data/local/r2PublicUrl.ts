/**
 * Resolución centralizada de URLs públicas en Cloudflare R2.
 *
 * Los nombres de archivo almacenados en PostgreSQL (`storage_path`,
 * `poster_path`, `modelo_path`, `labels_path`) son siempre rutas relativas
 * neutras sin dominio. Este helper concatena la variable pública del bucket
 * correspondiente.
 *
 * Nota Expo/Metro: las variables `EXPO_PUBLIC_*` deben leerse con acceso
 * estático literal (`process.env.EXPO_PUBLIC_...`) para que el bundler las
 * incruste correctamente en tiempo de compilación.
 */

export type R2Bucket = 'senas-media' | 'modelos-ia' | 'recursos';

function isSafeHttpsBaseUrl(rawUrl: string): boolean {
  return (
    /^https:\/\//i.test(rawUrl) &&
    !rawUrl.includes('tu-bucket') &&
    !rawUrl.includes('tu-proyecto')
  );
}

function normalizeBaseUrl(raw: string | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed || !isSafeHttpsBaseUrl(trimmed)) return null;
  return trimmed;
}

/**
 * Expo/Metro incrusta la lectura estática `process.env.EXPO_PUBLIC_*` en tiempo
 * de compilación. En Jest (sin el bundler de Expo) esa lectura se resuelve a
 * `undefined`, por lo que se conserva un lectura dinámica como respaldo para
 * pruebas y para entornos donde la variable se inyecta en tiempo de ejecución.
 */
function readExpoPublicEnv(
  inlinedValue: string | undefined,
  key: string,
): string | undefined {
  if (typeof inlinedValue === 'string' && inlinedValue.trim().length > 0) {
    return inlinedValue;
  }
  const runtimeEnv = typeof process !== 'undefined' ? process.env : undefined;
  const dynamicValue = runtimeEnv?.[key];
  return typeof dynamicValue === 'string' ? dynamicValue : inlinedValue;
}

export function resolveR2BucketBaseUrl(bucket: R2Bucket): string | null {
  switch (bucket) {
    case 'senas-media':
      return normalizeBaseUrl(
        readExpoPublicEnv(
          process.env.EXPO_PUBLIC_R2_MEDIA_URL,
          'EXPO_PUBLIC_R2_MEDIA_URL',
        ),
      );
    case 'modelos-ia':
      return normalizeBaseUrl(
        readExpoPublicEnv(
          process.env.EXPO_PUBLIC_R2_MODELS_URL,
          'EXPO_PUBLIC_R2_MODELS_URL',
        ),
      );
    case 'recursos':
      return normalizeBaseUrl(
        readExpoPublicEnv(
          process.env.EXPO_PUBLIC_R2_RESOURCES_URL,
          'EXPO_PUBLIC_R2_RESOURCES_URL',
        ),
      );
  }
}

export function sanitizeR2ObjectPath(
  rawPath: string | null | undefined,
): string | null {
  if (typeof rawPath !== 'string') return null;
  const cleaned = rawPath.trim().replace(/^\/+/, '');
  if (!cleaned) return null;
  if (cleaned.includes('\\')) return null;
  if (/(^|\/)\.\.(\/|$)/.test(cleaned)) return null;
  return cleaned;
}

function encodeR2ObjectKey(objectPath: string): string {
  return objectPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

export function buildR2PublicUrl(
  bucket: R2Bucket,
  storagePath: string | null | undefined,
  updatedAt?: string,
): string | null {
  const baseUrl = resolveR2BucketBaseUrl(bucket);
  const safePath = sanitizeR2ObjectPath(storagePath);
  if (!baseUrl || !safePath) return null;

  const fullUrl = `${baseUrl}/${encodeR2ObjectKey(safePath)}`;
  const version = typeof updatedAt === 'string' ? updatedAt.trim() : '';
  if (!version) return fullUrl;
  return `${fullUrl}?v=${encodeURIComponent(version)}`;
}
