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

const SecureStoreStorageAdapter = {
  getItem: (key: string) => getSecureItem(key),
  setItem: (key: string, value: string) => saveSecureItem(key, value),
  removeItem: (key: string) => deleteSecureItem(key),
};

export const supabase: SupabaseClient<Database> | null = isSupabaseConfigured
  ? createClient<Database>(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: SecureStoreStorageAdapter,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;
