// Who sees what of an event, women-only events and walk-ins. These states are not on the design sheet,
// so their numbers start with A. Ayesha is on the phone unless the board says so, on the day of
// Margin Notes' October read at Juniper, 9 to 11 pm.
import {
  AYESHA,
  HIRA,
  MARGIN_NOTES,
  MARGIN_NOTES_EVENT,
  WOMENS_READING_EVENT,
} from '../../invented';
import { playAsCustomer, playSignedOut, setLocation, setTimeOfDay } from '../actions';
import { simCommunities } from '../communitySource';
import { loadWorld, updateWorld } from '../store';
import type { SimVerification } from '../types';
import { setMyVerification } from '../verificationSource';
import {
  board,
  explore,
  fresh,
  minutes,
  none,
  SPOT,
  type BoardRoute,
  type BoardSection,
} from './kit';
import { ZARA } from './organiser';

const JUNIPER = 'juniper';
const VERIFIED: Partial<SimVerification> = { state: 'approved', verified: true, saysWoman: true };
const WAITING: Partial<SimVerification> = { state: 'waiting', saysWoman: true };

const event =
  (id = MARGIN_NOTES_EVENT) =>
  (): BoardRoute => ({
    pathname: '/communities/event/[id]',
    params: { id, at: fresh() },
  });
const cafe = (): BoardRoute => ({
  pathname: '/explore/cafe/[id]',
  params: { id: JUNIPER, at: fresh() },
  tab: true,
});
const manage =
  (path = '') =>
  (): BoardRoute => ({
    pathname: `/organiser/[communityId]/event/[eventId]${path}`,
    params: { communityId: MARGIN_NOTES, eventId: MARGIN_NOTES_EVENT, at: fresh() },
  });

/** Ayesha has no place tonight: Kamran has hers, so the count stays. */
async function noPlace() {
  await loadWorld();
  updateWorld(({ communities }) => ({
    communities: {
      ...communities,
      rsvps: communities.rsvps.map((r) =>
        r.eventId === MARGIN_NOTES_EVENT && r.userId === AYESHA.id
          ? { ...r, userId: 'p:kamran' }
          : r,
      ),
    },
  }));
}

const stands =
  (change: Partial<SimVerification>, place = false) =>
  async () => {
    if (!place) await noPlace();
    await setMyVerification(change);
  };

/** At Juniper at 9:10 pm, with no place at the event that is on there. */
async function atJuniper() {
  await noPlace();
  await setLocation({ kind: 'cafe', cafeId: JUNIPER });
  await setTimeOfDay(minutes(21, 10));
}

/** Zara, who runs Margin Notes, before our team has checked her. */
async function uncheckedOrganiser() {
  await setLocation(SPOT);
  await playAsCustomer(ZARA);
  await setMyVerification({});
}

export const EVENT_ACCESS_SECTIONS: BoardSection[] = [
  {
    title: 'Who sees an event',
    note: 'Not on the design sheet. "How you stand", under The world, switches the person on the phone at any time.',
    boards: [
      board('A1 Event link, not verified', stands({}), event()),
      board('A2 Event link, waiting for our team', stands(WAITING), event()),
      board('A3 Event page, not verified and holding a place', stands({}, true), event()),
      board('A4 Event link, signed out', playSignedOut, event()),
      board('A5 Communities tab, not verified', stands({}), () => ({
        pathname: '/communities',
        params: { at: fresh() },
        tab: true,
      })),
      board('A6 Community page, not verified', stands({}), () => ({
        pathname: '/communities/[id]',
        params: { id: MARGIN_NOTES, at: fresh() },
        tab: true,
      })),
      board('A7 Explore, not verified: no events', stands({}), () => explore('events')),
      board('A8 Women-only event, a verified woman', none, event(WOMENS_READING_EVENT)),
      board(
        'A9 Women-only event, anybody else',
        stands({ ...VERIFIED, saysWoman: false }),
        event(WOMENS_READING_EVENT),
      ),
    ],
  },
  {
    title: 'Walk-ins and the organiser',
    note: "Tonight at Juniper, 9:10 pm: Margin Notes' October read is on, with room and walk-ins welcome.",
    boards: [
      board('A10 Café page, walk in', atJuniper, cafe),
      board('A11 Event page, walk in', atJuniper, event()),
      board(
        'A12 Event page, walked in',
        async () => {
          await atJuniper();
          await simCommunities.walkIn(MARGIN_NOTES_EVENT);
        },
        event(),
      ),
      board(
        'A13 The organiser reads who is walking in',
        async () => {
          await atJuniper();
          await playAsCustomer(HIRA.id);
          await simCommunities.walkIn(MARGIN_NOTES_EVENT);
          await playAsCustomer(ZARA);
        },
        () => ({ pathname: '/notifications', params: { at: fresh() } }),
      ),
      board('A14 Manage an event, organiser not verified', uncheckedOrganiser, manage()),
      board('A15 Change an event, organiser not verified', uncheckedOrganiser, manage('/change')),
    ],
  },
];
