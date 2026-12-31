// First: the client looks for a secure random source when it is made.
import './secureRandom';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { phoneConnected } from './connection';
import type { Database } from './database.types';
import { onReviewServer, reviewConfig } from './reviewServer';
import { secureSessionStorage } from './secureStorage';
import { hearServerTime } from './serverClock';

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
  // After the hidden test login, a production build never opens production (reviewServer.ts).
  const review = onReviewServer() ? reviewConfig() : null;
  if (review) return review;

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

const bannedListeners = new Set<() => void>();
/** Calls `listener` when the server says the signed-in account was banned: CF100, from any call. */
export function watchBanned(listener: () => void): () => void {
  bannedListeners.add(listener);
  return () => bannedListeners.delete(listener);
}

/** Reads a refusal's code beside whoever asked, who still gets the whole answer. */
async function lookForBan(answer: Response): Promise<void> {
  try {
    const { code } = (await answer.json()) as { code?: unknown };
    if (code === 'CF100') bannedListeners.forEach((listener) => listener());
  } catch {
    // Not one of our refusals.
  }
}

/** Fails at once with no connection, and in the end when nothing answers. */
async function request(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const sent = Date.now();
  const answer = await ask(input, init);
  hearServerTime(answer.headers?.get('date'), sent, Date.now());
  if (!answer.ok && bannedListeners.size > 0) void lookForBan(answer.clone());
  return answer;
}

async function ask(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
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
        // Signing in with Apple on Android comes back from the browser with a code that only this
        // phone can trade for a session.
        flowType: 'pkce',
      },
      global: { fetch: request },
    });
  }
  return client;
}

/**
 * A client beside the app's own, whose session is kept in memory only and never touches the one the
 * app is signed in with: for the hidden test login, and for the fresh sign-in that deleting an
 * account asks for.
 */
export function asideClient(config: SupabaseConfig = readSupabaseConfig()): TypedSupabaseClient {
  const kept = new Map<string, string>();
  return createClient<Database>(config.url, config.anonKey, {
    auth: {
      storage: {
        getItem: (key) => kept.get(key) ?? null,
        setItem: (key, value) => void kept.set(key, value),
        removeItem: (key) => void kept.delete(key),
      },
      storageKey: 'aside',
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
    // Not `request`: a ban met here is not the ban of the person who is signed in.
    global: { fetch: ask },
  });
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
