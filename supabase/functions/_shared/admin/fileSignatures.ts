/**
 * Inspección de firma binaria (*magic bytes*) para uploads del panel admin.
 *
 * No se confía únicamente en la extensión ni en el MIME reportado por el
 * navegador: cliente y servidor leen la cabecera real del archivo antes de
 * aceptar una subida o confirmar un objeto en Cloudflare R2.
 *
 * Se mantiene espejado en el cliente React
 * (`ensenas-admin/src/lib/upload/signatures.ts`).
 */

export type UploadBinaryFormat =
  | 'mp4'
  | 'webp'
  | 'png'
  | 'jpeg'
  | 'pdf'
  | 'tflite'
  | 'utf8-text';

export const MAGIC_PREFIX_BYTES = 64;

export const FORMAT_LABELS: Readonly<Record<UploadBinaryFormat, string>> = {
  mp4: 'MP4',
  webp: 'WebP',
  png: 'PNG',
  jpeg: 'JPEG',
  pdf: 'PDF',
  tflite: 'TensorFlow Lite (.tflite)',
  'utf8-text': 'texto plano UTF-8',
};

function asciiAt(bytes: Uint8Array, start: number, length: number): string {
  if (bytes.length < start + length) return '';
  let out = '';
  for (let i = start; i < start + length; i += 1) {
    out += String.fromCharCode(bytes[i] ?? 0);
  }
  return out;
}

function startsWithBytes(bytes: Uint8Array, expected: readonly number[]): boolean {
  if (bytes.length < expected.length) return false;
  for (let i = 0; i < expected.length; i += 1) {
    if (bytes[i] !== expected[i]) return false;
  }
  return true;
}

export function isValidUtf8Text(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return false;
  let decoded: string;
  try {
    decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return false;
  }
  if (decoded.includes('\u0000')) return false;
  for (let i = 0; i < bytes.length; i += 1) {
    const byte = bytes[i] ?? 0;
    // Permite tabulador (9), salto de línea (10) y retorno (13); rechaza otros controles C0.
    if (byte < 9 || (byte > 13 && byte < 32)) return false;
    if (byte === 11 || byte === 12) return false;
  }
  return true;
}

export function detectBinaryFormat(bytes: Uint8Array): UploadBinaryFormat | null {
  if (startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return 'png';
  }
  if (startsWithBytes(bytes, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'pdf';
  if (
    bytes.length >= 12 &&
    asciiAt(bytes, 0, 4) === 'RIFF' &&
    asciiAt(bytes, 8, 4) === 'WEBP'
  ) {
    return 'webp';
  }
  if (bytes.length >= 12 && asciiAt(bytes, 4, 4) === 'ftyp') return 'mp4';
  if (bytes.length >= 8 && asciiAt(bytes, 4, 4) === 'TFL3') return 'tflite';
  if (isValidUtf8Text(bytes)) return 'utf8-text';
  return null;
}

export function expectedFormatForMime(mimeType: string): UploadBinaryFormat | null {
  switch (mimeType.trim().toLowerCase()) {
    case 'video/mp4':
      return 'mp4';
    case 'image/webp':
      return 'webp';
    case 'image/png':
      return 'png';
    case 'image/jpeg':
      return 'jpeg';
    case 'application/pdf':
      return 'pdf';
    case 'text/plain':
      return 'utf8-text';
    default:
      return null;
  }
}

const FORMAT_HINTS: Readonly<Record<UploadBinaryFormat, string>> = {
  mp4: 'Un MP4 válido debe iniciar con la caja binaria «ftyp». Si renombraste otro formato a .mp4, expórtalo de nuevo como MP4 (H.264).',
  webp: 'Un WebP válido debe iniciar con «RIFF…WEBP». Verifica que el archivo no esté renombrado ni corrupto.',
  png: 'Un PNG válido debe iniciar con la firma binaria PNG (89 50 4E 47 0D 0A 1A 0A). Verifica que el archivo no esté renombrado ni corrupto.',
  jpeg: 'Un JPEG válido debe iniciar con la firma binaria FF D8 FF. Verifica que el archivo no esté renombrado ni corrupto.',
  pdf: 'Un PDF válido debe iniciar con la cabecera «%PDF-». Verifica que el archivo no esté renombrado ni corrupto.',
  tflite: 'Un artefacto TensorFlow Lite válido debe incluir la cabecera «TFL3». Verifica que el archivo no esté renombrado ni corrupto.',
  'utf8-text': 'El archivo debe ser texto plano UTF-8 sin caracteres binarios ni nulos. Verifica que no sea un archivo renombrado o corrupto.',
};

export interface SignatureValidationResult {
  ok: boolean;
  detected: UploadBinaryFormat | null;
  error?: string;
}

export function validateBinarySignature(
  expected: UploadBinaryFormat,
  bytes: Uint8Array,
): SignatureValidationResult {
  const detected = detectBinaryFormat(bytes);
  if (expected === 'utf8-text') {
    return isValidUtf8Text(bytes)
      ? { ok: true, detected: 'utf8-text' }
      : {
          ok: false,
          detected,
          error: `El archivo no es ${FORMAT_LABELS[expected]} válido. ${FORMAT_HINTS[expected]}`,
        };
  }

  if (detected !== expected) {
    const detectedLabel = detected ? FORMAT_LABELS[detected] : 'formato desconocido';
    return {
      ok: false,
      detected,
      error: `El archivo no es ${FORMAT_LABELS[expected]} válido: se detectó ${detectedLabel}. ${FORMAT_HINTS[expected]}`,
    };
  }
  return { ok: true, detected };
}
