// Friends and shared punches for the screens (D128).
import { useCallback, useContext, useEffect, useRef, useState } from 'react';

import { onBackOnline, useOnline } from '../lib/connection';
import { OnScreen } from '../lib/onScreen';
import { dataSource } from './active';
import type { Topic } from './source';
import type { Friend, FriendsSource, PunchShare, ShareOptions, ShareOrder } from './types/friends';
import { SLOW_MS, useData, type Loaded } from './useData';

/** The writes, the code and the preview of a share. */
export const friendsData = (): FriendsSource => dataSource().friends;

/** Only the person sees this list. Not kept on the phone (copies.ts). */
export function useFriends(): Loaded<Friend[] | null> {
  const load = useCallback(() => friendsData().list(), []);
  return useData(load, ['account', 'people']);
}

/** What the person gave and got, for a card's history; the last one shows without internet. */
export function usePunchShares(brandId: string | undefined): PunchShare[] {
  const load = useCallback(() => friendsData().history(), []);
  const loaded = useData(load, ['account', 'cards'], 'punchShares');
  const all = loaded.status === 'ready' ? (loaded.data ?? []) : [];
  return all.filter((share) => share.brandId === brandId);
}

const CARDS: Topic[] = ['account', 'cards'];

export type Fresh<T> = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: T };

/**
 * What must be true now, or not be shown at all: whether a punch can still be shared. Unlike
 * `useData` it keeps nothing: a read that fails takes the answer away, there is no copy on the phone,
 * and it reads again whenever the screen comes back to the front.
 */
export function useFresh<T>(
  load: () => Promise<T>,
  topics: readonly Topic[] = CARDS,
): { loaded: Fresh<T>; retry: () => void; refresh: () => void } {
  const [state, setState] = useState<{ load: () => Promise<T>; result: Fresh<T> } | null>(null);
  const screen = useContext(OnScreen);
  const again = useRef((_clear: boolean) => {});
  const watched = topics.join(' ');

  useEffect(() => {
    let run = 0;
    const read = () => {
      const mine = ++run;
      const show = (result: Fresh<T>) => {
        clearTimeout(slow);
        if (mine === run) setState({ load, result });
      };
      const slow = setTimeout(() => show({ status: 'error' }), SLOW_MS);
      load().then(
        (data) => show({ status: 'ready', data }),
        () => show({ status: 'error' }),
      );
    };
    again.current = (clear) => {
      if (clear) setState(null);
      read();
    };
    read();
    const stops = [
      dataSource().watch(watched.split(' ') as Topic[], read),
      onBackOnline(read),
      screen?.onFocus(read) ?? (() => {}),
    ];
    return () => {
      run = -1;
      stops.forEach((stop) => stop());
    };
  }, [load, watched, screen]);

  const loaded: Fresh<T> = state?.load === load ? state.result : { status: 'loading' };
  return {
    loaded,
    /** After a failure: loading shows, so the tap is seen to do something. */
    retry: useCallback(() => again.current(true), []),
    /** Something moved: what shows stays until the new answer is in. */
    refresh: useCallback(() => again.current(false), []),
  };
}

const NO_ORDERS: ShareOrder[] = [];

/**
 * The orders whose punches the person can share at this moment; none while that is not known, as
 * without internet, when a barista may have undone one.
 */
export function useShareOrders(on = true): ShareOrder[] {
  const load = useCallback(() => (on ? friendsData().orders() : Promise.resolve(null)), [on]);
  const { loaded } = useFresh(load);
  const online = useOnline();
  return online && loaded.status === 'ready' ? (loaded.data ?? NO_ORDERS) : NO_ORDERS;
}

/** One order, with who can get its punches; null when it is not theirs. */
export function useShareOptions(visitId: string): {
  loaded: Fresh<ShareOptions | null>;
  retry: () => void;
  refresh: () => void;
} {
  const load = useCallback(() => friendsData().options(visitId), [visitId]);
  return useFresh(load, [...CARDS, 'people']);
}
