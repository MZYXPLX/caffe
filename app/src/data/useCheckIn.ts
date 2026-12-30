// "Check in" and friends at a café for the screens (docs/LAUNCH-FLOWS.md, flow 7). None of it has a
// copy on the phone, and none of it is in another read: a check-in ends by itself, and a friend may
// leave, or stop being one, at any moment.
import { useCallback, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useOnline } from '../lib/connection';
import { OnScreen } from '../lib/onScreen';
import { dataSource } from './active';
import type { CheckIn, CheckInSource, FriendAtCafe } from './types/checkIn';
import { useFresh, type Fresh } from './useFriends';

/** Checking in, the answer about friends, and leaving. */
export const checkInData = (): CheckInSource => dataSource().checkIn;

/** How often friends at a café are asked for again while a screen shows them. */
export const FRIENDS_AGAIN_MS = 60_000;
/** An answer older than this is not shown any more: the next one is late, or did not come. */
export const FRIENDS_OLD_MS = 2.5 * FRIENDS_AGAIN_MS;

const dataTime = () => dataSource().now().getTime();

/** The time now, and again at each of these times and when the app comes to the front. */
function useTimeAt(times: number[]): number {
  const [now, setNow] = useState(dataTime);
  const next = Math.min(...times.filter((t) => t > now));
  useEffect(() => {
    const front = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(dataTime());
    });
    return () => front.remove();
  }, []);
  useEffect(() => {
    if (next === Infinity) return;
    // A step at a time: the clock of the invented world can be moved.
    const wait = Math.min(Math.max(next - dataTime(), 0) + 1, FRIENDS_AGAIN_MS);
    const timer = setTimeout(() => setNow(dataTime()), wait);
    return () => clearTimeout(timer);
  }, [next, now]);
  return now;
}

/** Where this person is checked in now; null when nowhere, and from the moment it is over. */
export function useCheckIn(): { loaded: Fresh<CheckIn | null>; retry: () => void } {
  const load = useCallback(() => checkInData().mine(), []);
  const { loaded, retry } = useFresh(load, ['account', 'checkIn', 'clock']);
  const mine = loaded.status === 'ready' ? loaded.data : null;
  const until = mine ? Date.parse(mine.until) : null;
  const now = useTimeAt(until === null ? [] : [until]);
  return {
    loaded: until !== null && until <= now ? { status: 'ready', data: null } : loaded,
    retry,
  };
}

const NOBODY: FriendAtCafe[] = [];

/**
 * The friends who are at a café and let this person see it, by first name: once for a screen, which
 * picks a café's or one friend's from it. Asked for again every minute while the screen shows. Nobody
 * while that is not known: before the first answer, without internet, or when the last one is old.
 */
export function useFriendsAtCafes(on = true): FriendAtCafe[] {
  const load = useCallback(async () => {
    const friends = on ? await checkInData().friends() : null;
    return { friends: friends ?? NOBODY, at: dataTime() };
  }, [on]);
  const { loaded, refresh } = useFresh(load, ['account', 'people', 'checkIn', 'clock']);
  const online = useOnline();
  const screen = useContext(OnScreen);

  useEffect(() => {
    if (!on) return;
    const look = () => {
      if (AppState.currentState === 'active' && (!screen || screen.isFocused())) refresh();
    };
    const timer = setInterval(look, FRIENDS_AGAIN_MS);
    const front = AppState.addEventListener('change', look);
    return () => {
      clearInterval(timer);
      front.remove();
    };
  }, [on, screen, refresh]);

  const { friends, at } = loaded.status === 'ready' ? loaded.data : { friends: NOBODY, at: 0 };
  const old = at + FRIENDS_OLD_MS;
  const now = useTimeAt([old, ...friends.map((f) => Date.parse(f.until))]);
  if (!online || friends.length === 0 || now >= old) return NOBODY;
  return friends.filter((f) => Date.parse(f.until) > now);
}
