import * as Crypto from 'expo-crypto';

/**
 * Genera un UUID v4 válido para idempotencia offline en sesiones_practica e intentos_sena.
 */
export function generateUuidV4(): string {
  return Crypto.randomUUID();
}
