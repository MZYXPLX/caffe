import { useCallback, useEffect, useState } from 'react';

import { useAuth } from './auth';
import type { UserRow } from './supabase';

export type Profile = Pick<UserRow, 'display_name' | 'show_name' | 'hidden_from_boards'>;
export type ProfilePatch = Partial<Profile>;

export const DISPLAY_NAME_MAX = 60;

/** Trims the name; an empty name is stored as null (users.display_name allows 1 to 60). */
export function cleanDisplayName(raw: string): string | null {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  return trimmed ? trimmed.slice(0, DISPLAY_NAME_MAX) : null;
}

type State = { status: 'loading' } | { status: 'ready'; profile: Profile } | { status: 'error' };

/** The signed-in person's own users row: name and the two privacy switches. */
export function useProfile() {
  const { userId, client } = useAuth();
  const [state, setState] = useState<State>({ status: 'loading' });

  const fetchProfile = useCallback(async (): Promise<State> => {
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
  }, [userId, client]);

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

  /** Saves the changes. Resolves true when the server accepted them. */
  const save = useCallback(
    async (patch: ProfilePatch): Promise<boolean> => {
      if (!userId || !client) return false;
      try {
        const { data, error } = await client
          .from('users')
          .update(patch)
          .eq('id', userId)
          .select('display_name, show_name, hidden_from_boards')
          .single();
        if (error || !data) return false;
        setState({ status: 'ready', profile: data });
        return true;
      } catch {
        return false;
      }
    },
    [userId, client],
  );

  return { state, reload, save };
}
