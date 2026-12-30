import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  deleteSecureItem,
  getSecureItem,
  saveSecureItem,
} from '@/data/local/secureStore';
import type { Database } from './types';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  !supabaseUrl.includes('tu-proyecto');

function resolveSupabaseProjectRef(): string {
  try {
    return new URL(supabaseUrl).hostname.split('.')[0] ?? '';
  } catch {
    return '';
  }
}

const SUPABASE_PROJECT_REF = resolveSupabaseProjectRef();

/**
 * Clave que usa Supabase Auth por defecto en el adaptador SecureStore.
 * Se usa para garantizar que signOut limpie también la sesión interna del SDK.
 */
export const SUPABASE_AUTH_STORAGE_KEY = SUPABASE_PROJECT_REF
  ? `sb-${SUPABASE_PROJECT_REF}-auth-token`
  : null;

const SecureStoreStorageAdapter = {
  getItem: (key: string) => getSecureItem(key),
  setItem: (key: string, value: string) => saveSecureItem(key, value),
  removeItem: (key: string) => deleteSecureItem(key),
};

export const supabase: SupabaseClient<Database> | null = isSupabaseConfigured
  ? createClient<Database>(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: SecureStoreStorageAdapter,
        storageKey: SUPABASE_AUTH_STORAGE_KEY ?? undefined,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;
