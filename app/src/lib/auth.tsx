import type { Session } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { authCopy, sendCodeError, verifyCodeError } from './authErrors';
import { ensureDeviceRegistered, revokeThisDevice } from './device';
import { getSupabase, type TypedSupabaseClient } from './supabase';

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

export type AuthResult = { ok: true } | { ok: false; message: string };

export type AuthContextValue = {
  /** Null when Supabase is not configured in this build. */
  client: TypedSupabaseClient | null;
  status: AuthStatus;
  session: Session | null;
  userId: string | null;
  /** E.164, for example +923001234567. */
  phone: string | null;
  sendCode(phoneE164: string): Promise<AuthResult>;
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

export type AuthProviderProps = {
  children: ReactNode;
  /** Tests pass a fake client. Null means Supabase is not configured in this build. */
  client?: TypedSupabaseClient | null;
};

export function AuthProvider({ children, client: injected }: AuthProviderProps) {
  const [client] = useState<TypedSupabaseClient | null>(() =>
    injected === undefined ? tryGetClient() : injected,
  );
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<AuthStatus>(client ? 'loading' : 'signedOut');

  useEffect(() => {
    if (!client) return;
    let active = true;

    client.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session);
        setStatus(data.session ? 'signedIn' : 'signedOut');
      })
      .catch(() => active && setStatus('signedOut'));

    const { data: listener } = client.auth.onAuthStateChange((_event, next) => {
      if (!active) return;
      setSession(next);
      setStatus(next ? 'signedIn' : 'signedOut');
    });

    // The refresh timer runs only while the app is in front. The client never starts it by
    // itself (autoRefreshToken is off in supabase.ts), so this is its only owner.
    // currentState can be unknown just after launch, so start unless the app is known to be away.
    if (AppState.currentState !== 'background' && AppState.currentState !== 'inactive') {
      client.auth.startAutoRefresh();
    }
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
      appState.remove();
      client.auth.stopAutoRefresh();
    };
  }, [client]);

  // First sign-in on this phone (or a restart after a failed attempt): register the device.
  const userId = session?.user.id ?? null;
  useEffect(() => {
    if (!client || !userId) return;
    ensureDeviceRegistered(client, userId).catch((error: unknown) => {
      // Retried at the next start. Check-in (M3) will ask again before showing a pass.
      console.warn('Device registration failed', error);
    });
  }, [client, userId]);

  const sendCode = useCallback(
    async (phoneE164: string): Promise<AuthResult> => {
      if (!client) return { ok: false, message: authCopy.unconfigured };
      try {
        const { error } = await client.auth.signInWithOtp({ phone: phoneE164 });
        return error ? { ok: false, message: sendCodeError(error) } : { ok: true };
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
        return error ? { ok: false, message: verifyCodeError(error) } : { ok: true };
      } catch {
        return { ok: false, message: authCopy.network };
      }
    },
    [client],
  );

  const signOut = useCallback(async () => {
    if (!client) return;
    try {
      await revokeThisDevice(client);
    } finally {
      // Only this phone's session; other phones stay signed in.
      await client.auth.signOut({ scope: 'local' });
      setSession(null);
      setStatus('signedOut');
    }
  }, [client]);

  const value = useMemo<AuthContextValue>(
    () => ({
      client,
      status,
      session,
      userId,
      phone: phoneOf(session),
      sendCode,
      verifyCode,
      signOut,
    }),
    [client, status, session, userId, sendCode, verifyCode, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
