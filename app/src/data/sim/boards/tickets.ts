// Boards of page 11, the guest's ticket: at home, at the door, scanned, and every state without one. With
// them the other places that lead to it: the event's page once you are in (11.3), Home (7.36) and the
// café's page (8.14). Ayesha has a place at the October read at Juniper, tonight 9 to 11 pm. The hosts'
// side is with the hosts' boards.
import {
  AYESHA,
  BOOK_SWAP_EVENT,
  MARGIN_NOTES_EVENT,
  TUESDAY_BOARDS_EVENT,
  WOMENS_READING_EVENT,
} from '../../invented';
import { playSignedOut, setLocation, setTimeOfDay } from '../actions';
import { simCommunities } from '../communitySource';
import { setConnection } from '../connection';
import { worldNow } from '../counter';
import { filmTicket } from '../doorSource';
import { simPayments } from '../paymentSource';
import { currentWorld, loadWorld, updateWorld } from '../store';
import type { CommunitiesPart } from '../types';
import { friendsAt } from './atCafes';
import {
  board as anyBoard,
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

const JUNIPER = 'juniper';

const ticket =
  (id = MARGIN_NOTES_EVENT) =>
  (): BoardRoute => ({ pathname: '/communities/ticket/[id]', params: { id, at: fresh() } });
const event =
  (id = MARGIN_NOTES_EVENT) =>
  (): BoardRoute => ({ pathname: '/communities/event/[id]', params: { id, at: fresh() } });
const home = (): BoardRoute => ({ pathname: '/home', params: { afresh: fresh() }, tab: true });
const cafe = (): BoardRoute => ({
  pathname: '/explore/cafe/[id]',
  params: { id: JUNIPER, at: fresh() },
  tab: true,
});
const mostVisited = (): BoardRoute => ({
  pathname: '/communities/most-visited',
  params: { at: fresh() },
  tab: true,
});

async function change(edit: (part: CommunitiesPart) => Partial<CommunitiesPart>) {
  await loadWorld();
  updateWorld(({ communities }) => ({ communities: { ...communities, ...edit(communities) } }));
}

/** At Juniper at 9:10 pm: the event is on. */
async function there() {
  await setLocation({ kind: 'cafe', cafeId: JUNIPER });
  await setTimeOfDay(minutes(21, 10));
}

const noPlace = () =>
  change((p) => ({
    rsvps: p.rsvps.map((r) =>
      r.eventId === MARGIN_NOTES_EVENT && r.userId === AYESHA.id ? { ...r, userId: 'p:kamran' } : r,
    ),
  }));

/**
 * A host scans the ticket of whoever is on the phone, at the event they have a place at now or next. The
 * preview page has it as a button too, so that one phone can play both. False with no ticket to scan.
 */
export async function hostScans(): Promise<boolean> {
  const world = await loadWorld();
  const me = world.auth.session?.userId;
  const now = worldNow(world);
  const { events, rsvps, attendance } = world.communities;
  const event = events
    .filter(
      (e) =>
        e.status === 'confirmed' &&
        Date.parse(e.endsAt) > now &&
        rsvps.some((r) => r.eventId === e.id && r.userId === me && r.status === 'going') &&
        !attendance.some((a) => a.eventId === e.id && a.userId === me),
    )
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  if (!me || !event) return false;
  await change((p) => ({
    attendance: [
      ...p.attendance,
      {
        eventId: event.id,
        userId: me,
        how: 'scan' as const,
        setBy: ZARA,
        tryId: null,
        at: new Date(now).toISOString(),
      },
    ],
  }));
  return true;
}

async function scanned() {
  await there();
  await hostScans();
}

const calledOff = () =>
  change((p) => ({
    events: p.events.map((e) =>
      e.id === MARGIN_NOTES_EVENT
        ? {
            ...e,
            status: 'cancelled' as const,
            cancelledAt: new Date(worldNow(currentWorld()!)).toISOString(),
            cancelledBy: ZARA,
            cancelReason: null,
          }
        : e,
    ),
  }));

/** The book swap costs Rs 500, and Ayesha holds a place at it. */
async function paid() {
  await change((p) => ({
    events: p.events.map((e) =>
      e.id === BOOK_SWAP_EVENT ? { ...e, status: 'confirmed' as const } : e,
    ),
  }));
  updateWorld(({ payments, communities }) => ({
    payments: {
      ...payments,
      allowed: [ZARA],
      prices: [
        {
          rs: 500,
          refundRule: 'until_24h' as const,
          refundText: '',
          details: {
            method: 'easypaisa' as const,
            bank: null,
            name: 'Zara Example',
            number: '03000000000',
          },
          setBy: ZARA,
          eventId: BOOK_SWAP_EVENT,
          setAt: communities.startedAt,
        },
      ],
    },
  }));
  await simCommunities.rsvp(BOOK_SWAP_EVENT);
}

/** Nobody is out, so the evening's event is first on Home. */
const quiet = (then: () => Promise<unknown>) => async () => {
  await setTimeOfDay(minutes(19));
  await friendsAt('', 0);
  await then();
};

export const TICKET_SECTIONS: BoardSection[] = [
  {
    title: 'Your ticket',
    note: 'The October read at Juniper, tonight 9 to 11 pm. For 11.10 set the text to its largest. The ticket turns into "You\'re in" by itself when a host scans it.',
    boards: [
      board('11.1 Your ticket', none, ticket()),
      board('11.1 Your ticket, at the door', there, ticket()),
      board(
        '11.1 Your ticket, for a film: a new code, then the host scans it',
        async () => {
          await there();
          filmTicket(12_000, 20_000);
        },
        ticket(),
      ),
      board('11.2 Your ticket: you are in', scanned, ticket()),
      board('11.3 Event page: you are in', scanned, event()),
      board('11.9 Your ticket at 360 px wide', none, ticket()),
      board('11.10 Your ticket with the largest text', none, ticket()),
      board('11.1 Your ticket: loading', () => setConnection('slowFirst'), ticket()),
      board(
        '11.1 Your ticket: no internet, none saved',
        () => setConnection('nothingSaved'),
        ticket(),
      ),
      board('11.1 Your ticket: the event is cancelled', calledOff, ticket()),
      board('11.1 Your ticket: your place is gone', noPlace, ticket()),
      board('11.1 Your ticket: the event is over', () => setTimeOfDay(minutes(23, 30)), ticket()),
      board('11.1 Your ticket: on the waitlist', none, ticket(TUESDAY_BOARDS_EVENT)),
      board(
        '11.1 Your ticket: your request waits',
        () => simCommunities.rsvp(WOMENS_READING_EVENT),
        ticket(WOMENS_READING_EVENT),
      ),
      board('11.1 Your ticket: not paid yet', paid, ticket(BOOK_SWAP_EVENT)),
      board(
        '11.1 Your ticket: the hosts look at your payment',
        async () => {
          await paid();
          await simPayments.sendProof(BOOK_SWAP_EVENT, { uri: null, bytes: null });
        },
        ticket(BOOK_SWAP_EVENT),
      ),
      board('11.1 Your ticket: signed out', playSignedOut, ticket()),
    ],
  },
  {
    title: 'The ways to your ticket',
    note: "The event's page is under Events. A walk in at 9:10 pm gives a place and a ticket at once.",
    boards: [
      board('7.36 Home, you are in', quiet(scanned), home),
      board(
        '8.14 Café page, walk in, half an hour before',
        async () => {
          await noPlace();
          await setLocation({ kind: 'cafe', cafeId: JUNIPER });
          await setTimeOfDay(minutes(20, 35));
        },
        cafe,
      ),
    ],
  },
  {
    title: 'Most visited this month',
    note: 'Communities by the guests who came to their events at cafés this month. Nothing of it shows before three communities have had guests.',
    boards: [
      board('12.24 Most visited this month', none, mostVisited),
      board('12.24 Most visited: no internet', () => setConnection('nothingSaved'), mostVisited),
    ],
  },
];
