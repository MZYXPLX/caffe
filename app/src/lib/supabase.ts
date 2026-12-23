import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { phoneConnected } from './connection';
import type { Database } from './database.types';
import { secureSessionStorage } from './secureStorage';

// Generated from the database schema. Regenerate with `npm run db:types` after a migration.
export type { Database } from './database.types';

export type TypedSupabaseClient = SupabaseClient<Database>;

// Row types for the tables the app reads.
type PublicTables = Database['public']['Tables'];
export type UserRow = PublicTables['users']['Row'];
export type DeviceRow = PublicTables['devices']['Row'];
export type DevicePlatform = Database['public']['Enums']['device_platform'];
export type BrandRow = PublicTables['brands']['Row'];
export type CafeRow = PublicTables['cafes']['Row'];
export type CafeStaffRow = PublicTables['cafe_staff']['Row'];
export type CafeStatus = Database['public']['Enums']['cafe_status'];
export type StaffRole = Database['public']['Enums']['staff_role'];

export type SupabaseConfig = {
  url: string;
  anonKey: string;
};

// Expo inlines EXPO_PUBLIC_ variables only when they are read as literal `process.env.NAME`
// expressions, so keep these two reads exactly as written.
export function readSupabaseConfig(): SupabaseConfig {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

  const missing = [
    url ? null : 'EXPO_PUBLIC_SUPABASE_URL',
    anonKey ? null : 'EXPO_PUBLIC_SUPABASE_ANON_KEY',
  ].filter((name): name is string => name !== null);

  if (missing.length > 0 || !url || !anonKey) {
    throw new Error(
      `Supabase is not configured: ${missing.join(' and ')} missing. ` +
        'For local work set them in app/.env.local; for EAS builds set them in the EAS environment. ' +
        'See app/README.md.',
    );
  }

  return { url, anonKey };
}

/** A request with no answer by now has failed: a phone never gives one up by itself. */
export const REQUEST_MS = 20_000;

/** Fails at once with no connection, and in the end when nothing answers. */
async function request(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (!phoneConnected()) throw new TypeError('Network request failed');
  if (init?.signal) return fetch(input, init);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_MS);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

let client: TypedSupabaseClient | null = null;

// The one Supabase client for the app, created on first use.
export function getSupabase(): TypedSupabaseClient {
  if (!client) {
    const { url, anonKey } = readSupabaseConfig();
    client = createClient<Database>(url, anonKey, {
      // The session lives in the OS keystore (see secureStorage.ts) and survives restarts.
      // autoRefreshToken is off so the client never starts its refresh timer by itself (it
      // would also start in tests and keep running). AuthProvider owns the timer: it starts it
      // while the app is in front and stops it in the background. getSession() still refreshes
      // an expired session when the app opens.
      auth: {
        storage: secureSessionStorage,
        persistSession: true,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: { fetch: request },
    });
  }
  return client;
}

export type ServerStatus = 'reachable' | 'unreachable' | 'unconfigured';

// A cheap request: the auth service health check, no tables needed.
export async function checkServer(timeoutMs = 8000): Promise<ServerStatus> {
  let config: SupabaseConfig;
  try {
    config = readSupabaseConfig();
  } catch {
    return 'unconfigured';
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${config.url}/auth/v1/health`, {
      headers: { apikey: config.anonKey },
      signal: controller.signal,
    });
    return response.ok ? 'reachable' : 'unreachable';
  } catch {
    return 'unreachable';
  } finally {
    clearTimeout(timer);
  }
}
