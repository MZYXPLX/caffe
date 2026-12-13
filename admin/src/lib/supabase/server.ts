import type { Database } from '@db/types';
import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

import { readSupabaseEnv } from '../env';

export type AdminSupabase = SupabaseClient<Database>;

/**
 * A Supabase client acting as the signed-in person, from the session cookies. Use one per request
 * in Server Components and Server Actions. Every query runs under row-level security.
 */
export async function createSupabase(): Promise<AdminSupabase> {
  const cookieStore = await cookies();
  const { url, anonKey } = readSupabaseEnv();
  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components cannot set cookies. The proxy refreshes the session instead.
        }
      },
    },
  });
}
