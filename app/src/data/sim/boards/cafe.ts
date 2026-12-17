// Boards of page 8: the café sheet and page, the ranked list and search.
import { setLocation, setTimeOfDay } from '../actions';
import { loadWorld, updateWorld } from '../store';
import {
  GROVE,
  SPOT,
  AT_GROVE,
  fresh,
  board,
  minutes,
  explore,
  type BoardRoute,
  type BoardSection,
} from './kit';

async function newCafe(cafeId: string) {
  await loadWorld();
  updateWorld((world) => ({ catalogue: { ...world.catalogue, newCafes: [cafeId] } }));
}

const list = (params: Record<string, string>): BoardRoute => ({
  pathname: '/explore/list',
  params: { ...params, at: fresh() },
  tab: true,
});

export const CAFE_SECTIONS: BoardSection[] = [
  {
    title: 'Café',
    note: 'Grove at 5 pm, at 5:35 pm when it is closing soon, and at 7 pm when it has closed. On the map, tap the café in focus or its card for its sheet, and swipe the sheet up for its page.',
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
];
