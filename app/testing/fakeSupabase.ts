import type { Session } from '@supabase/supabase-js';

import type { TypedSupabaseClient } from '../src/lib/supabase';

// An invented test number and user. Never a real person's number.
export const TEST_PHONE = '+923000000001';
export const TEST_USER_ID = 'a1111111-1111-4111-8111-111111111111';

/** Signed in with a number, as before Google and Apple; an empty one for them. */
export function fakeSession(phone = TEST_PHONE, id = TEST_USER_ID): Session {
  return {
    access_token: 'access',
    refresh_token: 'refresh',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id,
      phone: phone.replace(/^\+/, ''),
      app_metadata: {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: '2026-12-13T00:00:00Z',
    },
  } as Session;
}

type Listener = (event: string, session: Session | null) => void;

export type FakeOptions = {
  session?: Session | null;
  verifyError?: { code?: string; status?: number; name?: string } | null;
  sendError?: { code?: string; status?: number; name?: string } | null;
  profile?: { display_name: string | null; show_name: boolean; hidden_from_boards: boolean };
  /** What the server refuses a change to the profile with. */
  updateError?: { code: string; details?: string; message: string };
  /** Rows the owner query on cafe_staff returns (counter set-up). */
  ownedCafes?: { cafe_id: string; cafes: { name: string } | null }[];
  /** Answers for named RPCs, such as counter_staff or counter_unlock. */
  rpcs?: Record<string, (args: Record<string, unknown>) => RpcAnswer | Promise<RpcAnswer>>;
  /**
   * Answers for named edge functions. An error with a code is the function's own JSON error, as
   * supabase-js wraps one; with an empty code the request never reached it.
   */
  functions?: Record<string, (body: Record<string, unknown>) => RpcAnswer | Promise<RpcAnswer>>;
  /** What signing in with Google or Apple answers; a session with no number when left out. */
  providerSignIn?: { session?: Session; error?: AuthFailure };
  /** The Google and Apple sign-ins on the account. */
  identities?: { provider: string; email?: string; created_at: string }[];
  linkError?: AuthFailure;
  passwordError?: AuthFailure;
  /** Rows of `counter_devices`. */
  counterDevices?: object[];
};

type AuthFailure = { message?: string; code?: string; status?: number; name?: string };

export type RpcAnswer = {
  data?: unknown;
  error?: { code?: string; message?: string; details?: string } | null;
};

/** A stand-in for the Supabase client with just what the app's auth code calls. */
/** A call as supabase-js gives one: it can be stopped, and is then answered as one that never got through. */
const stoppable = <T extends { data: unknown }>(asked: Promise<T>) =>
  Object.assign(asked, {
    stop: undefined as AbortSignal | undefined,
    abortSignal(signal: AbortSignal) {
      this.stop = signal;
      const stopped = new Promise<{ data: null; error: { code: string } }>((resolve) =>
        signal.addEventListener('abort', () => resolve({ data: null, error: { code: '' } })),
      );
      return Promise.race([asked, stopped]);
    },
  });

export function fakeSupabase(options: FakeOptions = {}) {
  let listener: Listener | null = null;
  let profile = options.profile ?? {
    display_name: null,
    show_name: false,
    hidden_from_boards: false,
  };
  const emit = (event: string, session: Session | null) => listener?.(event, session);

  let session = options.session ?? null;
  const providerAnswer = () => {
    const { session: given = fakeSession(''), error } = options.providerSignIn ?? {};
    if (error) return { data: { session: null }, error };
    session = given;
    emit('SIGNED_IN', given);
    return { data: { session: given }, error: null };
  };

  const auth = {
    getSession: jest.fn(async () => ({ data: { session } })),
    onAuthStateChange: jest.fn((cb: Listener) => {
      listener = cb;
      return { data: { subscription: { unsubscribe: jest.fn() } } };
    }),
    startAutoRefresh: jest.fn(),
    stopAutoRefresh: jest.fn(),
    signInWithOtp: jest.fn(async () => ({ data: {}, error: options.sendError ?? null })),
    verifyOtp: jest.fn(async ({ phone }: { phone: string }) => {
      if (options.verifyError) return { data: { session: null }, error: options.verifyError };
      const session = fakeSession(phone);
      emit('SIGNED_IN', session);
      return { data: { session }, error: null };
    }),
    signInWithIdToken: jest.fn(async (_given: object) => providerAnswer()),
    signInWithOAuth: jest.fn(async (_given: object) => ({
      data: { url: 'https://db.example/authorize' },
      error: null,
    })),
    exchangeCodeForSession: jest.fn(async (_code: string) => providerAnswer()),
    signInWithPassword: jest.fn(async (_given: object) =>
      options.passwordError
        ? { data: { session: null }, error: options.passwordError }
        : providerAnswer(),
    ),
    linkIdentity: jest.fn(async (_given: object) =>
      options.linkError
        ? { data: { session: null }, error: options.linkError }
        : {
            data: { session: options.session ?? null, url: 'https://db.example/link' },
            error: null,
          },
    ),
    getUserIdentities: jest.fn(async () => ({
      data: {
        identities: (options.identities ?? []).map(({ email, ...rest }) => ({
          ...rest,
          identity_data: { email },
        })),
      },
      error: null,
    })),
    signOut: jest.fn(async (_scope?: object) => {
      session = null;
      emit('SIGNED_OUT', null);
      return { error: null };
    }),
  };

  const answerTo = async (name: string, args: Record<string, unknown>) => {
    const answer = options.rpcs?.[name];
    if (answer) {
      const { data = null, error = null } = await answer(args);
      return { data, error };
    }
    if (name === 'my_sign_up') {
      return {
        data: { terms: null, name: profile.display_name, finished: true, test_login: false },
        error: null,
      };
    }
    if (name === 'register_device' || name === 'register_device_on_sign_in') {
      return {
        data: [
          { device_id: 'd0000000-0000-4000-8000-000000000001', totp_secret: 'JBSWY3DPEHPK3PXP' },
        ],
        error: null,
      };
    }
    return { data: null, error: null };
  };
  const rpc = jest.fn((name: string, args: Record<string, unknown> = {}) =>
    stoppable(answerTo(name, args)),
  );

  const invoke = jest.fn(async (name: string, { body }: { body: Record<string, unknown> }) => {
    const { data = null, error = null } = (await options.functions?.[name]?.(body)) ?? {};
    if (!error) return { data, error: null };
    const kind = error.code ? 'FunctionsHttpError' : 'FunctionsFetchError';
    return { data: null, error: { name: kind, context: { json: async () => ({ error }) } } };
  });

  const updates: unknown[] = [];
  const from = jest.fn((table: string) => {
    if (table === 'cafe_staff' || table === 'counter_devices') {
      // A list query, awaited directly: select().eq().eq().is().
      const rows = table === 'cafe_staff' ? options.ownedCafes : options.counterDevices;
      const list = {
        select: () => list,
        eq: () => list,
        is: () => list,
        order: () => list,
        maybeSingle: async () => ({ data: rows?.[0] ?? null, error: null }),
        then: (resolve: (value: { data: unknown; error: null }) => unknown) =>
          Promise.resolve({ data: rows ?? [], error: null }).then(resolve),
      };
      return list;
    }
    let refused: FakeOptions['updateError'] | null = null;
    const builder = {
      select: () => builder,
      eq: () => builder,
      update: (patch: object) => {
        refused = options.updateError ?? null;
        if (refused) return builder;
        updates.push(patch);
        profile = { ...profile, ...patch };
        return builder;
      },
      single: async () => ({ data: refused ? null : profile, error: refused }),
    };
    return builder;
  });

  const client = { auth, rpc, from, functions: { invoke } } as unknown as TypedSupabaseClient;
  return { client, auth, rpc, invoke, from, updates, emit };
}
