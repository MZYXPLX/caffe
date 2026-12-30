// A hangout that is on now, for the page of it and for its chat: when it is over by the phone's own clock,
// and what the map knows of its café.
import { useEffect, useState } from 'react';

import { dataNow, useExplore, type HangoutPage } from '../../data';
import { untilText } from '../../lib/beingHere';
import { clock, daysBetween } from '../../lib/dates';
import { hangoutWhen } from '../../lib/hangouts';
import type { SceneCafe } from '../home/HomeScene';

/** The chat of a hangout closes this long after the start. */
const CHAT_HOURS = 24;

/**
 * Over: the server said so, or its two hours are up. The phone does not wait for the next answer, because
 * nobody is told of an end by the clock, and the café goes at that moment for whoever is not the starter.
 */
export function useIsOver(page: Pick<HangoutPage, 'status' | 'now' | 'until'> | null): boolean {
  const [, turn] = useState(0);
  const until = page?.now && page.status === 'on' ? page.until : null;
  const left = until ? Date.parse(until) - dataNow().getTime() : null;
  useEffect(() => {
    if (left === null || left <= 0) return;
    const timer = setTimeout(() => turn((n) => n + 1), left + 500);
    return () => clearTimeout(timer);
  }, [left]);
  return page !== null && (page.status === 'over' || (left !== null && left <= 0));
}

/** The café as the map has it: its building, whether the person holds its card, and the walk there. */
export function useHangoutCafe(place: HangoutPage['place'] | undefined): {
  cafe: SceneCafe | null;
  tone: 'pink' | 'white';
  walk: number | null;
} {
  const map = useExplore();
  if (place?.kind !== 'cafe') return { cafe: null, tone: 'white', walk: null };
  const { id, name } = place.cafe;
  const known = map.status === 'ready' ? map.data?.cafes.find((one) => one.id === id) : undefined;
  return {
    // Not before the map is read: it would stand there as another building first.
    cafe: map.status === 'loading' ? null : { id, name, look: known?.look },
    tone: known && known.punches !== null ? 'pink' : 'white',
    walk: known?.walkMinutes ?? null,
  };
}

/** "Now, until 4:30 pm", and "Sun 1 Nov, 5 pm" for a planned one. */
export const whenText = (page: HangoutPage, now: Date): string =>
  !page.now || page.status !== 'on'
    ? hangoutWhen(page, now)
    : page.until
      ? `Now, ${untilText(page.until)}`
      : 'Now';

/** When its chat closes, a day after the start: "2:30 pm tomorrow". Null once it has. */
export function chatCloses(startsAt: string | null, now: Date): string | null {
  if (!startsAt) return null;
  const at = new Date(Date.parse(startsAt) + CHAT_HOURS * 3_600_000);
  if (at.getTime() <= now.getTime()) return null;
  return daysBetween(now, at) === 0 ? clock(at) : `${clock(at)} tomorrow`;
}
