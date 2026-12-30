import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { AUTH_LIMITS } from '@/core/constants';
import {
  readJsonStorage,
  removeStorageItem,
  STORAGE_KEYS,
  writeJsonStorage,
} from '@/data/local/asyncStorageKeys';
import { clearPrivateUserLocalData } from '@/data/local/privateUserData';
import {
  clearAuthTokens,
  deleteSecureItem,
} from '@/data/local/secureStore';
import { defaultSyncWorker } from '@/data/sync/syncWorker';
import { communityRepository } from '@/data/repositories/communityRepository';
import {
  SUPABASE_AUTH_STORAGE_KEY,
  supabase,
} from '@/data/supabase/client';
import { withQueryTimeout } from '@/data/supabase/queryTimeout';
import { normalizeAliasText } from '@/utils/aliasText';
import { generateUuidV4 } from '@/utils/uuid';

const AUTH_REQUEST_TIMEOUT_MS = 10_000;
const AUTH_REFRESH_TIMEOUT_MS = 4_500;
const SIGN_OUT_TIMEOUT_MS = 3_000;

export type SessionMode = 'guest' | 'auth';

export interface LocalUserSession {
  mode: SessionMode;
  userId: string;
  alias: string;
  email: string | null;
  needsReauth?: boolean;
}

export function sanitizeLocalSession(raw: unknown): LocalUserSession | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  const mode = value.mode;
  if (mode !== 'guest' && mode !== 'auth') return null;
  const userId = typeof value.userId === 'string' ? value.userId.trim() : '';
  if (!userId) return null;
  const rawAlias = typeof value.alias === 'string' ? value.alias.trim() : '';
  const alias =
    rawAlias || (mode === 'guest' ? 'Aprendiz invitado' : 'Aprendiz EnSeñas');
  const email =
    typeof value.email === 'string' && value.email.trim().length > 0
      ? value.email.trim()
      : null;
  return {
    mode,
    userId,
    alias,
    email,
    ...(value.needsReauth === true ? { needsReauth: true } : {}),
  };
}

function parseOAuthCallbackUrl(callbackUrl: string): {
  code: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  tokenHash: string | null;
  errorDescription: string | null;
} {
  let linkingQueryParams: Record<string, unknown> = {};
  try {
    if (typeof Linking.parse === 'function') {
      const parsed = Linking.parse(callbackUrl);
      if (parsed && typeof parsed.queryParams === 'object' && parsed.queryParams) {
        linkingQueryParams = parsed.queryParams as Record<string, unknown>;
      }
    }
  } catch {
    linkingQueryParams = {};
  }

  const [beforeHash, afterHash = ''] = callbackUrl.split('#');
  const queryString = beforeHash.includes('?')
    ? beforeHash.slice(beforeHash.indexOf('?') + 1)
    : '';
  const queryParams = new URLSearchParams(queryString);
  const hashParams = new URLSearchParams(afterHash);

  const readQueryParam = (key: string): string | null => {
    const fromLinking = linkingQueryParams[key];
    if (typeof fromLinking === 'string' && fromLinking.length > 0) {
      return fromLinking;
    }
    return queryParams.get(key);
  };

  const queryError =
    readQueryParam('error_description') ?? readQueryParam('error');
  return {
    code: readQueryParam('code') ?? hashParams.get('code'),
    accessToken: hashParams.get('access_token'),
    refreshToken: hashParams.get('refresh_token'),
    tokenHash: readQueryParam('token_hash'),
    errorDescription:
      queryError ?? hashParams.get('error_description') ?? hashParams.get('error'),
  };
}

function isAuthSessionExpiredError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as {
    status?: unknown;
    code?: unknown;
    name?: unknown;
    message?: unknown;
  };
  if (e.name === 'AuthRetryableFetchError') return false;
  const status = typeof e.status === 'number' ? e.status : null;
  if (status === 401) return true;
  const code = String(e.code ?? '').toLowerCase();
  if (
    code === 'bad_jwt' ||
    code === 'invalid_jwt' ||
    code === 'session_not_found' ||
    code === 'refresh_token_not_found' ||
    code === 'user_not_found'
  ) {
    return true;
  }
  const message = String(e.message ?? '').toLowerCase();
  if (message.includes('network') || message.includes('fetch')) return false;
  return (
    (message.includes('jwt') &&
      (message.includes('expired') || message.includes('invalid'))) ||
    message.includes('session not found') ||
    message.includes('invalid claim')
  );
}

async function clearStoredSupabaseSession(): Promise<void> {
  if (SUPABASE_AUTH_STORAGE_KEY) {
    await deleteSecureItem(SUPABASE_AUTH_STORAGE_KEY).catch(() => {});
    await deleteSecureItem(`${SUPABASE_AUTH_STORAGE_KEY}-code-verifier`).catch(
      () => {},
    );
  }
  await clearAuthTokens().catch(() => {});
}

async function signOutLocalSupabase(): Promise<void> {
  if (!supabase) return;
  const signOutPromise = supabase.auth
    .signOut({ scope: 'local' })
    .catch(() => undefined);
  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<void>((resolve) => {
    timeoutHandle = setTimeout(resolve, SIGN_OUT_TIMEOUT_MS);
  });
  try {
    await Promise.race([signOutPromise, timeoutPromise]);
  } finally {
    if (timeoutHandle !== null) clearTimeout(timeoutHandle);
  }
  await clearStoredSupabaseSession();
}

function sanitizeInternalReturnTo(
  raw: string | string[] | null | undefined,
): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  if (!clean || !clean.startsWith('/') || clean.startsWith('//')) {
    return null;
  }
  if (clean.startsWith('/(auth)') || clean === '/auth') return null;
  return clean;
}

export const authRepository = {
  async rememberPendingReturnTo(
    raw: string | string[] | null | undefined,
  ): Promise<string | null> {
    const clean = sanitizeInternalReturnTo(raw);
    if (!clean) return null;
    try {
      await writeJsonStorage(STORAGE_KEYS.AUTH_PENDING_RETURN_TO, clean);
    } catch {
      // El retorno es una mejora de navegación; no debe bloquear el acceso.
    }
    return clean;
  },

  async clearPendingReturnTo(): Promise<void> {
    await removeStorageItem(STORAGE_KEYS.AUTH_PENDING_RETURN_TO).catch(() => {});
  },

  async consumePendingReturnTo(): Promise<string> {
    const raw = await readJsonStorage<unknown>(
      STORAGE_KEYS.AUTH_PENDING_RETURN_TO,
      null,
    ).catch(() => null);
    await this.clearPendingReturnTo();
    return sanitizeInternalReturnTo(typeof raw === 'string' ? raw : null) ?? '/(tabs)';
  },

  async getOnboardingSeen(): Promise<boolean> {
    const raw = await readJsonStorage<unknown>(
      STORAGE_KEYS.ONBOARDING_SEEN,
      false,
    );
    return raw === true;
  },

  async setOnboardingSeen(seen = true): Promise<void> {
    await writeJsonStorage(STORAGE_KEYS.ONBOARDING_SEEN, seen === true);
  },

  async getLocalSession(): Promise<LocalUserSession | null> {
    const raw = await readJsonStorage<unknown>(
      STORAGE_KEYS.USER_SESSION,
      null,
    );
    return sanitizeLocalSession(raw);
  },

  async startGuestSession(alias = 'Aprendiz invitado'): Promise<LocalUserSession> {
    const existing = await this.getLocalSession();
    if (existing && existing.mode === 'guest') {
      return existing;
    }
    const guest: LocalUserSession = {
      mode: 'guest',
      userId: generateUuidV4(),
      alias,
      email: null,
    };
    await writeJsonStorage(STORAGE_KEYS.USER_SESSION, guest);
    return guest;
  },

  async signInWithEmail(email: string, password: string): Promise<LocalUserSession> {
    if (!supabase) {
      throw new Error('La conexión en la nube no está configurada.');
    }
    const cleanEmail = email.trim().toLowerCase();
    const { data, error } = await withQueryTimeout(
      supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      }),
      AUTH_REQUEST_TIMEOUT_MS,
    );
    if (error || !data.user || !data.session) {
      throw new Error(error?.message ?? 'No fue posible iniciar sesión.');
    }

    const alias = await this.fetchAliasOrFallback(
      data.user.id,
      String(data.user.user_metadata?.alias ?? data.user.email ?? 'Aprendiz'),
    );

    const session: LocalUserSession = {
      mode: 'auth',
      userId: data.user.id,
      alias,
      email: data.user.email ?? cleanEmail,
    };
    await writeJsonStorage(STORAGE_KEYS.USER_SESSION, session);
    return session;
  },

  async signUpWithEmail(
    alias: string,
    email: string,
    password: string,
  ): Promise<LocalUserSession> {
    if (!supabase) {
      throw new Error('La conexión en la nube no está configurada.');
    }
    const cleanAlias = normalizeAliasText(alias).slice(
      0,
      AUTH_LIMITS.aliasMaxLength,
    );
    const cleanEmail = email.trim().toLowerCase();
    const { data, error } = await withQueryTimeout(
      supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { alias: cleanAlias },
          emailRedirectTo: Linking.createURL('/(auth)/callback'),
        },
      }),
      AUTH_REQUEST_TIMEOUT_MS,
    );
    if (error || !data.user) {
      throw new Error(error?.message ?? 'No fue posible crear la cuenta.');
    }

    if (!data.session) {
      throw new Error(
        'Te enviamos un correo de confirmación. Verifica tu bandeja para activar tu cuenta.',
      );
    }

    const session: LocalUserSession = {
      mode: 'auth',
      userId: data.user.id,
      alias: cleanAlias || 'Aprendiz EnSeñas',
      email: data.user.email ?? cleanEmail,
    };
    await writeJsonStorage(STORAGE_KEYS.USER_SESSION, session);
    return session;
  },

  async sendPasswordReset(email: string): Promise<void> {
    if (!supabase) {
      throw new Error('La conexión en la nube no está configurada.');
    }
    const redirectTo = Linking.createURL('/(auth)/reset-password');
    const { error } = await withQueryTimeout(
      supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo,
      }),
      AUTH_REQUEST_TIMEOUT_MS,
    );
    if (error) {
      throw new Error(error.message);
    }
  },

  async resendSignupConfirmation(email: string): Promise<void> {
    if (!supabase) {
      throw new Error('La conexión en la nube no está configurada.');
    }
    const cleanEmail = email.trim().toLowerCase();
    const { error } = await withQueryTimeout(
      supabase.auth.resend({
        type: 'signup',
        email: cleanEmail,
        options: {
          emailRedirectTo: Linking.createURL('/(auth)/callback'),
        },
      }),
      AUTH_REQUEST_TIMEOUT_MS,
    );
    if (error) {
      throw new Error(error.message);
    }
  },

  async establishSessionFromCallbackUrl(
    callbackUrl: string,
  ): Promise<LocalUserSession | null> {
    if (!supabase || !callbackUrl) return null;
    const { code, accessToken, refreshToken, errorDescription } =
      parseOAuthCallbackUrl(callbackUrl);

    if (errorDescription) {
      throw new Error(errorDescription);
    }
    if (!code && !(accessToken && refreshToken)) {
      return null;
    }

    let authSession: {
      access_token: string;
      refresh_token: string;
      expires_at?: number;
    } | null = null;
    let authUser: {
      id: string;
      email?: string;
      user_metadata?: Record<string, unknown>;
    } | null = null;

    if (code) {
      const { data: exchange, error: exchangeErr } = await withQueryTimeout(
        supabase.auth.exchangeCodeForSession(code),
        AUTH_REQUEST_TIMEOUT_MS,
      );
      if (exchangeErr || !exchange.session || !exchange.user) {
        throw new Error(exchangeErr?.message ?? 'Error al validar sesión de Google.');
      }
      authSession = exchange.session;
      authUser = exchange.user;
    } else if (accessToken && refreshToken) {
      const { data: sessionData, error: sessionErr } = await withQueryTimeout(
        supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        }),
        AUTH_REQUEST_TIMEOUT_MS,
      );
      if (sessionErr || !sessionData.session || !sessionData.user) {
        throw new Error(sessionErr?.message ?? 'Error al validar sesión de Google.');
      }
      authSession = sessionData.session;
      authUser = sessionData.user;
    }

    if (!authSession || !authUser) {
      throw new Error('No se recibió código de autorización de Google.');
    }

    const metaAlias = String(
      authUser.user_metadata?.full_name ??
        authUser.user_metadata?.alias ??
        'Aprendiz EnSeñas',
    ).slice(0, AUTH_LIMITS.aliasMaxLength);

    const alias = await this.fetchAliasOrFallback(authUser.id, metaAlias);

    const session: LocalUserSession = {
      mode: 'auth',
      userId: authUser.id,
      alias,
      email: authUser.email ?? null,
    };
    await writeJsonStorage(STORAGE_KEYS.USER_SESSION, session);
    return session;
  },

  async completeOAuthCallbackUrl(
    callbackUrl: string,
  ): Promise<LocalUserSession | null> {
    return this.establishSessionFromCallbackUrl(callbackUrl);
  },

  async completeRecoveryFromUrl(callbackUrl: string): Promise<boolean> {
    if (!supabase || !callbackUrl) return false;
    const { code, accessToken, refreshToken, tokenHash, errorDescription } =
      parseOAuthCallbackUrl(callbackUrl);
    if (errorDescription) {
      throw new Error(errorDescription);
    }
    if (tokenHash) {
      const { error } = await withQueryTimeout(
        supabase.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash }),
        AUTH_REQUEST_TIMEOUT_MS,
      );
      if (error) throw new Error(error.message);
      return true;
    }
    if (code) {
      const { error } = await withQueryTimeout(
        supabase.auth.exchangeCodeForSession(code),
        AUTH_REQUEST_TIMEOUT_MS,
      );
      if (error) throw new Error(error.message);
      return true;
    }
    if (accessToken && refreshToken) {
      const { error } = await withQueryTimeout(
        supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        }),
        AUTH_REQUEST_TIMEOUT_MS,
      );
      if (error) throw new Error(error.message);
      return true;
    }
    return false;
  },

  async updatePassword(newPassword: string): Promise<void> {
    if (!supabase) {
      throw new Error('La conexión en la nube no está configurada.');
    }
    const { error } = await withQueryTimeout(
      supabase.auth.updateUser({ password: newPassword }),
      AUTH_REQUEST_TIMEOUT_MS,
    );
    if (error) throw new Error(error.message);
  },

  async clearRecoverySession(): Promise<void> {
    await signOutLocalSupabase();
  },

  async signInWithGoogleOAuth(): Promise<LocalUserSession> {
    if (!supabase) {
      throw new Error('La conexión en la nube no está configurada.');
    }
    const redirectTo = Linking.createURL('/(auth)/callback');
    const { data, error } = await withQueryTimeout(
      supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          skipBrowserRedirect: true,
        },
      }),
      AUTH_REQUEST_TIMEOUT_MS,
    );
    if (error || !data.url) {
      throw new Error(error?.message ?? 'No fue posible iniciar flujo con Google.');
    }

    const res = await withQueryTimeout(
      WebBrowser.openAuthSessionAsync(data.url, redirectTo),
      AUTH_REQUEST_TIMEOUT_MS * 6,
    );
    if (res.type !== 'success' || !res.url) {
      throw new Error('Inicio de sesión con Google cancelado.');
    }

    const session = await this.establishSessionFromCallbackUrl(res.url);
    if (!session) {
      throw new Error('No se recibió código de autorización de Google.');
    }
    return session;
  },

  async refreshAuthStatusOfflineSafe(): Promise<LocalUserSession | null> {
    const local = await this.getLocalSession();
    if (!local || local.mode === 'guest' || !supabase) {
      return local;
    }
    try {
      const { data, error } = await withQueryTimeout(
        supabase.auth.getUser(),
        AUTH_REFRESH_TIMEOUT_MS,
      );
      if (error || !data.user) {
        if (isAuthSessionExpiredError(error)) {
          const degraded: LocalUserSession = { ...local, needsReauth: true };
          await writeJsonStorage(STORAGE_KEYS.USER_SESSION, degraded);
          return degraded;
        }
        // Error de red/latencia temporal: conservar sesión local intacta.
        return local;
      }
      if (local.needsReauth) {
        const recovered: LocalUserSession = { ...local, needsReauth: false };
        await writeJsonStorage(STORAGE_KEYS.USER_SESSION, recovered);
        return recovered;
      }
      return local;
    } catch {
      // Sin conexión o timeout: mantener sesión local intacta
      return local;
    }
  },

  async updateLocalAlias(
    alias: string,
    expectedUserId?: string,
  ): Promise<LocalUserSession | null> {
    const local = await this.getLocalSession();
    if (!local) return null;
    if (expectedUserId && local.userId !== expectedUserId) {
      return null;
    }
    const updated: LocalUserSession = {
      ...local,
      alias: normalizeAliasText(alias).slice(0, AUTH_LIMITS.aliasMaxLength),
    };
    await writeJsonStorage(STORAGE_KEYS.USER_SESSION, updated);
    return updated;
  },

  async signOut(): Promise<void> {
    // Detiene drenajes en curso antes de limpiar la cola para que no la repueblen.
    defaultSyncWorker.cancelPending();
    await signOutLocalSupabase();
    await clearPrivateUserLocalData();
    await communityRepository.clearPrivateForumCache();
    // Las preferencias locales de accesibilidad se preservan, pero no deben quedar
    // como pendientes de sincronización de la cuenta que se cierra.
    await removeStorageItem(STORAGE_KEYS.APP_PREFERENCES_DIRTY).catch(() => {});
    await removeStorageItem(STORAGE_KEYS.APP_PREFERENCES_DIRTY_USER).catch(() => {});
    await removeStorageItem(STORAGE_KEYS.USER_SESSION).catch(() => {});
  },

  async fetchAliasOrFallback(userId: string, fallback: string): Promise<string> {
    if (!supabase) return fallback;
    try {
      const { data } = await withQueryTimeout(
        supabase
          .from('perfiles')
          .select('alias')
          .eq('id', userId)
          .maybeSingle(),
        AUTH_REFRESH_TIMEOUT_MS,
      );
      return data?.alias ?? fallback;
    } catch {
      return fallback;
    }
  },
};
