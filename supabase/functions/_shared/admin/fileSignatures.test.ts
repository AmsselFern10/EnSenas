import { assertEquals } from 'jsr:@std/assert@1';
import {
  detectBinaryFormat,
  expectedFormatForMime,
  isValidUtf8Text,
  validateBinarySignature,
} from './fileSignatures.ts';

const bytes = (...values: number[]) => Uint8Array.from(values);
const ascii = (text: string) => Uint8Array.from(Array.from(text, (c) => c.charCodeAt(0)));

function mp4Bytes(): Uint8Array {
  const b = new Uint8Array(16);
  b.set([0, 0, 0, 0x18], 0);
  b.set(ascii('ftypisom'), 4);
  return b;
}
function webpBytes(): Uint8Array {
  const b = new Uint8Array(16);
  b.set(ascii('RIFF'), 0);
  b.set(ascii('WEBP'), 8);
  return b;
}
function tfliteBytes(): Uint8Array {
  const b = new Uint8Array(16);
  b.set([0x1c, 0x00, 0x00, 0x00], 0);
  b.set(ascii('TFL3'), 4);
  return b;
}

Deno.test('magic bytes: detecta formatos permitidos y rechaza renombrados', () => {
  assertEquals(detectBinaryFormat(mp4Bytes()), 'mp4');
  assertEquals(detectBinaryFormat(webpBytes()), 'webp');
  assertEquals(detectBinaryFormat(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0)), 'png');
  assertEquals(detectBinaryFormat(bytes(0xff, 0xd8, 0xff, 0xe0)), 'jpeg');
  assertEquals(detectBinaryFormat(ascii('%PDF-1.7\n')), 'pdf');
  assertEquals(detectBinaryFormat(tfliteBytes()), 'tflite');
  assertEquals(detectBinaryFormat(ascii('clase_1\nclase_2\n')), 'utf8-text');

  // Un PNG renombrado como .mp4 debe fallar la firma esperada.
  const png = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  const result = validateBinarySignature('mp4', png);
  assertEquals(result.ok, false);
  assertEquals(result.error?.includes('no es MP4 válido'), true);
  assertEquals(result.error?.includes('PNG'), true);
});

Deno.test('magic bytes: TFLite exige TFL3 y etiquetas exigen UTF-8 válido', () => {
  assertEquals(validateBinarySignature('tflite', tfliteBytes()).ok, true);
  const renamed = validateBinarySignature('tflite', ascii('no es tflite'));
  assertEquals(renamed.ok, false);
  assertEquals(renamed.error?.includes('TFL3'), true);

  assertEquals(validateBinarySignature('utf8-text', ascii('perro\ngato\n')).ok, true);
  assertEquals(isValidUtf8Text(bytes(0xff, 0xfe, 0x00)), false);
  const binaryText = validateBinarySignature('utf8-text', bytes(0x50, 0x4b, 0x03, 0x04, 0x00));
  assertEquals(binaryText.ok, false);
  assertEquals(binaryText.error?.includes('texto plano UTF-8'), true);
});

Deno.test('magic bytes: mapea MIME declarado a formato esperado', () => {
  assertEquals(expectedFormatForMime('video/mp4'), 'mp4');
  assertEquals(expectedFormatForMime('image/webp'), 'webp');
  assertEquals(expectedFormatForMime('image/png'), 'png');
  assertEquals(expectedFormatForMime('image/jpeg'), 'jpeg');
  assertEquals(expectedFormatForMime('application/pdf'), 'pdf');
  assertEquals(expectedFormatForMime('text/plain'), 'utf8-text');
  assertEquals(expectedFormatForMime('application/octet-stream'), null);
});
