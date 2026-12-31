// The codes a scanner offers in place of a camera on the simulated world (D63, S2): at the counter the
// customers with Commotion on their phone, the code read last, one for each scan problem (canvas 21) and
// an event ticket; at the door of an event its guests, and one for each answer of 11.6. Each is a real
// code, made at the moment it is picked, and goes the same way as one the camera reads. "Used at another
// café" and "undone" belong to spare people, so nobody's card here changes.
import type { SimulatedCode } from '../../lib/counterSource';
import { formatE164 } from '../../lib/phone';
import { CITY_CAFES, STAFF } from '../invented';
import { TICKET_PREFIX } from '../types/door';
import { recordAt, shiftAt, undoAt, worldNow } from './counter';
import { beforeNext, lastCode } from './meanwhile';
import { createAccount, newSecret, newUuid, registerDevice } from './rules/auth';
import { eventOf, personName, setRsvp } from './rules/communities';
import { guestsOf, openTicket, recordOf, scanTicket } from './rules/door';
import { brandOfCafe, cardOf, isBrandStaff, passPayload, readyRewardsOf } from './rules/loyalty';
import { apart } from './rules/pages';
import { verificationOf } from './rules/verification';
import { actOnWorld, currentWorld } from './store';
import { windowOf } from './time';
import type { SimAccount, SimDevice, SimPayment, World } from './types';

/** Invented people for the problem codes. They join the world when first needed. */
const SPARES = {
  used: { phone: '+923000000021', name: 'Nida Shah' },
  undone: { phone: '+923000000022', name: 'Saad Khan' },
} as const;

/** A code from this many windows ago: five minutes. */
const STALE_WINDOWS = 10;

const phoneOf = (world: World, userId: string): SimDevice | undefined =>
  world.auth.devices.find((d) => d.userId === userId && d.revokedAt === null);

/** A person's code now, on their own phone: the one they have, or a new one. */
function codeOf(world: World, userId: string, now: number) {
  const live = phoneOf(world, userId);
  const { auth, device } = live
    ? { auth: world.auth, device: live }
    : registerDevice(world.auth, userId, now);
  return { world: { ...world, auth }, code: passPayload(device, windowOf(now)) };
}

function withSpare(world: World, who: keyof typeof SPARES, now: number) {
  const { phone, name } = SPARES[who];
  const known = world.auth.accounts.find((a) => a.phone === phone);
  if (known) return { world, userId: known.id };
  const { auth, account } = createAccount(world.auth, phone, now);
  const accounts = auth.accounts.map((a) => (a.id === account.id ? { ...a, name } : a));
  return { world: { ...world, auth: { ...auth, accounts } }, userId: account.id };
}

/** Makes a code, and whatever must have happened to it, in one change of the world. */
const make = (how: (world: World, now: number) => { world: World; code: string }) => () =>
  actOnWorld((before) => {
    const { world, code } = how(before, worldNow(before));
    return { patch: world, result: code };
  });

const isSpare = (account: SimAccount) =>
  Object.values(SPARES).some((spare) => spare.phone === account.phone);

/** What the person has at this café: "Card 4 of 6, 1 reward ready". */
function noteFor(world: World, userId: string, cafeId: string): string {
  const brand = brandOfCafe(cafeId);
  const card = cardOf(world.loyalty, userId, brand.id);
  if (!card) return 'No card here yet';
  const ready = readyRewardsOf(world.loyalty, userId, brand.id, worldNow(world)).length;
  const rewards = ready ? `, ${ready} ${ready === 1 ? 'reward' : 'rewards'} ready` : '';
  return `Card ${card.punches} of ${brand.slots}${rewards}`;
}

/** Every code the scanner at the counter phone's café can be handed. */
export function simulatedCodes(): SimulatedCode[] {
  const world = currentWorld();
  const cafeId = world?.counter.phone?.cafeId;
  if (!world || !cafeId) return [];
  const brand = brandOfCafe(cafeId);

  const customers = world.auth.accounts.filter(
    (a) => phoneOf(world, a.id) && !isSpare(a) && !isBrandStaff(a.id, brand),
  );
  const staffHere = STAFF.find((s) => s.userId && !s.left && brand.cafeIds.includes(s.cafeId));
  const elsewhere = CITY_CAFES.find((c) => !brand.cafeIds.includes(c.id))!;
  const last = lastCode();

  return [
    ...customers.map((account) => ({
      label: account.name ?? (account.phone ? formatE164(account.phone) : 'No name yet'),
      note: noteFor(world, account.id, cafeId),
      problem: false,
      read: make((now, at) => codeOf(now, account.id, at)),
    })),
    ...(last
      ? [
          {
            label: 'Same code again',
            note: 'The code read last, scanned a second time',
            problem: false,
            read: async () => last,
          },
        ]
      : []),
    {
      label: 'Not a Commotion code',
      problem: true,
      read: async () => 'https://example.com/menu',
    },
    {
      label: 'Out of date',
      note: 'A screenshot from 5 minutes ago',
      problem: true,
      read: make((now, at) => {
        const spare = withSpare(now, 'used', at);
        const { world: after } = codeOf(spare.world, spare.userId, at);
        const device = phoneOf(after, spare.userId)!;
        return { world: after, code: passPayload(device, windowOf(at) - STALE_WINDOWS) };
      }),
    },
    {
      label: 'Signed out',
      note: 'A phone that signed out of Commotion',
      problem: true,
      read: make((now, at) => ({
        world: now,
        code: passPayload({ id: newUuid(), secret: newSecret() }, windowOf(at)),
      })),
    },
    {
      label: 'Used at another café',
      note: `Just scanned at ${elsewhere.name}`,
      problem: true,
      read: make((now, at) => {
        const spare = withSpare(now, 'used', at);
        const { world: after, code } = codeOf(spare.world, spare.userId, at);
        const { loyalty } = recordAt(after, shiftAt(elsewhere.id)!, code, 1, at).patch;
        return { world: { ...after, loyalty }, code };
      }),
    },
    {
      label: 'Undone',
      note: 'The visit with this code was undone',
      problem: true,
      read: make((now, at) => {
        const spare = withSpare(now, 'undone', at);
        const { world: after, code } = codeOf(spare.world, spare.userId, at);
        const shift = shiftAt(cafeId)!;
        const { patch, result } = recordAt(after, shift, code, 1, at);
        const recorded = { ...after, loyalty: patch.loyalty };
        if (result.status !== 'recorded') return { world: recorded, code };
        const { loyalty } = undoAt(recorded, shift, String(result.visit_id), at).patch;
        return { world: { ...recorded, loyalty }, code };
      }),
    },
    ...(staffHere?.userId
      ? [
          {
            label: 'Works here',
            note: `${staffHere.name}, who is on the staff`,
            problem: true,
            read: make((now, at) => codeOf(now, staffHere.userId!, at)),
          },
        ]
      : []),
    {
      label: 'An event ticket',
      note: 'It opens nothing here',
      problem: true,
      read: async () => madeUp(),
    },
    {
      label: 'No connection',
      note: 'The next answer never comes. Try again works',
      problem: true,
      read: async () => {
        beforeNext('staff_scan', 'offline');
        return simulatedCodes()[0]!.read();
      },
    },
  ];
}

// ---------------------------------------------------------------------------------------------
// The door of an event (11.5 and 11.6)

/** The form of a ticket, and nobody's. */
const madeUp = () => `${TICKET_PREFIX}${newUuid().replace(/-/g, '').toUpperCase()}`;

/** A ticket of somebody with a place, as their phone would show it now. */
function ticketOf(world: World, eventId: string, userId: string, now: number) {
  const { patch, result } = openTicket(world, eventId, userId, now, newUuid());
  return {
    world: { ...world, ...patch },
    // Nobody can open one: a code that opens nothing.
    code: result.ok && result.state === 'ready' ? result.code : madeUp(),
  };
}

/** Somebody who is not on the list: they take a place at the event first. */
function withPlace(world: World, who: 'used' | 'undone', eventId: string, now: number) {
  const spare = withSpare(world, who, now);
  const { userId } = spare;
  const verification = {
    ...world.verification,
    people: {
      ...world.verification.people,
      [userId]: { ...verificationOf(world.verification, 'p:fatima') },
    },
  };
  const communities = setRsvp(spare.world.communities, eventId, userId, 'going', now);
  return { userId, world: { ...spare.world, verification, communities } };
}

/** An unanswered payment of a guest: they sent a picture, and no host has said yet whether it came. */
function withUnanswered(world: World, eventId: string, userId: string, now: number): World {
  const at = new Date(now - 60 * 60_000).toISOString();
  const seq = world.payments.seq + 1;
  const payment: SimPayment = {
    id: `pay${seq}`,
    eventId,
    userId,
    state: 'sent',
    hold: 'tap',
    heldAt: at,
    until: null,
    rs: 800,
    refundRule: 'until_24h',
    refundText: '',
    details: { method: 'jazzcash', bank: null, name: 'Zara Iqbal', number: '' },
    changed: false,
    proof: `door-${seq}`,
    proofAt: at,
    oldProof: null,
    answers: [],
    ended: null,
    endedAt: null,
    refund: null,
  };
  const payments = { ...world.payments, seq, payments: [...world.payments.payments, payment] };
  return { ...world, payments };
}

/** Every code the host's scanner can be handed: the guests still to come, then one for each other answer. */
export function doorCodes(eventId: string): SimulatedCode[] {
  const world = currentWorld();
  const event = world && eventOf(world.communities, eventId);
  const host = world?.auth.session?.userId;
  if (!world || !event || !host) return [];
  const toCome = guestsOf(world, event).filter((id) => recordOf(world, event, id) === null);
  const seen = toCome.filter((id) => !apart(world, host, id));
  // The last three are for the answers that need somebody of their own.
  const [paying, blocked, twice] = seen.slice(-3).reverse();
  const plain = seen.slice(0, Math.max(1, seen.length - 3)).slice(0, 6);
  const other = world.communities.events.find(
    (e) => e.id !== eventId && e.status === 'confirmed' && worldNow(world) < Date.parse(e.endsAt),
  );
  const last = lastTicket;

  const guest = (label: string, note: string, userId: string | undefined, how = same) =>
    userId
      ? [
          {
            label,
            note,
            problem: false,
            read: ticketRead((now, at) => ticketOf(how(now, userId, at), eventId, userId, at)),
          },
        ]
      : [];

  return [
    ...plain.flatMap((id) => guest(personName(world, id), 'Has a place', id)),
    ...guest(
      'Payment not confirmed',
      'No host has said yet whether it came',
      paying,
      (now, id, at) => withUnanswered(now, eventId, id, at),
    ),
    ...guest('Somebody who blocked you', 'You read "Guest with a ticket"', blocked, (now, id) => ({
      ...now,
      pages: { ...now.pages, blocks: [...now.pages.blocks, { by: id, id: host }] },
    })),
    ...(last
      ? [
          {
            label: 'Same ticket again',
            note: 'The one read last, a second time',
            problem: true,
            read: async () => last,
          },
        ]
      : []),
    ...(twice
      ? [
          {
            label: 'Already used',
            note: 'Another host just scanned it',
            problem: true,
            read: ticketRead((now, at) => {
              const { world: after, code } = ticketOf(now, eventId, twice, at);
              const reading = { code, tryId: newUuid() };
              const { patch } = scanTicket(after, eventId, host, reading, at);
              return { world: { ...after, ...patch }, code };
            }),
          },
        ]
      : []),
    ...(other
      ? [
          {
            label: 'For another event',
            problem: true,
            read: ticketRead((now, at) => {
              const spare = withPlace(now, 'used', other.id, at);
              return ticketOf(spare.world, other.id, spare.userId, at);
            }),
          },
        ]
      : []),
    {
      label: 'Gave up their place',
      note: 'Their ticket still shows',
      problem: true,
      read: ticketRead((now, at) => {
        const spare = withPlace(now, 'undone', eventId, at);
        const { world: after, code } = ticketOf(spare.world, eventId, spare.userId, at);
        const communities = setRsvp(after.communities, eventId, spare.userId, 'cancelled', at);
        return { world: { ...after, communities }, code };
      }),
    },
    {
      label: 'Out of date',
      note: 'A screenshot from 5 minutes ago',
      problem: true,
      read: ticketRead((now) => ({ world: now, code: madeUp() })),
    },
    {
      label: 'A punch card',
      note: 'Not an event ticket',
      problem: true,
      read: async () => passPayload({ id: newUuid(), secret: newSecret() }, windowOf(Date.now())),
    },
    {
      label: 'Not a Commotion code',
      problem: true,
      read: async () => 'https://example.com/menu',
    },
  ];
}

const same = (world: World, _userId: string, _now: number): World => world;

/** The ticket read last at a door, to show it a second time. */
let lastTicket: string | null = null;

const ticketRead = (how: Parameters<typeof make>[0]) => async () => {
  lastTicket = await make(how)();
  return lastTicket;
};
