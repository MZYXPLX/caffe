'use server';

import { redirect } from 'next/navigation';

import { createSupabase } from '@/lib/supabase/server';

/** Signs this browser out of the admin only, not the person's phones. */
export async function signOut(): Promise<void> {
  const supabase = await createSupabase();
  await supabase.auth.signOut({ scope: 'local' });
  redirect('/sign-in');
}
