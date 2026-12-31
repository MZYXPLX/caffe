// Boards of page 5, the Explore map.
import { type EventSet } from '../../invented';
import { setLocation, setTimeOfDay } from '../actions';
import { eventsFrom } from '../seed';
import { loadWorld, updateWorld } from '../store';
import { setMyVerification } from '../verificationSource';
import { board, checkedIn, friendsAt } from './atCafes';
import { AT_GROVE, GROVE, SPOT, minutes, explore, type BoardSection } from './kit';

async function events(set: EventSet) {
  await loadWorld();
  updateWorld((world) => ({
    communities: {
      ...world.communities,
      events: eventsFrom(set, Date.now() + world.clock.offsetMs),
    },
  }));
}

/** Every café of the city on the map, as the real one has it, and not only the ten of its board. */
export async function wholeCity() {
  await setLocation(SPOT);
  updateWorld((world) => ({ catalogue: { ...world.catalogue, wholeCity: true } }));
}

export const MAP_SECTIONS: BoardSection[] = [
  {
    title: 'Explore map',
    note: 'The map scrolls up only: drag down to move up to cafés further away. Ayesha stands in Gulberg III, 4 min from Grove, at 5 pm. Event pages come with S3.',
    boards: [
      board(
        '5.1 Explore, the map',
        () => setLocation(SPOT),
        () => explore(),
      ),
      board('5.1 Explore, every café of the city', wholeCity, () => explore()),
      board('5.1 Explore, every café, Open now on', wholeCity, () => explore('openNow')),
      board('5.2 Explore, further up the street', wholeCity, () => explore('focus', 'larkspur')),
      board('5.2 Explore, a café over an hour away', wholeCity, () =>
        explore('focus', 'tidewater'),
      ),
      board(
        '5.2 Explore, Lantern in focus',
        () => setLocation(SPOT),
        () => explore('focus'),
      ),
      board(
        '5.3 Explore, café sheet at peek',
        () => setLocation(SPOT),
        () => explore('selected'),
      ),
      board('5.3 Explore, the sheet of a café over an hour away', wholeCity, () =>
        explore('selected', 'tidewater'),
      ),
      board(
        '5.5 Explore, nothing open nearby',
        async () => {
          await setLocation(SPOT);
          await setTimeOfDay(minutes(3, 10));
        },
        () => explore('openNow'),
      ),
      board(
        '5.9 Explore, location off',
        async () => {
          await setLocation(SPOT);
          await setLocation({ kind: 'off' });
        },
        () => explore(),
      ),
      board(
        '5.10 Explore, 360 wide',
        () => setLocation(SPOT),
        () => explore('narrow'),
      ),
      board(
        '5.11 Explore, 360 wide, for the largest text',
        () => setLocation(SPOT),
        () => explore('narrow'),
      ),
      board(
        '5.15 Explore, a café without a punch card',
        () => setLocation(SPOT),
        () => explore('focus', 'fernhouse'),
      ),
      board(
        '5.14 Explore, not verified',
        async () => {
          await setLocation(SPOT);
          await setMyVerification({});
        },
        () => explore(),
      ),
      board(
        '5.4 Explore, My cards on',
        () => setLocation(SPOT),
        () => explore('myCards'),
      ),
      board(
        '5.6 Events on, one tonight',
        async () => {
          await setLocation(SPOT);
          await events('week');
        },
        () => explore('events'),
      ),
      board(
        '5.7 Events on, three at Grove tonight',
        async () => {
          await setLocation(SPOT);
          await events('groveTonight');
        },
        () => explore('events'),
      ),
      board(
        '5.8 Events on, none this week',
        async () => {
          await setLocation(SPOT);
          await events('none');
        },
        () => explore('events'),
      ),
      board(
        '5.16 Explore, a friend at a café',
        async () => {
          await setLocation(SPOT);
          await friendsAt(GROVE, 1);
        },
        () => explore(),
      ),
      board(
        '5.16 Explore, 2 friends at a café',
        async () => {
          await setLocation(SPOT);
          await friendsAt(GROVE, 2);
        },
        () => explore(),
      ),
      board(
        '5.16 Explore, 3 friends at a café',
        async () => {
          await setLocation(SPOT);
          await friendsAt(GROVE, 3);
        },
        () => explore(),
      ),
      board(
        '5.16 Explore, a friend at a café further away',
        async () => {
          await setLocation(SPOT);
          await friendsAt('juniper', 1);
        },
        () => explore(),
      ),
      board(
        '5.16 Explore, you and two friends at a café',
        async () => {
          await setLocation(AT_GROVE);
          await friendsAt(GROVE, 2);
          await checkedIn(GROVE, true);
        },
        () => explore(),
      ),
    ],
  },
];
