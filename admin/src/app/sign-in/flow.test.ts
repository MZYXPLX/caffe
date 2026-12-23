import type { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET as notOnTeam } from '@/app/not-on-team/route';
import { GET as callback } from '@/app/auth/callback/route';
import { JOIN_COOKIE } from '@/lib/signIn';
import { form } from '@/lib/validation/testForm';

import { googleSignIn, joinTeam } from './actions';

const CODE = 'K7P48QMX2RTN';
const jar = new Map<string, string>();
type Answer = { data?: unknown; error?: { code: string; details?: string } };
let answers: Record<string, Answer>;
const called: string[] = [];
const signInWithOAuth = vi.fn();
const signOut = vi.fn();

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    has: (name: string) => jar.has(name),
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers({ origin: 'http://localhost:3000' }),
}));
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`to ${to}`);
  },
}));
vi.mock('@/lib/supabase/server', () => ({
  createSupabase: async () => ({
    auth: {
      getUser: async () => ({ data: { user: jar.has('sb-x-auth-token') ? { id: 'me' } : null } }),
      exchangeCodeForSession: async () => {
        jar.set('sb-x-auth-token', 'session');
        return { error: null };
      },
      signInWithOAuth,
      signOut,
    },
    rpc: async (name: string) => {
      called.push(name);
      return { data: null, error: null, ...answers[name] };
    },
  }),
}));

const request = (query: string) =>
  ({ nextUrl: new URL(`http://localhost:3000/x?${query}`) }) as unknown as NextRequest;

beforeEach(() => {
  jar.clear();
  called.length = 0;
  answers = { is_admin: { data: false }, role_link: { data: { role: 'team', name: 'Hina' } } };
  signInWithOAuth.mockResolvedValue({ data: { url: 'https://auth.example/go' }, error: null });
  signOut.mockResolvedValue({ error: null });
});

describe('coming back from Google', () => {
  it('lets the team in', async () => {
    answers.is_admin = { data: true };
    await expect(callback(request('code=a'))).rejects.toThrow('to /cafes');
  });

  it('gives nobody the role, and signs everybody else out', async () => {
    await expect(callback(request('code=a'))).rejects.toThrow('to /not-on-team');
    await expect(notOnTeam(request(''))).rejects.toThrow('to /sign-in?why=not_on_team');
    expect(called).toContain('leave_sign_up');
    expect(called).not.toContain('use_role_link');
    // Also when Supabase could not end the session.
    expect(jar.size).toBe(0);
  });

  it('shows a code before it is used', async () => {
    jar.set(JOIN_COOKIE, CODE);
    await expect(callback(request('code=a'))).rejects.toThrow('to /sign-in/join');
    expect(called).not.toContain('use_role_link');
  });

  it('does not sign anybody out, or undo an account, when the server does not answer', async () => {
    jar.set('sb-x-auth-token', 'session');
    answers.is_admin = { error: { code: '' } };
    await expect(notOnTeam(request(''))).rejects.toThrow('to /sign-in?why=unreachable');
    expect(called).not.toContain('leave_sign_up');
    expect(jar.has('sb-x-auth-token')).toBe(true);
  });

  it('says that an account is banned', async () => {
    jar.set('sb-x-auth-token', 'session');
    answers.is_admin = { error: { code: 'CF100', details: 'banned' } };
    await expect(notOnTeam(request('why=code_used'))).rejects.toThrow('to /sign-in?why=banned');
  });
});

describe('a reviewer, who is not on the team', () => {
  beforeEach(() => {
    jar.set('sb-x-auth-token', 'session');
    answers.is_verification_reviewer = { data: true };
  });

  it('gets to their own page only, and stays signed in', async () => {
    await expect(callback(request('code=a'))).rejects.toThrow('to /verification');
    // What requireAdmin does with them on any other page.
    await expect(notOnTeam(request(''))).rejects.toThrow('to /verification');
    expect(jar.has('sb-x-auth-token')).toBe(true);
    expect(called).not.toContain('leave_sign_up');
  });

  it('is signed out with the reason when a code did not work, and keeps the account', async () => {
    await expect(notOnTeam(request('why=code_used'))).rejects.toThrow('to /sign-in?why=code_used');
    expect(called).not.toContain('leave_sign_up');
  });

  it('is left alone when the server does not say', async () => {
    answers.is_verification_reviewer = { error: { code: '' } };
    await expect(notOnTeam(request(''))).rejects.toThrow('to /sign-in?why=unreachable');
    expect(jar.has('sb-x-auth-token')).toBe(true);
    expect(called).not.toContain('leave_sign_up');
  });

  it('is nobody on a database without verification', async () => {
    answers.is_verification_reviewer = { error: { code: 'PGRST202' } };
    await expect(notOnTeam(request(''))).rejects.toThrow('to /sign-in?why=not_on_team');
  });
});

describe('googleSignIn', () => {
  it('asks Google for an account and comes back to this address', async () => {
    jar.set(JOIN_COOKIE, 'an older code');
    await expect(googleSignIn({ attempt: 0 }, form({ code: '' }) as FormData)).rejects.toThrow(
      'to https://auth.example/go',
    );
    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: {
        redirectTo: 'http://localhost:3000/auth/callback',
        queryParams: { prompt: 'select_account' },
      },
    });
    expect(jar.has(JOIN_COOKIE)).toBe(false);
  });

  it('keeps a code for the way back, and stops one that cannot be right', async () => {
    const typed = form({ code: 'k7p4-8qmx-2rtn' }) as FormData;
    await expect(googleSignIn({ attempt: 0 }, typed)).rejects.toThrow('to https://');
    expect(jar.get(JOIN_COOKIE)).toBe(CODE);
    const state = await googleSignIn({ attempt: 0 }, form({ code: 'K7P4' }) as FormData);
    expect(state.errors?.code).toMatch(/12 letters and digits/);
  });
});

describe('joinTeam', () => {
  beforeEach(() => {
    jar.set('sb-x-auth-token', 'session');
    jar.set(JOIN_COOKIE, CODE);
  });

  it('uses the code', async () => {
    await expect(joinTeam()).rejects.toThrow('to /cafes');
    expect(called).toContain('use_role_link');
    expect(jar.has(JOIN_COOKIE)).toBe(false);
  });

  it('leaves a code for a café alone', async () => {
    answers.role_link = { data: { role: 'owner', name: 'Hina' } };
    await expect(joinTeam()).rejects.toThrow('to /not-on-team?why=code_elsewhere');
    expect(called).not.toContain('use_role_link');
  });

  it('says why a code was refused', async () => {
    answers.role_link = { error: { code: 'CF102', details: 'used' } };
    await expect(joinTeam()).rejects.toThrow('to /not-on-team?why=code_used');
  });
});
