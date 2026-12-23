'use server';

import { redirect } from 'next/navigation';

import { endSession } from '@/lib/auth';
import { createSupabase } from '@/lib/supabase/server';

/** Signs this browser out of the admin only, not the person's phones. */
export async function signOut(): Promise<void> {
  await endSession(await createSupabase());
  redirect('/sign-in');
}
