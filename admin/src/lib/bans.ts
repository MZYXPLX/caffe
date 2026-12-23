// Who is banned, for marking them in lists. From team_bans (docs/contracts/erase-and-ban.md).

import type { SupabaseClient } from '@supabase/supabase-js';

import type { AdminSupabase } from './supabase/server';

type Ban = { person_id: string };

/** The ids of the banned people among the answer of team_bans. */
export function bannedIds(data: unknown): Set<string> {
  return new Set(Array.isArray(data) ? (data as Ban[]).map((ban) => ban.person_id) : []);
}

/** Null when it could not be read. A database without bans yet has nobody banned. */
export async function loadBannedIds(supabase: AdminSupabase): Promise<Set<string> | null> {
  // The database types on this branch do not have the function yet.
  const { data, error } = await (supabase as unknown as SupabaseClient).rpc('team_bans');
  if (error) return error.code === 'PGRST202' ? new Set() : null;
  return bannedIds(data);
}
