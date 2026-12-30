/**
 * Rate limiting best-effort en memoria por isolate de Edge Function.
 * No sustituye la protección del proveedor (WAF/CDN); es una primera barrera
 * para endpoints administrativos. En producción se complementa con límites
 * del hosting y monitoreo.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 5000;

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
}

export function consumeRateLimit(
  key: string,
  options: RateLimitOptions,
  now: number = Date.now(),
): boolean {
  const current = buckets.get(key);
  if (!current || now >= current.resetAt) {
    if (buckets.size >= MAX_BUCKETS) {
      // Podado simple de entradas expiradas para evitar crecimiento sin cota.
      for (const [bucketKey, bucket] of buckets) {
        if (now >= bucket.resetAt) buckets.delete(bucketKey);
      }
    }
    buckets.set(key, { count: 1, resetAt: now + options.windowMs });
    return true;
  }
  if (current.count >= options.limit) return false;
  current.count += 1;
  return true;
}

/** Solo para pruebas. */
export function resetRateLimitStore(): void {
  buckets.clear();
}
