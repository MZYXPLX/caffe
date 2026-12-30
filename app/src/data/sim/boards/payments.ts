// Paid events (D127). These states are not on the design sheet, so their numbers start with P. Zara of
// Margin Notes set the price. The account and the number are invented and belong to nobody.
import {
  AYESHA,
  BOOK_SWAP_EVENT,
  HINA,
  HIRA,
  MARGIN_NOTES,
  MARGIN_NOTES_EVENT,
} from '../../invented';
import { playAsCustomer, setLocation, setTimeOfDay, skipAhead } from '../actions';
import { simCommunities } from '../communitySource';
import { answerAsOrganisers, refundAsOrganisers, simPayments } from '../paymentSource';
import { loadWorld, updateWorld } from '../store';
import { HOUR_MS } from '../time';
import type { SimPrice } from '../types';
import { setMyVerification } from '../verificationSource';
import { board, fresh, minutes, none, SPOT, type BoardRoute, type BoardSection } from './kit';
import { ZARA } from './organiser';

const PRICE: Omit<SimPrice, 'eventId' | 'setAt'> = {
  rs: 500,
  refundRule: 'until_24h',
  refundText: 'After that you can send a friend in your place.',
  details: { method: 'easypaisa', bank: null, name: 'Zara Example', number: '03000000000' },
  setBy: ZARA,
};

/** The book swap, 9 days away and accepted by Juniper, costs Rs 500; so does tonight's, when asked. */
async function priced(eventId: string = BOOK_SWAP_EVENT) {
  await loadWorld();
  updateWorld(({ communities, payments }) => ({
    communities: {
      ...communities,
      events: communities.events.map((e) =>
        e.id === BOOK_SWAP_EVENT ? { ...e, status: 'confirmed' as const } : e,
      ),
    },
    payments: {
      ...payments,
      allowed: [ZARA],
      prices: [{ ...PRICE, eventId, setAt: communities.startedAt }],
    },
  }));
}

/** Our team stopped Zara from charging: new places are paused. */
const paused = () => updateWorld(({ payments }) => ({ payments: { ...payments, allowed: [] } }));

const proof = (eventId = BOOK_SWAP_EVENT) =>
  simPayments.sendProof(eventId, { uri: null, bytes: null });

async function held() {
  await priced();
  await simCommunities.rsvp(BOOK_SWAP_EVENT);
}
async function sent() {
  await held();
  await proof();
}
const answered = (received: boolean) => async () => {
  await sent();
  await answerAsOrganisers(received);
};
async function refusedTwice() {
  await answered(false)();
  await proof();
  await answerAsOrganisers(false, 'wrong_amount');
}
async function lapsed() {
  await held();
  await skipAhead(24 * HOUR_MS + 60_000);
}

const as = async (userId: string) => {
  await playAsCustomer(userId);
  await setMyVerification({ state: 'approved', verified: true, saysWoman: true });
};
const asZara = async () => {
  await setLocation(SPOT);
  await as(ZARA);
};
const cancelled = async () => {
  await asZara();
  await simCommunities.cancelEvent(BOOK_SWAP_EVENT, 'Juniper closes early that day.', 'one');
};

/** Ayesha's screenshot waits, Hira's arrived, and Hina has only taken a place. */
async function threePeople() {
  await priced();
  await as(HIRA.id);
  await simCommunities.rsvp(BOOK_SWAP_EVENT);
  await proof();
  await answerAsOrganisers(true);
  await as(HINA.id);
  await simCommunities.rsvp(BOOK_SWAP_EVENT);
  await as(AYESHA.id);
  await simCommunities.rsvp(BOOK_SWAP_EVENT);
  await proof();
}

/** At Juniper at 9:10 pm, with no place at tonight's event. */
async function walkingIn() {
  await priced(MARGIN_NOTES_EVENT);
  updateWorld(({ communities }) => ({
    communities: {
      ...communities,
      rsvps: communities.rsvps.filter(
        (r) => !(r.eventId === MARGIN_NOTES_EVENT && r.userId === AYESHA.id),
      ),
    },
  }));
  await setLocation({ kind: 'cafe', cafeId: 'juniper' });
  await setTimeOfDay(minutes(21, 10));
  await simCommunities.walkIn(MARGIN_NOTES_EVENT);
}

const event = (): BoardRoute => ({
  pathname: '/communities/event/[id]',
  params: { id: BOOK_SWAP_EVENT, at: fresh() },
});
const pay =
  (id = BOOK_SWAP_EVENT, params: Record<string, string> = {}) =>
  (): BoardRoute => ({
    pathname: '/communities/pay/[id]',
    params: { id, ...params, at: fresh() },
  });
const organiser =
  (path: string, params: Record<string, string> = { eventId: BOOK_SWAP_EVENT }) =>
  (): BoardRoute => ({
    pathname: `/organiser/[communityId]${path}`,
    params: { communityId: MARGIN_NOTES, ...params, at: fresh() },
  });

const then =
  (...steps: (() => unknown)[]) =>
  async () => {
    for (const step of steps) await step();
  };

export const PAYMENT_SECTIONS: BoardSection[] = [
  {
    title: 'A paid event, the person',
    note: "Not on the design sheet. Margin Notes' book swap costs Rs 500. The organisers' answers are under Paid events, further down.",
    boards: [
      board('P1 Event page with a price', priced, event),
      board('P2 Your payment, a place held', held, pay()),
      board('P3 Your payment, walking in', walkingIn, pay(MARGIN_NOTES_EVENT)),
      board('P4 Your payment, the organisers are looking', sent, pay()),
      board('P5 Your payment, not received', answered(false), pay()),
      board('P6 Your payment, received', answered(true), pay()),
      board('P7 Your payment, not received twice', refusedTwice, pay()),
      board('P8 Your payment, time ran out', lapsed, pay()),
      board('P9 Cancel a paid place', answered(true), pay(BOOK_SWAP_EVENT, { cancel: '1' })),
      board(
        'P10 Your payment, event cancelled',
        then(answered(true), cancelled, () => as(AYESHA.id)),
        pay(),
      ),
      board(
        'P11 Your payment, refunded by the organisers',
        then(answered(true), cancelled, refundAsOrganisers, () => as(AYESHA.id)),
        pay(),
      ),
      board('P12 Event page, a place held', held, event),
      board('P12 Event page, the organisers are looking', sent, event),
      board('P13 Event page, no new paid places', then(priced, paused), event),
    ],
  },
  {
    title: 'A paid event, the organiser',
    note: 'Zara runs Margin Notes, and our team lets her set prices.',
    boards: [
      board(
        'P14 Propose an event with a price',
        then(priced, asZara),
        organiser('/propose', { paid: '1' }),
      ),
      board(
        'P15 Manage an event with payments',
        then(threePeople, asZara),
        organiser('/event/[eventId]'),
      ),
      board('P16 The price of an event', then(priced, asZara), organiser('/event/[eventId]/price')),
      board(
        'P17 The price, not switched on',
        then(none, asZara),
        organiser('/event/[eventId]/price'),
      ),
      board('P18 Payments', then(threePeople, asZara), organiser('/event/[eventId]/payments')),
      board(
        'P19 Payments, event cancelled',
        then(threePeople, cancelled),
        organiser('/event/[eventId]/payments'),
      ),
      board(
        'P20 Payments, a deleted account',
        then(threePeople, forgetPayers, asZara),
        organiser('/event/[eventId]/payments'),
      ),
    ],
  },
];

/** Whoever paid deleted their account: no name and no picture are left. */
function forgetPayers() {
  updateWorld(({ payments }) => ({
    payments: {
      ...payments,
      payments: payments.payments.map((p) => ({ ...p, userId: null, proof: null, oldProof: null })),
    },
  }));
}
