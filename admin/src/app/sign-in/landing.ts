import type { SupabaseClient } from '@supabase/supabase-js';

import type { Access } from '@/lib/signIn';
import type { AdminSupabase } from '@/lib/supabase/server';

/** The only page a reviewer may open (docs/contracts/verification.md). */
export const REVIEWER_PAGE = '/verification';

/** Where somebody who signed in belongs. A reviewer is a role apart from the team. */
export type Landing = Access | 'reviewer';

/**
 * For somebody who is not on the team, asks whether they check verifications. When the server does
 * not say, they are 'unknown', never 'not_on_team': that one is signed out.
 */
export async function landingOf(supabase: AdminSupabase, access: Access): Promise<Landing> {
  if (access !== 'not_on_team') return access;
  // From the verification job, so the database types may not have it yet.
  const { data, error } = await (supabase as unknown as SupabaseClient).rpc(
    'is_verification_reviewer',
  );
  // PGRST202: this database has no verification, so nobody checks it.
  if (error) return error.code === 'PGRST202' ? 'not_on_team' : 'unknown';
  return data === true ? 'reviewer' : 'not_on_team';
}
