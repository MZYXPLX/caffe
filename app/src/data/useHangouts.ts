// The hangouts for the screens (21.1 to 21.20, 7.15, and what is on now: docs/LAUNCH-FLOWS.md, flows 3
// and 9 to 13). One that is on now shows only while that is known: without internet, or with an answer
// that is old, it is not there, and it goes the moment it is over.
import { useCallback, useContext, useEffect, useMemo } from 'react';
import { AppState } from 'react-native';

import { useOnline } from '../lib/connection';
import { OnScreen } from '../lib/onScreen';
import { dataSource } from './active';
import type { Topic } from './source';
import type {
  Hangout,
  HangoutPage,
  HangoutPerson,
  HangoutRequests,
  HangoutsSource,
  HangoutsTab,
  NearHangouts,
} from './types/hangouts';
import { useData, type Loaded } from './useData';
import { useFresh } from './useFriends';
import { dataTime, NOW_AGAIN_MS, NOW_OLD_MS, useTimeAt } from './useTimeAt';

/** The writes: starting, asking, answering, leaving, reporting. */
export const hangoutsData = (): HangoutsSource => dataSource().hangouts;

const HANGOUTS: Topic[] = ['account', 'hangouts', 'people', 'verification', 'clock'];
/** While somebody looks at a hangout, how often it is asked for again: pushes may not arrive. */
export const LOOK_AGAIN_MS = 20_000;

/** Asks again now and then while the screen shows, and when it or the app shows again. */
function useLookAgain(on: boolean, every = LOOK_AGAIN_MS) {
  const screen = useContext(OnScreen);
  useEffect(() => {
    if (!on) return;
    const look = () => {
      if (AppState.currentState === 'active' && (!screen || screen.isFocused())) {
        hangoutsData().refresh();
      }
    };
    const timer = setInterval(look, every);
    const front = AppState.addEventListener('change', look);
    const stop = screen?.onFocus(look);
    return () => {
      clearInterval(timer);
      front.remove();
      stop?.();
    };
  }, [on, screen, every]);
}

const endsAt = (h: Pick<Hangout, 'until'>): number[] => (h.until ? [Date.parse(h.until)] : []);
/** Still on at this moment. Where the end is not told (locked), the next answer says so. */
const stillOn = (h: Hangout, now: number) => endsAt(h).every((end) => end > now);

/** Whether an answer still says how things are: read just now, or a moment ago with internet. */
function useKnown(loaded: Loaded<unknown>, ends: number[]): { known: boolean; now: number } {
  const online = useOnline();
  const asOf = loaded.status === 'ready' ? loaded.asOf : undefined;
  const old = asOf === undefined ? Infinity : asOf + NOW_OLD_MS;
  const now = useTimeAt([old, ...ends]);
  const copy = loaded.status === 'ready' && loaded.updating === true;
  return { known: online && !copy && now < old, now };
}

/** The tab without what is over; `known` false: also without anything about now, or where. */
export function tabAt(tab: HangoutsTab, known: boolean, now: number): HangoutsTab {
  const nowhere = (h: Hangout): Hangout => (h.where === null ? h : { ...h, where: null });
  if (!known) {
    const [yours, open] = [tab.yours.map(nowhere), tab.open.map(nowhere)];
    return { ...tab, ownNow: null, onNow: [], yours, open };
  }
  if (tab.onNow.every((h) => stillOn(h, now))) return tab;
  const onNow = tab.onNow.filter((h) => stillOn(h, now));
  return { ...tab, onNow, ownNow: onNow.some((h) => h.id === tab.ownNow) ? tab.ownNow : null };
}

/** The tab. The copy on the phone says no more than the day and the area (copies.ts). */
export function useHangoutsTab(): Loaded<HangoutsTab | null> {
  const load = useCallback(() => hangoutsData().tab(), []);
  const loaded = useData(load, HANGOUTS, 'hangouts');
  const tab = loaded.status === 'ready' ? loaded.data : null;
  const { known, now } = useKnown(loaded, tab?.onNow.flatMap(endsAt) ?? []);
  useLookAgain(Boolean(tab && tab.onNow.length > 0), NOW_AGAIN_MS);
  const shown = useMemo(() => tab && tabAt(tab, known, now), [tab, known, now]);
  return useMemo(
    () => (loaded.status === 'ready' && shown ? { ...loaded, data: shown } : loaded),
    [loaded, shown],
  );
}

/** One that was on, from the moment it is over: the place is gone for everybody but its starter. */
export function overNow(page: HangoutPage): HangoutPage {
  const isTheirs = page.mine === 'starter';
  return {
    ...page,
    status: 'over',
    waiting: isTheirs ? 0 : null,
    button: isTheirs || page.mine === 'declined' ? null : 'over',
    ...(isTheirs ? {} : { place: null, where: null }),
  };
}

/**
 * One hangout; null when it is not there for this person. Never kept on the phone. One that is on now
 * has failed while there is no internet: where it is, and that it is on, may not be so any more.
 */
export function useHangoutPage(id: string | null | undefined): Loaded<HangoutPage | null> {
  const load = useCallback(() => (id ? hangoutsData().page(id) : Promise.resolve(null)), [id]);
  const loaded = useData(load, HANGOUTS);
  const page = loaded.status === 'ready' ? loaded.data : null;
  const on = page?.now && page.status === 'on' ? page : null;
  const { known, now } = useKnown(loaded, on ? endsAt(on) : []);
  useLookAgain(Boolean(id));
  return useMemo(() => {
    if (!on || loaded.status !== 'ready') return loaded;
    if (!known) return { status: 'error' };
    return stillOn(on, now) ? loaded : { ...loaded, data: overNow(on) };
  }, [loaded, on, known, now]);
}

/**
 * What is on around here, for the line above the map and its list: hand it to `nearLine` with the phone's
 * own area. Null while it is not known, and when nobody is signed in: then there is no line. Asked for
 * again every minute while the screen shows.
 */
export function useNearHangouts(on = true): NearHangouts | null {
  const load = useCallback(
    async () => ({ near: on ? await hangoutsData().near() : null, at: dataTime() }),
    [on],
  );
  const { loaded, refresh } = useFresh(load, HANGOUTS);
  const online = useOnline();
  const screen = useContext(OnScreen);
  useEffect(() => {
    if (!on) return;
    const look = () => {
      if (AppState.currentState === 'active' && (!screen || screen.isFocused())) refresh();
    };
    const timer = setInterval(look, NOW_AGAIN_MS);
    const front = AppState.addEventListener('change', look);
    return () => {
      clearInterval(timer);
      front.remove();
    };
  }, [on, screen, refresh]);

  const { near, at } = loaded.status === 'ready' ? loaded.data : { near: null, at: 0 };
  const old = at + NOW_OLD_MS;
  const now = useTimeAt([old, ...(near?.hangouts.flatMap(endsAt) ?? [])]);
  const isKnown = online && now < old;
  return useMemo(() => {
    if (!near || !isKnown) return null;
    if (near.hangouts.every((h) => stillOn(h, now))) return near;
    return { ...near, hangouts: near.hangouts.filter((h) => stillOn(h, now)) };
  }, [near, isKnown, now]);
}

/** Who waits and who is going; null for anybody but the starter. Never kept on the phone. */
export function useHangoutRequests(id: string | null | undefined): Loaded<HangoutRequests | null> {
  const load = useCallback(() => (id ? hangoutsData().requests(id) : Promise.resolve(null)), [id]);
  useLookAgain(Boolean(id));
  return useData(load, HANGOUTS);
}

/** The request a person's page is opened from (7.15). */
export type JoinAsk = {
  hangoutId: string;
  /** No places left: Accept is grey. */
  full: boolean;
  /** `gone`: they took it back, or it was answered already. */
  state: 'waiting' | 'gone';
};

/** Whether this person still waits in that hangout; null for none, and for one they are going to. */
export function joinAskOf(requests: HangoutRequests | null, personId: string): JoinAsk | null {
  if (!requests || requests.status !== (requests.now ? 'on' : 'coming')) return null;
  const isThem = (p: HangoutPerson) => p.id === personId;
  if (requests.guests.some(isThem)) return null;
  const state = requests.waiting.some(isThem) ? 'waiting' : 'gone';
  return { hangoutId: requests.id, full: requests.full, state };
}
