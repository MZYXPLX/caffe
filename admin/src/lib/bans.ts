// Who is banned, for marking them in lists. From team_bans (docs/contracts/erase-and-ban.md).

import type { BannedPerson } from './peopleReports';
import type { AdminSupabase } from './supabase/server';

/** The ids of the banned people among the answer of team_bans. */
export function bannedIds(data: unknown): Set<string> {
  const bans = Array.isArray(data) ? (data as Pick<BannedPerson, 'person_id'>[]) : [];
  return new Set(bans.map((ban) => ban.person_id));
}

/** Null when it could not be read. */
export async function loadBannedIds(supabase: AdminSupabase): Promise<Set<string> | null> {
  const { data, error } = await supabase.rpc('team_bans');
  return error ? null : bannedIds(data);
}
