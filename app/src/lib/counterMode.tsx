import { usePathname, useRouter, type Href } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { StyleSheet, View } from 'react-native';

import { colors } from '../theme/colors';
import { useAuth } from './auth';
import {
  clearCounterConfig,
  getCounterConfig,
  registerCounter,
  revokeCounter,
  saveCounterConfig,
  type CounterConfig,
  type CounterErrorKind,
  type OwnedCafe,
} from './counter';

// Counter mode: whether this phone is a café's counter. The phone opens in counter mode on
// launch while a counter set-up is stored, and nothing but the counter screen and sign-in (for
// an owner turning counter mode off) can be reached.

export type CounterMode = 'loading' | 'off' | 'on';

export const COUNTER_PATH = '/counter';

const isUnder = (pathname: string, root: string) =>
  pathname === root || pathname.startsWith(`${root}/`);

/**
 * Where the app must go for this mode, or null to stay. Pure, so it is unit tested.
 *   on   only the counter screen and sign-in; everything else goes to the counter screen
 *   off  the counter screen goes home
 */
export function counterRedirect(pathname: string, mode: CounterMode): string | null {
  if (mode === 'loading') return null;
  if (mode === 'on') {
    return isUnder(pathname, COUNTER_PATH) || isUnder(pathname, '/sign-in') ? null : COUNTER_PATH;
  }
  return isUnder(pathname, COUNTER_PATH) ? '/' : null;
}

type CounterState =
  { mode: 'loading' | 'off'; config: null } | { mode: 'on'; config: CounterConfig };

export type CounterContextValue = CounterState & {
  /**
   * Makes this phone the café's counter, then signs the owner out. The phone opens in counter
   * mode from then on.
   */
  setUp(cafe: OwnedCafe): Promise<{ ok: true } | { ok: false }>;
  /** An owner, signed in on the counter phone, turns counter mode off. Signs them out. */
  turnOff(): Promise<{ ok: true } | { ok: false; kind: CounterErrorKind }>;
  /** Forgets the set-up without asking the server, once the server has refused it (revoked). */
  forget(): Promise<void>;
  /** Keeps the stored café name current. */
  renameCafe(cafeName: string): void;
};

const CounterContext = createContext<CounterContextValue | null>(null);

export function CounterProvider({ children }: { children: ReactNode }) {
  const { client, signOut } = useAuth();
  const [state, setState] = useState<CounterState>({ mode: 'loading', config: null });

  useEffect(() => {
    let active = true;
    getCounterConfig()
      .then((config) => {
        if (!active) return;
        setState(config ? { mode: 'on', config } : { mode: 'off', config: null });
      })
      .catch(() => active && setState({ mode: 'off', config: null }));
    return () => {
      active = false;
    };
  }, []);

  const signOutQuietly = useCallback(async () => {
    try {
      await signOut();
    } catch {
      // signOut clears the local session even when revoking the check-in device fails.
    }
  }, [signOut]);

  const setUp = useCallback(
    async (cafe: OwnedCafe): Promise<{ ok: true } | { ok: false }> => {
      if (!client) return { ok: false };
      let config: CounterConfig;
      try {
        config = await registerCounter(client, cafe);
      } catch {
        return { ok: false };
      }
      // The owner's account must not stay signed in on the counter phone: owner actions need
      // no PIN. Sign out before counter mode starts.
      await signOutQuietly();
      setState({ mode: 'on', config });
      return { ok: true };
    },
    [client, signOutQuietly],
  );

  const forget = useCallback(async () => {
    await clearCounterConfig();
    setState({ mode: 'off', config: null });
  }, []);

  const turnOff = useCallback(async () => {
    if (!client || state.mode !== 'on') return { ok: false as const, kind: 'other' as const };
    const result = await revokeCounter(client, state.config.deviceId);
    if (!result.ok) return result;
    await clearCounterConfig();
    await signOutQuietly();
    setState({ mode: 'off', config: null });
    return { ok: true as const };
  }, [client, state, signOutQuietly]);

  const renameCafe = useCallback((cafeName: string) => {
    setState((current) => {
      if (current.mode !== 'on' || !cafeName || current.config.cafeName === cafeName) {
        return current;
      }
      const config = { ...current.config, cafeName };
      saveCounterConfig(config).catch(() => undefined);
      return { mode: 'on', config };
    });
  }, []);

  const value = useMemo<CounterContextValue>(
    () => ({ ...state, setUp, turnOff, forget, renameCafe }),
    [state, setUp, turnOff, forget, renameCafe],
  );

  return <CounterContext.Provider value={value}>{children}</CounterContext.Provider>;
}

export function useCounter(): CounterContextValue {
  const value = useContext(CounterContext);
  if (!value) throw new Error('useCounter must be used inside <CounterProvider>');
  return value;
}

/**
 * Keeps the app on the right screens for counter mode. Draw it after the navigator. It covers
 * the screen until the mode is known, so the home screen never flashes on a counter phone.
 */
export function CounterGate() {
  const { mode } = useCounter();
  const pathname = usePathname();
  const router = useRouter();
  const target = counterRedirect(pathname, mode);

  useEffect(() => {
    if (!target) return;
    // Start a fresh history, so Back never leads out of counter mode or into it.
    if (router.canDismiss()) router.dismissAll();
    router.replace(target as Href);
  }, [target, router]);

  if (mode !== 'loading' && !target) return null;
  return <View style={styles.cover} testID="counter-gate-cover" />;
}

const styles = StyleSheet.create({
  cover: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
  },
});
