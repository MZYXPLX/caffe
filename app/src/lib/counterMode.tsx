import { usePathname, useRouter, type Href } from 'expo-router';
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
import { StyleSheet, View } from 'react-native';

import { colors } from '../theme/colors';
import { getAppEnv } from './appEnv';
import { useAuth } from './auth';
import {
  registerCounter,
  revokeCounter,
  type CounterConfig,
  type CounterErrorKind,
  type OwnedCafe,
} from './counter';
import { useCounterShift, type CounterShift } from './counterShift';
import { useCounterSource, type CounterSource } from './counterSource';

// Counter mode: whether this phone is a café's counter. The phone opens in counter mode on
// launch while a counter set-up is stored, and nothing but the counter screen and sign-in (for
// an owner turning counter mode off) can be reached. The set-up comes from the counter's source
// (lib/counterSource): on the simulated world it is there only while the counter is being played.

/**
 * loading  not known yet
 * off      an ordinary phone
 * on       a café's counter
 * ended    counter mode was turned off on this phone a moment ago, and it says so (canvas 20b)
 */
export type CounterMode = 'loading' | 'off' | 'on' | 'ended';

export const COUNTER_PATH = '/counter';

/** Screens that exist only in dev and staging builds, with the way back to the customer's side. */
const PREVIEW_PATHS = ['/preview', '/gallery'];

const isUnder = (pathname: string, root: string) =>
  pathname === root || pathname.startsWith(`${root}/`);

/** Whether the counter lets the preview screens open: never in production. */
export const previewFromCounter = () => getAppEnv() !== 'prod';

/**
 * Where the app must go for this mode, or null to stay. Pure, so it is unit tested.
 *   on     only the counter screen and sign-in, and outside production the preview page;
 *          everything else goes to the counter screen
 *   ended  stays: leaving the counter screen ends it
 *   off    the counter screen goes home
 */
export function counterRedirect(
  pathname: string,
  mode: CounterMode,
  previews: boolean = previewFromCounter(),
): string | null {
  if (mode === 'loading' || mode === 'ended') return null;
  if (mode === 'on') {
    const allowed = [COUNTER_PATH, '/sign-in', ...(previews ? PREVIEW_PATHS : [])];
    return allowed.some((root) => isUnder(pathname, root)) ? null : COUNTER_PATH;
  }
  return isUnder(pathname, COUNTER_PATH) ? '/' : null;
}

/** Whether the bar back to the preview page shows: over the counter's screens, never in production. */
export const previewBarShows = (pathname: string, mode: CounterMode): boolean =>
  previewFromCounter() &&
  (mode === 'on' || mode === 'ended') &&
  !PREVIEW_PATHS.some((root) => isUnder(pathname, root));

type Navigates = Pick<ReturnType<typeof useRouter>, 'canDismiss' | 'dismissAll' | 'replace'>;

/** Opens a screen on a fresh history, so Back never leads out of counter mode or into it. */
export function startAt(router: Navigates, to: Href) {
  if (router.canDismiss()) router.dismissAll();
  router.replace(to);
}

type CounterState =
  { mode: 'loading' | 'off'; config: null } | { mode: 'on' | 'ended'; config: CounterConfig };

export type CounterContextValue = CounterState & {
  /** Null until the app knows whether it runs on the server or the simulated world. */
  source: CounterSource | null;
  /** The shift that is open, and what the phone remembers between shifts. */
  shifts: CounterShift;
  /** An owner is turning counter mode off right now. */
  turningOff: boolean;
  /**
   * Makes this phone the café's counter, then signs the owner out. The phone opens in counter
   * mode from then on.
   */
  setUp(cafe: OwnedCafe): Promise<{ ok: true } | { ok: false }>;
  /** An owner, signed in on the counter phone, turns counter mode off. Signs them out. */
  turnOff(): Promise<{ ok: true } | { ok: false; kind: CounterErrorKind }>;
  /**
   * Leaves the counter screen for good: after turning counter mode off, or once the server has
   * refused the set-up (revoked), which is then forgotten. Opens Home, then `next` over it.
   */
  leave(next?: string): Promise<void>;
  /** Keeps the stored café name current. */
  renameCafe(cafeName: string, shortName?: string | null): void;
};

const CounterContext = createContext<CounterContextValue | null>(null);
/** The screen to open over Home once the counter is left. Read by the gate, which does the moving. */
const AfterContext = createContext<{ current: string | null }>({ current: null });

/** This phone's set-up, as the source last gave it. */
type Kept = { source: CounterSource; config: CounterConfig | null };
/** Counter mode being turned off here: the screen keeps the café until the owner moves on. */
type Ending = { config: CounterConfig; done: boolean };

export function CounterProvider({ children }: { children: ReactNode }) {
  const { signOut } = useAuth();
  const source = useCounterSource();
  const [kept, setKept] = useState<Kept | null>(null);
  const [ending, setEnding] = useState<Ending | null>(null);
  const afterRef = useRef<string | null>(null);

  const keep = useCallback((from: CounterSource, config: CounterConfig | null) => {
    setKept((now) =>
      now?.source === from && now.config === config ? now : { source: from, config },
    );
  }, []);

  useEffect(() => {
    if (!source) return;
    let active = true;
    const read = (config: CounterConfig | null) => {
      if (active) keep(source, config);
    };
    const stop = source.watchSetUp(read);
    source.loadSetUp().then(read, () => read(null));
    return () => {
      active = false;
      stop();
    };
  }, [source, keep]);

  const known = source !== null && kept?.source === source;
  const config = ending?.config ?? (known ? kept.config : null);
  const mode: CounterMode = ending
    ? ending.done
      ? 'ended'
      : 'on'
    : !known
      ? 'loading'
      : config
        ? 'on'
        : 'off';
  const state = useMemo<CounterState>(
    () =>
      config && (mode === 'on' || mode === 'ended')
        ? { mode, config }
        : { mode: mode === 'loading' ? 'loading' : 'off', config: null },
    [mode, config],
  );
  const shifts = useCounterShift(source, config);

  const signOutQuietly = useCallback(async () => {
    try {
      await signOut();
    } catch {
      // signOut clears the local session even when revoking the check-in device fails.
    }
  }, [signOut]);

  const setUp = useCallback(
    async (cafe: OwnedCafe): Promise<{ ok: true } | { ok: false }> => {
      if (!source) return { ok: false };
      let made: CounterConfig;
      try {
        made = await registerCounter(source, cafe);
      } catch {
        return { ok: false };
      }
      // The owner's account must not stay signed in on the counter phone: owner actions need
      // no PIN. Sign out before counter mode starts.
      await signOutQuietly();
      keep(source, made);
      return { ok: true };
    },
    [source, keep, signOutQuietly],
  );

  const turnOff = useCallback(async () => {
    if (!source || state.mode !== 'on') return { ok: false as const, kind: 'other' as const };
    const was = state.config;
    // Held here first: the set-up goes before the owner is signed out, and the screen stays put.
    setEnding({ config: was, done: false });
    const result = await revokeCounter(source, was.deviceId);
    if (!result.ok) {
      setEnding(null);
      return result;
    }
    try {
      await source.clearSetUp();
    } catch {
      // The phone could not forget its set-up: the owner stays here, and can try again.
      setEnding(null);
      return { ok: false as const, kind: 'other' as const };
    }
    await signOutQuietly();
    keep(source, null);
    setEnding({ config: was, done: true });
    return { ok: true as const };
  }, [source, state, keep, signOutQuietly]);

  const leave = useCallback(
    async (next?: string) => {
      afterRef.current = next ?? null;
      if (!ending && source) {
        await source.clearSetUp();
        keep(source, null);
      }
      setEnding(null);
    },
    [ending, source, keep],
  );

  const renameCafe = useCallback(
    (cafeName: string, shortName?: string | null) => {
      if (!source || state.mode !== 'on' || !cafeName) return;
      const short = shortName || undefined;
      const { config } = state;
      if (config.cafeName === cafeName && config.cafeShortName === short) return;
      const renamed = { ...config, cafeName, ...(short ? { cafeShortName: short } : {}) };
      if (!short) delete renamed.cafeShortName;
      keep(source, renamed);
      source.saveSetUp(renamed).catch(() => undefined);
    },
    [source, state, keep],
  );

  const turningOff = ending !== null && !ending.done;
  const value = useMemo<CounterContextValue>(
    () => ({ ...state, source, shifts, turningOff, setUp, turnOff, leave, renameCafe }),
    [state, source, shifts, turningOff, setUp, turnOff, leave, renameCafe],
  );

  return (
    <AfterContext.Provider value={afterRef}>
      <CounterContext.Provider value={value}>{children}</CounterContext.Provider>
    </AfterContext.Provider>
  );
}

export function useCounter(): CounterContextValue {
  const value = useContext(CounterContext);
  if (!value) throw new Error('useCounter must be used inside <CounterProvider>');
  return value;
}

/** The mode alone, for what is drawn over every screen. An ordinary phone outside the provider. */
export function useCounterMode(): CounterMode {
  return useContext(CounterContext)?.mode ?? 'off';
}

/**
 * Keeps the app on the right screens for counter mode. Draw it after the navigator. It covers
 * the screen until the mode is known, so the home screen never flashes on a counter phone.
 */
export function CounterGate() {
  const { mode, leave } = useCounter();
  const afterRef = useContext(AfterContext);
  const pathname = usePathname();
  const router = useRouter();
  const target = counterRedirect(pathname, mode);

  useEffect(() => {
    if (!target) return;
    // Cast: typed routes are generated by the dev server and are absent in CI.
    startAt(router, target as Href);
    const next = afterRef.current;
    afterRef.current = null;
    if (next && target === '/') router.push(next as Href);
  }, [target, router, afterRef]);

  // "You turned off counter mode" is only ever on the counter screen: going anywhere ends it.
  const gone = mode === 'ended' && !isUnder(pathname, COUNTER_PATH);
  useEffect(() => {
    if (gone) void leave();
  }, [gone, leave]);

  // The preview page changes the source itself, so it stays in view while the mode is read again.
  const onPreview = previewFromCounter() && PREVIEW_PATHS.some((root) => isUnder(pathname, root));
  if (!target && (mode !== 'loading' || onPreview)) return null;
  return <View style={styles.cover} testID="counter-gate-cover" />;
}

const styles = StyleSheet.create({
  cover: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
  },
});
