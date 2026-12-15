// The canvas's boards, each as a state of the simulated world (D63). Opening a board resets the
// world, sets what the board draws (who is on the phone, where they stand, the time, the counter),
// and opens the screen. Screens read the world as for live play: a board is never faked on screen.
import { AYESHA, HINA, HIRA, STAFF, type EventSet } from '../invented';
import {
  playAsCounter,
  playAsCustomer,
  setCounter,
  setLocation,
  setTimeOfDay,
  simSendCode,
  simSignOut,
  turnOffCounterAsCaffe,
} from './actions';
import { counterScanPass, worldNow } from './counter';
import { signInOnCounter } from './counterPhone';
import { eventsFrom } from './seed';
import { currentWorld, loadWorld, resetWorld, updateWorld } from './store';
import type { Location, SimStaff } from './types';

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
    note: "Grove's counter phone. The PINs are invented: Hina Saleem 1111, Bilal Ahmed 2222, Sana Javed 3333. The Preview bar under the counter leads back here.",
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
          await turnOffCounterAsCaffe();
        },
        () => counter(),
      ),
    ],
  },
];
