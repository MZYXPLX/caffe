import { useCallback, useEffect, useState } from 'react';

import { personChanged } from '../data/live/source';
import { simFirstAnswer, simProfile, simSaveProfile } from '../data/sim';
import { useAuth } from './auth';
import type { UserRow } from './supabase';

export type Profile = Pick<UserRow, 'display_name' | 'show_name' | 'hidden_from_boards'>;
export type ProfilePatch = Partial<Profile>;
/** `words`: the name has a word that is not allowed. */
export type ProfileSaved = { ok: true } | { ok: false; reason: 'words' | 'contact' | 'not_saved' };

export const DISPLAY_NAME_MAX = 60;

/** Trims the name; an empty name is stored as null (users.display_name allows 1 to 60). */
export function cleanDisplayName(raw: string): string | null {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  return trimmed ? trimmed.slice(0, DISPLAY_NAME_MAX) : null;
}

const NOT_SAVED: ProfileSaved = { ok: false, reason: 'not_saved' };

type State = { status: 'loading' } | { status: 'ready'; profile: Profile } | { status: 'error' };

/**
 * The signed-in person's own users row: name and the two privacy switches. With sign-in simulated
 * (D63), the account in the simulated world.
 */
export function useProfile() {
  const { userId, client, simulated } = useAuth();
  const [state, setState] = useState<State>({ status: 'loading' });

  const fetchProfile = useCallback(async (): Promise<State> => {
    if (simulated && userId) {
      const profile = await simFirstAnswer()
        .then(() => simProfile(userId))
        .catch(() => null);
      return profile ? { status: 'ready', profile } : { status: 'error' };
    }
    if (!userId || !client) return { status: 'error' };
    try {
      const { data, error } = await client
        .from('users')
        .select('display_name, show_name, hidden_from_boards')
        .eq('id', userId)
        .single();
      return error || !data ? { status: 'error' } : { status: 'ready', profile: data };
    } catch {
      return { status: 'error' };
    }
  }, [userId, client, simulated]);

  useEffect(() => {
    let active = true;
    fetchProfile().then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, [fetchProfile]);

  const reload = useCallback(async () => {
    setState({ status: 'loading' });
    setState(await fetchProfile());
  }, [fetchProfile]);

  /** Saves the changes, or says why the server did not take them. */
  const save = useCallback(
    async (patch: ProfilePatch): Promise<ProfileSaved> => {
      if (simulated && userId) {
        const profile = await simSaveProfile(userId, patch).catch(() => null);
        if (profile) setState({ status: 'ready', profile });
        return profile ? { ok: true } : NOT_SAVED;
      }
      if (!userId || !client) return NOT_SAVED;
      try {
        const { data, error } = await client
          .from('users')
          .update(patch)
          .eq('id', userId)
          .select('display_name, show_name, hidden_from_boards')
          .single();
        if (error?.code === 'CF073') return { ok: false, reason: 'words' };
        if (error?.code === 'CF074') return { ok: false, reason: 'contact' };
        if (error || !data) return NOT_SAVED;
        setState({ status: 'ready', profile: data });
        // Home greets by name, and the leaderboard places a person by whether they hide.
        personChanged();
        return { ok: true };
      } catch {
        return NOT_SAVED;
      }
    },
    [userId, client, simulated],
  );

  return { state, reload, save };
}
