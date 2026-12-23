/**
 * Utilidad criptográfica compartida para Edge Functions administrativas.
 */
export async function sha256Hex(buffer: ArrayBuffer | Uint8Array): Promise<string> {
  const source =
    buffer instanceof ArrayBuffer
      ? buffer
      : buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  const digest = await crypto.subtle.digest('SHA-256', source as ArrayBuffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}
