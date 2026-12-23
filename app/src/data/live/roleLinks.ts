// One-time role links from the server: `role_link` and `use_role_link`.
import type { TypedSupabaseClient } from '../../lib/supabase';
import type { LinkProblem, RoleLinkAnswer, RoleLinkSource, RoleOffer } from '../types/roleLinks';

type Tools = {
  client: () => TypedSupabaseClient | null;
  /** The person has a role they did not have: what their screens read may all be different. */
  changed: () => void;
};
type OfferJson = Omit<RoleOffer, 'expiresAt'> & { expires_at: string };

const PROBLEMS: Record<string, LinkProblem> = {
  wrong: 'wrong',
  used: 'used',
  withdrawn: 'withdrawn',
  expired: 'expired',
  already: 'already',
  full: 'full',
  name_taken: 'nameTaken',
  staff_gone: 'staffGone',
  test_login: 'testLogin',
  // Used, withdrawn or run out while it was on screen.
  closed: 'used',
  not_found: 'wrong',
};

function problemOf(error: { code?: string; details?: string | null }): LinkProblem {
  if (!error.code) return 'network';
  if (error.code === '42501') return 'signedOut';
  return PROBLEMS[error.details ?? ''] ?? 'failed';
}

export function liveRoleLinks({ client, changed }: Tools): RoleLinkSource {
  async function ask(name: 'role_link' | 'use_role_link', code: string): Promise<RoleLinkAnswer> {
    const db = client();
    if (!db) return { ok: false, problem: 'network' };
    try {
      const { data, error } = await db.rpc(name, { p_code: code });
      if (error) return { ok: false, problem: problemOf(error) };
      const { role, name: called, place, expires_at: expiresAt } = data as unknown as OfferJson;
      return { ok: true, offer: { role, name: called, place, expiresAt } };
    } catch {
      return { ok: false, problem: 'network' };
    }
  }
  return {
    look: (code) => ask('role_link', code),
    async accept(code) {
      const answer = await ask('use_role_link', code);
      if (answer.ok) changed();
      return answer;
    },
  };
}
