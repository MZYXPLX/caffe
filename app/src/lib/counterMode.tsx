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
import { getAppEnv } from './appEnv';
import { useAuth } from './auth';
import { setUpCounter, type CounterConfig, type SetUpProblem } from './counter';
import { useCounterShift, type CounterShift } from './counterShift';
import { useCounterSource, type CounterSource } from './counterSource';
import { onReviewServer } from './reviewServer';
import { startAgainOn } from './testLogin';

// Counter mode: whether this phone is a café's counter. The phone opens in counter mode on
// launch while a counter set-up is stored, and nothing but the counter screen can be reached: no
// sign-in either. An owner turns it off with their PIN here, or from their own phone in Manage café.
// The set-up comes from the counter's source (lib/counterSource): on the simulated world it is there
// only while the counter is being played.

/**
 * loading  not known yet
 * off      an ordinary phone
 * on       a café's counter
 */
export type CounterMode = 'loading' | 'off' | 'on';

export const COUNTER_PATH = '/counter';
/** Where the app opens. */
const OPENS_ON = '/explore';

/** Screens that exist only in dev and staging builds, with the way back to the customer's side. */
const PREVIEW_PATHS = ['/preview', '/gallery'];

const isUnder = (pathname: string, root: string) =>
  pathname === root || pathname.startsWith(`${root}/`);

/** Whether the counter lets the preview screens open: never in production. */
export const previewFromCounter = () => getAppEnv() !== 'prod';

/**
 * Where the app must go for this mode, or null to stay. Pure, so it is unit tested.
 *   on     only the counter screen, and outside production the preview page; everything else goes
 *          to the counter screen
 *   off    the counter screen goes to Explore, where the app opens
 */
export function counterRedirect(
  pathname: string,
  mode: CounterMode,
  previews: boolean = previewFromCounter(),
): string | null {
  if (mode === 'loading') return null;
  if (mode === 'on') {
    const allowed = [COUNTER_PATH, ...(previews ? PREVIEW_PATHS : [])];
    return allowed.some((root) => isUnder(pathname, root)) ? null : COUNTER_PATH;
  }
  return isUnder(pathname, COUNTER_PATH) ? OPENS_ON : null;
}

/** Whether the bar back to the preview page shows: over the counter's screens, never in production. */
export const previewBarShows = (pathname: string, mode: CounterMode): boolean =>
  previewFromCounter() && mode === 'on' && !PREVIEW_PATHS.some((root) => isUnder(pathname, root));

type Navigates = Pick<ReturnType<typeof useRouter>, 'canDismiss' | 'dismissAll' | 'replace'>;

/** Opens a screen on a fresh history, so Back never leads out of counter mode or into it. */
export function startAt(router: Navigates, to: Href) {
  if (router.canDismiss()) router.dismissAll();
  router.replace(to);
}

type CounterState =
  { mode: 'loading' | 'off'; config: null } | { mode: 'on'; config: CounterConfig };

export type CounterContextValue = CounterState & {
  /** Null until the app knows whether it runs on the server or the simulated world. */
  source: CounterSource | null;
  /** The shift that is open, and what the phone remembers between shifts. */
  shifts: CounterShift;
  /**
   * Makes this phone the counter of the café the owner's code is for. Whoever was signed in on it
   * is signed out, and the phone opens in counter mode from then on.
   */
  setUp(code: string): Promise<{ ok: true } | { ok: false; problem: SetUpProblem }>;
  /**
   * The server no longer takes the set-up (turned off, here or from elsewhere): the phone forgets
   * everything about the counter and opens Explore, or `to`. Never before the server has said so.
   */
  leave(to?: string): Promise<void>;
  /** Where the phone goes instead of Explore, once `leave` was given a place. */
  leftTo?: string;
  /** Keeps the stored café name current. */
  renameCafe(cafeName: string, shortName?: string | null): void;
};

const CounterContext = createContext<CounterContextValue | null>(null);

/** This phone's set-up, as the source last gave it. */
type Kept = { source: CounterSource; config: CounterConfig | null };

export function CounterProvider({ children }: { children: ReactNode }) {
  const { status, signOut } = useAuth();
  const source = useCounterSource();
  const [kept, setKept] = useState<Kept | null>(null);
  const [leftTo, setLeftTo] = useState<string>();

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
  const config = known ? kept.config : null;
  const state = useMemo<CounterState>(
    () => (config ? { mode: 'on', config } : { mode: known ? 'off' : 'loading', config: null }),
    [known, config],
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
    async (code: string): Promise<{ ok: true } | { ok: false; problem: SetUpProblem }> => {
      if (!source) return { ok: false, problem: 'other' };
      const made = await setUpCounter(source, code);
      if (!made.ok) return made;
      // Nobody stays signed in on the counter phone: everyone at the café uses it.
      await signOutQuietly();
      setLeftTo(undefined);
      keep(source, made.config);
      return { ok: true };
    },
    [source, keep, signOutQuietly],
  );

  // A phone set up by an older version may still have someone signed in on it.
  const someoneLeft = state.mode === 'on' && status === 'signedIn';
  useEffect(() => {
    if (someoneLeft) void signOutQuietly();
  }, [someoneLeft, signOutQuietly]);

  const { forget } = shifts;
  const leave = useCallback(
    async (to?: string) => {
      if (!source) return;
      await source.clearSetUp();
      // Nobody is signed in now, so the hidden test login is over too: back to production.
      if (onReviewServer()) return startAgainOn('production');
      forget();
      setLeftTo(to);
      keep(source, null);
    },
    [source, keep, forget],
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

  const value = useMemo<CounterContextValue>(
    () => ({ ...state, source, shifts, setUp, leave, leftTo, renameCafe }),
    [state, source, shifts, setUp, leave, leftTo, renameCafe],
  );

  return <CounterContext.Provider value={value}>{children}</CounterContext.Provider>;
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
 * the screen until the mode is known, so the customer's side never flashes on a counter phone.
 */
export function CounterGate() {
  const { mode, leftTo } = useCounter();
  const pathname = usePathname();
  const router = useRouter();
  const redirect = counterRedirect(pathname, mode);
  const target = redirect === OPENS_ON && leftTo ? leftTo : redirect;

  useEffect(() => {
    // Cast: typed routes are generated by the dev server and are absent in CI.
    if (target) startAt(router, target as Href);
  }, [target, router]);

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
