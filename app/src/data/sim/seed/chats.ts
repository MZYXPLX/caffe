// The chats part at the start of the world: Ayesha with Omar, with Hira, who can be played on the same
// phone, and the group of an invented hangout. All of it is invented.
import { AYESHA, BILAL_PAGE, HIRA, MAHAM_PAGE, OMAR_PAGE } from '../../invented';
import { newChat, put } from '../rules/chats';
import { HOUR_MS, MINUTE_MS } from '../time';
import type { ChatsPart, SimChat } from '../types';

export const OMAR_CHAT = 'chat-omar';
export const HIRA_CHAT = 'chat-hira';
export const GROUP_CHAT = 'chat-group';

export type Line = readonly [from: string, minutesAgo: number, text: string, photoId?: string];

export function written(chat: SimChat, start: number, lines: readonly Line[]): SimChat {
  return lines.reduce(
    (now, [from, ago, text, photoId]) =>
      put(
        now,
        from,
        { id: `${chat.id}-${now.seq + 1}`, text, photoId },
        new Date(start - ago * MINUTE_MS).toISOString(),
      ),
    chat,
  );
}

/** Everybody has read as far as this many from the end. */
const readTo = (chat: SimChat, left: Record<string, number>): SimChat => ({
  ...chat,
  members: chat.members.map((m) => {
    const read = chat.seq - (left[m.id] ?? 0);
    return { ...m, delivered: chat.seq, read };
  }),
});

const DAY = 24 * 60;

export function seedChats(start: number): ChatsPart {
  const at = new Date(start).toISOString();
  const me = AYESHA.id;
  const omar = written(newChat(OMAR_CHAT, [me, OMAR_PAGE], at), start, [
    [OMAR_PAGE, 2 * DAY + 40, 'Did you try the new filter at Grove?'],
    [me, 2 * DAY + 31, 'Yes, on Tuesday. Very fruity, I liked it.'],
    [OMAR_PAGE, 2 * DAY + 30, 'Same. I took a photo of the card for you.', 'photo-omar-card'],
    [me, DAY + 90, 'Thank you. Are you free this weekend?'],
    [OMAR_PAGE, 26, 'Sunday works. Around five?'],
    [OMAR_PAGE, 25, 'I can keep a table by the window.'],
  ]);
  const hira = written(newChat(HIRA_CHAT, [me, HIRA.id], at), start, [
    [me, 3 * DAY, 'It was good to meet you at the book circle.'],
    [HIRA.id, 3 * DAY - 12, 'You too. See you at the next one.'],
  ]);
  const group = written(
    newChat(GROUP_CHAT, [BILAL_PAGE, me, MAHAM_PAGE], at, {
      kind: 'group',
      title: 'Coffee and chess',
      hangoutId: 'hangout-chess',
      closesAt: new Date(start + 47 * HOUR_MS).toISOString(),
    }),
    start,
    [
      [BILAL_PAGE, 190, 'Good to have you both. I will bring two boards.'],
      [MAHAM_PAGE, 171, 'I am a beginner, is that fine?'],
      [me, 166, 'Me too, so we are two.'],
      [BILAL_PAGE, 160, 'Perfect. I will be at the long table inside.'],
    ],
  );
  return {
    chats: [readTo(omar, { [me]: 2 }), readTo(hira, {}), readTo(group, { [MAHAM_PAGE]: 1 })],
    photos: [
      {
        id: 'photo-omar-card',
        by: OMAR_PAGE,
        width: 1536,
        height: 2048,
        file: false,
        hidden: false,
      },
    ],
    readOff: [],
    suspended: {},
    reports: [],
    quiet: false,
  };
}
