// The session as it lies on the phone. The auth client answers "nobody" while it cannot refresh a
// session past its hour, which without internet is not the same as signed out: the code, the cards
// and the way in must still know who this is (18.4, 18.5).
import type { Session } from '@supabase/supabase-js';

import { getSecureItem, removeSecureItem } from './secureStorage';
import { readSupabaseConfig } from './supabase';

/** The auth client's own key for its session at a server: sb-<project>-auth-token. */
export function sessionKeyOf(url: string): string {
  const host = url.replace(/^[a-z]+:\/\//i, '').split(/[/:]/)[0]!;
  return `sb-${host.split('.')[0]}-auth-token`;
}

function sessionKey(): string | null {
  try {
    return sessionKeyOf(readSupabaseConfig().url);
  } catch {
    return null;
  }
}

export async function storedSession(): Promise<Session | null> {
  const key = sessionKey();
  if (!key) return null;
  try {
    const session = JSON.parse((await getSecureItem(key)) ?? 'null') as Session | null;
    return session?.user?.id ? session : null;
  } catch {
    return null;
  }
}

export const storedUserId = async (): Promise<string | null> =>
  (await storedSession())?.user.id ?? null;

/** Signing out without internet: the client keeps the session it could not end, so it goes here. */
export async function forgetStoredSession(): Promise<void> {
  const key = sessionKey();
  if (key) await removeSecureItem(key);
}
