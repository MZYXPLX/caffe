// The codes the scanner offers in place of a camera on the simulated world (D63, S2): the customers
// with Commotion on their phone, the code read last, and one for each scan problem (canvas 21). Each
// is a real code, made at the moment it is picked, and goes the same way as one the camera reads.
// "Used at another café" and "undone" belong to spare people, so nobody's card here changes.
import type { SimulatedCode } from '../../lib/counterSource';
import { formatE164 } from '../../lib/phone';
import { CITY_CAFES, STAFF } from '../invented';
import { recordAt, shiftAt, undoAt, worldNow } from './counter';
import { beforeNext, lastCode } from './meanwhile';
import { counterCards } from './printedScans';
import { createAccount, newSecret, newUuid, registerDevice } from './rules/auth';
import { brandOfCafe, cardOf, isBrandStaff, passPayload, readyRewardsOf } from './rules/loyalty';
import { actOnWorld, currentWorld } from './store';
import { windowOf } from './time';
import type { SimAccount, SimDevice, World } from './types';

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
    return { patch: { auth: world.auth, loyalty: world.loyalty }, result: code };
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
  const printed = counterCards(cafeId);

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
    ...printed.filter((card) => !card.problem),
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
      label: 'No connection',
      note: 'The next answer never comes. Try again works',
      problem: true,
      read: async () => {
        beforeNext('staff_scan', 'offline');
        return simulatedCodes()[0]!.read();
      },
    },
    ...printed.filter((card) => card.problem),
  ];
}
