// Boards of page 8: the café sheet and page, the ranked list and search.
import { simCardAsks } from '../cardAsksSource';
import { setLocation, setTimeOfDay } from '../actions';
import { loadWorld, updateWorld } from '../store';
import { visitAgo } from './counterStaff';
import {
  GROVE,
  SPOT,
  AT_GROVE,
  fresh,
  board,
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

/** Hira Javed's review of Grove, the one boards 8.12 and 8.13 report. */
const HIRA_REVIEW = 'rv-grove-coffee-3';

const FERNHOUSE = 'fernhouse';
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
        '8.15 Full café page, asked for a card',
        async () => {
          await setLocation(SPOT);
          await simCardAsks.ask(FERNHOUSE);
        },
        () => fernhouse(),
      ),
      board(
        '8.5 Café sheet, you are here',
        () => setLocation(AT_GROVE),
        () => explore('selected'),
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
    title: 'Ranked list and search',
    note: 'Ranked by the ranking rule, so a café has the same place on the map, its page and every list. The first 8.7 board opens with Open now on, as drawn. Thistle and Dovecote have under 5 reviews, so they show New.',
    boards: [
      board(
        '8.7 Ranked list, Gulberg III',
        () => setLocation(SPOT),
        () => list({ open: '1' }),
      ),
      board(
        '8.7 Ranked list, location off',
        () => setLocation({ kind: 'off' }),
        () => list({}),
      ),
      board(
        '8.7 Ranked list, all of Lahore',
        () => setLocation(SPOT),
        () => list({ scope: 'city' }),
      ),
      board(
        '8.7 Ranked list, Gulberg II with a new café',
        () => setLocation(SPOT),
        () => list({ area: 'Gulberg II' }),
      ),
      board(
        '8.8 Search, nothing typed yet',
        () => setLocation(SPOT),
        () => list({ typing: 'yes' }),
      ),
      board(
        '8.8 Search, a neighbourhood ("Gulb")',
        () => setLocation(SPOT),
        () => list({ search: 'Gulb' }),
      ),
      board(
        '8.8 Search, a café by name ("lantern")',
        () => setLocation(SPOT),
        () => list({ search: 'lantern' }),
      ),
      board(
        '8.9 Search, no results ("bluebird")',
        () => setLocation(SPOT),
        () => list({ search: 'bluebird' }),
      ),
    ],
  },
  {
    title: 'Café reviews',
    note: 'Ayesha last checked in at Grove 52 days ago, so its reviews open locked; the boards that write or edit give her a Grove visit a week ago. Posting her first review asks her to accept the review terms. Reports and hiding are for her only; the score never changes.',
    boards: [
      board('8.10 All reviews, locked', none, () => reviews()),
      board('8.10 All reviews, after a visit', groveVisit, () => reviews()),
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
