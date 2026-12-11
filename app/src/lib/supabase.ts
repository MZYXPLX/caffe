import { createClient, type SupabaseClient } from '@supabase/supabase-js';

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

let client: SupabaseClient | null = null;

// The one Supabase client for the app, created on first use.
export function getSupabase(): SupabaseClient {
  if (!client) {
    const { url, anonKey } = readSupabaseConfig();
    client = createClient(url, anonKey, {
      // No sign-in yet. M2 adds session storage when phone sign-in arrives.
      auth: { persistSession: false, autoRefreshToken: false },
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
