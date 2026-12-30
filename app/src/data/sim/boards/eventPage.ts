// More states of an event's page (12.6, 12.7, 12.12, 12.13, 12.25, 12.26): at a café without a punch card,
// for whoever runs it, called off by the team, and for somebody who is not verified. The first ones are
// with page 12 (communities.ts), walking in with eventAccess.ts and the paid ones with payments.ts.
import {
  AYESHA,
  MARGIN_NOTES_EVENT,
  NIGHT_SKETCH_EVENT,
  TUESDAY_BOARDS_EVENT,
} from '../../invented';
import { playAsCustomer, setLocation, setTimeOfDay } from '../actions';
import { simCommunities } from '../communitySource';
import { setConnection } from '../connection';
import { cancelEvent, TEAM } from '../rules/communities';
import { currentWorld, loadWorld, updateWorld } from '../store';
import { worldNow } from '../counter';
import type { SimCommunityEvent } from '../types';
import { setMyVerification } from '../verificationSource';
import { friendsAt } from './atCafes';
import {
  board as anyBoard,
  explore,
  fresh,
  minutes,
  none,
  SPOT,
  type BoardRoute,
  type BoardSection,
} from './kit';
import { ZARA } from './organiser';

const board = (label: string, setup: () => Promise<unknown>, route: () => BoardRoute) =>
  anyBoard(
    label,
    async () => {
      await setLocation(SPOT);
      await setup();
    },
    route,
  );

const event =
  (id = MARGIN_NOTES_EVENT, params: Record<string, string> = {}) =>
  (): BoardRoute => ({
    pathname: '/communities/event/[id]',
    params: { id, ...params, at: fresh() },
  });

const FERNHOUSE = 'fernhouse';

/** Changes one event of the loaded world. */
async function changed(id: string, edit: (event: SimCommunityEvent) => Partial<SimCommunityEvent>) {
  await loadWorld();
  updateWorld(({ communities }) => ({
    communities: {
      ...communities,
      events: communities.events.map((e) => (e.id === id ? { ...e, ...edit(e) } : e)),
    },
  }));
}

/** Ayesha gave no answer to tonight's read, and is asked about her name at the first Going. */
async function noAnswer() {
  await loadWorld();
  updateWorld(({ communities }) => {
    const nameAnswer = { ...communities.nameAnswer };
    delete nameAnswer[AYESHA.id];
    const rsvps = communities.rsvps.filter(
      (r) => !(r.eventId === MARGIN_NOTES_EVENT && r.userId === AYESHA.id),
    );
    return { communities: { ...communities, nameAnswer, rsvps } };
  });
}

/** The map has this event and no other, so its card is the one in front. */
const only = (id: string, before: () => Promise<unknown>) => async () => {
  await before();
  await loadWorld();
  updateWorld(({ communities }) => ({
    communities: { ...communities, events: communities.events.filter((e) => e.id === id) },
  }));
};

/** Every place is taken, and it is on: 9:10 pm. */
async function fullAndOn() {
  await noAnswer();
  const there = currentWorld()!.communities.rsvps.filter(
    (r) => r.eventId === MARGIN_NOTES_EVENT && r.status === 'going',
  ).length;
  await changed(MARGIN_NOTES_EVENT, (e) => ({
    others: { ...e.others, going: e.capacity - there },
  }));
  await setTimeOfDay(minutes(21, 10));
}

async function byTeam() {
  await loadWorld();
  updateWorld((world) => {
    const { part, inbox } = cancelEvent(
      world.communities,
      world.inbox,
      NIGHT_SKETCH_EVENT,
      TEAM,
      'The café asked us to stop it.',
      'one',
      worldNow(world),
    );
    return { communities: part, inbox: inbox ?? world.inbox };
  });
}

/** Zara runs Margin Notes. */
async function asZara() {
  await playAsCustomer(ZARA);
  await setMyVerification({ state: 'approved', verified: true, saysWoman: true });
}

const notVerified = () => setMyVerification({});

export const EVENT_PAGE_SECTIONS: BoardSection[] = [
  {
    title: "An event's page, its other states",
    note: 'Tuesday at 5 pm. For 360 px and the largest text use the phone itself.',
    boards: [
      board('12.6 Event page at a café without a card', none, event(NIGHT_SKETCH_EVENT)),
      board('12.6 Event page: Going, and the question about the name', noAnswer, event()),
      board('12.6 Event page: you run it', asZara, event()),
      board(
        '12.6 Event page: you run it, on now',
        async () => {
          await asZara();
          await setTimeOfDay(minutes(21, 10));
        },
        event(),
      ),
      board('12.6 Event page: loading', () => setConnection('slowFirst'), event()),
      board('12.6 Event page: no internet', () => setConnection('nothingSaved'), event()),
      board('12.7 Event button: on now, no place left', fullAndOn, event()),
      board(
        '12.7 Event button: on now, no walk-ins',
        async () => {
          await noAnswer();
          await changed(MARGIN_NOTES_EVENT, () => ({ walkIns: false }));
          await setTimeOfDay(minutes(21, 10));
        },
        event(),
      ),
      board('12.7 Event button: cancelled by our team', byTeam, event(NIGHT_SKETCH_EVENT)),
      board('12.25 Event page: you are going', none, event()),
    ],
  },
  {
    title: 'Events on the map, a café page and Home, more of them',
    note: 'The first three of the map are with the map. Fernhouse has no punch card.',
    boards: [
      board('5.6 Events on, no place yet', only(MARGIN_NOTES_EVENT, noAnswer), () =>
        explore('events'),
      ),
      board('5.6 Events on, at a café without a card', only(NIGHT_SKETCH_EVENT, none), () =>
        explore('events'),
      ),
      board('5.6 Events on, you run it', only(MARGIN_NOTES_EVENT, asZara), () => explore('events')),
      board(
        '8.14 Café page without a card, walk in',
        async () => {
          await setLocation({ kind: 'cafe', cafeId: FERNHOUSE });
          await setTimeOfDay(minutes(21, 40));
        },
        () => ({
          pathname: '/explore/cafe/[id]',
          params: { id: FERNHOUSE, at: fresh() },
          tab: true,
        }),
      ),
      board(
        '7.36 Home, your event is at a café without a card',
        only(NIGHT_SKETCH_EVENT, async () => {
          await setTimeOfDay(minutes(19));
          await friendsAt('', 0);
          await simCommunities.rsvp(NIGHT_SKETCH_EVENT);
        }),
        () => ({ pathname: '/home', params: { afresh: fresh() }, tab: true }),
      ),
    ],
  },
  {
    title: 'An event for somebody not verified',
    note: 'The same page all day long. A2 to A9 have the other people it shows to.',
    boards: [
      board(
        '12.26 Event page: not verified',
        async () => {
          await noAnswer();
          await notVerified();
        },
        event(),
      ),
      board('12.26 Event page: not verified, with a place', notVerified, event()),
      board(
        '12.26 Event page: not verified, late the same evening',
        async () => {
          await notVerified();
          await setTimeOfDay(minutes(23, 30));
        },
        event(),
      ),
      board(
        '12.26 Event page: a title that names the café',
        notVerified,
        event(NIGHT_SKETCH_EVENT),
      ),
      board('12.26 Event page: on the waitlist', notVerified, event(TUESDAY_BOARDS_EVENT)),
    ],
  },
];
