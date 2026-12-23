// Deleting an account asks for Google or Apple once more, however recent the last sign-in was
// (docs/contracts/sign-in.md, "Delete account"). It runs on a client of its own: with somebody
// else's Google account the person here stays signed in as themselves.
import type { Proof, SignInAnswer } from '../data/types/account';
import { signInWithProvider, type FreshSession } from './providerSignIn';
import { reasonOf } from './signInProblem';
import { leaveSignUp } from './signUp';
import { asideClient, type TypedSupabaseClient } from './supabase';

/** The server takes a sign-in of the last 5 minutes. */
const KEPT_MS = 4 * 60_000;

type Fresh = {
  userId: string;
  at: number;
  aside: TypedSupabaseClient;
  apple: FreshSession['apple'];
};
let fresh: Fresh | null = null;

/** The sign-in that proves who it is, while it is good. */
export const freshFor = (userId: string): Fresh | null =>
  fresh && fresh.userId === userId && Date.now() - fresh.at < KEPT_MS ? fresh : null;
export const forgetFresh = () => {
  fresh = null;
};

export async function confirmItIsThem(
  user: { id: string; email?: string },
  proof: Proof,
  aside: TypedSupabaseClient = asideClient(),
): Promise<SignInAnswer> {
  fresh = null;
  try {
    if (typeof proof === 'object') {
      const { error } = await aside.auth.signInWithPassword({
        email: user.email ?? '',
        password: proof.password,
      });
      if (error) throw error;
      fresh = { userId: user.id, at: Date.now(), aside, apple: null };
      return { ok: true };
    }
    const { session, apple } = await signInWithProvider(aside, proof);
    if (session.user.id !== user.id) {
      // A stranger's account, or one that this very sign-in has just made: that one goes again.
      await leaveSignUp(aside).catch(() => {});
      await aside.auth.signOut({ scope: 'local' }).catch(() => {});
      return { ok: false, reason: 'otherAccount' };
    }
    fresh = { userId: user.id, at: Date.now(), aside, apple };
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: reasonOf(error) };
  }
}
