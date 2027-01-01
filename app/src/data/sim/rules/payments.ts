// Paid events, simulated (D127, docs/contracts/paid-events.md): plain functions over the world.
// - A place at an event with a price is held while the person pays the organisers outside the app: 24
//   hours, 12 from the waitlist, 10 minutes while the event is on, and never past the start.
// - They send one picture. The place stays held while the organisers look, and from an hour before the
//   start it is a place. After one "Not received" one more picture can be sent, for 12 hours.
// - Commotion holds no money: a payment is what both sides said, and a refund is owed by the organisers.
// ./communities knows places only. `withPayments` follows each change there with what it means for
// payments, and `settled` does what falls due with time.
import type {
  EventPayment,
  EventPayments,
  EventPrice,
  HoldKind,
  HostPayment,
  MyPayment,
  NotReceivedReason,
  PaymentEnd,
  PaymentProblem,
  PaymentState,
  PaymentsWaiting,
  PriceTerms,
  Refund,
} from '../../types/payments';
import { NOTE_OF_ANSWER_MAX, PAYMENT_REPORT_MAX } from '../../types/payments';
import { termsProblem } from '../../paymentTerms';
import { HOUR_MS, MINUTE_MS } from '../time';
import type {
  CommunitiesPart,
  InboxPart,
  PaymentsPart,
  SimCommunityEvent,
  SimPayment,
  SimPrice,
  SimRsvp,
  World,
} from '../types';
import {
  attendanceAt,
  eventOf,
  eventState,
  goingCount,
  isOrganiser,
  manageLink,
  moveUp,
  personName,
  placesLeft,
  rsvpOf,
  SCAN_FROM_MS,
} from './communities';
import { sendPush } from './inbox';
import { apart } from './pages';

/** From this long before the start a picture nobody answered counts as a place. */
export const SILENT_YES_MS = HOUR_MS;
const SHORT_HOLD_MS = 10 * MINUTE_MS;
const LONG_HOLD_MS = 24 * HOUR_MS;
const WAITLIST_HOLD_MS = 12 * HOUR_MS;
const AGAIN_MS = 12 * HOUR_MS;
const HOLDS_WITHOUT_PROOF = 3;
const HELD_AT_ONCE = 3;
const NOT_RECEIVED_STOPS = 2;

const iso = (ms: number) => new Date(ms).toISOString();
const msOf = (at: string) => Date.parse(at);

type Parts = Pick<World, 'communities' | 'payments' | 'inbox'>;
type Changed<T = object> = {
  patch: Parts | null;
  result: ({ ok: true } & T) | { ok: false; reason: string };
};
const refuse = (reason: string) => ({ patch: null, result: { ok: false as const, reason } });

// ---------------------------------------------------------------------------------------------
// What there is

const priceRow = (part: PaymentsPart, eventId: string) =>
  part.prices.find((p) => p.eventId === eventId);

/** Whether new paid places can be taken: whoever set the details still runs it and may charge. */
function taking(world: Parts, event: SimCommunityEvent, price: SimPrice): boolean {
  return (
    world.payments.allowed.includes(price.setBy) &&
    isOrganiser(world.communities, event.communityId, price.setBy)
  );
}

export function priceOf(world: Parts, event: SimCommunityEvent): EventPrice | null {
  const price = priceRow(world.payments, event.id);
  if (!price) return null;
  const { rs, refundRule, refundText } = price;
  return { rs, refundRule, refundText, taking: taking(world, event, price) };
}

const openPayment = (part: PaymentsPart, eventId: string, userId: string) =>
  part.payments.find((p) => p.eventId === eventId && p.userId === userId && p.ended === null);

const newest = (part: PaymentsPart, eventId: string, userId: string) =>
  part.payments.filter((p) => p.eventId === eventId && p.userId === userId).at(-1);

function placeOf(world: Parts, p: SimPayment): EventPayment['place'] {
  if (p.ended) return 'gone';
  const row = p.userId ? rsvpOf(world.communities, p.eventId, p.userId) : undefined;
  return row?.status === 'going' ? 'going' : 'held';
}

/** The countdown runs on the phone's clock, and the world's can stand elsewhere. */
const holdTime = (until: string | null, now: number) => ({
  until,
  deadline: until ? Math.round((Date.now() + msOf(until) - now) / 1000) * 1000 : null,
});

export function paymentAt(
  world: Parts,
  eventId: string,
  userId: string | null,
  now: number,
): EventPayment | null {
  const p = userId ? newest(world.payments, eventId, userId) : undefined;
  if (!p) return null;
  return {
    id: p.id,
    state: p.state,
    place: placeOf(world, p),
    rs: p.rs,
    ...holdTime(p.until, now),
  };
}

/** Where a picture is shown from; null where only its place can be drawn. */
type PictureOf = (name: string) => string | null;
const pictureOf = (name: string | null, uri: PictureOf) => (name ? { uri: uri(name) } : null);

export function myPaymentOf(
  world: World,
  eventId: string,
  userId: string,
  now: number,
  uri: PictureOf,
): MyPayment | null {
  const p = newest(world.payments, eventId, userId);
  const event = eventOf(world.communities, eventId);
  const short = paymentAt(world, eventId, userId, now);
  if (!p || !event || !short) return null;
  const price = priceRow(world.payments, eventId);
  const takes = price ? taking(world, event, price) : false;
  const shows = p.ended === null && now < msOf(event.endsAt) && (p.proof !== null || takes);
  return {
    ...short,
    eventId,
    refundRule: p.refundRule,
    refundText: p.refundText,
    details: shows ? p.details : null,
    taking: takes,
    changed: p.changed,
    proof: pictureOf(p.proof, uri),
    proofAt: p.proofAt,
    answers: p.answers.map(({ received, reason, note, at }) => ({ received, reason, note, at })),
    ended: p.ended,
    refund: p.refund,
    event: {
      title: event.title,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      day: event.startsAt.slice(0, 10),
    },
  };
}

/** A host and a guest who blocked each other: the payment says who it is no more than the door does. */
const NOT_NAMED = { id: null, name: 'Guest with a ticket', picture: null };

/** Those waiting for an answer first, then the newest. */
export function eventPaymentsOf(
  world: World,
  eventId: string,
  userId: string,
  now: number,
  uri: PictureOf,
): EventPayments | null {
  const event = eventOf(world.communities, eventId);
  if (!event || !isOrganiser(world.communities, event.communityId, userId)) return null;
  const rows = world.payments.payments.filter((p) => p.eventId === eventId);
  const inSight = rows.filter((p) => p.proof !== null || p.ended === null).reverse();
  const waits = inSight.filter((p) => p.state === 'sent');
  const price = priceRow(world.payments, eventId);
  const payments = [...waits, ...inSight.filter((p) => p.state !== 'sent')].map(
    (p): HostPayment => ({
      id: p.id,
      person:
        p.userId === null
          ? null
          : apart(world, userId, p.userId)
            ? NOT_NAMED
            : {
                id: p.userId,
                name: personName(world, p.userId).split(' ')[0]!,
                picture: null,
              },
      state: p.state,
      place: placeOf(world, p),
      rs: p.rs,
      hold: p.hold,
      ...holdTime(p.until, now),
      proof: pictureOf(p.proof, uri),
      proofAt: p.proofAt,
      oldProof: pictureOf(p.oldProof, uri),
      answers: p.answers,
      ended: p.ended,
      refund: p.refund,
      refundRule: p.refundRule,
      changed: p.changed,
      checkedIn:
        p.userId !== null &&
        !apart(world, userId, p.userId) &&
        attendanceAt(world.communities, eventId, p.userId) !== undefined,
    }),
  );
  const paid = new Set(inSight.map((p) => p.userId));
  return {
    event: {
      id: event.id,
      title: event.title,
      startsAt: event.startsAt,
      status: eventState(event, now),
    },
    terms: price
      ? {
          rs: price.rs,
          refundRule: price.refundRule,
          refundText: price.refundText,
          details: price.details,
          setBy: personName(world, price.setBy).split(' ')[0]!,
          setAt: price.setAt,
          taking: taking(world, event, price),
        }
      : null,
    counts: {
      holding: payments.filter((p) => p.place !== 'gone' && p.proof === null).length,
      waiting: waits.length,
      received: payments.filter((p) => p.state === 'received').length,
      refundsOwed: payments.filter((p) => isOwed(p.refund)).length,
    },
    payments,
    // Who came without a proof.
    walkIns: world.communities.attendance
      .filter((a) => a.eventId === eventId && !paid.has(a.userId))
      .filter((a) => !isOrganiser(world.communities, event.communityId, a.userId))
      .map((a) => {
        const hidden = apart(world, userId, a.userId);
        const name = hidden ? NOT_NAMED.name : personName(world, a.userId).split(' ')[0]!;
        return { name, at: a.at, checkedIn: !hidden };
      }),
  };
}

const isOwed = (refund: Refund | null) => refund?.state === 'owed' || refund?.state === 'reported';

export function paymentsWaitingOf(world: World, userId: string): PaymentsWaiting[] {
  return world.communities.events
    .filter((e) => isOrganiser(world.communities, e.communityId, userId))
    .map((e) => {
      const rows = world.payments.payments.filter((p) => p.eventId === e.id);
      return {
        eventId: e.id,
        communityId: e.communityId,
        waiting: rows.filter((p) => p.state === 'sent').length,
        refundsOwed: rows.filter((p) => isOwed(p.refund)).length,
      };
    })
    .filter((row) => row.waiting + row.refundsOwed > 0);
}

// ---------------------------------------------------------------------------------------------
// Changing one thing

const withPayment = (part: PaymentsPart, next: SimPayment): PaymentsPart => ({
  ...part,
  payments: part.payments.map((p) => (p.id === next.id ? next : p)),
});

const withRow = (
  part: CommunitiesPart,
  eventId: string,
  userId: string,
  change: Partial<SimRsvp>,
): CommunitiesPart => ({
  ...part,
  rsvps: part.rsvps.map((r) =>
    r.eventId === eventId && r.userId === userId ? { ...r, ...change } : r,
  ),
});

const payLink = (eventId: string) => `/communities/pay/${eventId}`;
const listLink = (event: SimCommunityEvent) =>
  `${manageLink(event.communityId, event.id)}/payments`;

const tell = (
  inbox: InboxPart,
  userId: string | null,
  event: SimCommunityEvent,
  title: string,
  words: string,
  now: number,
): InboxPart =>
  userId
    ? sendPush(
        inbox,
        {
          userId,
          kind: 'payment',
          title,
          body: `${event.title}. ${words}`,
          link: payLink(event.id),
          about: event.id,
        },
        now,
      )
    : inbox;

const tellHosts = (
  world: Parts,
  event: SimCommunityEvent,
  title: string,
  words: string,
  now: number,
): InboxPart =>
  world.communities.roles
    .filter((r) => r.communityId === event.communityId)
    .reduce(
      (box, { userId }) =>
        sendPush(
          box,
          {
            userId,
            kind: 'hosting',
            title,
            body: `${event.title}. ${words}`,
            link: listLink(event),
            about: event.id,
          },
          now,
        ),
      world.inbox,
    );

/** The long holds end at the start if that is sooner, and no hold is shorter than 10 minutes. */
function holdUntil(hold: HoldKind, event: SimCommunityEvent, now: number): string {
  const start = msOf(event.startsAt);
  if (hold === 'walk_in' || now >= start - SCAN_FROM_MS) return iso(now + SHORT_HOLD_MS);
  const long = hold === 'waitlist' ? WAITLIST_HOLD_MS : LONG_HOLD_MS;
  return iso(Math.max(now + SHORT_HOLD_MS, Math.min(now + long, start)));
}

function hold(
  part: PaymentsPart,
  event: SimCommunityEvent,
  price: SimPrice,
  userId: string,
  kind: HoldKind,
  now: number,
): PaymentsPart {
  const seq = part.seq + 1;
  const { rs, refundRule, refundText, details } = price;
  const made: SimPayment = {
    id: `pay${seq}`,
    eventId: event.id,
    userId,
    state: 'holding',
    hold: kind,
    heldAt: iso(now),
    until: holdUntil(kind, event, now),
    rs,
    refundRule,
    refundText,
    details,
    changed: false,
    proof: null,
    proofAt: null,
    oldProof: null,
    answers: [],
    ended: null,
    endedAt: null,
    refund: null,
  };
  return { ...part, seq, payments: [...part.payments, made] };
}

const RULE_HOURS = { until_48h: 48, until_24h: 24, until_start: 0 } as const;

/** What the rule they accepted gives at this moment. */
function refundAtCancel(p: SimPayment, event: SimCommunityEvent, now: number): Refund {
  if (p.changed) return { state: 'owed', why: 'event_changed', markedAt: null };
  const inTime =
    p.refundRule !== 'none' && now <= msOf(event.startsAt) - RULE_HOURS[p.refundRule] * HOUR_MS;
  return { state: inTime ? 'owed' : 'not_owed', why: 'rule', markedAt: null };
}

function closed(p: SimPayment, event: SimCommunityEvent, ended: PaymentEnd, now: number) {
  const refused = p.answers.at(-1)?.received === false && p.state !== 'sent';
  const refund =
    p.proof === null || refused || ended === 'not_received'
      ? null
      : ended === 'event_cancelled'
        ? ({ state: 'owed', why: 'event_cancelled', markedAt: null } as const)
        : refundAtCancel(p, event, now);
  const state: PaymentState =
    ended === 'lapsed'
      ? p.state === 'again'
        ? 'not_received'
        : 'lapsed'
      : p.state === 'holding'
        ? 'released'
        : p.state;
  return { ...p, state, until: null, ended, endedAt: iso(now), refund };
}

// ---------------------------------------------------------------------------------------------
// Following what happens to places

/** Pushes of this change to somebody, about an event: the free event's words. */
function without(
  before: InboxPart,
  after: InboxPart,
  drop: (push: InboxPart['pushes'][number]) => boolean,
) {
  const known = new Set(before.pushes.map((p) => p.id));
  return { ...after, pushes: after.pushes.filter((p) => known.has(p.id) || !drop(p)) };
}

/**
 * What a change in ./communities means for payments: a new place at an event with a price is held, a
 * place given up ends its payment, and a cancelled or moved event says what is owed.
 */
export function withPayments(
  world: World,
  after: { communities: CommunitiesPart; inbox?: InboxPart },
  now: number,
): Parts {
  let next: Parts = {
    communities: after.communities,
    inbox: after.inbox ?? world.inbox,
    payments: world.payments,
  };
  const involved = after.communities.events.filter(
    (e) =>
      priceRow(world.payments, e.id) !== undefined ||
      world.payments.payments.some((p) => p.eventId === e.id),
  );
  for (const event of involved) {
    const was = eventOf(world.communities, event.id);
    const price = priceRow(next.payments, event.id);
    for (const row of after.communities.rsvps.filter((r) => r.eventId === event.id)) {
      const before = rsvpOf(world.communities, event.id, row.userId);
      const open = openPayment(next.payments, event.id, row.userId);
      const isNew = row.status === 'going' && before?.status !== 'going';
      if (
        isNew &&
        price &&
        !open &&
        !isOrganiser(next.communities, event.communityId, row.userId)
      ) {
        const kind: HoldKind = row.walkIn
          ? 'walk_in'
          : before?.status === 'waitlist'
            ? 'waitlist'
            : before?.status === 'pending'
              ? 'early'
              : 'tap';
        const quiet = without(
          world.inbox,
          next.inbox,
          (p) =>
            (p.userId === row.userId && p.link === `/communities/event/${event.id}`) ||
            (p.kind === 'walk_in' && p.personId === row.userId),
        );
        if (kind === 'waitlist' && !taking(next, event, price)) {
          // The waitlist waits while nobody can be paid.
          next = {
            ...next,
            inbox: quiet,
            communities: withRow(next.communities, event.id, row.userId, before!),
          };
          continue;
        }
        const payments = hold(next.payments, event, price, row.userId, kind, now);
        const inbox =
          kind === 'waitlist' || kind === 'early'
            ? tell(
                quiet,
                row.userId,
                event,
                'A place is held for you',
                'Pay the organisers before the time runs out to keep it.',
                now,
              )
            : quiet;
        next = {
          payments,
          inbox,
          communities: withRow(next.communities, event.id, row.userId, { status: 'held' }),
        };
      } else if (row.status === 'cancelled' && before?.status !== 'cancelled' && open) {
        const ended = closed(open, event, 'cancelled', now);
        next = { ...next, payments: withPayment(next.payments, ended) };
        if (ended.refund?.state === 'owed') {
          next = {
            ...next,
            inbox: tellHosts(next, event, 'A refund is owed', 'Somebody gave up a place.', now),
          };
        }
      }
    }
    const stillOpen = next.payments.payments.filter((p) => p.eventId === event.id && !p.ended);
    if (event.status === 'cancelled' && was?.status !== 'cancelled') {
      for (const p of stillOpen) {
        next = {
          ...next,
          payments: withPayment(next.payments, closed(p, event, 'event_cancelled', now)),
        };
      }
      const owed = next.payments.payments.filter((p) => p.eventId === event.id && isOwed(p.refund));
      if (owed.length > 0) {
        const people = owed.length === 1 ? '1 person' : `${owed.length} people`;
        next = {
          ...next,
          inbox: tellHosts(next, event, 'Refunds to make', `You owe ${people} a refund.`, now),
        };
      }
    } else if (was && (was.startsAt !== event.startsAt || was.cafeId !== event.cafeId)) {
      for (const p of stillOpen) {
        next = {
          ...next,
          payments: withPayment(next.payments, { ...p, changed: true }),
          inbox: tell(
            next.inbox,
            p.userId,
            event,
            'The time or café changed',
            'If you cancel now, the organisers owe you a full refund.',
            now,
          ),
        };
      }
    }
  }
  return next;
}

/** What fell due: a hold ran out, or the organisers have said nothing until an hour before. */
export function settled(world: World, now: number): Parts | null {
  let next: World = world;
  for (const p of world.payments.payments) {
    if (p.ended || !p.userId) continue;
    const event = eventOf(next.communities, p.eventId);
    const row = rsvpOf(next.communities, p.eventId, p.userId);
    if (!event || row?.status !== 'held') continue;
    const price = priceRow(next.payments, event.id);
    if (p.state === 'sent') {
      if (now >= msOf(event.startsAt) - SILENT_YES_MS) {
        next = { ...next, communities: withRow(next.communities, event.id, p.userId, going(p)) };
      }
    } else if (p.until && now >= msOf(p.until) && price && taking(next, event, price)) {
      const lost: World = {
        ...next,
        payments: withPayment(next.payments, closed(p, event, 'lapsed', now)),
        communities: withRow(next.communities, event.id, p.userId, { status: 'cancelled' }),
        inbox: tell(next.inbox, p.userId, event, 'Your time ran out', 'The place went back.', now),
      };
      next = { ...lost, ...placesMoved(lost, event, now) };
    }
  }
  if (next === world) return null;
  const { communities, payments, inbox } = next;
  return { communities, payments, inbox };
}

const going = (p: SimPayment): Partial<SimRsvp> => ({
  status: 'going',
  walkIn: p.hold === 'walk_in',
});

/** The waitlist moves up after a place went back. */
function placesMoved(world: World, event: SimCommunityEvent, now: number): Parts {
  if (now >= msOf(event.startsAt)) return world;
  const { part, inbox } = moveUp(world.communities, world.inbox, event, now);
  return withPayments(world, { communities: part, inbox }, now);
}

// ---------------------------------------------------------------------------------------------
// The person

/** Two "Not received" that nobody took back, at one event or at two. */
function stoppedFromPaying(part: PaymentsPart, userId: string): boolean {
  const said = part.payments
    .filter((p) => p.userId === userId && p.state !== 'received')
    .flatMap((p) => p.answers.filter((a) => !a.received));
  return said.length >= NOT_RECEIVED_STOPS;
}

/** Why no place is held for this person at an event with a price, or null. */
export function holdRefusal(
  world: World,
  event: SimCommunityEvent | undefined,
  userId: string,
): string | null {
  const price = event && priceRow(world.payments, event.id);
  if (!event || !price || isOrganiser(world.communities, event.communityId, userId)) return null;
  if (openPayment(world.payments, event.id, userId)) return null;
  if (stoppedFromPaying(world.payments, userId)) return 'stopped';
  if (event.approval || placesLeft(world.communities, event) === 0) return null;
  if (!taking(world, event, price)) return 'paused';
  const mine = world.payments.payments.filter((p) => p.userId === userId);
  const gaveUp = mine.filter(
    (p) =>
      p.eventId === event.id && p.ended && !p.proof && (p.hold === 'tap' || p.hold === 'walk_in'),
  );
  if (gaveUp.length >= HOLDS_WITHOUT_PROOF) return 'hold_limit';
  const unpaid = mine.filter((p) => !p.ended && p.state === 'holding');
  return unpaid.length >= HELD_AT_ONCE ? 'too_many_held' : null;
}

export function sendProof(
  world: World,
  eventId: string,
  userId: string,
  proof: string,
  now: number,
): Changed {
  const p = openPayment(world.payments, eventId, userId);
  const event = eventOf(world.communities, eventId);
  const mayStill = p && (p.state === 'holding' || p.state === 'again') && p.until;
  if (!event || !mayStill || now >= msOf(p.until!)) return refuse('no_hold');
  const next: Parts = {
    ...world,
    payments: withPayment(world.payments, {
      ...p,
      state: 'sent',
      until: null,
      proof,
      proofAt: iso(now),
      oldProof: p.proof,
    }),
  };
  const told = tellHosts(next, event, 'A payment to look at', 'Say if it arrived.', now);
  if (p.hold !== 'walk_in') {
    return { patch: { ...parts(next), inbox: told }, result: { ok: true } };
  }
  // From home while it is on: theirs with the picture, and the organisers hear who walks in.
  const name = personName(world, userId).split(' ')[0]!;
  return {
    patch: {
      payments: next.payments,
      communities: withRow(next.communities, eventId, userId, going(p)),
      inbox: world.communities.roles
        .filter((r) => r.communityId === event.communityId && r.userId !== userId)
        .reduce(
          (box, r) =>
            sendPush(
              box,
              {
                userId: r.userId,
                kind: 'walk_in',
                title: `${name} is walking in`,
                body: `${event.title}.`,
                link: manageLink(event.communityId, eventId),
              },
              now,
            ),
          told,
        ),
    },
    result: { ok: true },
  };
}

const parts = ({ communities, payments, inbox }: Parts): Parts => ({
  communities,
  payments,
  inbox,
});

export function confirmRefund(world: World, paymentId: string, userId: string): Changed {
  const p = world.payments.payments.find((one) => one.id === paymentId && one.userId === userId);
  if (!p) return refuse('not_found');
  if (!p.refund || !['owed', 'marked', 'reported'].includes(p.refund.state)) {
    return refuse('no_refund');
  }
  const refund = { ...p.refund, state: 'confirmed' as const };
  return {
    patch: { ...parts(world), payments: withPayment(world.payments, { ...p, refund }) },
    result: { ok: true },
  };
}

export function reportPayment(
  world: World,
  paymentId: string,
  userId: string,
  problem: PaymentProblem,
  note: string,
  now: number,
): Changed {
  const p = world.payments.payments.find((one) => one.id === paymentId);
  const event = p && eventOf(world.communities, p.eventId);
  if (!p || !event) return refuse('not_found');
  const host = isOrganiser(world.communities, event.communityId, userId);
  if (p.userId !== userId && !host) return refuse('not_found');
  if (note.trim().length > PAYMENT_REPORT_MAX) return refuse('note');
  const refund =
    problem === 'no_refund' && p.refund ? { ...p.refund, state: 'reported' as const } : p.refund;
  const payments = withPayment(world.payments, { ...p, refund });
  const report = { paymentId, userId, problem, note: note.trim(), at: iso(now) };
  return {
    patch: { ...parts(world), payments: { ...payments, reports: [...payments.reports, report] } },
    result: { ok: true },
  };
}

// ---------------------------------------------------------------------------------------------
// The organisers

/** This event, and with `wholeRun` those of its run that are still to come. */
function runOf(world: World, event: SimCommunityEvent, wholeRun: boolean, now: number) {
  return world.communities.events.filter(
    (e) =>
      e.id === event.id ||
      (wholeRun &&
        event.seriesId !== null &&
        e.seriesId === event.seriesId &&
        msOf(e.startsAt) > msOf(event.startsAt) &&
        ['requested', 'confirmed'].includes(eventState(e, now))),
  );
}

export function setPrice(
  world: World,
  eventId: string,
  userId: string,
  terms: PriceTerms,
  wholeRun: boolean,
  now: number,
): Changed<{ held: number }> {
  const event = eventOf(world.communities, eventId);
  if (!event) return refuse('not_found');
  if (!isOrganiser(world.communities, event.communityId, userId)) return refuse('not_organiser');
  if (!world.payments.allowed.includes(userId)) return refuse('not_approved');
  if (!['requested', 'confirmed'].includes(eventState(event, now))) return refuse('not_open');
  if (now >= msOf(event.startsAt)) return refuse('started');
  const problem = termsProblem(terms);
  if (problem) return refuse(problem);
  const events = runOf(world, event, wholeRun, now);
  const soon = events.some(
    (e) =>
      !priceRow(world.payments, e.id) &&
      goingCount(world.communities, e) > 0 &&
      msOf(e.startsAt) - now < 24 * HOUR_MS,
  );
  if (soon) return refuse('too_late');
  let next: Parts = parts(world);
  let held = 0;
  for (const one of events) {
    const first = !priceRow(world.payments, one.id);
    const price: SimPrice = { eventId: one.id, ...terms, setBy: userId, setAt: iso(now) };
    next = {
      ...next,
      payments: {
        ...next.payments,
        prices: [...next.payments.prices.filter((p) => p.eventId !== one.id), price],
      },
    };
    if (!first) continue;
    // Whoever was going to a free event has the time of a new place to pay.
    for (const row of world.communities.rsvps) {
      if (row.eventId !== one.id || row.status !== 'going') continue;
      if (isOrganiser(world.communities, one.communityId, row.userId)) continue;
      held += 1;
      next = {
        payments: hold(next.payments, one, price, row.userId, 'early', now),
        communities: withRow(next.communities, one.id, row.userId, { status: 'held' }),
        inbox: tell(
          next.inbox,
          row.userId,
          one,
          'This event has a price now',
          'Your place is held while you pay the organisers.',
          now,
        ),
      };
    }
  }
  return { patch: next, result: { ok: true, held } };
}

export function clearPrice(
  world: World,
  eventId: string,
  userId: string,
  wholeRun: boolean,
  now: number,
): Changed {
  const event = eventOf(world.communities, eventId);
  if (!event) return refuse('not_found');
  if (!isOrganiser(world.communities, event.communityId, userId)) return refuse('not_organiser');
  const ids = new Set(runOf(world, event, wholeRun, now).map((e) => e.id));
  return {
    patch: {
      inbox: world.inbox,
      payments: {
        ...world.payments,
        prices: world.payments.prices.filter((p) => !ids.has(p.eventId)),
        // A hold nobody paid for is no payment any more.
        payments: world.payments.payments.filter(
          (p) => !(ids.has(p.eventId) && p.proof === null && !p.ended),
        ),
      },
      communities: {
        ...world.communities,
        rsvps: world.communities.rsvps.map((r) =>
          ids.has(r.eventId) && r.status === 'held' ? { ...r, status: 'going' } : r,
        ),
      },
    },
    result: { ok: true },
  };
}

export function answerPayment(
  world: World,
  paymentId: string,
  userId: string,
  answer: { received: boolean; reason: NotReceivedReason | null; note: string },
  now: number,
): Changed {
  const p = world.payments.payments.find((one) => one.id === paymentId);
  const event = p && eventOf(world.communities, p.eventId);
  if (!p || !event) return refuse('not_found');
  if (!isOrganiser(world.communities, event.communityId, userId)) return refuse('not_organiser');
  if (['holding', 'lapsed', 'released'].includes(p.state)) return refuse('no_proof');
  if (p.state === 'received') return refuse('received');
  if (!answer.received && p.state !== 'sent') return refuse('same');
  if (!answer.received && !answer.reason) return refuse('reason');
  if (answer.note.length > NOTE_OF_ANSWER_MAX || (answer.reason === 'other' && !answer.note)) {
    return refuse('note');
  }
  const before = p.answers.filter((a) => !a.received).length;
  const answers = [...p.answers, { ...answer, by: personName(world, userId), at: iso(now) }];
  const started = now >= msOf(event.startsAt);
  const say = (inbox: InboxPart, title: string, words: string) =>
    tell(inbox, p.userId, event, title, words, now);

  if (answer.received) {
    const room = placesLeft(world.communities, event) > 0 && !started;
    const back = p.ended === 'not_received' && room;
    const refund: Refund | null =
      p.ended === 'not_received' && !room
        ? { state: 'owed', why: 'no_place', markedAt: null }
        : p.refund;
    const next: SimPayment = {
      ...p,
      state: 'received',
      until: null,
      answers,
      refund,
      ...(back ? { ended: null, endedAt: null } : {}),
    };
    const has = p.userId !== null && next.ended === null;
    return {
      patch: {
        payments: withPayment(world.payments, next),
        communities: has
          ? withRow(world.communities, event.id, p.userId!, going(p))
          : world.communities,
        inbox: say(
          world.inbox,
          'The organisers say it arrived',
          has ? 'You are going.' : 'Open the app to read what happens now.',
        ),
      },
      result: { ok: true },
    };
  }
  // From 30 minutes before the start, when the first ticket can be scanned, and on an event that became
  // free, it is only written down, about everybody: it takes no place.
  const early =
    event.status === 'confirmed' &&
    priceRow(world.payments, event.id) !== undefined &&
    now < msOf(event.startsAt) - SCAN_FROM_MS;
  if (p.ended || !early) {
    const payments = withPayment(world.payments, { ...p, state: 'not_received', answers });
    return { patch: { ...parts(world), payments }, result: { ok: true } };
  }
  if (before === 0) {
    const until = iso(
      Math.max(now + SHORT_HOLD_MS, Math.min(now + AGAIN_MS, msOf(event.startsAt))),
    );
    return {
      patch: {
        payments: withPayment(world.payments, { ...p, state: 'again', until, answers }),
        communities: p.userId
          ? withRow(world.communities, event.id, p.userId, { status: 'held' })
          : world.communities,
        inbox: say(
          world.inbox,
          'The organisers say it did not arrive',
          'You can send one more picture.',
        ),
      },
      result: { ok: true },
    };
  }
  const gone = closed({ ...p, state: 'not_received', answers }, event, 'not_received', now);
  const lost: World = {
    ...world,
    payments: withPayment(world.payments, gone),
    communities: p.userId
      ? withRow(world.communities, event.id, p.userId, { status: 'cancelled' })
      : world.communities,
    inbox: say(world.inbox, 'The organisers say it did not arrive', 'Your place went back.'),
  };
  return { patch: parts(placesMoved(lost, event, now)), result: { ok: true } };
}

export function markRefunded(
  world: World,
  paymentId: string,
  userId: string,
  now: number,
): Changed {
  const p = world.payments.payments.find((one) => one.id === paymentId);
  const event = p && eventOf(world.communities, p.eventId);
  if (!p || !event) return refuse('not_found');
  if (!isOrganiser(world.communities, event.communityId, userId)) return refuse('not_organiser');
  const may = p.refund
    ? ['owed', 'not_owed', 'reported'].includes(p.refund.state)
    : p.state === 'received';
  if (!may) return refuse('no_refund');
  const refund: Refund = { state: 'marked', why: p.refund?.why ?? null, markedAt: iso(now) };
  return {
    patch: {
      ...parts(world),
      payments: withPayment(world.payments, { ...p, refund }),
      inbox: tell(
        world.inbox,
        p.userId,
        event,
        'The organisers say you were refunded',
        'Look if it arrived, and say so in the app.',
        now,
      ),
    },
    result: { ok: true },
  };
}
