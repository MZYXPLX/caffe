// The hidden test login, for the people who review the app at Apple and Google and for our own
// tests (docs/contracts/sign-in.md). A production build never asks production: the form goes to the
// review database, and the whole app moves there until it signs out (reviewServer.ts). Other builds
// sign in to their own database, where that is on.
import type { Session } from '@supabase/supabase-js';

import { getAppEnv } from './appEnv';
import { clearCounterConfig } from './counter';
import { clearStoredDevice } from './device';
import { leaveCafe } from './leaveCafe';
import { reviewConfig, setReviewServer } from './reviewServer';
import { sessionKeyOf } from './savedSession';
import { setSecureItem } from './secureStorage';
import { reasonOf } from './signInProblem';
import { forgetAppleName, signInOptions } from './signUp';
import { asideClient, type TypedSupabaseClient } from './supabase';
import { reloadApp } from './updates';

/** Whether seven taps open the form at all. */
export async function testLoginThere(client: TypedSupabaseClient | null): Promise<boolean> {
  if (getAppEnv() === 'prod') return reviewConfig() !== null;
  return client !== null && (await signInOptions(client)).email;
}

/**
 * Starts the app again on the other database, with nothing of this one left on the phone: the
 * check-in secret, the counter, saved screens and kept drafts. `session`: signed in there already.
 */
export async function startAgainOn(
  server: 'production' | 'review',
  session?: Session,
): Promise<void> {
  // Saved screens and drafts go with the check-in secret.
  await clearStoredDevice();
  await clearCounterConfig();
  await forgetAppleName();
  const review = reviewConfig();
  if (server === 'review' && review && session) {
    await setSecureItem(sessionKeyOf(review.url), JSON.stringify(session));
  }
  // Last: until here a stop half way leaves the phone where it was.
  await setReviewServer(server === 'review');
  await reloadApp();
}

export type TestSignIn =
  /** `restarts`: the app is starting again on the review database. */
  { ok: true; restarts: boolean } | { ok: false; message: string };

export async function testSignIn(
  client: TypedSupabaseClient | null,
  email: string,
  password: string,
): Promise<TestSignIn> {
  const production = getAppEnv() === 'prod';
  const review = reviewConfig();
  const at = production ? review && asideClient(review) : client;
  if (!at) return { ok: false, message: 'This is not set up yet in this version of the app.' };
  try {
    const { data, error } = await at.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
    if (!production) return { ok: true, restarts: false };
    if (client) {
      // Whoever was signed in here: friends no longer see them at a café.
      await leaveCafe(client);
      await client.auth.signOut({ scope: 'local' }).catch(() => {});
    }
    await startAgainOn('review', data.session);
    return { ok: true, restarts: true };
  } catch (error) {
    const network = reasonOf(error) === 'network';
    return {
      ok: false,
      message: network
        ? 'Could not reach Commotion. Check your connection and try again.'
        : 'That email or password is wrong. Nothing has changed.',
    };
  }
}
