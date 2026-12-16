import type { User } from '@supabase/supabase-js';
import { redirect } from 'next/navigation';
import { cache } from 'react';

import { createSupabase, type AdminSupabase } from './supabase/server';

export const NOT_ON_TEAM = 'This account is not on the Commotion team.';

type Session = { supabase: AdminSupabase; user: User | null; isAdmin: boolean };

/** The signed-in person and whether they are on the Commotion team. Once per request. */
export const getSession = cache(async (): Promise<Session> => {
  const supabase = await createSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, isAdmin: false };
  const { data } = await supabase.rpc('is_admin');
  return { supabase, user, isAdmin: data === true };
});

/**
 * For every admin page and action: the signed-in Commotion team member's client, or a redirect.
 * Row-level security enforces the same rule on every query; this only keeps others off the pages.
 */
export async function requireAdmin(): Promise<{ supabase: AdminSupabase; user: User }> {
  const { supabase, user, isAdmin } = await getSession();
  if (!user) redirect('/sign-in');
  if (!isAdmin) redirect('/not-on-team');
  return { supabase, user };
}
