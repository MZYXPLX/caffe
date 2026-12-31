// Boards of page 8: the café sheet and page, the ranked list and search.
import { simCardAsks } from '../cardAsksSource';
import { setLocation, setTimeOfDay } from '../actions';
import { setConnection } from '../connection';
import { worldNow } from '../counter';
import { sendPush } from '../rules/inbox';
import { loadWorld, updateWorld } from '../store';
import type { Location } from '../types';
import { board, friendsAt } from './atCafes';
import { visitAgo } from './counterStaff';
import {
  GROVE,
  SPOT,
  AT_GROVE,
  fresh,
  minutes,
  none,
  explore,
  type BoardRoute,
  type BoardSection,
} from './kit';

async function newCafe(cafeId: string) {
  await loadWorld();
  updateWorld((world) => ({ catalogue: { ...world.catalogue, newCafes: [cafeId] } }));
}

/** Juniper, which Ayesha asked for a punch card, has one now. */
async function cardHere() {
  await loadWorld();
  updateWorld((world) => {
    if (!world.auth.session) return null;
    const push = {
      userId: world.auth.session.userId,
      kind: 'card_here' as const,
      title: 'Juniper now has a punch card',
      body: '8 punches = 1 free drink',
      link: '/explore/cafe/juniper',
    };
    return { inbox: sendPush(world.inbox, push, worldNow(world), true) };
  });
}

/** Hira Javed's review of Grove, the one boards 8.12 and 8.13 report. */
const HIRA_REVIEW = 'rv-grove-coffee-3';

const FERNHOUSE = 'fernhouse';
const AT_FERNHOUSE: Location = { kind: 'cafe', cafeId: FERNHOUSE };
const fernhouse = (): BoardRoute => ({
  pathname: `/explore/cafe/${FERNHOUSE}`,
  params: { afresh: fresh() },
  tab: true,
});

const reviews = (): BoardRoute => ({
  pathname: '/explore/reviews/grove-coffee',
  params: { at: fresh() },
  tab: true,
});

/** A visit to Grove a week ago, so Ayesha may review it. Its push was seen then. */
async function groveVisit() {
  await visitAgo(7 * 24 * 60, 1);
  updateWorld(({ inbox }) => ({
    inbox: { ...inbox, pushes: inbox.pushes.map((p) => ({ ...p, bannered: true })) },
  }));
}

const list = (params: Record<string, string>): BoardRoute => ({
  pathname: '/explore/list',
  params: { ...params, at: fresh() },
  tab: true,
});

export const CAFE_SECTIONS: BoardSection[] = [
  {
    title: 'Café',
    note: 'Grove at 5 pm, at 5:35 pm when it is closing soon, and at 7 pm when it has closed. Fernhouse has no punch card, and hours nobody confirmed. On the map, tap the café in focus or its card for its sheet, and swipe the sheet up for its page.',
    boards: [
      board(
        '8.1 Café sheet, open',
        () => setLocation(SPOT),
        () => explore('selected'),
      ),
      board(
        '8.2 Café sheet, closing soon',
        async () => {
          await setLocation(SPOT);
          await setTimeOfDay(minutes(17, 35));
        },
        () => explore('selected'),
      ),
      board(
        '8.3 Café sheet, closed',
        async () => {
          await setLocation(SPOT);
          await setTimeOfDay(minutes(19));
        },
        () => explore('selected'),
      ),
      board(
        '8.4 Café sheet, a new café',
        async () => {
          await setLocation(SPOT);
          await newCafe(GROVE);
        },
        () => explore('selected'),
      ),
      board(
        '8.6 Full café page',
        () => setLocation(SPOT),
        () => explore('page'),
      ),
      board(
        '8.14 Full café page, no punch card yet',
        () => setLocation(SPOT),
        () => fernhouse(),
      ),
      board(
        '8.5 Café sheet, you are here',
        () => setLocation(AT_GROVE),
        () => explore('selected'),
      ),
      board(
        '8.16 Café sheet, no punch card yet',
        () => setLocation(SPOT),
        () => explore('selected', FERNHOUSE),
      ),
      board(
        '8.16 Café sheet, asked for a card',
        async () => {
          await setLocation(SPOT);
          await simCardAsks.ask(FERNHOUSE);
        },
        () => explore('selected', FERNHOUSE),
      ),
      board(
        '8.15 Full café page, asked for a card',
        async () => {
          await setLocation(SPOT);
          await simCardAsks.ask(FERNHOUSE);
        },
        () => fernhouse(),
      ),
      board(
        '8.17 Café sheet, you are here, no punch card',
        () => setLocation(AT_FERNHOUSE),
        () => explore('selected', FERNHOUSE),
      ),
      board(
        '8.22 Full café page, you are here',
        () => setLocation(AT_GROVE),
        () => explore('page'),
      ),
      board(
        '8.23 Full café page, you are here, no punch card',
        () => setLocation(AT_FERNHOUSE),
        () => fernhouse(),
      ),
      board(
        '8.5 Café sheet, you are here and so is a friend',
        async () => {
          await setLocation(AT_GROVE);
          await friendsAt(GROVE, 1);
        },
        () => explore('selected'),
      ),
      // The most lines the sheet has, for a small phone.
      board(
        '8.26 Café sheet, closing soon, you are here and so is a friend',
        async () => {
          await setLocation(AT_GROVE);
          await setTimeOfDay(minutes(17, 35));
          await friendsAt(GROVE, 1);
        },
        () => explore('selected'),
      ),
      board(
        '8.26 Café sheet, location off',
        () => setLocation({ kind: 'off' }),
        () => explore('selected', GROVE),
      ),
      board(
        '8.17 Café sheet, no punch card, two friends here',
        async () => {
          await setLocation(AT_FERNHOUSE);
          await friendsAt(FERNHOUSE, 2);
        },
        () => explore('selected', FERNHOUSE),
      ),
      board(
        '8.22 Full café page, you are here and so is a friend',
        async () => {
          await setLocation(AT_GROVE);
          await friendsAt(GROVE, 1);
        },
        () => explore('page'),
      ),
      board(
        '8.5 You are here, after closing',
        async () => {
          await setLocation(AT_GROVE);
          await setTimeOfDay(minutes(19));
        },
        () => explore('selected'),
      ),
    ],
  },
  {
    title: 'Café list and search',
    note: 'The cafés of the map, nearest first or top rated by the ranking rule; search knows every one of the city. Fernhouse has no punch card. Thistle has under 5 reviews, so it shows New. Typing "grve" shows how search forgives a slip.',
    boards: [
      board(
        '8.7 Café list, nearest first',
        () => setLocation(SPOT),
        () => list({}),
      ),
      board(
        '8.7 Café list, location off',
        () => setLocation({ kind: 'off' }),
        () => list({}),
      ),
      board(
        '8.21 Café list, top rated',
        () => setLocation(SPOT),
        () => list({ order: 'topRated' }),
      ),
      board(
        '8.18 Search, ready to type',
        () => setLocation(SPOT),
        () => list({ type: '1' }),
      ),
      board(
        '8.8 Search, an area ("Gulb")',
        () => setLocation(SPOT),
        () => list({ search: 'Gulb' }),
      ),
      board(
        '8.8 Search, a café by name ("lantern")',
        () => setLocation(SPOT),
        () => list({ search: 'lantern' }),
      ),
      board(
        '8.9 Search, nothing found ("bluebird")',
        () => setLocation(SPOT),
        () => list({ search: 'bluebird' }),
      ),
      board(
        '8.19 Search, a missing café sent',
        () => setLocation(SPOT),
        () => list({ sent: 'bluebird' }),
      ),
      board(
        '8.20 Search, no internet',
        async () => {
          await setLocation(SPOT);
          await setConnection('offline');
        },
        () => list({ type: '1' }),
      ),
      board('7.8 Notifications, a café has a punch card now', cardHere, () => ({
        pathname: '/notifications',
      })),
    ],
  },
  {
    title: 'Café reviews',
    note: 'Ayesha last had a punch at Grove 52 days ago, so its reviews open locked; the boards that write or edit give her a Grove visit a week ago. Posting her first review asks her to accept the review terms. Reports and hiding are for her only; the score never changes.',
    boards: [
      board('8.10 All reviews, locked', none, () => reviews()),
      board('8.10 All reviews, after a visit', groveVisit, () => reviews()),
      board('8.10 All reviews, a café without a punch card', none, () => ({
        pathname: '/explore/reviews/fernhouse',
      })),
      board('8.11 Write a review', groveVisit, () => ({
        pathname: '/write-review/grove-coffee',
      })),
      board('8.12 Report a review', none, () => ({ pathname: `/report-review/${HIRA_REVIEW}` })),
      board('8.13 Report sent', none, () => ({
        pathname: `/report-review/${HIRA_REVIEW}`,
        params: { sent: '1' },
      })),
    ],
  },
];
