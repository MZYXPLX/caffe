import type { Session } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { realDataOn } from '../data/realData';
import {
  currentWorld,
  loadWorld,
  phoneSession,
  simCodeSentAt,
  simSendCode,
  simSignInWith,
  simSignOut,
  simVerifyCode,
  watchWorld,
  worldAllowed,
  type Services,
  type World,
} from '../data/sim';
import { isOnline, phoneConnected } from './connection';
import { authCopy, sendCodeError, sendCodeWait, verifyCodeError } from './authErrors';
import { getCounterConfig } from './counter';
import { ensureDeviceRegistered, revokeThisDevice } from './device';
import { leaveCafe } from './leaveCafe';
import { secondsLeft } from './otp';
import { signInWithProvider, withServerWait } from './providerSignIn';
import { syncPush } from './push';
import { onReviewServer } from './reviewServer';
import { forgetStoredSession, storedSession } from './savedSession';
import { problemText, reasonOf, type Provider, type SignInReason } from './signInProblem';
import { keepAppleName, settleSignUp, type SignUpStep } from './signUp';
import { getSupabase, watchBanned, type TypedSupabaseClient } from './supabase';
import { startAgainOn } from './testLogin';

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

export type AuthResult =
  | { ok: true }
  /** `waitSeconds` is set when a send was refused for asking too soon. */
  | { ok: false; message: string; waitSeconds?: number };

export type ProviderResult =
  ({ ok: true } & SignUpStep) | { ok: false; reason: SignInReason; message: string };

export type AuthContextValue = {
  /** Null when Supabase is not configured in this build, or sign-in is simulated. */
  client: TypedSupabaseClient | null;
  /** Dev and staging: sign-in runs on the simulated world, not the test server (D63). */
  simulated: boolean;
  status: AuthStatus;
  session: Session | null;
  userId: string | null;
  /** E.164, for example +923001234567. Null for accounts made with Google or Apple. */
  phone: string | null;
  /** The server said that the account here was banned, and the phone was signed out for it. */
  banned: boolean;
  /** Signs in with Google or Apple; a new person becomes a new account. */
  signInWith(provider: Provider): Promise<ProviderResult>;
  sendCode(phoneE164: string): Promise<AuthResult>;
  /** When a code last went to this number, if it is too soon to ask for another. */
  codeSentAt(phoneE164: string): number | null;
  verifyCode(phoneE164: string, code: string): Promise<AuthResult>;
  signOut(): Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function tryGetClient(): TypedSupabaseClient | null {
  try {
    return getSupabase();
  } catch {
    return null;
  }
}

function phoneOf(session: Session | null): string | null {
  const raw = session?.user.phone;
  return raw ? `+${raw.replace(/^\+/, '')}` : null;
}

type Mode = Services | 'loading';

/**
 * Which services sign-in uses (D63): the simulated world's, or the test server's, as the preview
 * page sets it. Production, a provider given a client (tests), and "Real data" (A1: the screens
 * read the server, so the person and the phone must be real) always use the server.
 */
function useServices(serverOnly: boolean): Mode {
  const fixed = serverOnly || !worldAllowed() || realDataOn();
  const [mode, setMode] = useState<Mode>(() =>
    fixed ? 'server' : (currentWorld()?.settings.services ?? 'loading'),
  );
  useEffect(() => {
    if (fixed) return;
    let active = true;
    const read = () => {
      const world = currentWorld();
      if (active && world) setMode(world.settings.services);
    };
    const stop = watchWorld(['settings'], read);
    loadWorld().then(read, () => active && setMode('server'));
    return () => {
      active = false;
      stop();
    };
  }, [fixed]);
  return fixed ? 'server' : mode;
}

type ServerState = {
  client: TypedSupabaseClient | null;
  session: Session | null;
  checked: boolean;
};

/** How long a start waits for the auth client before it goes by the session on the phone. */
const SESSION_WAIT_MS = 1000;

/** Sign-in on the server, while `client` is set: Supabase Auth with phone codes. */
function useServerAuth(client: TypedSupabaseClient | null): AuthContextValue {
  const [state, setState] = useState<ServerState>({ client: null, session: null, checked: false });

  useEffect(() => {
    if (!client) return;
    let active = true;
    let known = false;
    const keep = (session: Session | null) => {
      known = true;
      if (active) setState({ client, session, checked: true });
    };
    // The client answers nobody while it cannot renew a session past its hour. With no internet
    // that is not signed out: whoever's session is on the phone stays, and it renews later.
    const keepStored = () =>
      void storedSession().then((stored) => {
        if (stored || !known) keep(stored);
      });
    const answer = (session: Session | null) => (session ? keep(session) : keepStored());

    client.auth
      .getSession()
      .then(({ data }) => answer(data.session))
      .catch(() => answer(null));
    // It also tries for half a minute before it answers.
    const wait = setTimeout(
      () => void storedSession().then((stored) => stored && !known && keep(stored)),
      phoneConnected() ? SESSION_WAIT_MS : 0,
    );

    const { data: listener } = client.auth.onAuthStateChange((event, next) =>
      event === 'SIGNED_OUT' ? keep(null) : answer(next),
    );

    // The refresh timer runs only while the app is in front. The client never starts it by
    // itself (autoRefreshToken is off in supabase.ts), so this is its only owner.
    // currentState can be unknown just after launch, so start unless the app is known to be away.
    if (AppState.currentState !== 'background' && AppState.currentState !== 'inactive') {
      client.auth.startAutoRefresh();
    }
    const appState = AppState.addEventListener('change', (next) => {
      if (next === 'active') client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    });

    return () => {
      active = false;
      clearTimeout(wait);
      listener.subscription.unsubscribe();
      appState.remove();
      client.auth.stopAutoRefresh();
    };
  }, [client]);

  const current = client && state.client === client ? state : null;
  const session = current?.session ?? null;
  const status: AuthStatus = !client
    ? 'signedOut'
    : !current?.checked
      ? 'loading'
      : session
        ? 'signedIn'
        : 'signedOut';

  // First sign-in on this phone (or a restart after a failed attempt): register the device, which
  // stops the codes of the phone before it. Owners too, or no push would reach them. Never on a
  // café's counter phone, where nobody signs in.
  const userId = session?.user.id ?? null;
  useEffect(() => {
    if (!client || !userId) return;
    getCounterConfig()
      .then(async (counter) => {
        if (counter) return;
        await ensureDeviceRegistered(client, userId);
        await syncPush(client);
      })
      .catch((error: unknown) => {
        // Retried at the next start, and before a code shows.
        console.warn('Device registration failed', error);
      });
  }, [client, userId]);

  const [banned, setBanned] = useState(false);
  const signInWith = useCallback(
    async (provider: Provider): Promise<ProviderResult> => {
      setBanned(false);
      const fail = (reason: SignInReason): ProviderResult => ({
        ok: false,
        reason,
        message: problemText(reason, provider),
      });
      if (!client) return fail('notSetUp');
      try {
        const keepName = async ({ name }: { name?: string | null }) => {
          if (name) await keepAppleName(name);
        };
        // Signed in already, and this may be somebody else.
        await leaveCafe(client);
        return await withServerWait(async (answered) => {
          await signInWithProvider(client, provider, keepName, answered);
          return { ok: true, ...(await settleSignUp(client)) };
        });
      } catch (error) {
        return fail(reasonOf(error));
      }
    },
    [client],
  );

  // When a code last went to each number, for as long as the app runs.
  const sentCodes = useRef(new Map<string, number>());
  const codeSentAt = useCallback((phoneE164: string): number | null => {
    const sentAt = sentCodes.current.get(phoneE164);
    return sentAt !== undefined && secondsLeft(sentAt, Date.now()) > 0 ? sentAt : null;
  }, []);

  const sendCode = useCallback(
    async (phoneE164: string): Promise<AuthResult> => {
      if (!client) return { ok: false, message: authCopy.unconfigured };
      try {
        const { error } = await client.auth.signInWithOtp({ phone: phoneE164 });
        if (error) {
          const waitSeconds = sendCodeWait(error) ?? undefined;
          return { ok: false, message: sendCodeError(error), waitSeconds };
        }
        sentCodes.current.set(phoneE164, Date.now());
        return { ok: true };
      } catch {
        return { ok: false, message: authCopy.network };
      }
    },
    [client],
  );

  const verifyCode = useCallback(
    async (phoneE164: string, code: string): Promise<AuthResult> => {
      if (!client) return { ok: false, message: authCopy.unconfigured };
      if (!/^\d{6}$/.test(code)) return { ok: false, message: authCopy.incomplete };
      try {
        const { error } = await client.auth.verifyOtp({
          phone: phoneE164,
          token: code,
          type: 'sms',
        });
        if (error) return { ok: false, message: verifyCodeError(error) };
        // That code is used up: signing in again must ask for a new one.
        sentCodes.current.delete(phoneE164);
        return { ok: true };
      } catch {
        return { ok: false, message: authCopy.network };
      }
    },
    [client],
  );

  const endSession = useCallback(async () => {
    if (!client) return;
    try {
      await revokeThisDevice(client);
    } finally {
      // Only this phone's session; other phones stay signed in.
      await client.auth.signOut({ scope: 'local' }).finally(forgetStoredSession);
      setState({ client, session: null, checked: true });
    }
    // The end of a hidden test login: the app goes back to production. Not when this phone has just become
    // a counter there: it goes back once that is turned off (counterMode).
    if (onReviewServer() && !(await getCounterConfig())) await startAgainOn('production');
  }, [client]);

  const signOut = useCallback(async () => {
    if (client) await leaveCafe(client);
    await endSession();
  }, [client, endSession]);

  // Banned while signed in: any call can say so (docs/contracts/erase-and-ban.md).
  useEffect(() => {
    if (!client) return;
    return watchBanned(() => {
      setBanned(true);
      // Nobody sees where a banned person is, and the server takes no "I've left" from them.
      endSession().catch(() => {});
    });
  }, [client, endSession]);

  return useMemo<AuthContextValue>(
    () => ({
      client,
      simulated: false,
      status,
      session,
      userId,
      phone: phoneOf(session),
      banned,
      signInWith,
      sendCode,
      codeSentAt,
      verifyCode,
      signOut,
    }),
    [
      client,
      status,
      session,
      userId,
      banned,
      signInWith,
      sendCode,
      codeSentAt,
      verifyCode,
      signOut,
    ],
  );
}

type SimSignIn = { userId: string | null; phone: string | null };

/** Who is signed in on the phone that is showing: a customer's, or the café's counter (S2). */
function simSignIn(world: World | null): SimSignIn | null {
  if (!world) return null;
  const userId = phoneSession(world)?.userId ?? null;
  return { userId, phone: world.auth.accounts.find((a) => a.id === userId)?.phone ?? null };
}

/** The simulated world's Google and Apple: invented accounts, and no sheet. */
async function simProvider(provider: Provider): Promise<ProviderResult> {
  const fail = (reason: SignInReason): ProviderResult => ({
    ok: false,
    reason,
    message: problemText(reason, provider),
  });
  if (!isOnline()) return fail('network');
  try {
    const { named, created } = await simSignInWith(provider);
    return { ok: true, needs: named ? null : 'name', first: created };
  } catch {
    return fail('failed');
  }
}

/**
 * Sign-in on the simulated world, while `on` (D63): the Google and Apple buttons sign in invented
 * accounts at once. With phone codes on, any +92 number works too, and the code comes as a
 * WhatsApp message on the in-app banner. Signing in registers the phone; signing out revokes it.
 */
function useSimAuth(on: boolean): AuthContextValue {
  const [signedIn, setSignedIn] = useState<SimSignIn | null>(() => simSignIn(currentWorld()));

  useEffect(() => {
    if (!on) return;
    let active = true;
    const read = () => {
      const next = simSignIn(currentWorld());
      if (active && next) {
        setSignedIn((was) =>
          was?.userId === next.userId && was.phone === next.phone ? was : next,
        );
      }
    };
    const stop = watchWorld(['auth', 'counter', 'settings'], read);
    loadWorld().then(read, () => {});
    return () => {
      active = false;
      stop();
    };
  }, [on]);

  const sendCode = useCallback(async (phoneE164: string): Promise<AuthResult> => {
    try {
      const sent = await simSendCode(phoneE164);
      return sent.ok
        ? { ok: true }
        : { ok: false, message: authCopy.tooMany, waitSeconds: sent.waitSeconds };
    } catch {
      return { ok: false, message: authCopy.generic };
    }
  }, []);

  const verifyCode = useCallback(async (phoneE164: string, code: string): Promise<AuthResult> => {
    if (!/^\d{6}$/.test(code)) return { ok: false, message: authCopy.incomplete };
    try {
      const done = await simVerifyCode(phoneE164, code);
      if (done.ok) return { ok: true };
      return {
        ok: false,
        message: done.reason === 'tooMany' ? authCopy.tooMany : authCopy.wrongOrExpired,
      };
    } catch {
      return { ok: false, message: authCopy.generic };
    }
  }, []);

  return useMemo<AuthContextValue>(() => {
    const userId = signedIn?.userId ?? null;
    return {
      client: null,
      simulated: true,
      status: !signedIn ? 'loading' : userId ? 'signedIn' : 'signedOut',
      session: null,
      userId,
      phone: signedIn?.phone ?? null,
      banned: false,
      signInWith: simProvider,
      sendCode,
      codeSentAt: simCodeSentAt,
      verifyCode,
      signOut: simSignOut,
    };
  }, [signedIn, sendCode, verifyCode]);
}

const LOADING: AuthContextValue = {
  client: null,
  simulated: false,
  status: 'loading',
  session: null,
  userId: null,
  phone: null,
  banned: false,
  signInWith: async (provider) => ({
    ok: false,
    reason: 'failed',
    message: problemText('failed', provider),
  }),
  sendCode: async () => ({ ok: false, message: authCopy.generic }),
  codeSentAt: () => null,
  verifyCode: async () => ({ ok: false, message: authCopy.generic }),
  signOut: async () => {},
};

export type AuthProviderProps = {
  children: ReactNode;
  /** Tests pass a fake client, and sign in on it. Null means Supabase is not configured. */
  client?: TypedSupabaseClient | null;
};

export function AuthProvider({ children, client: injected }: AuthProviderProps) {
  const [client] = useState<TypedSupabaseClient | null>(() =>
    injected === undefined ? tryGetClient() : injected,
  );
  const mode = useServices(injected !== undefined);
  // Both run always, so switching services on the preview page never remounts the app.
  const server = useServerAuth(mode === 'server' ? client : null);
  const sim = useSimAuth(mode === 'simulated');
  const value = mode === 'simulated' ? sim : mode === 'server' ? server : LOADING;

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}

/** Like useAuth, but null outside <AuthProvider>: for screens that also render on their own. */
export function useAuthIfAny(): AuthContextValue | null {
  return useContext(AuthContext);
}
