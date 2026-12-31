// The door of an event for its hosts (11.4 to 11.8), and "Most visited this month" (12.24). How many are
// here moves on every host's phone: an answer of the scanner or the list says it at once, and while a
// screen with it is in front the phone asks every 5 seconds.
import { useCallback, useContext, useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { isOnline } from '../lib/connection';
import { OnScreen } from '../lib/onScreen';
import { clearPictures } from '../lib/pictures';
import { dataSource } from './active';
import type { Topic } from './source';
import type { Door, DoorCount, DoorSource, MostVisited } from './types/door';
import { refresh, useData, type Loaded } from './useData';

export const COUNT_MS = 5000;

const EVENT: Topic[] = ['account', 'events'];

/** The newest count of each event, whoever asked for it. */
const counts = new Map<string, DoorCount>();
const listeners = new Set<() => void>();
/** Goes up with every answer that says the count: one that was asked for before it is older. */
let said = 0;

function say(eventId: string, { here, guests }: DoorCount): void {
  said += 1;
  const before = counts.get(eventId);
  if (before?.here === here && before.guests === guests) return;
  counts.set(eventId, { here, guests });
  listeners.forEach((call) => call());
}
const watchCounts = (call: () => void) => {
  listeners.add(call);
  return () => void listeners.delete(call);
};

/** The scanner and the list by hand. What they answer about the count shows wherever it stands. */
export const doorData = (): Pick<DoorSource, 'scan' | 'mark' | 'simulatedCodes'> => {
  const { door } = dataSource();
  return {
    async scan(eventId, payload, options) {
      const answer = await door.scan(eventId, payload, options);
      if (answer.kind === 'in' || answer.kind === 'used') say(eventId, answer);
      return answer;
    },
    async mark(eventId, key, came) {
      const answer = await door.mark(eventId, key, came);
      if (answer.ok) say(eventId, answer);
      return answer;
    },
    simulatedCodes: door.simulatedCodes,
  };
};

async function askCount(eventId: string): Promise<void> {
  const before = said;
  const count = await dataSource()
    .door.doorCount(eventId)
    .catch(() => null);
  if (count && before === said) say(eventId, count);
}

/**
 * How many are here, of how many. Null until it is known. `on` false asks nothing: the count is worth asking
 * for from 30 minutes before the start until 24 hours after the end.
 */
export function useDoorCount(eventId: string | undefined, on = true): DoorCount | null {
  const screen = useContext(OnScreen);
  useEffect(() => {
    if (!eventId || !on) return;
    const ask = () => {
      if (AppState.currentState === 'background' || !isOnline()) return;
      if (screen && !screen.isFocused()) return;
      void askCount(eventId);
    };
    void askCount(eventId);
    const timer = setInterval(ask, COUNT_MS);
    const front = AppState.addEventListener('change', (state) => {
      if (state === 'active') ask();
    });
    const stops = [dataSource().watch(EVENT, ask), screen?.onFocus(ask) ?? (() => {})];
    return () => {
      clearInterval(timer);
      front.remove();
      stops.forEach((stop) => stop());
    };
  }, [eventId, on, screen]);
  return useSyncExternalStore(watchCounts, () => (eventId && counts.get(eventId)) || null);
}

/**
 * Everybody with a place, for marking by hand. It reads again when the count moves, here or on another host's
 * phone. Nothing of it is kept on the phone, and once the door is closed the pictures leave its memory too.
 */
export function useDoor(eventId: string | undefined): Loaded<Door | null> {
  const counted = countOf(useDoorCount(eventId));
  const load = useCallback(async () => {
    if (!eventId) return null;
    const before = said;
    const door = await dataSource().door.door(eventId);
    if (door && before === said) say(eventId, door);
    return door;
  }, [eventId]);
  const loaded = useData(load, EVENT);
  const door = loaded.status === 'ready' ? loaded.data : null;
  const listed = countOf(door);
  useEffect(() => {
    if (counted && listed && counted !== listed) refresh(load);
  }, [counted, listed, load]);

  const pictures = door?.people.some((p) => p.picture !== null) ?? false;
  const until = door ? Date.parse(door.marksUntil) : 0;
  useEffect(() => {
    if (!pictures) return;
    return () => {
      if (dataSource().now().getTime() >= until) clearPictures();
    };
  }, [pictures, until]);
  return loaded;
}

const countOf = (count: DoorCount | null) => count && `${count.here} of ${count.guests}`;

/** Null where there is no data; no communities in it until three have had guests this month. */
export function useMostVisited(): Loaded<MostVisited | null> {
  const load = useCallback(() => dataSource().door.mostVisited(), []);
  return useData(load, ['account', 'clock', 'events'], 'mostVisited');
}
