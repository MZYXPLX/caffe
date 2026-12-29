// Boards of page 11 (Leaderboard and challenges). Ayesha is #47 on 890 XP, 30 behind #46, with
// three challenges: neighbourhoods 3 of 5, new cafés 1 of 3, and early check-ins done. November
// was her first season (#52, 760 XP).
import { CITY, HIRA } from '../../invented';
import { playAsCustomer, setLocation, skipToNextMonth } from '../actions';
import { worldNow } from '../counter';
import { markResultShown, seasonIdOf, shiftSeason } from '../rules/season';
import { currentWorld, updateWorld } from '../store';
import { seasonKey } from '../time';
import { SPOT, board, explore, fresh, none, type BoardRoute, type BoardSection } from './kit';

const leaderboard = (view: string): BoardRoute => ({
  pathname: '/leaderboard',
  params: { show: view, at: fresh() },
  tab: true,
});

const page = (pathname: string): BoardRoute => ({ pathname, tab: true });

/** Ayesha hides from public boards (7.3): others see "A Commotion member". */
const hideAyesha = async () => {
  updateWorld((world) => ({
    auth: {
      ...world.auth,
      accounts: world.auth.accounts.map((a) =>
        a.id === 'ayesha' ? { ...a, hiddenFromBoards: true } : a,
      ),
    },
  }));
};

/** The season that ended last, by the world's clock: "2026-12" on 1 Jan. */
function lastSeasonId(): string {
  const world = currentWorld();
  const now = world ? worldNow(world) : Date.now();
  return seasonIdOf(shiftSeason(seasonKey(CITY, now), -1));
}

/** On the 1st of next month, with the result already seen, so only the route opens it. */
async function monthOver() {
  await skipToNextMonth();
  updateWorld((world) => ({
    season: markResultShown(world.season, 'ayesha', `${CITY}:${lastSeasonId()}`),
  }));
}

export const SEASON_SECTIONS: BoardSection[] = [
  {
    title: 'Leaderboard and challenges',
    note: 'Ayesha is #47 on 890 XP. Her challenges: 3 of 4 neighbourhoods, 2 of 3 new cafés, and early check-ins done. Check in at a café she has not been to and the board, the challenges and Home move. "11.6 opens by itself" moves the clock to the 1st of next month and opens Home: the result opens once.',
    boards: [
      board('11.1 Leaderboard, people', none, () => leaderboard('people')),
      board(
        '11.1 Leaderboard, no XP yet (Hina)',
        () => playAsCustomer('hina'),
        () => leaderboard('people'),
      ),
      board('11.1 Leaderboard, Ayesha hidden', hideAyesha, () => leaderboard('people')),
      board('11.2 Leaderboard, communities', none, () => leaderboard('communities')),
      board('11.3 Challenges', none, () => leaderboard('challenges')),
      board('11.4 One challenge', none, () => page('/leaderboard/challenge/neighbourhoods')),
      board('11.4 One challenge, complete', none, () => page('/leaderboard/challenge/early-bird')),
      // The new cafés challenge counts cafés on the map, so "Show these cafés on the map" shows.
      board('11.4 One challenge, cafés on the map', none, () =>
        page('/leaderboard/challenge/three-cafes'),
      ),
      // Where "Show these cafés on the map" lands: Juniper, the nearest café that counts, in front.
      board(
        '11.4 The map from "Show these cafés on the map"',
        () => setLocation(SPOT),
        () => ({
          pathname: '/explore',
          params: { focus: 'juniper', at: fresh() },
          tab: true,
        }),
      ),
      // The map's cyan for someone new: every challenge unfinished, so many cafés count.
      board(
        '5.1 Explore, someone new (Hira)',
        async () => {
          await playAsCustomer(HIRA.id);
          await setLocation(SPOT);
        },
        () => explore(),
      ),
      board('11.5 Past seasons', none, () => page('/leaderboard/seasons')),
      board('11.6 The season is over', monthOver, () => ({
        pathname: `/leaderboard/result/${lastSeasonId()}`,
      })),
      board('11.6 opens by itself on the 1st', skipToNextMonth, () => ({
        pathname: '/home',
        tab: true,
      })),
    ],
  },
];
