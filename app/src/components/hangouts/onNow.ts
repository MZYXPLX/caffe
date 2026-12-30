// A hangout that is on now, for the page of it and for its chat: what the map knows of its café, and how
// its time and the end of its chat are said.
import { dataNow, useChatState, useExplore, type HangoutPage } from '../../data';
import { untilText } from '../../lib/beingHere';
import { hoursStatus } from '../../lib/cafe';
import { isClosed } from '../../lib/chats';
import { clock, daysBetween } from '../../lib/dates';
import { hangoutWhen } from '../../lib/hangouts';
import type { SceneCafe } from '../home/HomeScene';

/** The chat of a hangout closes this long after the start. */
const CHAT_HOURS = 24;

/** The café as the map has it: its building, whether the person holds its card, and the walk there. */
export function useHangoutCafe(place: HangoutPage['place'] | undefined): {
  cafe: SceneCafe | null;
  tone: 'pink' | 'white';
  closed: boolean;
  walk: number | null;
} {
  const map = useExplore();
  if (place?.kind !== 'cafe') return { cafe: null, tone: 'white', closed: false, walk: null };
  const { id, name } = place.cafe;
  const data = map.status === 'ready' ? map.data : null;
  const known = data?.cafes.find((one) => one.id === id);
  return {
    // Not before the map is read: it would stand there as another building first.
    cafe: map.status === 'loading' ? null : { id, name, look: known?.look },
    tone: known && known.punches !== null ? 'pink' : 'white',
    closed: Boolean(data && known && hoursStatus(known, data.clock) === 'closed'),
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

/** Whether the phone knows that its chat is closed: when the team ends a hangout it closes at once. */
export const useChatClosed = (chatId: string | null): boolean =>
  useChatState((state) =>
    // Either may be from a while ago, and one that closed does not open again.
    [
      chatId === null ? undefined : state.chats[chatId]?.held?.chat,
      state.list?.chats.find((one) => one.id === chatId),
    ].some((chat) => chat !== undefined && isClosed(chat, dataNow())),
  );

/** When its chat closes, a day after the start: "2:30 pm tomorrow". Null once it has. */
export function chatCloses(startsAt: string | null, now: Date): string | null {
  if (!startsAt) return null;
  const at = new Date(Date.parse(startsAt) + CHAT_HOURS * 3_600_000);
  if (at.getTime() <= now.getTime()) return null;
  return daysBetween(now, at) === 0 ? clock(at) : `${clock(at)} tomorrow`;
}
