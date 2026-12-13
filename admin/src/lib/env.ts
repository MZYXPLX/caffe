// The Supabase project the admin talks to. Read on the server only, at request time.

export type SupabaseEnv = { url: string; anonKey: string };

type EnvLike = Record<string, string | undefined>;

/** The role inside a legacy JWT API key, or null when the key is not a JWT. */
function jwtRole(key: string): string | null {
  const payload = key.split('.')[1];
  if (!payload) return null;
  try {
    const json = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: unknown;
    };
    return typeof json.role === 'string' ? json.role : null;
  } catch {
    return null;
  }
}

/** True for keys that bypass row-level security: a secret key or a service role JWT. */
export function isPrivilegedKey(key: string): boolean {
  return key.startsWith('sb_secret_') || jwtRole(key) === 'service_role';
}

export function readSupabaseEnv(env: EnvLike = process.env): SupabaseEnv {
  const url = env.SUPABASE_URL?.trim();
  const anonKey = env.SUPABASE_ANON_KEY?.trim();
  const missing = [url ? null : 'SUPABASE_URL', anonKey ? null : 'SUPABASE_ANON_KEY'].filter(
    (name): name is string => name !== null,
  );
  if (!url || !anonKey) {
    throw new Error(
      `Supabase is not configured: ${missing.join(' and ')} missing. Set them in admin/.env.local (see admin/.env.example).`,
    );
  }
  if (isPrivilegedKey(anonKey)) {
    throw new Error(
      'SUPABASE_ANON_KEY is a service role or secret key. The admin uses only the publishable (anon) key.',
    );
  }
  return { url, anonKey };
}
