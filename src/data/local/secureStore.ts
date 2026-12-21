import * as SecureStore from 'expo-secure-store';

export const SECURE_AUTH_TOKENS_KEY = 'ensenas_secure_auth_tokens';
const CHUNK_SIZE = 1800;
const CHUNKED_PREFIX = '__chunked__:';
const CHUNKED_V2_PREFIX = '__chunked_v2__:';

function sanitizeSecureKey(key: string): string {
  // SecureStore solo permite [A-Za-z0-9._-]
  return key.replace(/[^A-Za-z0-9._-]/g, '_');
}

function getChunkKey(baseKey: string, index: number): string {
  return `${baseKey}__chunk_${index}`;
}

function getVersionedChunkKey(
  baseKey: string,
  token: string,
  index: number,
): string {
  return `${baseKey}__${token}_${index}`;
}

function createChunkToken(): string {
  return `${Date.now().toString(36)}_${Math.floor(Math.random() * 1_000_000_000).toString(36)}`;
}

async function deleteChunksForIndex(
  baseKey: string,
  raw: string | null,
): Promise<void> {
  if (!raw) return;
  try {
    if (raw.startsWith(CHUNKED_V2_PREFIX)) {
      const payload = raw.slice(CHUNKED_V2_PREFIX.length);
      const separator = payload.lastIndexOf(':');
      if (separator <= 0) return;
      const token = payload.slice(0, separator);
      const totalChunks = Number(payload.slice(separator + 1));
      if (!token || !Number.isInteger(totalChunks) || totalChunks <= 0) return;
      for (let i = 0; i < totalChunks; i += 1) {
        await SecureStore.deleteItemAsync(
          getVersionedChunkKey(baseKey, token, i),
        ).catch(() => {});
      }
      return;
    }
    if (raw.startsWith(CHUNKED_PREFIX)) {
      const totalChunks = Number(raw.slice(CHUNKED_PREFIX.length));
      if (!Number.isInteger(totalChunks) || totalChunks <= 0) return;
      for (let i = 0; i < totalChunks; i += 1) {
        await SecureStore.deleteItemAsync(getChunkKey(baseKey, i)).catch(
          () => {},
        );
      }
    }
  } catch {
    // La limpieza de chunks antiguos es best-effort.
  }
}

/**
 * Almacena cadenas en Android Keystore / SecureStore con fragmentación
 * transparente. Los chunks nuevos se escriben bajo un token nuevo y el índice
 * se publica al final; los chunks anteriores se eliminan después de publicar,
 * evitando dejar la sesión vacía si la app se cierra durante el refresco.
 */
export async function saveSecureItem(rawKey: string, value: string): Promise<void> {
  const key = sanitizeSecureKey(rawKey);
  let previousRaw: string | null = null;
  try {
    previousRaw = await SecureStore.getItemAsync(key);
  } catch {
    previousRaw = null;
  }

  try {
    if (value.length <= CHUNK_SIZE) {
      await SecureStore.setItemAsync(key, value);
    } else {
      const totalChunks = Math.ceil(value.length / CHUNK_SIZE);
      const token = createChunkToken();
      for (let i = 0; i < totalChunks; i += 1) {
        const slice = value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
        await SecureStore.setItemAsync(
          getVersionedChunkKey(key, token, i),
          slice,
        );
      }
      await SecureStore.setItemAsync(
        key,
        `${CHUNKED_V2_PREFIX}${token}:${totalChunks}`,
      );
    }
    await deleteChunksForIndex(key, previousRaw);
  } catch {
    // Silencioso en entornos sin Keystore nativo (ej. Jest); los chunks
    // anteriores permanecen intactos hasta publicar el nuevo índice.
  }
}

export async function getSecureItem(rawKey: string): Promise<string | null> {
  const key = sanitizeSecureKey(rawKey);
  try {
    const raw = await SecureStore.getItemAsync(key);
    if (!raw) return null;
    if (raw.startsWith(CHUNKED_V2_PREFIX)) {
      const payload = raw.slice(CHUNKED_V2_PREFIX.length);
      const separator = payload.lastIndexOf(':');
      if (separator <= 0) return null;
      const token = payload.slice(0, separator);
      const totalChunks = Number(payload.slice(separator + 1));
      if (!token || !Number.isInteger(totalChunks) || totalChunks <= 0) {
        return null;
      }
      const parts: string[] = [];
      for (let i = 0; i < totalChunks; i += 1) {
        const part = await SecureStore.getItemAsync(
          getVersionedChunkKey(key, token, i),
        );
        if (part === null) return null;
        parts.push(part);
      }
      return parts.join('');
    }
    if (!raw.startsWith(CHUNKED_PREFIX)) return raw;

    const totalChunks = Number(raw.slice(CHUNKED_PREFIX.length));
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
  let existing: string | null = null;
  try {
    existing = await SecureStore.getItemAsync(key);
  } catch {
    existing = null;
  }
  await deleteChunksForIndex(key, existing);
  try {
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

/** @deprecated Conservado solo para limpiar instalaciones anteriores. */
export async function saveAuthTokens(tokens: SecureAuthTokensPayload): Promise<void> {
  await saveSecureItem(SECURE_AUTH_TOKENS_KEY, JSON.stringify(tokens));
}

/** @deprecated La sesión persistida por Supabase es la fuente única. */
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
