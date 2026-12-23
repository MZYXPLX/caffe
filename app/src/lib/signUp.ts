// What a new account still owes after Google or Apple: the terms with 18 or over, and a name
// (docs/contracts/sign-in.md). Asked after signing in and at every start of the app, because a new
// version of the terms asks everyone again.
import type { TypedSupabaseClient } from './supabase';
import { getSecureItem, removeSecureItem, setSecureItem } from './secureStorage';

export type SignUp = {
  /** The version of the terms to accept, null when there is nothing to accept. */
  terms: string | null;
  /** Null when neither Google nor Apple gave one. */
  name: string | null;
  /** Whether they ever accepted a version. */
  finished: boolean;
  testLogin: boolean;
};

type SignUpJson = {
  terms: string | null;
  name: string | null;
  finished: boolean;
  test_login: boolean;
};

const signUpOf = (data: unknown): SignUp => {
  const { terms, name, finished, test_login: testLogin } = data as SignUpJson;
  return { terms, name, finished, testLogin };
};

export async function mySignUp(client: TypedSupabaseClient): Promise<SignUp> {
  const { data, error } = await client.rpc('my_sign_up');
  if (error) throw error;
  return signUpOf(data);
}

const APPLE_NAME = 'caffe.appleName';

/** Apple gives the name at the very first sign-in only: kept until the server has it. */
export async function keepAppleName(name: string): Promise<void> {
  await setSecureItem(APPLE_NAME, name);
}

export const forgetAppleName = () => removeSecureItem(APPLE_NAME);

const termsOf = async (client: TypedSupabaseClient): Promise<string | null> => {
  const { data, error } = await client.rpc('sign_in_options');
  if (error) throw error;
  return (data as { terms?: string } | null)?.terms ?? null;
};

/** Apple's name, for an account that signed in with Apple. */
async function appleName(client: TypedSupabaseClient): Promise<string | null> {
  const { data } = await client.auth.getSession();
  const { provider, providers } = data.session?.user.app_metadata ?? {};
  const isApple = provider === 'apple' || (Array.isArray(providers) && providers.includes('apple'));
  return isApple ? getSecureItem(APPLE_NAME) : null;
}

/** The person is 18 or over and accepts this version of the terms. */
export async function finishSignUp(client: TypedSupabaseClient, version: string): Promise<SignUp> {
  const name = await appleName(client).catch(() => null);
  const accept = (terms: string) =>
    client.rpc('finish_sign_up', {
      p_version: terms,
      p_adult: true,
      ...(name ? { p_name: name } : {}),
    });
  let { data, error } = await accept(version);
  if (error?.code === '22023' && error.details === 'version') {
    // A new version came in the last moment.
    const newest = await termsOf(client);
    if (newest) ({ data, error } = await accept(newest));
  }
  if (error) throw error;
  if (name) await forgetAppleName().catch(() => {});
  return signUpOf(data);
}

/** What is left to ask after signing in. `first`: they had never finished before. */
export type SignUpStep = { needs: 'terms' | 'name' | null; first: boolean };

/**
 * Straight after signing in: the line under the buttons was the consent, so the terms are accepted
 * without a screen. When that does not get through, the terms screen tries again.
 */
export async function settleSignUp(client: TypedSupabaseClient): Promise<SignUpStep> {
  let first = false;
  try {
    let mine = await mySignUp(client);
    first = !mine.finished;
    if (mine.terms) mine = await finishSignUp(client, mine.terms);
    return { needs: mine.name ? null : 'name', first };
  } catch (error) {
    if ((error as { code?: string } | null)?.code === 'CF100') throw error;
    console.warn('Finishing sign-up failed', error);
    return { needs: 'terms', first };
  }
}

/** Backing out before accepting: an account made just now goes again. True when it did. */
export async function leaveSignUp(client: TypedSupabaseClient): Promise<boolean> {
  const { data } = await client.rpc('leave_sign_up');
  return data === true;
}

export type SignInOptions = { phone: boolean; email: boolean };

/** What this server takes beside Google and Apple; neither when it does not answer. */
export async function signInOptions(client: TypedSupabaseClient): Promise<SignInOptions> {
  try {
    const { data } = await client.rpc('sign_in_options');
    const { phone = false, email = false } = (data ?? {}) as Partial<SignInOptions>;
    return { phone, email };
  } catch {
    return { phone: false, email: false };
  }
}
