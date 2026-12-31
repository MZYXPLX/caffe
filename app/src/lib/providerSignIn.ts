// Signing in to the server with Google or Apple, and adding the other one to an account
// (docs/contracts/sign-in.md). The phone's own sheet where there is one; Apple on Android is a web
// page that comes back through the app's own link, and so is Google in Expo Go (expoGo.ts).
import type { Session } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';

import { phoneConnected } from './connection';
import { inExpoGo } from './expoGo';
import { appleSheet, googleSheet, HAS_APPLE_SHEET, type SheetAnswer } from './nativeSheets';
import { reasonOf, SignInProblem, type Provider } from './signInProblem';
import type { TypedSupabaseClient } from './supabase';

/** Where the browser hands back. The app opens no screen for it (app/+native-intent.tsx). */
export const RETURN_LINK = 'caffe://sign-in/return';
/** The same in Expo Go, which has no link of ours. The browser that was opened hands it over itself. */
export const EXPO_GO_RETURN_LINK = 'exp://sign-in/return';

export type FreshSession = {
  session: Session;
  /** What `delete-account` needs to end the link with Apple: from the sheet, or from the browser. */
  apple: { code: string; client: 'app' } | { refresh_token: string; client: 'web' } | null;
};

const wordOf = (link: string, name: string): string | null => {
  // After ? or #: a refusal can come in either.
  const found = new RegExp(`[?&#]${name}=([^&#]*)`).exec(link);
  return found ? decodeURIComponent(found[1]!.replace(/\+/g, ' ')) : null;
};

/** How long the server may take once Google or Apple has answered (6.13). */
export const SERVER_WAIT_MS = 20_000;

/**
 * Work that opens a company's sheet, then asks our server. It counts as failed when the server is
 * still going `SERVER_WAIT_MS` after `answered`; the sheet itself may stay open for as long as the
 * person needs.
 */
export function withServerWait<T>(work: (answered: () => void) => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new Promise<T>((resolve, reject) => {
    const answered = () => {
      timer ??= setTimeout(() => reject(new SignInProblem('network')), SERVER_WAIT_MS);
    };
    work(answered).then(resolve, reject);
  }).finally(() => clearTimeout(timer));
}

/** Opens the company's page and trades what it brings back for a session. */
async function inBrowser(
  client: TypedSupabaseClient,
  provider: Provider,
  start: (options: { redirectTo: string; skipBrowserRedirect: true }) => Promise<{
    data: { url?: string | null } | null;
    error: unknown;
  }>,
  onAnswered?: () => void,
): Promise<FreshSession> {
  const link = inExpoGo() ? EXPO_GO_RETURN_LINK : RETURN_LINK;
  const { data, error } = await start({ redirectTo: link, skipBrowserRedirect: true });
  if (error) throw error;
  if (!data?.url) throw new SignInProblem('failed');
  const back = await WebBrowser.openAuthSessionAsync(data.url, link);
  if (back.type !== 'success') throw new SignInProblem('cancelled');
  const code = wordOf(back.url, 'code');
  if (!code || wordOf(back.url, 'error')) {
    const message = wordOf(back.url, 'error_description') ?? '';
    if (wordOf(back.url, 'error') === 'access_denied' && !message.includes('sign_up_')) {
      throw new SignInProblem('cancelled');
    }
    throw { message, code: wordOf(back.url, 'error_code') };
  }
  onAnswered?.();
  const traded = await client.auth.exchangeCodeForSession(code);
  if (traded.error) throw traded.error;
  const { session } = traded.data;
  const token = provider === 'apple' ? session.provider_refresh_token : null;
  return { session, apple: token ? { refresh_token: token, client: 'web' } : null };
}

async function withProvider(
  client: TypedSupabaseClient,
  provider: Provider,
  adding: boolean,
  onSheet?: (answer: SheetAnswer) => Promise<void>,
  onAnswered?: () => void,
): Promise<FreshSession> {
  if (!phoneConnected()) throw new SignInProblem('network');
  if (provider === 'apple' ? !HAS_APPLE_SHEET : inExpoGo()) {
    return inBrowser(
      client,
      provider,
      (options) =>
        adding
          ? client.auth.linkIdentity({ provider, options })
          : client.auth.signInWithOAuth({ provider, options }),
      onAnswered,
    );
  }
  const answer = await (provider === 'apple' ? appleSheet() : googleSheet());
  onAnswered?.();
  await onSheet?.(answer);
  const given = { provider, token: answer.token, nonce: answer.nonce };
  const { data, error } = await (adding
    ? client.auth.linkIdentity(given)
    : client.auth.signInWithIdToken(given));
  if (error) throw error;
  const session = 'session' in data ? data.session : null;
  if (!session) throw new SignInProblem('failed');
  return {
    session,
    apple: answer.appleCode ? { code: answer.appleCode, client: 'app' } : null,
  };
}

/** Everything that goes wrong comes out as a SignInProblem. */
const plainly = <T>(work: Promise<T>): Promise<T> =>
  work.catch((error: unknown) => {
    let reason = reasonOf(error);
    // Apple's sheet names Expo Go in its token there, which the server takes only once it is told to.
    if (inExpoGo() && /audience/i.test((error as { message?: string } | null)?.message ?? '')) {
      reason = 'notSetUp';
    }
    if (reason === 'failed') console.warn('Sign-in failed', error);
    throw new SignInProblem(reason);
  });

/**
 * `onSheet` runs before the server is asked: Apple's name comes once, and must not be lost.
 * `onAnswered` says that Google or Apple is done, in its sheet or in the browser.
 */
export const signInWithProvider = (
  client: TypedSupabaseClient,
  provider: Provider,
  onSheet?: (answer: SheetAnswer) => Promise<void>,
  onAnswered?: () => void,
): Promise<FreshSession> => plainly(withProvider(client, provider, false, onSheet, onAnswered));

export const linkProvider = (
  client: TypedSupabaseClient,
  provider: Provider,
): Promise<FreshSession> => plainly(withProvider(client, provider, true));
