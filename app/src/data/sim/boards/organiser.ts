// Boards of page 13 (Organiser), each labelled by its number on the sheet (design/BOARDS.md). The
// world starts on Tuesday at 5 pm with Zara Iqbal on the phone: she runs Margin Notes with Omar.
// Its October read is at Juniper tonight, 14 of 20 going; Juniper has not answered the book swap;
// Nightjar declined the late reading night; three people asked to join the women's reading evening.
import { uuid } from 'expo';
import { lahoreMidnight } from '../../../lib/lahore';

import {
  AYESHA,
  BOOK_SWAP_EVENT,
  GARDEN_EVENT,
  HIRA,
  MARGIN_NOTES,
  MARGIN_NOTES_EVENT,
  WOMENS_READING_EVENT,
} from '../../invented';
import { playAsCustomer, setLocation, setTimeOfDay } from '../actions';
import { simCommunities } from '../communitySource';
import { worldNow } from '../counter';
import { loadWorld, updateWorld } from '../store';
import type { CommunitiesPart } from '../types';
import { board, fresh, SPOT, type BoardRoute, type BoardSection } from './kit';

/** The organiser the boards play as. */
export const ZARA = 'p:zara';

async function change(edit: (part: CommunitiesPart) => Partial<CommunitiesPart>) {
  await loadWorld();
  updateWorld(({ communities }) => ({ communities: { ...communities, ...edit(communities) } }));
}

/**
 * Zara on the phone, a member of Margin Notes with alerts on. She takes Ayesha's place as a
 * member, so the page still counts 86.
 */
async function asZara() {
  // The normal start place, so walk times match the map and page 12 (5.1).
  await setLocation(SPOT);
  await change((p) => ({
    memberships: [
      ...p.memberships.filter((m) => !(m.communityId === MARGIN_NOTES && m.userId === AYESHA.id)),
      {
        communityId: MARGIN_NOTES,
        userId: ZARA,
        kind: 'member',
        since: new Date(Date.parse(p.startedAt) - 400 * 86_400_000).toISOString(),
        alerts: { events: true, announcements: true },
      },
    ],
  }));
  await playAsCustomer(ZARA);
}

/** Zara runs Open Verse as well (12.16). */
async function asZaraOfTwo() {
  await asZara();
  await change((p) => ({
    roles: [...p.roles, { communityId: 'open-verse', userId: ZARA, role: 'cohost' }],
  }));
}

/** The Communities tab; `all` as after View all communities. */
const tab = (all = false): BoardRoute => ({
  pathname: '/communities',
  params: { all: all ? '1' : '0', at: fresh() },
  tab: true,
});

const at = (path: string, params: Record<string, string> = {}): BoardRoute => ({
  pathname: `/organiser/[communityId]${path}`,
  params: { communityId: MARGIN_NOTES, ...params, at: fresh() },
});

const manage = (eventId: string, path = '', params: Record<string, string> = {}) =>
  at(`/event/[eventId]${path}`, { eventId, ...params });

/** An event a week later, from `hour` for two hours: what 13.8 draws after the start time is touched. */
async function movedTime(id: string, hour: number): Promise<Record<string, string>> {
  const world = await loadWorld();
  const event = world.communities.events.find((e) => e.id === id)!;
  const start = lahoreMidnight(Date.parse(event.startsAt), 7) + hour * 3_600_000;
  return { startsAt: String(start), endsAt: String(start + 2 * 3_600_000) };
}

/** Answers requests to the women's reading evening as Zara. */
async function answer(people: string[], how: 'approve' | 'waitlist' | 'decline') {
  for (const person of people) {
    await simCommunities.answerJoin(WOMENS_READING_EVENT, person, how);
  }
}

let moved: Record<string, string> = {};

const JUNIPER = 'juniper';
/** The café without a punch card: nobody there is asked. */
const FERNHOUSE = 'fernhouse';

/** Midnight, so many days from the world's today. */
async function dayFrom(days: number): Promise<Date> {
  return new Date(lahoreMidnight(worldNow(await loadWorld()), days));
}

const NOVEMBER_READ = {
  title: 'November read, first half',
  description:
    "We cover the first half of November's book. Bring your notes, or just come and listen.",
};
const GARDEN_HOUR = {
  title: 'An hour in the garden',
  description: "Bring whatever you're reading. One quiet hour under the trees, then we talk.",
};

let sentId = '';
/** Zara has just sent the November read to Juniper: 12 days from today, 7 to 9 pm. */
async function justSent() {
  await asZara();
  const day = (await dayFrom(12)).getTime();
  const done = await simCommunities.post({
    ...NOVEMBER_READ,
    id: uuid.v4(),
    communityId: MARGIN_NOTES,
    cafeId: JUNIPER,
    startsAt: day + 19 * 3_600_000,
    endsAt: day + 21 * 3_600_000,
    capacity: 20,
    audience: 'open',
    approval: false,
    walkIns: true,
    repeat: 'none',
    note: '',
    price: null,
  });
  sentId = done.ok ? done.eventIds[0]! : '';
}

/** Zara at the door at 9:40 pm, while the October read is on: so many of the 14 with a place were scanned. */
export async function atTheDoor(here = 9) {
  await asZara();
  await change((p) => {
    const event = p.events.find((e) => e.id === MARGIN_NOTES_EVENT)!;
    // The nine who are nobody in particular first, then the last of those with a name.
    const checkedIn = Math.min(here, event.others.going);
    const named = p.rsvps.filter((r) => r.eventId === event.id && r.status === 'going');
    const scanned = named.slice(named.length - (here - checkedIn)).map(({ userId }) => ({
      eventId: event.id,
      userId,
      how: 'scan' as const,
      setBy: ZARA,
      tryId: null,
      at: event.startsAt,
    }));
    return {
      events: p.events.map((e) => (e === event ? { ...e, others: { ...e.others, checkedIn } } : e)),
      attendance: [...p.attendance, ...scanned],
    };
  });
  await setTimeOfDay(21 * 60 + 40);
}

export const ORGANISER_SECTIONS: BoardSection[] = [
  {
    title: 'Organiser',
    note: 'Tuesday at 5 pm. Zara Iqbal is on the phone: she runs Margin Notes with Omar Siddiqui.',
    boards: [
      board('13.1 Community page: organiser view', asZara, () => ({
        pathname: '/communities/[id]',
        params: { id: MARGIN_NOTES, at: fresh() },
        tab: true,
      })),
      board('12.15 Communities tab: you organise one', asZara, () => tab(true)),
      board('12.16 Communities tab: you organise two', asZaraOfTwo, () => tab()),
      board('13.2 Edit the page', asZara, () => at('/edit')),
      board('13.3 Write an announcement', asZara, () =>
        at('/announce', {
          eventId: MARGIN_NOTES_EVENT,
          draft:
            'We start at 9 sharp tonight, upstairs at Juniper. If you have not finished the book, come anyway.',
        }),
      ),
      (() => {
        let id = '';
        return board(
          '13.4 Announcement posted',
          async () => {
            await asZara();
            const posted = await simCommunities.announce(
              MARGIN_NOTES,
              'We start at 9 sharp tonight, upstairs at Juniper. If you have not finished the book, come anyway.',
              MARGIN_NOTES_EVENT,
            );
            id = posted.ok ? posted.id : '';
          },
          () => at('/posted', { id }),
        );
      })(),
      board('13.5 Post an event, at a café with a card', asZara, () =>
        at('/post', {
          ...NOVEMBER_READ,
          cafe: JUNIPER,
          walkIns: '1',
          note: 'Corner tables upstairs, if possible. Most people order one drink, some stay for a second.',
        }),
      ),
      board('13.5 Post an event, the cafés', asZara, () =>
        at('/post', { ...NOVEMBER_READ, open: 'cafe' }),
      ),
      board('13.14 Post an event, at a café without a card', asZara, () =>
        at('/post', { ...GARDEN_HOUR, cafe: FERNHOUSE, places: '12', walkIns: '1' }),
      ),
      board('13.15 Who can come', asZara, () =>
        at('/post', { ...NOVEMBER_READ, cafe: JUNIPER, open: 'who' }),
      ),
      board('13.16 It is on', asZara, () => at('/post', { posted: GARDEN_EVENT })),
      board('13.17 Sent to the café', justSent, () => at('/post', { posted: sentId })),
      board('13.6 Your events', asZara, () => at('')),
      board(
        '13.7 Manage one event, while it is on',
        () => atTheDoor(),
        () => manage(MARGIN_NOTES_EVENT),
      ),
      board('13.18 Manage one event', asZara, () => manage(MARGIN_NOTES_EVENT)),
      board(
        '13.18 Manage one event, the doors are open',
        async () => {
          await atTheDoor(3);
          await setTimeOfDay(20 * 60 + 45);
        },
        () => manage(MARGIN_NOTES_EVENT),
      ),
      board('13.18 Manage one event, sent to the café', asZara, () => manage(BOOK_SWAP_EVENT)),
      board('13.18 Manage one event, declined', asZara, () => manage('late-reading')),
      board(
        '13.8 Change an event',
        async () => {
          await asZara();
          moved = await movedTime(MARGIN_NOTES_EVENT, 20);
        },
        () => manage(MARGIN_NOTES_EVENT, '/change', moved),
      ),
      board(
        '13.8 Change an event, at a café without a card',
        async () => {
          await asZara();
          moved = await movedTime(GARDEN_EVENT, 17);
        },
        () => manage(GARDEN_EVENT, '/change', moved),
      ),
      board(
        '13.8 Change an event, less than 3 hours to go',
        async () => {
          await asZara();
          await setTimeOfDay(19 * 60);
        },
        () => manage(MARGIN_NOTES_EVENT, '/change'),
      ),
      board('13.9 Cancel an event', asZara, () => manage(MARGIN_NOTES_EVENT, '', { cancel: '1' })),
      board('13.10 Approve people', asZara, () => manage(WOMENS_READING_EVENT, '/requests')),
      board(
        '13.11 Approve people: event full',
        async () => {
          await asZara();
          await answer(['p:fatima'], 'approve');
          // Five more said yes elsewhere: 20 of 20.
          await change((p) => ({
            events: p.events.map((e) =>
              e.id === WOMENS_READING_EVENT
                ? { ...e, others: { ...e.others, going: e.others.going + 5 } }
                : e,
            ),
          }));
        },
        () => manage(WOMENS_READING_EVENT, '/requests'),
      ),
      board(
        '13.12 Approve people: nobody waiting',
        async () => {
          await asZara();
          await answer(['p:fatima', HIRA.id, 'p:zainab'], 'approve');
        },
        () => manage(WOMENS_READING_EVENT, '/requests'),
      ),
    ],
  },
];
