import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { AUTH_LIMITS } from '@/core/constants';
import {
  readJsonStorage,
  STORAGE_KEYS,
  writeJsonStorage,
} from '@/data/local/asyncStorageKeys';
import { clearAuthTokens, saveAuthTokens } from '@/data/local/secureStore';
import { supabase } from '@/data/supabase/client';
import { generateUuidV4 } from '@/utils/uuid';

export type SessionMode = 'guest' | 'auth';

export interface LocalUserSession {
  mode: SessionMode;
  userId: string;
  alias: string;
  email: string | null;
  needsReauth?: boolean;
}

function parseOAuthCallbackUrl(callbackUrl: string): {
  code: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  errorDescription: string | null;
} {
  const parsed = Linking.parse(callbackUrl);
  const hashPart = callbackUrl.includes('#') ? callbackUrl.split('#')[1] ?? '' : '';
  const hashParams = new URLSearchParams(hashPart);

  const queryCode =
    typeof parsed.queryParams?.code === 'string' ? parsed.queryParams.code : null;
  const queryError =
    typeof parsed.queryParams?.error_description === 'string'
      ? parsed.queryParams.error_description
      : typeof parsed.queryParams?.error === 'string'
        ? parsed.queryParams.error
        : null;

  return {
    code: queryCode ?? hashParams.get('code'),
    accessToken: hashParams.get('access_token'),
    refreshToken: hashParams.get('refresh_token'),
    errorDescription:
      queryError ?? hashParams.get('error_description') ?? hashParams.get('error'),
  };
}

export const authRepository = {
  async getOnboardingSeen(): Promise<boolean> {
    return readJsonStorage<boolean>(STORAGE_KEYS.ONBOARDING_SEEN, false);
  },

  async setOnboardingSeen(seen = true): Promise<void> {
    await writeJsonStorage(STORAGE_KEYS.ONBOARDING_SEEN, seen);
  },

  async getLocalSession(): Promise<LocalUserSession | null> {
    return readJsonStorage<LocalUserSession | null>(STORAGE_KEYS.USER_SESSION, null);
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
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error || !data.user || !data.session) {
      throw new Error(error?.message ?? 'No fue posible iniciar sesión.');
    }

    await saveAuthTokens({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: data.session.expires_at,
    });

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
    const cleanAlias = alias
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, AUTH_LIMITS.aliasMaxLength);
    const cleanEmail = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: { alias: cleanAlias },
      },
    });
    if (error || !data.user) {
      throw new Error(error?.message ?? 'No fue posible crear la cuenta.');
    }

    if (!data.session) {
      throw new Error(
        'Te enviamos un correo de confirmación. Verifica tu bandeja para activar tu cuenta.',
      );
    }

    await saveAuthTokens({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: data.session.expires_at,
    });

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
    const redirectTo = Linking.createURL('/(auth)/login');
    const { error } = await supabase.auth.resetPasswordForEmail(
      email.trim().toLowerCase(),
      {
        redirectTo,
      },
    );
    if (error) {
      throw new Error(error.message);
    }
  },

  async signInWithGoogleOAuth(): Promise<LocalUserSession> {
    if (!supabase) {
      throw new Error('La conexión en la nube no está configurada.');
    }
    const redirectTo = Linking.createURL('/(auth)/callback');
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
      },
    });
    if (error || !data.url) {
      throw new Error(error?.message ?? 'No fue posible iniciar flujo con Google.');
    }

    const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (res.type !== 'success' || !res.url) {
      throw new Error('Inicio de sesión con Google cancelado.');
    }

    const { code, accessToken, refreshToken, errorDescription } =
      parseOAuthCallbackUrl(res.url);

    if (errorDescription) {
      throw new Error(errorDescription);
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
      const { data: exchange, error: exchangeErr } =
        await supabase.auth.exchangeCodeForSession(code);
      if (exchangeErr || !exchange.session || !exchange.user) {
        throw new Error(exchangeErr?.message ?? 'Error al validar sesión de Google.');
      }
      authSession = exchange.session;
      authUser = exchange.user;
    } else if (accessToken && refreshToken) {
      const { data: sessionData, error: sessionErr } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (sessionErr || !sessionData.session || !sessionData.user) {
        throw new Error(sessionErr?.message ?? 'Error al validar sesión de Google.');
      }
      authSession = sessionData.session;
      authUser = sessionData.user;
    } else {
      throw new Error('No se recibió código de autorización de Google.');
    }

    await saveAuthTokens({
      access_token: authSession.access_token,
      refresh_token: authSession.refresh_token,
      expires_at: authSession.expires_at,
    });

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

  async refreshAuthStatusOfflineSafe(): Promise<LocalUserSession | null> {
    const local = await this.getLocalSession();
    if (!local || local.mode === 'guest' || !supabase) {
      return local;
    }
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) {
        // Expiración sin expulsar ni borrar datos locales (UML §2)
        const degraded: LocalUserSession = { ...local, needsReauth: true };
        await writeJsonStorage(STORAGE_KEYS.USER_SESSION, degraded);
        return degraded;
      }
      if (local.needsReauth) {
        const recovered: LocalUserSession = { ...local, needsReauth: false };
        await writeJsonStorage(STORAGE_KEYS.USER_SESSION, recovered);
        return recovered;
      }
      return local;
    } catch {
      // Sin conexión: mantener sesión local intacta
      return local;
    }
  },

  async signOut(): Promise<void> {
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    await clearAuthTokens();
    const guest: LocalUserSession = {
      mode: 'guest',
      userId: generateUuidV4(),
      alias: 'Aprendiz invitado',
      email: null,
    };
    await writeJsonStorage(STORAGE_KEYS.USER_SESSION, guest);
  },

  async fetchAliasOrFallback(userId: string, fallback: string): Promise<string> {
    if (!supabase) return fallback;
    try {
      const { data } = await supabase
        .from('perfiles')
        .select('alias')
        .eq('id', userId)
        .single();
      return data?.alias ?? fallback;
    } catch {
      return fallback;
    }
  },
};
