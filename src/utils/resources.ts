import type { Recurso } from '@/data/supabase/types';

export const ALLOWED_RESOURCE_EXTENSIONS: readonly string[] = [
  '.pdf',
  '.webp',
  '.png',
  '.jpg',
  '.jpeg',
  '.mp4',
  '.txt',
];

export const ALLOWED_RESOURCE_MIME_TYPES: readonly string[] = [
  'application/pdf',
  'image/webp',
  'image/png',
  'image/jpeg',
  'video/mp4',
  'text/plain',
];

export function isSafeResourceHttpsUrl(rawUrl: string | null | undefined): boolean {
  if (typeof rawUrl !== 'string') return false;
  return /^https:\/\//i.test(rawUrl.trim());
}

export function normalizeResourceMimeType(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const base = raw.split(';')[0]?.trim().toLowerCase() ?? '';
  return base.length > 0 ? base : null;
}

export function isAllowedResourceMime(mime: string | null): boolean {
  if (!mime) return true;
  return ALLOWED_RESOURCE_MIME_TYPES.includes(mime);
}

export function inferResourceExtension(resource: Recurso): string {
  const mime = normalizeResourceMimeType(resource.mime_type);
  if (mime === 'application/pdf') return '.pdf';
  if (mime === 'image/webp') return '.webp';
  if (mime === 'image/png') return '.png';
  if (mime === 'image/jpeg') return '.jpg';
  if (mime === 'video/mp4') return '.mp4';
  if (mime === 'text/plain') return '.txt';

  const source = (resource.storage_path ?? resource.url_externa ?? '').trim().toLowerCase();
  const cleanSource = source.split('?')[0]?.split('#')[0] ?? '';
  for (const ext of ALLOWED_RESOURCE_EXTENSIONS) {
    if (cleanSource.endsWith(ext)) {
      return ext;
    }
  }

  switch (resource.tipo_recurso) {
    case 'IMAGEN':
      return '.webp';
    case 'VIDEO':
      return '.mp4';
    case 'DOCUMENTO':
      return '.pdf';
    default:
      return '.pdf';
  }
}

export function inferResourceMimeType(resource: Recurso): string {
  const explicit = normalizeResourceMimeType(resource.mime_type);
  if (explicit && ALLOWED_RESOURCE_MIME_TYPES.includes(explicit)) {
    return explicit;
  }

  const ext = inferResourceExtension(resource);
  switch (ext) {
    case '.pdf':
      return 'application/pdf';
    case '.webp':
      return 'image/webp';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.mp4':
      return 'video/mp4';
    case '.txt':
      return 'text/plain';
    default:
      return 'application/pdf';
  }
}

export function buildSafeResourceFileName(resource: Recurso): string {
  const safeId = resource.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'recurso';
  const ext = inferResourceExtension(resource);
  return `${safeId}${ext}`;
}

export function buildExportResourceFileName(resource: Recurso): string {
  const safeSlug = (resource.slug || resource.id || 'recurso-lsn')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'recurso-lsn';
  const ext = inferResourceExtension(resource);
  return `${safeSlug}${ext}`;
}

export function formatResourceSizeLabel(bytes: number | null | undefined): string | null {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
    return null;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function canDownloadResource(resource: Recurso): boolean {
  if (resource.tipo_recurso === 'ENLACE') {
    return false;
  }
  const hasStorage =
    typeof resource.storage_path === 'string' && resource.storage_path.trim().length > 0;
  const hasHttpsFile = isSafeResourceHttpsUrl(resource.url_externa);
  return hasStorage || hasHttpsFile;
}
