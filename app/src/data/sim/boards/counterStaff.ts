// Boards of pages 15 (Counter phone), 16 (Staff scan) and 17 (Staff events).
import { PHONE_CODES } from '../../../lib/phoneCodes';
import type { StaffPreview } from '../../../lib/preview';
import { cardCodeOf } from '../../../lib/printedCard';
import { lastVisitFrom, type LastVisit } from '../../../lib/staffCopy';
import { parseRecord } from '../../../lib/staffVisits';
import { AYESHA, BOOK_SWAP_EVENT, HINA, HIRA, MARGIN_NOTES_EVENT, STAFF } from '../../invented';
import {
  playAsCounter,
  playAsCustomer,
  playSignedOut,
  setTimeOfDay,
  turnOffCounterAsCommotion,
} from '../actions';
import { recordAt, redeemAt, worldNow } from '../counter';
import { forLater } from '../counterPhone';
import { beforeNext } from '../meanwhile';
import { staffSwitchOnCard } from '../printedCards';
import { usedCard } from '../printedScans';
import { newUuid } from '../rules/auth';
import { answerEvent, placesLeft } from '../rules/communities';
import { NOT_STARTED } from '../seed/verification';
import { passPayload, readyRewardsOf, type Shift } from '../rules/loyalty';
import { simulatedCodes } from '../scans';
import { actOnWorld, resetWorld, updateWorld } from '../store';
import { MINUTE_MS, windowOf } from '../time';
import type { SimStaff, World } from '../types';
import {
  GROVE,
  GROVE_BRAND,
  numberOf,
  fresh,
  board,
  minutes,
  type Board,
  type BoardRoute,
  type BoardSection,
} from './kit';

/** Grove's counter phone, as these params open it. */
const counter = (params: Record<string, string> = {}): BoardRoute => ({
  pathname: '/counter',
  params: { ...params, at: fresh() },
  alone: true,
});

const atCounter = () => playAsCounter(GROVE);

/** Grove's counter phone, with Bilal as the server would hold him: wrong tries, a block, no PIN. */
async function bilalHas(change: (now: number) => Partial<SimStaff>) {
  await atCounter();
  updateWorld((world) => {
    const bilal = world.counter.staff.bilal;
    return bilal
      ? {
          counter: {
            ...world.counter,
            staff: {
              ...world.counter.staff,
              bilal: { ...bilal, ...change(worldNow(world)) },
            },
          },
        }
      : null;
  });
}

/** Nobody on Grove's staff yet. */
async function noStaff() {
  await atCounter();
  updateWorld((world) => {
    const removedAt = new Date(worldNow(world)).toISOString();
    const staff = { ...world.counter.staff };
    for (const { id, cafeId } of STAFF) {
      const member = staff[id];
      if (cafeId === GROVE && member) staff[id] = { ...member, removedAt };
    }
    return { counter: { ...world.counter, staff } };
  });
}

const BILAL: Shift = { cafeId: GROVE, staffId: 'bilal' };

/** A number nobody in the world has: an invented customer, who has not used Commotion. */
const NEW_NUMBER = '300 0000031';

/** Ayesha's pass at that moment. */
function ayeshaCode(world: World, at: number): string {
  const phone = world.auth.devices.find((d) => d.userId === AYESHA.id && d.revokedAt === null)!;
  return passPayload(phone, windowOf(at));
}

/** A scan of Ayesha by Bilal some minutes ago: the code, and the visit as his phone keeps it. */
export function visitAgo(
  minutesAgo: number,
  drinks: number,
): Promise<{ scan: string; last: LastVisit }> {
  return actOnWorld((world) => {
    const at = worldNow(world) - minutesAgo * MINUTE_MS;
    const scan = ayeshaCode(world, at);
    const { patch, result } = forLater(world, recordAt(world, BILAL, scan, drinks, at));
    const record = parseRecord(result);
    if (record.status !== 'recorded') throw new Error(`No visit for the board: ${record.status}`);
    return { patch, result: { scan, last: lastVisitFrom(record, 'Bilal Ahmed', null, at) } };
  });
}

/** Ayesha's reward at Grove is used, there and then. */
function useReward(world: World, now: number): Partial<World> {
  const [reward] = readyRewardsOf(world.loyalty, AYESHA.id, GROVE_BRAND, now);
  return redeemAt(world, BILAL, ayeshaCode(world, now), reward!.id, now).patch;
}

function rewardExpired(world: World, now: number): Partial<World> {
  const expiresAt = new Date(now - MINUTE_MS).toISOString();
  const rewards = world.loyalty.rewards.map((r) =>
    r.userId === AYESHA.id && r.brandId === GROVE_BRAND && !r.redeemedAt ? { ...r, expiresAt } : r,
  );
  return { loyalty: { ...world.loyalty, rewards } };
}

/** Ayesha's card filled an hour ago, so a reward waits, and her code now. */
async function rewardReady(): Promise<string> {
  await visitAgo(60, 2);
  return codeFor(AYESHA.name);
}

/** A code of the simulated scan, by its name there. */
const codeFor = (label: string): Promise<string> =>
  simulatedCodes()
    .find((code) => code.label === label)!
    .read();

/** Grove's counter phone with Bilal's PIN typed, then his shift opened the way `set` says. */
function shiftBoard(label: string, set: () => Promise<StaffPreview> | StaffPreview): Board {
  return {
    number: numberOf(label),
    label,
    open: async () => {
      await resetWorld();
      await atCounter();
      const start = await set();
      return counter({ staff: 'bilal', pin: '2222', shift: JSON.stringify(start) });
    },
  };
}

/** A scan problem (canvas 21), from the code of that name. */
const problemBoard = (label: string, code: string) =>
  shiftBoard(label, async () => ({ scan: await codeFor(code) }));

const BILAL_PIN = { staff: 'bilal', pin: '0000' };

const JUNIPER = 'juniper';

/** Juniper's barista, the counter during Margin Notes tonight (17.2 to 17.4). */
const JUNIPER_BARISTA = { staff: `${JUNIPER}-barista`, pin: '8888' };

/** Juniper's owner, who answers event requests on the counter phone (17.1). */
const NADIA = { staff: 'nadia', pin: '9999' };

/** Juniper's counter phone with its owner on shift, and Book swap evening's request open. */
function requestBoard(
  label: string,
  set?: (world: World) => Partial<World> | null,
  shift: object = { request: BOOK_SWAP_EVENT },
) {
  return {
    number: numberOf(label),
    label,
    open: async () => {
      await resetWorld();
      await playAsCounter(JUNIPER);
      if (set) updateWorld(set);
      return counter({ ...NADIA, shift: JSON.stringify(shift) });
    },
  } satisfies Board;
}

/** Margin Notes 40 minutes in, as the boards draw it: 9 of those going in, and 2 walk-ins. */
function marginNotesUnderway(world: World): Partial<World> | null {
  const part = world.communities;
  const events = part.events.map((e) =>
    e.id === MARGIN_NOTES_EVENT ? { ...e, others: { ...e.others, checkedIn: 9, walkIns: 2 } } : e,
  );
  return { communities: { ...part, events } };
}

/** Margin Notes with no places left: its capacity down to those going and the walk-ins. */
function marginNotesFull(world: World): Partial<World> | null {
  const part = world.communities;
  const event = part.events.find((e) => e.id === MARGIN_NOTES_EVENT);
  if (!event) return null;
  const capacity = event.capacity - placesLeft(part, event);
  const events = part.events.map((e) => (e === event ? { ...e, capacity } : e));
  return { communities: { ...part, events } };
}

const hiraNotVerified = ({ verification }: World): Partial<World> => ({
  verification: {
    ...verification,
    people: { ...verification.people, [HIRA.id]: NOT_STARTED },
  },
});

/**
 * Juniper's counter phone at 9.40 pm, with Margin Notes on and its barista on shift, and a scan
 * of this person: the screen the scan opens.
 */
function eventBoard(label: string, who: string, set?: (world: World) => Partial<World> | null) {
  return {
    number: numberOf(label),
    label,
    open: async () => {
      await resetWorld();
      await playAsCounter(JUNIPER);
      await setTimeOfDay(minutes(21, 40));
      updateWorld(marginNotesUnderway);
      if (set) updateWorld(set);
      const scan = await codeFor(who);
      return counter({ ...JUNIPER_BARISTA, shift: JSON.stringify({ scan }) });
    },
  } satisfies Board;
}

/** Card 1 switched on for 3 drinks by a barista there, as another phone's scan would. */
async function cardOn(): Promise<string> {
  const scan = await codeFor('Printed card 1');
  await actOnWorld((world) => ({
    patch: staffSwitchOnCard(world, BILAL, cardCodeOf(scan)!, 3, worldNow(world)).patch,
    result: null,
  }));
  return scan;
}

/** Adding a customer by number: switched off with phone codes (lib/phoneCodes). */
const ADD_CUSTOMER_BOARDS: Board[] = [
  shiftBoard('16.12 Add a customer', () => ({ add: NEW_NUMBER })),
  shiftBoard('16.12 Add a customer, number too short', () => ({ add: '300 00000' })),
  shiftBoard('16.13 Customer added', () => ({ add: NEW_NUMBER, drinks: 2, send: newUuid() })),
  shiftBoard('16.14 Customer added, no message went out', () => {
    beforeNext('add_customer', 'inviteFails');
    return { add: NEW_NUMBER, drinks: 2, send: newUuid() };
  }),
  shiftBoard('16.14 Number already on Commotion', () => ({
    add: AYESHA.phone,
    send: newUuid(),
  })),
  shiftBoard('16.14 Number of someone who works here', () => ({
    add: HINA.phone,
    send: newUuid(),
  })),
];

export const COUNTER_STAFF_SECTIONS: BoardSection[] = [
  {
    title: 'Printed cards, the counter',
    note: "Not on the design sheet. Grove's counter phone with Bilal on shift. A printed card goes to the table with the bill; the same scanner reads it. Cards 1 and 2 are for playing with: switch one on, then play a customer, open Wallet and scan it there.",
    boards: [
      shiftBoard('16.20 Printed card, new', async () => ({
        scan: await codeFor('Printed card 1'),
        drinks: 3,
      })),
      shiftBoard('16.21 Printed card, switched on', async () => ({
        scan: await codeFor('Printed card 1'),
        drinks: 3,
        then: 'add',
      })),
      shiftBoard('16.22 Printed card, on already', async () => ({ scan: await cardOn() })),
      problemBoard('16.23 Printed card, used', 'Printed card, used'),
      problemBoard('16.23 Printed card, out of date', 'Printed card, out of date'),
      problemBoard('16.23 Printed card, withdrawn', 'Printed card, withdrawn'),
      problemBoard("16.23 Printed card, another café's", "Printed card, another café's"),
      problemBoard('16.23 Printed card, no connection', 'Printed card, no connection'),
      shiftBoard('16.24 Printed cards, none', () => ({ cards: true })),
      shiftBoard('16.24 Printed cards, on and used', async () => {
        await cardOn();
        await usedCard(GROVE, AYESHA.id);
        return { cards: true };
      }),
    ],
  },
  {
    title: 'Counter phone',
    note: "Grove's counter phone. The PINs are invented: Hina Saleem 1111, Bilal Ahmed 2222, Sana Javed 3333. The Staff scan boards (16) follow on. Pushes and the invite reach the customer when you play them again. The Preview bar under the counter leads back here.",
    boards: [
      board('15.1 Counter set-up, type the code', playSignedOut, () => ({
        pathname: '/counter-setup',
      })),
      board(
        '15.1 Counter phone, the owner makes a code',
        () => playAsCustomer(HINA.id),
        () => ({ pathname: '/owner/[cafeId]/counter', params: { cafeId: GROVE } }),
      ),
      board('15.6 Counter, tap your name', atCounter, () => counter()),
      board('15.7 Counter, locked after 10 minutes', atCounter, () => counter({ preview: 'idle' })),
      board('15.8 Counter, no staff yet', noStaff, () => counter()),
      board('15.9 Counter, enter your PIN', atCounter, () => counter({ staff: 'bilal' })),
      board(
        '15.11 Counter, wrong PIN',
        () => bilalHas(() => ({ failures: 1 })),
        () => counter(BILAL_PIN),
      ),
      board(
        '15.11 Counter, too many wrong PINs',
        () => bilalHas((now) => ({ lockedUntil: new Date(now + 4 * 60_000).toISOString() })),
        () => counter(BILAL_PIN),
      ),
      board(
        '15.11 Counter, no PIN set',
        () => bilalHas(() => ({ pin: null })),
        () => counter(BILAL_PIN),
      ),
      board('15.10 Counter, shift ended', atCounter, () => counter({ preview: 'ended' })),
      board('15.2 Counter mode, how to turn it off', atCounter, () =>
        counter({ preview: 'turnOff' }),
      ),
      board(
        '15.5 Counter mode turned off elsewhere',
        async () => {
          await atCounter();
          await turnOffCounterAsCommotion();
        },
        () => counter(),
      ),
    ],
  },
  {
    title: 'Staff scan',
    note: 'Grove\'s counter phone with Bilal on shift; his PIN is typed for you. "Simulated scan" on the scanner stands in for a second phone.',
    boards: [
      shiftBoard('16.1 Scanner', async () => ({ last: (await visitAgo(3, 2)).last })),
      shiftBoard('16.2 Scanner, camera off', () => ({ cameraOff: true })),
      shiftBoard('16.3 Scan result', async () => ({ scan: await codeFor(AYESHA.name), drinks: 2 })),
      shiftBoard('16.4 Scan result, reward ready', async () => ({ scan: await rewardReady() })),
      shiftBoard('16.4 Reward redeemed', async () => ({
        scan: await rewardReady(),
        then: 'redeem',
      })),
      shiftBoard('16.9 Punches added', async () => ({
        last: (await visitAgo(3, 2)).last,
        show: 'last',
      })),
      shiftBoard('16.10 Undo, are you sure', async () => ({
        last: (await visitAgo(3, 2)).last,
        show: 'confirm',
      })),
      problemBoard('16.5 Not a Commotion code', 'Not a Commotion code'),
      problemBoard('16.5 Code out of date', 'Out of date'),
      problemBoard('16.5 Signed out of Commotion', 'Signed out'),
      problemBoard('16.5 Code used at another café', 'Used at another café'),
      problemBoard('16.5 Punch undone', 'Undone'),
      problemBoard('16.5 They work here', 'Works here'),
      problemBoard('16.5 No connection', 'No connection'),
      shiftBoard('16.8 Same code scanned twice', async () => {
        const { scan } = await visitAgo(0, 2);
        return { scan };
      }),
      shiftBoard('16.11 Undo refused, too late', async () => ({
        last: (await visitAgo(12, 2)).last,
        show: 'undo',
      })),
      shiftBoard('16.11 Undo refused, newer visit', async () => {
        const { last } = await visitAgo(5, 1);
        await visitAgo(2, 1);
        return { last, show: 'undo' };
      }),
      shiftBoard('16.11 Undo refused, reward used', async () => {
        const { last } = await visitAgo(5, 2);
        updateWorld((world) => useReward(world, worldNow(world)));
        return { last, show: 'undo' };
      }),
      shiftBoard('16.6 Reward already used', async () => {
        const scan = await rewardReady();
        beforeNext('staff_redeem_reward', useReward);
        return { scan, then: 'redeem' };
      }),
      shiftBoard('16.6 Reward expired', async () => {
        const scan = await rewardReady();
        beforeNext('staff_redeem_reward', rewardExpired);
        return { scan, then: 'redeem' };
      }),
      ...(PHONE_CODES ? ADD_CUSTOMER_BOARDS : []),
    ],
  },
  {
    title: 'Staff events',
    note: "Juniper's counter phone. 17.1: its owner Nadia Karim (PIN 9999) on shift, with Margin Notes asking to hold Book swap evening. 17.2 to 17.4: 9.40 pm, Margin Notes on upstairs with a double punch for those who come, and the barista (PIN 8888) on shift.",
    boards: [
      requestBoard('17.1 Event request'),
      requestBoard('17.1 Event request, already answered', (world) => {
        const answered = answerEvent(
          world.communities,
          world.inbox,
          BOOK_SWAP_EVENT,
          { accept: true, perk: 'double_punch' },
          NADIA.staff,
          worldNow(world) - 20 * MINUTE_MS,
        );
        return { communities: answered.part };
      }),
      requestBoard('17.1 Event request, reason for declining', undefined, {
        request: BOOK_SWAP_EVENT,
        declining: true,
      }),
      // The scanner of an owner on shift, with the request waiting above it.
      requestBoard('17.1 Event request on the scanner', undefined, {}),
      eventBoard('17.2 Event scan, on the list', AYESHA.name),
      eventBoard('17.3 Event scan, walk-in', HIRA.name),
      eventBoard('17.4 Event scan, event full', HIRA.name, marginNotesFull),
      // The barista reads the same words, and never why.
      eventBoard('17.4 Event scan, a person who is not verified', HIRA.name, hiraNotVerified),
    ],
  },
];
