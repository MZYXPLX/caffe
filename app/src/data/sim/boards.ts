// The canvas's boards, each as a state of the simulated world (D63). Opening a board resets the
// world, sets what the board draws (who is on the phone, where they stand, the time, the counter),
// and opens the screen. Screens read the world as for live play: a board is never faked on screen.
import type { StaffPreview } from '../../lib/preview';
import { lastVisitFrom, type LastVisit } from '../../lib/staffCopy';
import { parseRecord } from '../../lib/staffVisits';
import { AYESHA, HINA, HIRA, STAFF, type EventSet } from '../invented';
import {
  playAsCounter,
  playAsCustomer,
  setCounter,
  setLocation,
  setTimeOfDay,
  simSendCode,
  simSignOut,
  turnOffCounterAsCommotion,
} from './actions';
import { counterScanPass, recordAt, redeemAt, worldNow } from './counter';
import { forLater, signInOnCounter } from './counterPhone';
import { beforeNext } from './meanwhile';
import { newUuid } from './rules/auth';
import { passPayload, readyRewardsOf, type Shift } from './rules/loyalty';
import { simulatedCodes } from './scans';
import { eventsFrom } from './seed';
import { actOnWorld, currentWorld, loadWorld, resetWorld, updateWorld } from './store';
import { MINUTE_MS, windowOf } from './time';
import type { Location, SimStaff, World } from './types';

/**
 * Where a board opens: a route, and whether it is a tab already open underneath. `alone` opens it
 * with nothing underneath, as counter mode does.
 */
export type BoardRoute = {
  pathname: string;
  params?: Record<string, string>;
  tab?: boolean;
  alone?: boolean;
};

export type Board = { label: string; open: () => Promise<BoardRoute> };

export type BoardSection = { title: string; note?: string; boards: Board[] };

const GROVE = 'grove-coffee';
const GROVE_BRAND = 'grove';
const SPOT: Location = { kind: 'spot' };
const AT_GROVE: Location = { kind: 'cafe', cafeId: GROVE };

/** `at` makes each open start the screen afresh, even when it is already showing. */
const fresh = () => String(Date.now());

/** A board: reset, set up, then the route. */
function board(label: string, setup: () => Promise<unknown>, route: () => BoardRoute): Board {
  return {
    label,
    open: async () => {
      await resetWorld();
      await setup();
      return route();
    },
  };
}

const none = async () => {};
const minutes = (hour: number, minute = 0) => hour * 60 + minute;

/** Hira's counter invite, as the WhatsApp link opens it. */
function hiraInvite(): string {
  const world = currentWorld();
  const hira = world?.auth.accounts.find((a) => a.id === HIRA.id);
  const invite = world?.loyalty.invites.find((i) => i.phone === hira?.phone);
  return invite?.id ?? '';
}

async function events(set: EventSet) {
  await loadWorld();
  updateWorld((world) => ({
    catalogue: {
      ...world.catalogue,
      events: eventsFrom(set, Date.now() + world.clock.offsetMs),
      going: set === 'week' ? world.catalogue.going : { ayesha: [] },
    },
  }));
}

async function newCafe(cafeId: string) {
  await loadWorld();
  updateWorld((world) => ({ catalogue: { ...world.catalogue, newCafes: [cafeId] } }));
}

const home = (): BoardRoute => ({ pathname: '/', tab: true });

const explore = (preview = 'default'): BoardRoute => ({
  pathname: '/explore',
  params: { preview, at: fresh() },
  tab: true,
});

const list = (params: Record<string, string>): BoardRoute => ({
  pathname: '/explore/list',
  params: { ...params, at: fresh() },
  tab: true,
});

const checkIn = (preview?: string): BoardRoute => ({
  pathname: '/check-in',
  params: { cafe: GROVE, ...(preview ? { preview } : {}) },
});

const wallet = (pathname: string): BoardRoute => ({ pathname, tab: true });

/** Signed out, so the invite's sign-in runs as it would on Hira's own phone. */
const signedOut = () => simSignOut();

/** A code sent to Hira this many seconds ago. */
async function codeSent(secondsAgo: number) {
  await signedOut();
  await simSendCode(HIRA.phone);
  updateWorld((world) => ({
    auth: {
      ...world.auth,
      codes: world.auth.codes.map((c) =>
        c.phone === HIRA.phone ? { ...c, sentAt: c.sentAt - secondsAgo * 1000 } : c,
      ),
    },
  }));
}

/** Records a scan of Ayesha's pass at Grove, as the check-in boards' barista does. */
async function scanAtGrove(drinks: number): Promise<string | null> {
  await setLocation(AT_GROVE);
  const result = await counterScanPass(GROVE, drinks);
  const made = result?.rewards_created;
  const first = Array.isArray(made) ? (made[0] as { id?: string } | undefined) : undefined;
  return first?.id ?? null;
}

/** Ayesha's Lantern reward, earned before the world began. */
function lanternReward(): string {
  return (
    currentWorld()?.loyalty.rewards.find((r) => r.brandId === 'lantern' && !r.redeemedAt)?.id ?? ''
  );
}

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

/** Someone signed in on Grove's counter phone with their own number. */
async function signedInOnCounter(userId: string) {
  await atCounter();
  updateWorld((world) => signInOnCounter(world, userId, worldNow(world)));
}

const BILAL: Shift = { cafeId: GROVE, staffId: 'bilal' };

/** A number nobody in the world has: an invented customer, who has not used Commotion. */
const NEW_NUMBER = '300 0000031';

/** Ayesha's pass at that moment. */
function ayeshaCode(world: World, at: number): string {
  const phone = world.auth.devices.find((d) => d.userId === AYESHA.id && d.revokedAt === null)!;
  return passPayload(phone, windowOf(at));
}

/** Hira Javed's review of Grove, the one boards 8.12 and 8.13 report. */
const HIRA_REVIEW = 'rv-grove-coffee-3';

const reviews = (): BoardRoute => ({
  pathname: '/explore/reviews/grove-coffee',
  params: { at: fresh() },
  tab: true,
});

/** A visit to Grove a week ago, so Ayesha may review it. Its push was seen then. */
async function groveVisit() {
  await visitAgo(7 * 24 * 60, 1);
  updateWorld(({ inbox }) => ({
    inbox: { ...inbox, pushes: inbox.pushes.map((p) => ({ ...p, bannered: true })) },
  }));
}

/** A scan of Ayesha by Bilal some minutes ago: the code, and the visit as his phone keeps it. */
function visitAgo(minutesAgo: number, drinks: number): Promise<{ scan: string; last: LastVisit }> {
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

export const BOARD_SECTIONS: BoardSection[] = [
  {
    title: 'Sign in',
    note: 'Hira was added at the Grove counter a few minutes ago; these open her invite on a signed-out phone. Any +92 number signs in: the code comes as a WhatsApp message on the banner at the top.',
    boards: [
      board('1a Landing from the WhatsApp link', signedOut, () => ({
        pathname: '/sign-in/landing',
        params: { invite: hiraInvite() },
      })),
      board('1b Phone number, from the invite', signedOut, () => ({
        pathname: '/sign-in',
        params: { invite: hiraInvite() },
      })),
      board('1b Phone number, on its own', signedOut, () => ({ pathname: '/sign-in' })),
      board('1b Phone number, asked too soon', signedOut, () => ({
        pathname: '/sign-in',
        params: { invite: hiraInvite(), preview: 'tooSoon' },
      })),
      board(
        '1c Code, counting down',
        () => codeSent(18),
        () => ({
          pathname: '/sign-in/code',
          params: { phone: HIRA.phone, sentAt: String(Date.now() - 18_000), invite: hiraInvite() },
        }),
      ),
      board(
        '1c Code, countdown over',
        () => codeSent(61),
        () => ({
          pathname: '/sign-in/code',
          params: { phone: HIRA.phone, sentAt: String(Date.now() - 61_000), invite: hiraInvite() },
        }),
      ),
      board(
        '1c Code, asked too soon',
        () => codeSent(61),
        () => ({
          pathname: '/sign-in/code',
          params: {
            phone: HIRA.phone,
            sentAt: String(Date.now() - 61_000),
            invite: hiraInvite(),
            preview: 'tooSoon',
          },
        }),
      ),
      board(
        '1d Welcome, card ready',
        () => playAsCustomer(HIRA.id),
        () => ({ pathname: '/sign-in/welcome', params: { invite: hiraInvite() } }),
      ),
    ],
  },
  {
    title: 'Home',
    boards: [
      board('2 Home, a returning customer', none, home),
      board('2b Home, the first day', () => playAsCustomer(HIRA.id), home),
      board('2 Home, not near a café', () => setLocation({ kind: 'away' }), home),
    ],
  },
  {
    title: 'Explore',
    note: 'The map scrolls up only: drag down to move up to cafés further away. Ayesha stands in Gulberg III, 4 min from Grove, at 5 pm. Event pages come with S3.',
    boards: [
      board(
        '3a Explore, the map',
        () => setLocation(SPOT),
        () => explore(),
      ),
      board(
        '3b Explore, Lantern in focus',
        () => setLocation(SPOT),
        () => explore('focus'),
      ),
      board(
        '3d Explore, nothing open nearby',
        async () => {
          await setLocation(SPOT);
          await setTimeOfDay(minutes(3, 10));
        },
        () => explore('openNow'),
      ),
      board(
        '3e Explore, location off',
        async () => {
          await setLocation(SPOT);
          await setLocation({ kind: 'off' });
        },
        () => explore(),
      ),
      board(
        '3f Explore, 360 wide',
        () => setLocation(SPOT),
        () => explore('narrow'),
      ),
      board(
        '3a Explore, My cards on',
        () => setLocation(SPOT),
        () => explore('myCards'),
      ),
      board(
        'C1a Events on, one tonight',
        () => setLocation(SPOT),
        () => explore('events'),
      ),
      board(
        'C1b Events on, three at Grove tonight',
        async () => {
          await setLocation(SPOT);
          await events('groveTonight');
        },
        () => explore('events'),
      ),
      board(
        'C1c Events on, none this week',
        async () => {
          await setLocation(SPOT);
          await events('none');
        },
        () => explore('events'),
      ),
    ],
  },
  {
    title: 'List and search',
    note: 'Ranked by the ranking rule, so a café has the same place on the map, its page and every list. 5a opens with Open now on, as drawn. Thistle and Dovecote have under 5 reviews, so they show New.',
    boards: [
      board(
        '5a Ranked list, Gulberg III',
        () => setLocation(SPOT),
        () => list({ open: '1' }),
      ),
      board(
        '5a Ranked list, location off',
        () => setLocation({ kind: 'off' }),
        () => list({}),
      ),
      board(
        '5a Ranked list, all of Lahore',
        () => setLocation(SPOT),
        () => list({ scope: 'city' }),
      ),
      board(
        '5a Ranked list, Gulberg II with a new café',
        () => setLocation(SPOT),
        () => list({ area: 'Gulberg II' }),
      ),
      board(
        '5b Search, a neighbourhood ("Gulb")',
        () => setLocation(SPOT),
        () => list({ search: 'Gulb' }),
      ),
      board(
        '5b Search, a café by name ("lantern")',
        () => setLocation(SPOT),
        () => list({ search: 'lantern' }),
      ),
      board(
        '5c Search, no results ("bluebird")',
        () => setLocation(SPOT),
        () => list({ search: 'bluebird' }),
      ),
    ],
  },
  {
    title: 'Café',
    note: 'Grove at 5 pm, at 5:35 pm when it is closing soon, and at 7 pm when it has closed. On the map, tap the café in focus or its card for its sheet, and swipe the sheet up for its page.',
    boards: [
      board(
        '4a Café sheet, open',
        () => setLocation(SPOT),
        () => explore('selected'),
      ),
      board(
        '4b Café sheet, closing soon',
        async () => {
          await setLocation(SPOT);
          await setTimeOfDay(minutes(17, 35));
        },
        () => explore('selected'),
      ),
      board(
        '4c Café sheet, closed',
        async () => {
          await setLocation(SPOT);
          await setTimeOfDay(minutes(19));
        },
        () => explore('selected'),
      ),
      board(
        '4d Café sheet, a new café',
        async () => {
          await setLocation(SPOT);
          await newCafe(GROVE);
        },
        () => explore('selected'),
      ),
      board(
        '4e Full café page',
        () => setLocation(SPOT),
        () => explore('page'),
      ),
      board(
        '4f Café sheet, you are here',
        () => setLocation(AT_GROVE),
        () => explore('selected'),
      ),
      board(
        '4f You are here, after closing',
        async () => {
          await setLocation(AT_GROVE);
          await setTimeOfDay(minutes(19));
        },
        () => explore('selected'),
      ),
    ],
  },
  {
    title: 'Café reviews',
    note: 'Ayesha last checked in at Grove 52 days ago, so its reviews open locked; the boards that write or edit give her a Grove visit a week ago. Reports and hiding are for her only; the score never changes.',
    boards: [
      board('8.10 All reviews, locked', none, () => reviews()),
      board('8.10 All reviews, after a visit', groveVisit, () => reviews()),
      board('8.11 Write a review', groveVisit, () => ({
        pathname: '/write-review/grove-coffee',
      })),
      board('8.12 Report a review', none, () => ({ pathname: `/report-review/${HIRA_REVIEW}` })),
      board('8.13 Report sent', none, () => ({
        pathname: `/report-review/${HIRA_REVIEW}`,
        params: { sent: '1' },
      })),
    ],
  },
  {
    title: 'Check in',
    note: 'At Grove, where Ayesha holds a card at 4 of 6. The code renews every 30 seconds. In the 7b boards the barista scans the pass 2.5 seconds after it opens. To see 7c for real, open 7a, lock the phone and unlock it after the code has changed.',
    boards: [
      board(
        '7a Check-in pass',
        () => setCounter({ scanDrinks: 0 }),
        () => checkIn(),
      ),
      board(
        '7b Success, the card fills (2 drinks)',
        () => setCounter({ scanDrinks: 2 }),
        () => checkIn(),
      ),
      board(
        '7b Success, one drink',
        () => setCounter({ scanDrinks: 1 }),
        () => checkIn(),
      ),
      board(
        '7b Success, a new card (3 drinks)',
        () => setCounter({ scanDrinks: 3 }),
        () => checkIn(),
      ),
      board(
        '7c Expired code',
        () => setCounter({ scanDrinks: 0 }),
        () => checkIn('expired'),
      ),
    ],
  },
  {
    title: 'Wallet',
    note: 'Ayesha holds four cards. Lantern is a chain of two cafés, so its reward works at either; that reward expires in 5 days. Ferrow was started at the counter, with nothing since. In the 8d boards nobody scans the code; with the counter redeeming, the barista redeems it after 2.5 seconds.',
    boards: [
      board('8a Wallet, all punch cards', none, () => wallet('/wallet')),
      board(
        '8a Wallet, the first day',
        () => playAsCustomer(HIRA.id),
        () => wallet('/wallet'),
      ),
      board(
        '10.2 Wallet, no cards yet',
        () => playAsCustomer(HINA.id),
        () => wallet('/wallet'),
      ),
      board('8b Card, Grove Coffee', none, () => wallet('/wallet/grove-coffee')),
      board('8b Card, a chain with a reward (Lantern)', none, () => wallet('/wallet/lantern')),
      board('8b Card, joined at the counter (Ferrow)', none, () => wallet('/wallet/ferrow')),
      board(
        '8c Reward ready, card full today',
        () => scanAtGrove(2),
        () => wallet('/wallet/grove-coffee/reward'),
      ),
      board(
        '8c Reward kept, a new card (3 drinks)',
        () => scanAtGrove(3),
        () => wallet('/wallet/grove-coffee/reward'),
      ),
      board('8c Reward ready at a chain, expiring', none, () => wallet('/wallet/lantern/reward')),
      (() => {
        let reward: string | null = null;
        return board(
          '8d Redeem at Grove',
          async () => {
            reward = await scanAtGrove(2);
            await setCounter({ redeem: false });
          },
          () => ({ pathname: '/redeem', params: { cafe: GROVE, reward: reward ?? '' } }),
        );
      })(),
      board(
        '8d Redeem at a chain (Lantern)',
        () => setCounter({ redeem: false }),
        () => ({ pathname: '/redeem', params: { cafe: 'lantern', reward: lanternReward() } }),
      ),
    ],
  },
  {
    title: 'Staff and counter',
    note: 'Grove\'s counter phone. The PINs are invented: Hina Saleem 1111, Bilal Ahmed 2222, Sana Javed 3333. From board 12, Bilal is on shift and the PIN is typed for you; "Simulated scan" on the scanner stands in for a second phone. Pushes and the invite reach the customer when you play them again. The Preview bar under the counter leads back here.',
    boards: [
      board(
        '18 Counter set-up',
        () => playAsCustomer(HINA.id),
        () => ({ pathname: '/counter-setup' }),
      ),
      board('19a Counter, tap your name', atCounter, () => counter()),
      board('19a Counter, locked after 10 minutes', atCounter, () => counter({ preview: 'idle' })),
      board('19a Counter, no staff yet', noStaff, () => counter()),
      board('19b Counter, enter your PIN', atCounter, () => counter({ staff: 'bilal' })),
      board(
        '19b Counter, wrong PIN',
        () => bilalHas(() => ({ failures: 1 })),
        () => counter(BILAL_PIN),
      ),
      board(
        '19b Counter, too many wrong PINs',
        () => bilalHas((now) => ({ lockedUntil: new Date(now + 4 * 60_000).toISOString() })),
        () => counter(BILAL_PIN),
      ),
      board(
        '19b Counter, no PIN set',
        () => bilalHas(() => ({ pin: null })),
        () => counter(BILAL_PIN),
      ),
      board('19c Counter, shift ended', atCounter, () => counter({ preview: 'ended' })),
      board('20a Counter mode, sign in as an owner', atCounter, () =>
        counter({ preview: 'turnOff' }),
      ),
      board(
        '20a Counter mode, turn it off',
        () => signedInOnCounter(HINA.id),
        () => counter(),
      ),
      board(
        '20a Counter mode, not an owner',
        () => signedInOnCounter(AYESHA.id),
        () => counter(),
      ),
      board(
        '20b Counter mode turned off elsewhere',
        async () => {
          await atCounter();
          await turnOffCounterAsCommotion();
        },
        () => counter(),
      ),
      shiftBoard('12 Scanner', async () => ({ last: (await visitAgo(3, 2)).last })),
      shiftBoard('12 Scanner, camera off', () => ({ cameraOff: true })),
      shiftBoard('13 Scan result', async () => ({ scan: await codeFor(AYESHA.name), drinks: 2 })),
      shiftBoard('13 Scan result, reward ready', async () => ({ scan: await rewardReady() })),
      shiftBoard('13 Reward redeemed', async () => ({ scan: await rewardReady(), then: 'redeem' })),
      shiftBoard('14 Add a customer', () => ({ add: NEW_NUMBER })),
      shiftBoard('14 Add a customer, number too short', () => ({ add: '300 00000' })),
      shiftBoard('15 Punches added', async () => ({
        last: (await visitAgo(3, 2)).last,
        show: 'last',
      })),
      shiftBoard('15 Undo, are you sure', async () => ({
        last: (await visitAgo(3, 2)).last,
        show: 'confirm',
      })),
      problemBoard('21 Not a Commotion code', 'Not a Commotion code'),
      problemBoard('21 Code out of date', 'Out of date'),
      problemBoard('21 Signed out of Commotion', 'Signed out'),
      problemBoard('21 Code used at another café', 'Used at another café'),
      problemBoard('21 Punch undone', 'Undone'),
      problemBoard('21 They work here', 'Works here'),
      problemBoard('21 No connection', 'No connection'),
      shiftBoard('21c Same code scanned twice', async () => {
        const { scan } = await visitAgo(0, 2);
        return { scan };
      }),
      shiftBoard('22 Undo refused, too late', async () => ({
        last: (await visitAgo(12, 2)).last,
        show: 'undo',
      })),
      shiftBoard('22 Undo refused, newer visit', async () => {
        const { last } = await visitAgo(5, 1);
        await visitAgo(2, 1);
        return { last, show: 'undo' };
      }),
      shiftBoard('22 Undo refused, reward used', async () => {
        const { last } = await visitAgo(5, 2);
        updateWorld((world) => useReward(world, worldNow(world)));
        return { last, show: 'undo' };
      }),
      shiftBoard('23 Reward already used', async () => {
        const scan = await rewardReady();
        beforeNext('staff_redeem_reward', useReward);
        return { scan, then: 'redeem' };
      }),
      shiftBoard('23 Reward expired', async () => {
        const scan = await rewardReady();
        beforeNext('staff_redeem_reward', rewardExpired);
        return { scan, then: 'redeem' };
      }),
      shiftBoard('24 Customer added', () => ({ add: NEW_NUMBER, drinks: 2, send: newUuid() })),
      shiftBoard('24 Customer added, no message went out', () => {
        beforeNext('add_customer', 'inviteFails');
        return { add: NEW_NUMBER, drinks: 2, send: newUuid() };
      }),
      shiftBoard('24 Number already on Commotion', () => ({ add: AYESHA.phone, send: newUuid() })),
      shiftBoard('24 Number of someone who works here', () => ({
        add: HINA.phone,
        send: newUuid(),
      })),
    ],
  },
];
