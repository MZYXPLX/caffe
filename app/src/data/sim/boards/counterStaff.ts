// Boards of pages 15 (Counter phone), 16 (Staff scan) and 17 (Staff events).
import { PHONE_CODES } from '../../../lib/phoneCodes';
import type { StaffPreview } from '../../../lib/preview';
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
import { newSecret, newUuid } from '../rules/auth';
import { answerEvent } from '../rules/communities';
import { MAX_CODE_TRIES, makeCounterCode } from '../rules/counter';
import { openTicket, scanTicket } from '../rules/door';
import { NOT_STARTED } from '../seed/verification';
import { passPayload, readyRewardsOf, type Shift } from '../rules/loyalty';
import { giveDigits, MAX_DIGIT_TRIES } from '../rules/rewardDigits';
import { shareOptionsOf, sharePunches } from '../rules/shares';
import { simulatedCodes } from '../scans';
import { actOnWorld, resetWorld, updateWorld } from '../store';
import { MINUTE_MS, WINDOW_MS, windowOf } from '../time';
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
import { ZARA } from './organiser';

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

/** Hina on her own phone, making the counter code before the team has given her a PIN. */
async function hinaWithoutPin() {
  await playAsCustomer(HINA.id);
  updateWorld(({ counter }) => {
    const hina = counter.staff.hina;
    return hina
      ? { counter: { ...counter, staff: { ...counter.staff, hina: { ...hina, pin: null } } } }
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

/** Nobody signed in, and Hina's code for Grove as `change` leaves it: the code to type. */
function setUpBoard(
  label: string,
  type: (code: string) => string,
  change?: (now: number) => { tries?: number; expiresAt?: string },
): Board {
  return {
    number: numberOf(label),
    label,
    open: async () => {
      await resetWorld();
      await playSignedOut();
      const code = await actOnWorld((world) => {
        const now = worldNow(world);
        const { counter, made } = makeCounterCode(world.counter, HINA.id, GROVE, now);
        const codes = (counter.codes ?? []).map((c) =>
          c.code === made.code ? { ...c, ...change?.(now) } : c,
        );
        return { patch: { counter: { ...counter, codes } }, result: made.code };
      });
      return { pathname: '/counter-setup', params: { code: type(code) } };
    },
  };
}

/** One letter of it wrong, in the half that proves it. */
const oneWrong = (code: string) => code.slice(0, 7) + (code.endsWith('A') ? 'B' : 'A');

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

/** Ayesha's code after the one she shows now. */
const nextCode = (): Promise<string> =>
  actOnWorld((world) => ({
    patch: {},
    result: ayeshaCode(world, worldNow(world) + WINDOW_MS),
  }));

/** Ayesha's phone has moved on: the code that was scanned is out of date. */
const codeChanged = (world: World): Partial<World> => ({
  auth: {
    ...world.auth,
    devices: world.auth.devices.map((d) =>
      d.userId === AYESHA.id && d.revokedAt === null ? { ...d, secret: newSecret() } : d,
    ),
  },
});

/** Ayesha gives one punch of that order to a friend. */
const shareOne = (visitId: string) =>
  actOnWorld((world) => {
    const now = worldNow(world);
    const { friends } = shareOptionsOf(world, AYESHA.id, visitId, now)!;
    const wishes = [{ personId: friends.find((f) => f.canReceive)!.id, punches: 1 }];
    const { patch } = sharePunches(world, AYESHA.id, visitId, wishes, [], newUuid(), now);
    return { patch: patch ?? {}, result: null };
  });

/** The digits under the code of Ayesha's reward at Grove (10.5), good for 2 minutes from now. */
const DIGITS = '4821';

async function digitsShow(tries = 0): Promise<void> {
  await rewardReady();
  await actOnWorld((world) => {
    const now = worldNow(world);
    const [reward] = readyRewardsOf(world.loyalty, AYESHA.id, GROVE_BRAND, now);
    const device = world.auth.devices.find((d) => d.userId === AYESHA.id && !d.revokedAt)!;
    const who = { userId: AYESHA.id, deviceId: device.id };
    const counter = giveDigits(world, who, reward!.id, now, () => DIGITS).patch!.counter;
    const digitTries = Array.from({ length: tries }, () => ({
      counterDeviceId: counter.phone!.deviceId,
      at: new Date(now).toISOString(),
    }));
    return { patch: { counter: { ...counter, digitTries } }, result: null };
  });
}

/** The reward goes with the order it came from, undone at another counter. */
const rewardGone = (world: World): Partial<World> => ({
  loyalty: {
    ...world.loyalty,
    rewards: world.loyalty.rewards.map((r) =>
      r.userId === AYESHA.id && r.brandId === GROVE_BRAND && !r.redeemedAt
        ? { ...r, voidedAt: new Date(worldNow(world)).toISOString() }
        : r,
    ),
  },
});

/** Bilal's shift is over on the server, and his phone has not heard. */
const shiftOver = (world: World, now: number): Partial<World> => ({
  counter: {
    ...world.counter,
    shifts: world.counter.shifts.map((s) => ({ ...s, expiresAt: new Date(now).toISOString() })),
  },
});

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

/** Juniper's barista, at the counter during Margin Notes tonight. */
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

const hiraNotVerified = ({ verification }: World): Partial<World> => ({
  verification: {
    ...verification,
    people: { ...verification.people, [HIRA.id]: NOT_STARTED },
  },
});

/**
 * A scan of this person at Juniper's counter at 9.40 pm, with Margin Notes on upstairs: the same screen
 * as any other scan.
 */
function duringEventBoard(label: string, who: string, set?: (world: World) => Partial<World>) {
  return {
    number: numberOf(label),
    label,
    open: async () => {
      await resetWorld();
      await playAsCounter(JUNIPER);
      await setTimeOfDay(minutes(21, 40));
      if (set) updateWorld(set);
      const scan = await codeFor(who);
      return counter({ ...JUNIPER_BARISTA, shift: JSON.stringify({ scan }) });
    },
  } satisfies Board;
}

/** Ayesha's ticket at the October read, scanned by its host half an hour ago. */
const hostScanned = () =>
  actOnWorld((world) => {
    const at = worldNow(world) - 30 * MINUTE_MS;
    const { patch, result } = openTicket(world, MARGIN_NOTES_EVENT, AYESHA.id, at, newUuid());
    if (!result.ok || result.state !== 'ready') throw new Error('No ticket for the board');
    const shown = { ...world, ...patch };
    const reading = { code: result.code, tryId: newUuid() };
    const scan = scanTicket(shown, MARGIN_NOTES_EVENT, ZARA, reading, at);
    return { patch: { ...patch, ...scan.patch }, result: scan.result.kind };
  });

/** An order of Ayesha's at Juniper, some minutes ago. */
const orderedAt = (minutesAgo: number, drinks: number) =>
  actOnWorld((world) => {
    const at = worldNow(world) - minutesAgo * MINUTE_MS;
    const shift = { cafeId: JUNIPER, staffId: JUNIPER_BARISTA.staff };
    const { patch } = forLater(world, recordAt(world, shift, ayeshaCode(world, at), drinks, at));
    return { patch, result: null };
  });

/** Juniper's counter at 9.40 pm: Ayesha is scanned, and the host has scanned her ticket before (17.2). */
function guestBoard(
  label: string,
  start: StaffPreview = {},
  before: () => Promise<unknown> = hostScanned,
) {
  return {
    number: numberOf(label),
    label,
    open: async () => {
      await resetWorld();
      await playAsCounter(JUNIPER);
      await setTimeOfDay(minutes(21, 40));
      await before();
      const scan = await codeFor(AYESHA.name);
      return counter({ ...JUNIPER_BARISTA, shift: JSON.stringify({ scan, ...start }) });
    },
  } satisfies Board;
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
    title: 'Counter phone',
    note: "Grove's counter phone. The PINs are invented: Hina Saleem 1111, Bilal Ahmed 2222, Sana Javed 3333. The Staff scan boards (16) follow on. Pushes and the invite reach the customer when you play them again. The Preview bar under the counter leads back here.",
    boards: [
      board('15.1 Counter set-up, type the code', playSignedOut, () => ({
        pathname: '/counter-setup',
      })),
      board(
        '15.1 Counter set-up, somebody is signed in',
        () => playAsCustomer(HINA.id),
        () => ({ pathname: '/counter-setup' }),
      ),
      board(
        '15.1 Counter set-up, before they are signed out',
        () => playAsCustomer(HINA.id),
        () => ({ pathname: '/counter-setup', params: { code: 'K7P48QMX' } }),
      ),
      setUpBoard('15.12 Counter set-up, wrong code', oneWrong),
      setUpBoard('15.12 Counter set-up, too many wrong tries', oneWrong, () => ({
        tries: MAX_CODE_TRIES - 1,
      })),
      setUpBoard(
        '15.12 Counter set-up, code out of date',
        (code) => code,
        (now) => ({ expiresAt: new Date(now - MINUTE_MS).toISOString() }),
      ),
      board(
        '15.12 Counter set-up, no connection',
        async () => {
          await playSignedOut();
          beforeNext('use_counter_code', 'offline');
        },
        () => ({ pathname: '/counter-setup', params: { code: 'K7P48QMX' } }),
      ),
      board(
        '15.1 Counter phone, the owner makes a code',
        () => playAsCustomer(HINA.id),
        () => ({ pathname: '/owner/[cafeId]/counter', params: { cafeId: GROVE } }),
      ),
      board('15.1 Counter phone, the owner has no PIN', hinaWithoutPin, () => ({
        pathname: '/owner/[cafeId]/counter',
        params: { cafeId: GROVE },
      })),
      board('15.6 Counter, tap your name', atCounter, () => counter()),
      board(
        '15.6 Counter, the names did not load',
        async () => {
          await atCounter();
          // Twice: a counter that is still under the preview page asks for its names first.
          beforeNext('counter_staff', 'offline', 'offline');
        },
        () => counter(),
      ),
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
      board(
        '15.11 Counter, PIN without a connection',
        async () => {
          await atCounter();
          beforeNext('counter_unlock', 'offline');
        },
        () => counter({ staff: 'bilal', pin: '2222' }),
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
      shiftBoard('16.1 Scanner, an event ticket', async () => ({
        scan: await codeFor('An event ticket'),
      })),
      shiftBoard('16.2 Scanner, camera off', () => ({ cameraOff: true })),
      shiftBoard('16.3 Scan result', async () => ({ scan: await codeFor(AYESHA.name), drinks: 2 })),
      shiftBoard('16.3 Scan result, past the end of the card', async () => ({
        scan: await codeFor(AYESHA.name),
        drinks: 5,
      })),
      shiftBoard('16.3 Scan result, two full cards', async () => ({
        scan: await codeFor(AYESHA.name),
        drinks: 14,
      })),
      shiftBoard('16.3 Add, no answer', async () => {
        beforeNext('staff_record_visit', 'answerLost');
        return { scan: await codeFor(AYESHA.name), drinks: 2, then: 'add' };
      }),
      shiftBoard('16.3 The next scan, after an Add with no answer', async () => {
        beforeNext('staff_record_visit', 'answerLost');
        return {
          scan: await codeFor(AYESHA.name),
          drinks: 2,
          then: 'add',
          next: await nextCode(),
        };
      }),
      shiftBoard('16.1 Scanner, after an Add with no answer', async () => {
        beforeNext('staff_record_visit', 'offline');
        return { scan: await codeFor(AYESHA.name), drinks: 2, then: 'add', leave: true };
      }),
      shiftBoard('16.4 Scan result, reward ready', async () => ({ scan: await rewardReady() })),
      shiftBoard('16.4 Scan result, two rewards ready', async () => {
        await visitAgo(60, 8);
        return { scan: await codeFor(AYESHA.name) };
      }),
      shiftBoard('16.4 Code of a reward, to type', async () => {
        await digitsShow();
        return { typing: true };
      }),
      shiftBoard('16.4 Code of a reward, wrong', async () => {
        await digitsShow();
        return { digits: '1111' };
      }),
      shiftBoard('16.4 Code of a reward, too many wrong', async () => {
        await digitsShow(MAX_DIGIT_TRIES);
        return { digits: '1111' };
      }),
      shiftBoard('16.4 Code of a reward, no connection', async () => {
        await digitsShow();
        beforeNext('staff_scan_digits', 'offline');
        return { digits: DIGITS };
      }),
      shiftBoard('16.5 Code of a reward, changed before Redeem', async () => {
        await digitsShow();
        beforeNext('staff_redeem_reward', codeChanged);
        return { digits: DIGITS, then: 'redeem' };
      }),
      shiftBoard('16.4 Redeem, no answer', async () => {
        const scan = await rewardReady();
        beforeNext('staff_redeem_reward', 'answerLost');
        return { scan, then: 'redeem' };
      }),
      shiftBoard('16.4 Reward redeemed', async () => ({
        scan: await rewardReady(),
        then: 'redeem',
      })),
      shiftBoard('16.9 Punches added', async () => ({
        last: (await visitAgo(3, 2)).last,
        show: 'last',
      })),
      shiftBoard('16.9 Punches added, over the end of the card', async () => ({
        last: (await visitAgo(3, 5)).last,
        show: 'last',
      })),
      shiftBoard('16.9 Punches added, the first try counted', async () => {
        beforeNext('staff_record_visit', 'answerLost');
        return { scan: await codeFor(AYESHA.name), then: 'add', again: 3 };
      }),
      shiftBoard('16.10 Undo, are you sure', async () => ({
        last: (await visitAgo(3, 2)).last,
        show: 'confirm',
      })),
      shiftBoard('16.10 Undone', async () => ({ last: (await visitAgo(3, 2)).last, show: 'undo' })),
      shiftBoard('16.10 Undone, with punches that were shared', async () => {
        const { last } = await visitAgo(3, 1);
        await shareOne(last.visitId);
        return { last, show: 'undo' };
      }),
      problemBoard('16.5 Not a Commotion code', 'Not a Commotion code'),
      problemBoard('16.5 Code out of date', 'Out of date'),
      problemBoard('16.5 Signed out of Commotion', 'Signed out'),
      problemBoard('16.5 Code used at another café', 'Used at another café'),
      problemBoard('16.5 Punch undone', 'Undone'),
      problemBoard('16.5 They work here', 'Works here'),
      problemBoard('16.5 No connection', 'No connection'),
      shiftBoard('16.5 The code changed before Add', async () => {
        beforeNext('staff_record_visit', codeChanged);
        return { scan: await codeFor(AYESHA.name), then: 'add' };
      }),
      shiftBoard('16.5 It may have been added', async () => {
        beforeNext('staff_record_visit', 'answerLost', codeChanged);
        return { scan: await codeFor(AYESHA.name), drinks: 2, then: 'add', again: 2 };
      }),
      shiftBoard('16.5 The reward may have been used', async () => {
        const scan = await rewardReady();
        beforeNext('staff_redeem_reward', 'answerLost', codeChanged);
        return { scan, then: 'redeem', again: 1 };
      }),
      shiftBoard('15.10 The shift ended before Add', async () => {
        beforeNext('staff_record_visit', shiftOver);
        return { scan: await codeFor(AYESHA.name), then: 'add' };
      }),
      shiftBoard('16.8 Same code scanned twice', () => visitAgo(0, 2)),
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
      shiftBoard('16.11 Undo, no answer', async () => {
        const { last } = await visitAgo(3, 2);
        beforeNext('staff_undo_visit', 'offline');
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
      shiftBoard('16.6 Reward gone with its order', async () => {
        const scan = await rewardReady();
        beforeNext('staff_redeem_reward', rewardGone);
        return { scan, then: 'redeem' };
      }),
      ...(PHONE_CODES ? ADD_CUSTOMER_BOARDS : []),
    ],
  },
  {
    title: 'Staff events',
    note: "Juniper's counter phone. 17.1: its owner Nadia Karim (PIN 9999) on shift, with Margin Notes asking to hold Book swap evening. 17.2 and 16.3: 9.40 pm, Margin Notes on upstairs, and the barista (PIN 8888) on shift. 17.2 is a guest whose ticket the host has scanned, 16.3 anybody else.",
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
      guestBoard('17.2 Scan, somebody at the event'),
      guestBoard('17.2 Scan, somebody at the event: 5 drinks', { drinks: 5 }),
      guestBoard('17.2 Scan, somebody at the event: 1 drink left', { drinks: 2 }, async () => {
        await hostScanned();
        await orderedAt(10, 2);
      }),
      guestBoard('17.2 Scan, somebody at the event: reward ready', {}, async () => {
        await orderedAt(60, 8);
        await hostScanned();
      }),
      guestBoard('16.9 Punches added, somebody at the event', { drinks: 5, then: 'add' }),
      duringEventBoard('16.3 Scan result, while an event is on', AYESHA.name),
      // The barista reads nothing of the event, nor that this person is not verified.
      duringEventBoard('16.3 Scan during an event, not verified', HIRA.name, hiraNotVerified),
    ],
  },
];
