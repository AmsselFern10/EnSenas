/**
 * Cliente S3-compatible mínimo para Cloudflare R2 con firma AWS SigV4.
 *
 * Diseñado para Deno / Supabase Edge Functions usando únicamente Web Crypto
 * (`crypto.subtle`) y `fetch`, sin SDKs pesados.
 *
 * Secretos requeridos en Supabase Edge Functions:
 *   - R2_ACCOUNT_ID
 *   - R2_ACCESS_KEY_ID
 *   - R2_SECRET_ACCESS_KEY
 *   - R2_PUBLIC_URL_MEDIA      (senas-media)
 *   - R2_PUBLIC_URL_MODELS     (modelos-ia)
 *   - R2_PUBLIC_URL_RESOURCES  (recursos)
 */

export type R2Bucket = 'senas-media' | 'modelos-ia' | 'recursos';

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpointHost: string;
  publicUrls: Record<R2Bucket, string>;
}

export interface R2ObjectHead {
  exists: boolean;
  size: number;
  contentType: string;
  etag?: string;
}

export interface R2ListedObject {
  key: string;
  size: number;
}

const REGION = 'auto';
const SERVICE = 's3';
const EMPTY_PAYLOAD_HASH =
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

/**
 * Los objetos se suben bajo rutas únicas no sobrescribibles; por eso se fija
 * una caché inmutable de un año en la cabecera firmada del PUT.
 */
export const R2_IMMUTABLE_CACHE_CONTROL =
  'public, max-age=31536000, immutable';

const encoder = new TextEncoder();

function readRequiredEnv(name: string): string {
  const value = (Deno.env.get(name) ?? '').trim();
  if (!value) {
    throw new Error(`Falta el secreto requerido de Cloudflare R2: ${name}`);
  }
  return value;
}

function normalizePublicBase(name: string): string {
  const value = readRequiredEnv(name).replace(/\/+$/, '');
  if (!/^https:\/\//i.test(value)) {
    throw new Error(`El secreto ${name} debe iniciar con https://`);
  }
  return value;
}

let cachedConfig: R2Config | null = null;

export function getR2Config(): R2Config {
  if (cachedConfig) return cachedConfig;
  const accountId = readRequiredEnv('R2_ACCOUNT_ID');
  cachedConfig = {
    accountId,
    accessKeyId: readRequiredEnv('R2_ACCESS_KEY_ID'),
    secretAccessKey: readRequiredEnv('R2_SECRET_ACCESS_KEY'),
    endpointHost: `${accountId}.r2.cloudflarestorage.com`,
    publicUrls: {
      'senas-media': normalizePublicBase('R2_PUBLIC_URL_MEDIA'),
      'modelos-ia': normalizePublicBase('R2_PUBLIC_URL_MODELS'),
      recursos: normalizePublicBase('R2_PUBLIC_URL_RESOURCES'),
    },
  };
  return cachedConfig;
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeObjectKey(key: string): string {
  return key
    .replace(/^\/+/, '')
    .split('/')
    .map((segment) => encodeRfc3986(segment))
    .join('/');
}

function toHex(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let out = '';
  for (let i = 0; i < view.length; i += 1) {
    out += view[i].toString(16).padStart(2, '0');
  }
  return out;
}

async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === 'string' ? encoder.encode(data) : data;
  const digest = await crypto.subtle.digest(
    'SHA-256',
    bytes as unknown as BufferSource,
  );
  return toHex(digest);
}

async function hmacSha256(
  key: Uint8Array | string,
  message: string,
): Promise<Uint8Array> {
  const rawKey = typeof key === 'string' ? encoder.encode(key) : key;
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    rawKey as unknown as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message));
  return new Uint8Array(sig);
}

async function deriveSigningKey(
  secretAccessKey: string,
  dateStamp: string,
): Promise<Uint8Array> {
  const kDate = await hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = await hmacSha256(kDate, REGION);
  const kService = await hmacSha256(kRegion, SERVICE);
  return await hmacSha256(kService, 'aws4_request');
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

function buildCanonicalQueryString(
  params: Record<string, string | undefined>,
): string {
  return Object.entries(params)
    .filter((entry): entry is [string, string] => entry[1] !== undefined)
    .sort(([aKey, aVal], [bKey, bVal]) => {
      // SigV4 exige orden lexicográfico por byte sobre nombres y valores
      // codificados (no localeCompare, que depende del locale).
      const encAKey = encodeRfc3986(aKey);
      const encBKey = encodeRfc3986(bKey);
      if (encAKey !== encBKey) return encAKey < encBKey ? -1 : 1;
      const encAVal = encodeRfc3986(aVal);
      const encBVal = encodeRfc3986(bVal);
      return encAVal < encBVal ? -1 : encAVal > encBVal ? 1 : 0;
    })
    .map(([key, value]) => `${encodeRfc3986(key)}=${encodeRfc3986(value)}`)
    .join('&');
}

export function getR2PublicUrl(bucket: R2Bucket, key: string): string {
  const cfg = getR2Config();
  return `${cfg.publicUrls[bucket]}/${encodeObjectKey(key)}`;
}

/**
 * Genera una URL prefirmada PUT (SigV4 en query string) para subida directa
 * desde el Panel Web Admin hacia Cloudflare R2.
 *
 * Firmamos `host` y `cache-control` (NO `content-type`) para evitar
 * desajustes `SignatureDoesNotMatch` si el navegador normaliza el Content-Type.
 * El cliente debe enviar la cabecera `cache-control` con el valor devuelto; el
 * `Content-Type` real se valida igualmente en `confirm` mediante `HEAD`.
 */
export async function presignPutObject(
  bucket: R2Bucket,
  key: string,
  expiresInSeconds = 3600,
  options: { cacheControl?: string } = {},
): Promise<{ signedUrl: string; expiresInSeconds: number; cacheControl: string }> {
  const cfg = getR2Config();
  const clampedExpires = Math.max(60, Math.min(86_400, Math.trunc(expiresInSeconds)));
  const cacheControl = (options.cacheControl ?? R2_IMMUTABLE_CACHE_CONTROL).trim();
  const { amzDate, dateStamp } = formatAmzDate(new Date());
  const credentialScope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
  const canonicalUri = `/${encodeRfc3986(bucket)}/${encodeObjectKey(key)}`;

  const queryParams: Record<string, string> = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${cfg.accessKeyId}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(clampedExpires),
    'X-Amz-SignedHeaders': 'cache-control;host',
  };
  const canonicalQuery = buildCanonicalQueryString(queryParams);
  const canonicalHeaders = `cache-control:${cacheControl}\nhost:${cfg.endpointHost}\n`;
  const canonicalRequest = [
    'PUT',
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    'cache-control;host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = await deriveSigningKey(cfg.secretAccessKey, dateStamp);
  const signature = toHex(await hmacSha256(signingKey, stringToSign));
  const signedUrl = `https://${cfg.endpointHost}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
  return { signedUrl, expiresInSeconds: clampedExpires, cacheControl };
}

async function signedR2Fetch(options: {
  method: 'HEAD' | 'GET' | 'DELETE' | 'POST';
  bucket: R2Bucket;
  key?: string;
  query?: Record<string, string | undefined>;
  headers?: Record<string, string>;
  body?: Uint8Array | string;
}): Promise<Response> {
  const cfg = getR2Config();
  const { amzDate, dateStamp } = formatAmzDate(new Date());
  const credentialScope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
  const canonicalUri = options.key
    ? `/${encodeRfc3986(options.bucket)}/${encodeObjectKey(options.key)}`
    : `/${encodeRfc3986(options.bucket)}`;
  const canonicalQuery = buildCanonicalQueryString(options.query ?? {});
  const payloadHash = options.body
    ? await sha256Hex(options.body)
    : EMPTY_PAYLOAD_HASH;

  const headerMap: Record<string, string> = {
    host: cfg.endpointHost,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  for (const [rawKey, rawValue] of Object.entries(options.headers ?? {})) {
    headerMap[rawKey.toLowerCase()] = rawValue.trim();
  }

  const sortedHeaderKeys = Object.keys(headerMap).sort();
  const canonicalHeaders = sortedHeaderKeys
    .map((k) => `${k}:${headerMap[k]}\n`)
    .join('');
  const signedHeaders = sortedHeaderKeys.join(';');

  const canonicalRequest = [
    options.method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = await deriveSigningKey(cfg.secretAccessKey, dateStamp);
  const signature = toHex(await hmacSha256(signingKey, stringToSign));

  const requestHeaders = new Headers();
  for (const k of sortedHeaderKeys) {
    if (k !== 'host') {
      requestHeaders.set(k, headerMap[k]);
    }
  }
  requestHeaders.set('Accept-Encoding', 'identity');
  requestHeaders.set(
    'Authorization',
    `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  );

  const url = `https://${cfg.endpointHost}${canonicalUri}${canonicalQuery ? `?${canonicalQuery}` : ''}`;
  return fetch(url, {
    method: options.method,
    headers: requestHeaders,
    body: options.body as unknown as BodyInit | undefined,
  });
}

export async function headObject(
  bucket: R2Bucket,
  key: string,
): Promise<R2ObjectHead> {
  const res = await signedR2Fetch({ method: 'HEAD', bucket, key });
  if (res.status === 404) {
    return { exists: false, size: 0, contentType: '' };
  }
  if (!res.ok) {
    throw new Error(`R2 HEAD ${bucket}/${key} falló con HTTP ${res.status}`);
  }
  const size = Number(res.headers.get('content-length') ?? 0);
  const contentType = (res.headers.get('content-type') ?? '')
    .toLowerCase()
    .split(';')[0]
    .trim();
  const etag = res.headers.get('etag') ?? undefined;
  return {
    exists: true,
    size: Number.isFinite(size) ? size : 0,
    contentType,
    etag,
  };
}

export async function getObjectBytes(
  bucket: R2Bucket,
  key: string,
): Promise<ArrayBuffer | null> {
  const res = await signedR2Fetch({ method: 'GET', bucket, key });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`R2 GET ${bucket}/${key} falló con HTTP ${res.status}`);
  }
  return await res.arrayBuffer();
}

/**
 * Lee únicamente los primeros `maxBytes` de un objeto con Range GET firmado.
 * Se usa en `confirm` para validar magic bytes sin descargar videos completos.
 */
export async function getObjectPrefixBytes(
  bucket: R2Bucket,
  key: string,
  maxBytes = 64,
): Promise<Uint8Array | null> {
  const safeMax = Math.max(1, Math.min(Math.trunc(maxBytes), 4096));
  const res = await signedR2Fetch({
    method: 'GET',
    bucket,
    key,
    headers: { range: `bytes=0-${safeMax - 1}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`R2 GET Range ${bucket}/${key} falló con HTTP ${res.status}`);
  }
  const buffer = await res.arrayBuffer();
  return new Uint8Array(buffer.slice(0, safeMax));
}

export async function deleteObjects(
  bucket: R2Bucket,
  keys: string[],
): Promise<void> {
  const cleanKeys = keys.map((k) => k.trim().replace(/^\/+/, '')).filter(Boolean);
  for (const key of cleanKeys) {
    const res = await signedR2Fetch({ method: 'DELETE', bucket, key });
    if (!res.ok && res.status !== 404 && res.status !== 204) {
      throw new Error(`R2 DELETE ${bucket}/${key} falló con HTTP ${res.status}`);
    }
  }
}

function decodeXmlEntities(value: string): string {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'");
}

function extractXmlTag(block: string, tag: string): string | null {
  const match = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(block);
  return match ? decodeXmlEntities(match[1].trim()) : null;
}

export async function listObjects(
  bucket: R2Bucket,
  prefix = '',
): Promise<R2ListedObject[]> {
  const items: R2ListedObject[] = [];
  let continuationToken: string | undefined;

  for (let page = 0; page < 50; page += 1) {
    const res = await signedR2Fetch({
      method: 'GET',
      bucket,
      query: {
        'list-type': '2',
        'max-keys': '1000',
        prefix: prefix || undefined,
        'continuation-token': continuationToken,
      },
    });
    if (!res.ok) {
      throw new Error(`R2 ListObjectsV2 ${bucket} falló con HTTP ${res.status}`);
    }
    const xml = await res.text();
    const contentRegex = /<Contents>([\s\S]*?)<\/Contents>/g;
    let match: RegExpExecArray | null;
    while ((match = contentRegex.exec(xml)) !== null) {
      const block = match[1];
      const key = extractXmlTag(block, 'Key');
      const sizeRaw = extractXmlTag(block, 'Size');
      const size = Number(sizeRaw ?? 0);
      if (key) {
        items.push({ key, size: Number.isFinite(size) ? size : 0 });
      }
    }
    const truncated = extractXmlTag(xml, 'IsTruncated') === 'true';
    const nextToken = extractXmlTag(xml, 'NextContinuationToken') ?? undefined;
    if (!truncated || !nextToken) break;
    continuationToken = nextToken;
  }

  return items;
}
