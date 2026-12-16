import * as Crypto from 'expo-crypto';

function formatBytesAsUuidV4(bytes: Uint8Array): string {
  const copy = Uint8Array.from(bytes);
  copy[6] = (copy[6] & 0x0f) | 0x40;
  copy[8] = (copy[8] & 0x3f) | 0x80;
  const hex = Array.from(copy, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Genera un UUID v4 válido para idempotencia offline en sesiones_practica e intentos_sena.
 */
export function generateUuidV4(): string {
  const nativeUuid =
    typeof Crypto.randomUUID === 'function' ? Crypto.randomUUID() : undefined;
  if (typeof nativeUuid === 'string' && nativeUuid.length === 36) {
    return nativeUuid;
  }

  const webCryptoUuid = globalThis.crypto?.randomUUID?.();
  if (typeof webCryptoUuid === 'string' && webCryptoUuid.length === 36) {
    return webCryptoUuid;
  }

  const bytes = Crypto.getRandomBytes(16);
  return formatBytesAsUuidV4(bytes);
}
