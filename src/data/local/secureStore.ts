import * as SecureStore from 'expo-secure-store';

export const SECURE_AUTH_TOKENS_KEY = 'ensenas_secure_auth_tokens';
const CHUNK_SIZE = 1800;

function sanitizeSecureKey(key: string): string {
  // SecureStore solo permite [A-Za-z0-9._-]
  return key.replace(/[^A-Za-z0-9._-]/g, '_');
}

function getChunkKey(baseKey: string, index: number): string {
  return `${baseKey}__chunk_${index}`;
}

/**
 * Almacena cadenas en Android Keystore / SecureStore con fragmentación transparente
 * si el tamaño supera el límite práctico de 2 KB en Android.
 */
export async function saveSecureItem(rawKey: string, value: string): Promise<void> {
  const key = sanitizeSecureKey(rawKey);
  try {
    await deleteSecureItem(key);
    if (value.length <= CHUNK_SIZE) {
      await SecureStore.setItemAsync(key, value);
      return;
    }
    const totalChunks = Math.ceil(value.length / CHUNK_SIZE);
    await SecureStore.setItemAsync(key, `__chunked__:${totalChunks}`);
    for (let i = 0; i < totalChunks; i += 1) {
      const slice = value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
      await SecureStore.setItemAsync(getChunkKey(key, i), slice);
    }
  } catch {
    // Silencioso en entornos sin Keystore nativo (ej. Jest)
  }
}

export async function getSecureItem(rawKey: string): Promise<string | null> {
  const key = sanitizeSecureKey(rawKey);
  try {
    const raw = await SecureStore.getItemAsync(key);
    if (!raw) return null;
    if (!raw.startsWith('__chunked__:')) return raw;

    const totalChunks = Number(raw.replace('__chunked__:', ''));
    if (!Number.isInteger(totalChunks) || totalChunks <= 0) return null;

    const parts: string[] = [];
    for (let i = 0; i < totalChunks; i += 1) {
      const part = await SecureStore.getItemAsync(getChunkKey(key, i));
      if (part === null) return null;
      parts.push(part);
    }
    return parts.join('');
  } catch {
    return null;
  }
}

export async function deleteSecureItem(rawKey: string): Promise<void> {
  const key = sanitizeSecureKey(rawKey);
  try {
    const existing = await SecureStore.getItemAsync(key);
    if (existing && existing.startsWith('__chunked__:')) {
      const totalChunks = Number(existing.replace('__chunked__:', ''));
      if (Number.isInteger(totalChunks) && totalChunks > 0) {
        for (let i = 0; i < totalChunks; i += 1) {
          await SecureStore.deleteItemAsync(getChunkKey(key, i));
        }
      }
    }
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Silencioso en entornos sin Keystore nativo
  }
}

export interface SecureAuthTokensPayload {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
}

export async function saveAuthTokens(tokens: SecureAuthTokensPayload): Promise<void> {
  await saveSecureItem(SECURE_AUTH_TOKENS_KEY, JSON.stringify(tokens));
}

export async function getAuthTokens(): Promise<SecureAuthTokensPayload | null> {
  const raw = await getSecureItem(SECURE_AUTH_TOKENS_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SecureAuthTokensPayload;
  } catch {
    return null;
  }
}

export async function clearAuthTokens(): Promise<void> {
  await deleteSecureItem(SECURE_AUTH_TOKENS_KEY);
}
