import type { Session } from '@supabase/supabase-js';

import type { TypedSupabaseClient } from '../src/lib/supabase';

// An invented test number and user. Never a real person's number.
export const TEST_PHONE = '+923000000001';
export const TEST_USER_ID = 'a1111111-1111-4111-8111-111111111111';

export function fakeSession(phone = TEST_PHONE): Session {
  return {
    access_token: 'access',
    refresh_token: 'refresh',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id: TEST_USER_ID,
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
};

/** A stand-in for the Supabase client with just what the app's auth code calls. */
export function fakeSupabase(options: FakeOptions = {}) {
  let listener: Listener | null = null;
  let profile = options.profile ?? {
    display_name: null,
    show_name: false,
    hidden_from_boards: false,
  };
  const emit = (event: string, session: Session | null) => listener?.(event, session);

  const auth = {
    getSession: jest.fn(async () => ({ data: { session: options.session ?? null } })),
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
    signOut: jest.fn(async () => {
      emit('SIGNED_OUT', null);
      return { error: null };
    }),
  };

  const rpc = jest.fn(async (name: string) => {
    if (name === 'register_device') {
      return {
        data: [
          { device_id: 'd0000000-0000-4000-8000-000000000001', totp_secret: 'JBSWY3DPEHPK3PXP' },
        ],
        error: null,
      };
    }
    return { data: null, error: null };
  });

  const updates: unknown[] = [];
  const from = jest.fn(() => {
    const builder = {
      select: () => builder,
      eq: () => builder,
      update: (patch: object) => {
        updates.push(patch);
        profile = { ...profile, ...patch };
        return builder;
      },
      single: async () => ({ data: profile, error: null }),
    };
    return builder;
  });

  const client = { auth, rpc, from } as unknown as TypedSupabaseClient;
  return { client, auth, rpc, from, updates, emit };
}
