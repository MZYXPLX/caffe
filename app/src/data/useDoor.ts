// The door of an event for its hosts (11.4 to 11.8), and "Most visited this month" (12.24). How many are
// here moves on every host's phone: an answer of the scanner or the list says it at once, and while a
// screen with it is in front the phone asks every 5 seconds.
import { useCallback, useContext, useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { codeForm } from '../lib/codeForm';
import { isOnline } from '../lib/connection';
import { newRequestId } from '../lib/friends';
import { lahoreMidnight } from '../lib/lahore';
import { OnScreen } from '../lib/onScreen';
import { clearPictures } from '../lib/pictures';
import { dataSource } from './active';
import type { Topic } from './source';
import type { Door, DoorCount, DoorSource, MostVisited, ScanAnswer } from './types/door';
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

/** How long to wait before asking again, when no answer came. */
export const AGAIN_MS = [600, 1500];
/** A guest is standing there: an answer that takes longer than this is asked for again. */
export const ANSWER_MS = 5000;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

function inTime<T>(answer: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('No answer in time')), ANSWER_MS);
  });
  return Promise.race([answer, late]).finally(() => clearTimeout(timer));
}

/**
 * Asks up to three times. Null when no answer came at all. Asking twice does nothing twice: a scan has its id,
 * and a mark says what is to be.
 */
async function asked<T>(ask: () => Promise<T>): Promise<T | null> {
  for (const pause of [0, ...AGAIN_MS]) {
    if (pause) await wait(pause);
    try {
      return await inTime(ask());
    } catch {
      if (!isOnline()) return null;
    }
  }
  return null;
}

/** Readings whose answer never came: the same code is asked for with the same id when it is read again. */
const lost = new Map<string, string>();

/** The scanner and the list by hand. What they answer about the count shows wherever it stands. */
export type DoorData = {
  /**
   * One reading of the camera, a ticket or not: a punch card is told from its form and never sent, and
   * what cannot be a ticket is out of date without asking. `letIn`: the guest gave up the place, and the
   * host lets them in.
   */
  scan(eventId: string, payload: string, options?: { letIn?: boolean }): Promise<ScanAnswer>;
  mark: DoorSource['mark'];
  /** What the scanner offers in place of a camera. Only the invented world has any. */
  simulatedCodes?: DoorSource['simulatedCodes'];
};

export const doorData = (): DoorData => {
  const { door } = dataSource();
  return {
    async scan(eventId, payload, { letIn = false } = {}) {
      const form = codeForm(payload);
      if (form === 'punchCard') return { kind: 'punchCard' };
      if (form === 'other') return { kind: 'outOfDate' };
      const reading = `${eventId} ${payload} ${letIn}`;
      const tryId = lost.get(reading) ?? newRequestId();
      lost.set(reading, tryId);
      const answer = await asked(() => door.scan(eventId, { code: payload, tryId, letIn }));
      if (!answer) return { kind: 'offline' };
      lost.delete(reading);
      if (answer.kind === 'in' || answer.kind === 'used') say(eventId, answer);
      return answer;
    },
    async mark(eventId, key, came) {
      const answer = await asked(() => door.mark(eventId, key, came));
      if (!answer) return { ok: false, why: 'offline' };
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

const HOUR_MS = 60 * 60_000;

/** "Most visited" moves once a day, at 6 in the morning in Lahore: an answer since then holds for an hour. */
export function visitedHolds(at: number, now: number): boolean {
  const today = lahoreMidnight(now) + 6 * HOUR_MS;
  const morning = now >= today ? today : lahoreMidnight(now, -1) + 6 * HOUR_MS;
  return at >= morning && at <= now && now - at < HOUR_MS;
}

/**
 * Null where there is no data; no communities in it until three have had guests this month. Asked for when
 * a screen with it is in front, never as the app starts, and not while the last answer holds.
 */
export function useMostVisited(): Loaded<MostVisited | null> {
  const load = useCallback(() => dataSource().door.mostVisited(), []);
  return useData(load, ['account', 'clock'], 'mostVisited', false, visitedHolds);
}
