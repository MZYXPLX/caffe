// The hangouts for the screens (21.1 to 21.20, 7.15).
import { useCallback, useContext, useEffect } from 'react';
import { AppState } from 'react-native';

import { OnScreen } from '../lib/onScreen';
import { dataSource } from './active';
import type { Topic } from './source';
import type {
  HangoutPage,
  HangoutPerson,
  HangoutRequests,
  HangoutsSource,
  HangoutsTab,
} from './types/hangouts';
import { useData, type Loaded } from './useData';

/** The writes: starting, asking, answering, leaving, reporting. */
export const hangoutsData = (): HangoutsSource => dataSource().hangouts;

const HANGOUTS: Topic[] = ['account', 'hangouts', 'people', 'verification'];
/** While somebody looks at a hangout, how often it is asked for again: pushes may not arrive. */
export const LOOK_AGAIN_MS = 20_000;

/** Asks again now and then while the screen shows, and when it shows again. */
function useLookAgain(on: boolean) {
  const screen = useContext(OnScreen);
  useEffect(() => {
    if (!on) return;
    const look = () => {
      if (AppState.currentState === 'active' && (!screen || screen.isFocused())) {
        hangoutsData().refresh();
      }
    };
    const timer = setInterval(look, LOOK_AGAIN_MS);
    const stop = screen?.onFocus(look);
    return () => {
      clearInterval(timer);
      stop?.();
    };
  }, [on, screen]);
}

/** The tab. The copy on the phone says no more than the day and the area (copies.ts). */
export function useHangoutsTab(): Loaded<HangoutsTab | null> {
  const load = useCallback(() => hangoutsData().tab(), []);
  return useData(load, HANGOUTS, 'hangouts');
}

/** One hangout; null when it is not there for this person. Never kept on the phone. */
export function useHangoutPage(id: string | null | undefined): Loaded<HangoutPage | null> {
  const load = useCallback(() => (id ? hangoutsData().page(id) : Promise.resolve(null)), [id]);
  useLookAgain(Boolean(id));
  return useData(load, HANGOUTS);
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
  if (!requests || requests.status !== 'coming') return null;
  const isThem = (p: HangoutPerson) => p.id === personId;
  if (requests.guests.some(isThem)) return null;
  const state = requests.waiting.some(isThem) ? 'waiting' : 'gone';
  return { hangoutId: requests.id, full: requests.full, state };
}
