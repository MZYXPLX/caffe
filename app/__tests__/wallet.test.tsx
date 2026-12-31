// The wallet, one punch card, a reward that waits and its code (flow 19; 10.1 to 10.7, 18.4). When a reward
// ends and when it says so, saving one for later, and the screens. Nothing on the phone uses a reward up: only
// a barista's scan does. The order and the words are in wallet-order.test.ts.
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, AppState, Dimensions, Linking, StyleSheet } from 'react-native';

import RewardScreen from '../src/app/(tabs)/wallet/[cafe]/reward';
import CardScreen from '../src/app/(tabs)/wallet/[cafe]/index';
import WalletScreen from '../src/app/(tabs)/wallet/index';
import RedeemScreen from '../src/app/redeem';
import { RewardReady } from '../src/components/wallet/RewardReady';
import { dataSource, type KnownCard, type WalletReward } from '../src/data';
import {
  ferrow,
  groveCoffee,
  lantern,
  lanternModelTown,
  oakline,
} from '../src/data/invented/cafes';
import { counterUndoLast, currentWorld, setCounter, setTimeOfDay } from '../src/data/sim';
import { COUNTER_DELAY_MS } from '../src/data/sim/counter';
import { updateWorld } from '../src/data/sim/store';
import { LOOKS } from '../src/data/invented/looks';
import type { Brand, CardVisit } from '../src/data/types';
import { getAppEnv } from '../src/lib/appEnv';
import { windowAt } from '../src/lib/checkIn';
import { haptics } from '../src/lib/haptics';
import { lahoreMoment } from '../src/lib/lahore';
import {
  brandAreas,
  cardFace,
  cardHref,
  EXPIRY_NOTICE_DAYS,
  expiryNotice,
  firstSight,
  isExpired,
  NOWHERE,
  placeCard,
  punchCard,
  readyRewards,
  redeemHref,
  REWARD_LIFETIME_DAYS,
  rewardExpiresAt,
  rewardHref,
  visitDetail,
} from '../src/lib/wallet';
import { colors } from '../src/theme';
import { drawnStyle } from '../testing/screenJson';
import { boardExplore, boardWallet, openBoard, type WalletState } from '../testing/world';

const mockRouter = {
  back: jest.fn(),
  dismissTo: jest.fn(),
  navigate: jest.fn(),
  push: jest.fn(),
  replace: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  // The phone's Back is the first version's here, which this file leaves off.
  useFocusEffect: () => {},
  Redirect: ({ href }: { href: string }) => {
    mockRouter.replace(href);
    return null;
  },
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
// The QR code as its text, so a test can read which code is showing.
jest.mock('../src/components/ui/QrCode', () => {
  const actual = jest.requireActual('../src/components/ui/QrCode');
  const { createElement: mockCreate } = jest.requireActual('react');
  const { Text: MockText } = jest.requireActual('react-native');
  return {
    ...actual,
    QrCode: ({ value, expired, testID }: { value: string; expired?: boolean; testID?: string }) =>
      mockCreate(MockText, { testID: testID ?? 'qr' }, `${expired ? 'dim ' : ''}${value}`),
  };
});

const reduceMotion = jest.mocked(AccessibilityInfo.isReduceMotionEnabled);

/** 15 Dec 2026, 10 am on the phone: the boards' "since 3 Sep" and "24 Oct" fall from here. */
const NOW = new Date(lahoreMoment(2026, 11, 15, 10, 0));
/** Twelve seconds into a code window: "Changes in 0:18". */
const OPENED_AT = NOW.getTime() + 12_000;
const DAY_MS = 24 * 60 * 60 * 1000;

const hidden = { includeHiddenElements: true };

beforeEach(() => {
  jest.useFakeTimers({ now: OPENED_AT });
  jest.clearAllMocks();
  jest.mocked(getAppEnv).mockReturnValue('staging');
  reduceMotion.mockResolvedValue(false);
  mockParams = {};
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

/** Moves the clock, its timers and the animations on. */
async function pass(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

/** A screen in a board's world: Ayesha's four cards at 5 pm, unless a board says more. */
async function show(
  Screen: () => React.ReactNode,
  params: Record<string, string> = {},
  board = '10.1 Wallet, all punch cards',
) {
  await openBoard(board);
  mockParams = params;
  const view = await render(<Screen />);
  await pass(0);
  return view;
}

/** The app going to the background, the phone locking, or coming back. */
async function appState(state: 'active' | 'background') {
  // Every part of the screen that follows the app's state hears it: the code clock and the
  // screen brightness.
  const listeners = jest
    .mocked(AppState.addEventListener)
    .mock.calls.filter(([type]) => type === 'change')
    .map(([, listener]) => listener as (state: string) => void);
  await act(async () => {
    listeners.forEach((listener) => listener(state));
  });
}

const brand = (name: string, shortName: string, cafes: Brand['cafes']): Brand => ({
  id: shortName.toLowerCase(),
  name,
  shortName,
  cafes,
});
const GROVE = brand('Grove Coffee', 'Grove', [groveCoffee]);
const LANTERN = brand('Lantern', 'Lantern', [lantern, lanternModelTown]);

const reward = (id: string, expiresAt: Date): WalletReward => ({
  id,
  item: '1 free drink',
  earnedAt: new Date(expiresAt.getTime() - REWARD_LIFETIME_DAYS * DAY_MS).toISOString(),
  expiresAt: expiresAt.toISOString(),
  cafe: groveCoffee,
});

/** An empty Grove card at 6 slots, started today. */
function emptyGrove(): KnownCard {
  return {
    brand: GROVE,
    slots: 6,
    punches: 0,
    rewardText: '6 punches = 1 free drink',
    rewardItem: '1 free drink',
    rewardNote: null,
    joinedAt: NOW.toISOString(),
    rewards: [],
    history: [],
    walkMinutes: 4,
    place: { lat: 31.5102, lon: 74.3456 },
  };
}

/** Google Maps walking directions to a café on the map: its coordinates and nothing else. */
function mapsLink(id: string) {
  const { lat, lon, name } = boardExplore().cafes.find((cafe) => cafe.id === id)!;
  const at = encodeURIComponent(`${name}, ${lat.toFixed(6)},${lon.toFixed(6)}`);
  return `https://www.google.com/maps/dir/?api=1&destination=${at}&travelmode=walking`;
}

/** The invented wallet's cards, unordered as the data layer returns them. */
const invented = (state: WalletState = 'returning') => boardWallet(state).cards;

const FULL = '10.4 Reward ready, card full today';
/** The id of Ayesha's unused reward at a brand, in the live world. */
const readyAt = (brandId: string) =>
  currentWorld()!.loyalty.rewards.find((r) => r.brandId === brandId && !r.redeemedAt)!.id;

describe('Rewards expire (CLAUDE.md "Rewards")', () => {
  it('expires an unused reward 90 days after it was earned, to the minute', () => {
    expect(REWARD_LIFETIME_DAYS).toBe(90);
    const earned = new Date(Date.UTC(2026, 8, 21, 13, 10));
    expect(rewardExpiresAt(earned).toISOString()).toBe('2026-12-20T13:10:00.000Z');
    const r = reward('r', rewardExpiresAt(earned));
    expect(isExpired(r, new Date(Date.UTC(2026, 11, 20, 13, 9, 59)))).toBe(false);
    expect(isExpired(r, new Date(Date.UTC(2026, 11, 20, 13, 10)))).toBe(true);
  });

  it('drops expired rewards and puts the one that expires first at the front', () => {
    const later = reward('later', new Date(lahoreMoment(2026, 11, 30)));
    const soon = reward('soon', new Date(lahoreMoment(2026, 11, 18)));
    const gone = reward('gone', new Date(lahoreMoment(2026, 11, 15, 9, 59)));
    expect(readyRewards([later, gone, soon], NOW).map((r) => r.id)).toEqual(['soon', 'later']);
  });

  it('says when a reward expires from 7 days before, and not until then', () => {
    expect(EXPIRY_NOTICE_DAYS).toBe(7);
    const notice = (expires: Date) => expiryNotice(expires, NOW);
    expect(notice(new Date(lahoreMoment(2026, 11, 22, 10, 1)))).toBeNull();
    expect(notice(new Date(lahoreMoment(2026, 11, 22, 10, 0)))).toBe(
      'Expires in 7 days, on 22 Dec',
    );
    expect(notice(new Date(lahoreMoment(2026, 11, 20, 18, 10)))).toBe(
      'Expires in 5 days, on 20 Dec',
    );
    expect(notice(new Date(lahoreMoment(2026, 11, 16, 18, 10)))).toBe(
      'Expires tomorrow at 6:10\u00a0pm',
    );
    expect(notice(new Date(lahoreMoment(2026, 11, 15, 18, 10)))).toBe(
      'Expires today at 6:10\u00a0pm',
    );
    // Once expired it is gone from Wallet, so it says nothing.
    expect(notice(new Date(lahoreMoment(2026, 11, 15, 9, 0)))).toBeNull();
    expect(expiryNotice(new Date(lahoreMoment(2026, 11, 20, 18, 10)), NOW, 'Reward expires')).toBe(
      'Reward expires in 5 days, on 20 Dec',
    );
  });
});

describe('Where a card is', () => {
  it('says where the brand is', () => {
    expect(brandAreas(GROVE)).toBe('Gulberg III');
    expect(brandAreas(LANTERN)).toBe('Gulberg III and Model Town');
    expect(
      brandAreas(
        brand('Three', 'Three', [
          groveCoffee,
          lanternModelTown,
          { ...oakline, area: 'Johar Town' },
        ]),
      ),
    ).toBe('3 cafés');
  });

  it('names the café of each visit on a chain card, and not on a single café', () => {
    const visit: CardVisit = {
      id: 'v',
      at: new Date(lahoreMoment(2026, 9, 24, 8, 40)).toISOString(),
      punches: 2,
      by: 'Bilal',
      joined: false,
      cafe: lanternModelTown,
    };
    expect(visitDetail(visit, LANTERN)).toBe(
      '24 Oct, 8:40\u00a0am · Lantern Model Town · by Bilal',
    );
    expect(visitDetail({ ...visit, cafe: groveCoffee }, GROVE)).toBe(
      '24 Oct, 8:40\u00a0am · by Bilal',
    );
  });
});

describe('Saving a reward for later', () => {
  it('turns a full card into a reward that expires 90 days on, and the rest into a new card', () => {
    const card = { ...emptyGrove(), punches: 4 };
    const after = punchCard(card, { id: 'v', at: NOW, drinks: 3, by: 'Bilal', cafe: groveCoffee });
    expect(after.punches).toBe(1);
    expect(after.rewards).toHaveLength(1);
    expect(after.rewards[0]).toMatchObject({
      id: 'v-reward-1',
      item: '1 free drink',
      earnedAt: NOW.toISOString(),
      expiresAt: new Date(NOW.getTime() + 90 * DAY_MS).toISOString(),
    });
    expect(after.history[0]).toMatchObject({ id: 'v', punches: 3, by: 'Bilal', joined: false });
  });

  it('keeps a saved reward while the same order’s drinks punch a new card', () => {
    const filled = punchCard(
      { ...emptyGrove(), punches: 4 },
      { id: 'fill', at: NOW, drinks: 2, by: 'Bilal', cafe: groveCoffee },
    );
    expect(cardFace(filled)).toEqual({ punches: 6, full: true });
    const later = punchCard(filled, {
      id: 'next',
      at: new Date(NOW.getTime() + 60_000),
      drinks: 2,
      by: 'Bilal',
      cafe: groveCoffee,
    });
    expect(later.rewards.map((r) => r.id)).toEqual(['fill-reward-1']);
    expect(later.punches).toBe(2);
    expect(cardFace(later)).toEqual({ punches: 2, full: false });
  });

  it('keeps both rewards when a big order fills two cards', () => {
    const after = punchCard(emptyGrove(), {
      id: 'big',
      at: NOW,
      drinks: 13,
      by: 'Bilal',
      cafe: groveCoffee,
    });
    expect(after.rewards.map((r) => r.id)).toEqual(['big-reward-1', 'big-reward-2']);
    expect(after.punches).toBe(1);
  });
});

describe('The ways in', () => {
  it('leads each card, reward and code to its route', () => {
    expect(cardHref('grove-coffee')).toBe('/wallet/grove-coffee');
    expect(rewardHref('grove-coffee')).toBe('/wallet/grove-coffee/reward');
    expect(rewardHref('grove-coffee', 'r 1')).toBe('/wallet/grove-coffee/reward?reward=r%201');
    expect(redeemHref('grove-coffee', 'r1')).toBe('/redeem?cafe=grove-coffee&reward=r1');
  });

  it('plays a reward’s success once in a run', () => {
    expect(firstSight('one')).toBe(true);
    expect(firstSight('one')).toBe(false);
    expect(firstSight('another')).toBe(true);
  });
});

describe('The invented wallet', () => {
  it('has a chain of two cafés, with a reward that expires within 7 days', () => {
    const chain = invented().find((card) => card.brand.cafes.length > 1)!;
    expect(chain.brand.cafes.map((cafe) => cafe.id)).toEqual(['lantern', 'lantern-model-town']);
    expect(chain.rewards).toHaveLength(1);
    const left = Date.parse(chain.rewards[0]!.expiresAt) - OPENED_AT;
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThanOrEqual(7 * DAY_MS);
    // Its punches were given at both cafés.
    expect(new Set(chain.history.map((visit) => visit.cafe.id))).toEqual(
      new Set(['lantern', 'lantern-model-town']),
    );
  });

  it('knows where each card’s nearest café is, for Route', () => {
    for (const card of invented()) {
      const near = boardExplore().cafes.find((c) => c.id === card.brand.cafes[0]!.id)!;
      expect(card.place).toEqual({ lat: near.lat, lon: near.lon });
    }
  });

  it('has a card with nothing since it was started at the counter', () => {
    const card = invented().find((c) => c.brand.cafes[0]!.id === ferrow.id)!;
    expect(card.history).toEqual([expect.objectContaining({ joined: true, by: null, punches: 1 })]);
    expect(card.punches).toBe(1);
  });

  it('opens a chain’s card from any of its cafés', async () => {
    const a = await dataSource().walletCard('lantern');
    const b = await dataSource().walletCard('lantern-model-town');
    expect(a?.brand.id).toBe('lantern');
    expect(b?.brand.id).toBe('lantern');
    expect(await dataSource().walletCard('no-such-cafe')).toBeNull();
  });

  it('gives a production build no wallet, no card and no code', async () => {
    jest.mocked(getAppEnv).mockReturnValue('prod');
    expect(await dataSource().wallet()).toBeNull();
    expect(await dataSource().walletCard('grove-coffee')).toBeNull();
    expect(await dataSource().redeemPass('lantern', 'r1')).toBeNull();
  });
});

/** What a screen reader says of each, with plain spaces. */
const names = (id: string) =>
  screen
    .getAllByTestId(id)
    .map((one) => (one.props.accessibilityLabel as string).replace(/\u00a0/g, ' '));
const says = (id: string) =>
  screen.getByTestId(id).props.accessibilityLabel.replace(/\u00a0/g, ' ') as string;

describe('All punch cards (10.1, 10.2, 10.6)', () => {
  it('puts the reward on its street, and a row for each card, the closest to a reward first', async () => {
    await show(WalletScreen);
    expect(screen.getByRole('header', { name: 'Your punch cards' })).toBeTruthy();
    expect(screen.getByText('Punches stay with the café that gave them.')).toBeTruthy();
    // It ends in 5 days: in amber, with the date.
    expect(says('wallet-first-reward')).toMatch(
      /^1 free drink at Lantern, Keep it until 20 December, \d+ min walk$/,
    );
    expect(screen.getByTestId('wallet-first-state')).toHaveStyle({ color: colors.caution });
    expect(screen.queryByTestId('wallet-rewards')).toBeNull();
    expect(names('wallet-card')).toEqual([
      'Grove Coffee, 4 of 6 punches, 2 more for your reward, 6 = 1 free drink, Gulberg III',
      'Ferrow, 1 of 6 punches, 5 more for your reward, 6 = 1 free drink, Model Town',
      'Oakline, 3 of 10 punches, 7 more for your reward, 10 = 1 free drink, Gulberg III',
      // Its reward is a thing of its own: the card is at 0, never full.
      expect.stringMatching(/^Lantern, 0 of 8 punches, 8 more for your reward, 8 = 1 free drink, /),
    ]);
    expect(screen.queryByText('XP', { exact: false })).toBeNull();
  });

  it('puts the reward of the café they are at first, and the other in a row', async () => {
    await show(WalletScreen, {}, '10.6 Wallet, a card just filled');
    expect(says('wallet-first-reward')).toBe(
      "1 free drink at Grove Coffee, Reward ready, You're here",
    );
    expect(screen.getByTestId('wallet-first-state')).toHaveStyle({ color: colors.pink });
    expect(names('wallet-reward')).toEqual([
      expect.stringMatching(/^1 free drink at Lantern, Keep it until 20 December, \d+ min walk$/),
    ]);
    // One list: a line also between the last reward and the first card.
    const lined = (row: string) => {
      let at = screen.getAllByTestId(row)[0]!.parent;
      while (at && at.props.testID !== `${row}s`) {
        if (StyleSheet.flatten(at.props.style)?.borderTopWidth) return true;
        at = at.parent;
      }
      return false;
    };
    expect([lined('wallet-reward'), lined('wallet-card')]).toEqual([false, true]);
    expect(names('wallet-card')).toContain(
      'Grove Coffee, 0 of 6 punches, 6 more for your reward, 6 = 1 free drink, Gulberg III',
    );
  });

  it('gives each of two rewards from one order its own row', async () => {
    await show(WalletScreen, {}, '10.6 Wallet, two rewards from one order');
    expect(says('wallet-first-reward')).toMatch(/^1 free drink at Grove Coffee/);
    expect(names('wallet-reward')[0]).toMatch(/^1 free drink at Grove Coffee/);
    expect(names('wallet-reward')).toHaveLength(2);
    expect(names('wallet-card')).toContain(
      'Grove Coffee, 1 of 6 punches, 5 more for your reward, 6 = 1 free drink, Gulberg III',
    );
  });

  it('says no distance with location off', async () => {
    await show(WalletScreen, {}, '10.1 Wallet, location off');
    expect(says('wallet-first-reward')).toBe('1 free drink at Lantern, Keep it until 20 December');
  });

  it('opens the reward that was tapped, and each card at the card', async () => {
    await show(WalletScreen);
    await fireEvent.press(screen.getByTestId('wallet-first-reward'));
    expect(mockRouter.push).toHaveBeenLastCalledWith(
      `/wallet/lantern/reward?reward=${readyAt('lantern')}`,
    );
    await fireEvent.press(screen.getAllByTestId('wallet-card')[0]!);
    expect(mockRouter.push).toHaveBeenLastCalledWith('/wallet/grove-coffee');
  });

  it('breaks a line of parts between them, never inside "6 min walk"', async () => {
    await show(WalletScreen, {}, '10.1 Wallet, all punch cards');
    const as = { normalizer: (text: string) => text };
    const first = within(screen.getByTestId('wallet-first-reward'));
    expect(first.getByText(/ · \d+\u00a0min\u00a0walk$/, as)).toBeTruthy();
    expect(
      screen.getAllByText(/^6\u00a0=\u00a01\u00a0free\u00a0drink · Gulberg\u00a0III$/, as),
    ).toBeTruthy();
  });

  it('with no reward, stands the card closest to one on the street, and does not say it twice', async () => {
    await show(WalletScreen, {}, '10.1 Wallet, no reward: the card closest to one');
    expect(screen.queryByTestId('wallet-first-reward')).toBeNull();
    expect(says('wallet-first-card')).toMatch(/^Grove Coffee, 1 of 6 punches, 5 more/);
    expect(screen.queryByTestId('wallet-card')).toBeNull();
  });

  it('with no card, leads to the nearest café that has one', async () => {
    await show(WalletScreen, {}, '10.2 Wallet, no cards yet');
    expect(says('wallet-empty-cafe')).toMatch(/^Your first card starts here, at .+ min walk, Open/);
    // Their first punch stands at its door, not themselves: they are not there.
    expect(screen.getByTestId('wallet-empty-pin', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('home-people', { includeHiddenElements: true })).toBeNull();
    expect(
      screen.getByText(
        'Show your card at the counter. Every drink is a punch, and a full card is a free drink.',
      ),
    ).toBeTruthy();
    const cafes = boardExplore().cafes.filter((cafe) => cafe.slots !== null);
    const nearest = [...cafes].sort((a, b) => a.walkMinutes! - b.walkMinutes!)[0]!;
    expect(screen.getByTestId('wallet-see-cafe')).toHaveAccessibleName(`See ${nearest.name}`);
    await fireEvent.press(screen.getByTestId('wallet-see-cafe'));
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/explore');
  });

  it('keeps the way to that café at the bottom of the screen, and not at the end of the page', async () => {
    await show(WalletScreen, {}, '10.2 Wallet, no cards yet');
    expect(within(screen.getByTestId('wallet-action')).getByTestId('wallet-see-cafe')).toBeTruthy();
    expect(within(screen.getByTestId('wallet')).queryByTestId('wallet-see-cafe')).toBeNull();
  });

  it('with no card and location off, names the best ranked one, and no walk', async () => {
    await show(WalletScreen, {}, '10.2 Wallet, no cards yet, location off');
    expect(says('wallet-empty-cafe')).not.toMatch(/min walk/);
    expect(screen.getByTestId('wallet-see-cafe')).toBeTruthy();
  });

  /** Each row's opacity and rise as drawn now, top to bottom. */
  const arriving = () =>
    [0, 1, 2, 3].map((i) => {
      const style = drawnStyle(screen.getByTestId(`arrive-${i}`));
      return {
        opacity: style.opacity as number,
        rise: (style.transform as { translateY: number }[])[0]!.translateY,
      };
    });

  it('brings the cards in on the page spring, 80 ms apart, on the UI thread', async () => {
    await show(WalletScreen);
    await pass(40);
    const [first, , , last] = arriving();
    // The first card is on its way; the last waits its 240 ms.
    expect(first!.opacity).toBeGreaterThan(0);
    expect(first!.rise).toBeLessThan(8);
    expect(last).toEqual({ opacity: 0, rise: 8 });
    await pass(240);
    expect(arriving()[3]!.opacity).toBeGreaterThan(0);
    await pass(1_000);
    for (const card of arriving()) expect(card).toEqual({ opacity: 1, rise: 0 });
  });

  it('fades the cards in over 120 ms when the phone asks for less motion', async () => {
    reduceMotion.mockResolvedValue(true);
    await show(WalletScreen);
    await pass(60);
    // All together, half way through one fade, with no rise.
    for (const card of arriving()) {
      expect(card.rise).toBe(0);
      expect(card.opacity).toBeGreaterThan(0.3);
      expect(card.opacity).toBeLessThan(1);
    }
    await pass(80);
    for (const card of arriving()) expect(card).toEqual({ opacity: 1, rise: 0 });
  });
});

describe('One punch card (10.3, 10.7)', () => {
  it('shows Grove’s card as the board draws it', async () => {
    await show(CardScreen, { cafe: 'grove-coffee' });
    expect(screen.getByText('Grove Coffee card')).toBeTruthy();
    expect(screen.getByText('Gulberg III · since 3 Sep')).toBeTruthy();
    expect(screen.getByTestId('card-punches')).toHaveAccessibleName('Punch card, 4 of 6');
    expect(screen.getByText('2 more for your reward', hidden)).toBeTruthy();
    expect(screen.getByText("Grove's rules")).toBeTruthy();
    const rules = screen.getByTestId('card-rules');
    expect(within(rules).getByText('6 punches = 1 free drink.')).toBeTruthy();
    expect(within(rules).getByText('Punches can only be redeemed at Grove.')).toBeTruthy();
    expect(screen.getByTestId('no-rewards')).toBeTruthy();
    const visits = screen.getAllByTestId('card-visit');
    expect(visits.map((visit) => visit.props.accessibilityLabel)).toEqual([
      '1 punch, 24 Oct, 8:40\u00a0am · by Bilal',
      '2 punches, 12 Oct, 8:05\u00a0am · by Hamza',
      '1 punch, 3 Sep, 4:30\u00a0pm · by Bilal',
    ]);
  });

  it('routes to the café in Google Maps, and goes back to Wallet', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    // Ayesha stands 4 min from Grove.
    await show(CardScreen, { cafe: 'grove-coffee' }, '5.1 Explore, the map');
    const route = screen.getByTestId('card-route');
    expect(within(route).getByText('Route to Grove in Google Maps')).toBeTruthy();
    expect(route).toHaveAccessibleName('Route to Grove Coffee, 4 min walk. Opens Google Maps');
    await fireEvent.press(route);
    await pass(0);
    expect(openURL).toHaveBeenCalledWith(mapsLink('grove-coffee'));
    // The app's map never draws a route (D57): Explore is not asked to.
    expect(mockRouter.navigate).not.toHaveBeenCalled();
    expect(screen.queryByTestId('route-error')).toBeNull();
    await fireEvent.press(screen.getByTestId('back-to-wallet'));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('routes a chain’s card to its nearest café', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show(CardScreen, { cafe: 'lantern-model-town' });
    const route = screen.getByTestId('card-route');
    expect(within(route).getByText('Route to Lantern in Google Maps')).toBeTruthy();
    await fireEvent.press(route);
    await pass(0);
    expect(openURL).toHaveBeenCalledWith(mapsLink('lantern'));
  });

  it('says so in the danger colour when Google Maps does not open', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('No app can open this link'));
    await show(CardScreen, { cafe: 'grove-coffee' }, '5.1 Explore, the map');
    await fireEvent.press(screen.getByTestId('card-route'));
    await pass(0);
    expect(screen.getByText('Google Maps did not open. Try again.')).toHaveStyle({
      color: colors.danger,
    });
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      'Google Maps did not open. Try again.',
    );
  });

  it('shows a chain’s card from either café, with its reward and the day it ends', async () => {
    await show(CardScreen, { cafe: 'lantern-model-town' });
    expect(screen.getByText('Lantern card')).toBeTruthy();
    expect(screen.getByTestId('card-punches')).toHaveAccessibleName('Punch card, 0 of 8');
    expect(names('wallet-reward')).toEqual(['1 free drink at Lantern, Keep it until 20 December']);
    expect(screen.getByText('Punches can be redeemed at any Lantern café.')).toBeTruthy();
    expect(screen.queryByTestId('no-rewards')).toBeNull();
    await fireEvent.press(screen.getByTestId('wallet-reward'));
    expect(mockRouter.push).toHaveBeenLastCalledWith(
      `/wallet/lantern/reward?reward=${readyAt('lantern')}`,
    );
  });

  it('starts again at 0 with the reward under it, and Show my card at the café', async () => {
    await show(CardScreen, { cafe: 'grove-coffee' }, '10.7 Card, just started again');
    expect(screen.getByTestId('card-punches')).toHaveAccessibleName('Punch card, 0 of 6');
    expect(screen.getByText('6 more for your reward', hidden)).toBeTruthy();
    expect(names('wallet-reward')).toEqual([
      '1 free drink at Grove Coffee, Reward ready, Keep it until 15 March',
    ]);
    // The order that filled it can be shared.
    const [order] = screen.getAllByTestId('share-offer');
    expect(order!.props.accessibilityLabel.replace(/\u00a0/g, ' ')).toMatch(
      /^Share 2 punches\. From today, \d.* [ap]m\. Until tomorrow, \d.* [ap]m\.$/,
    );
    await fireEvent.press(order!);
    expect(mockRouter.push).toHaveBeenLastCalledWith(expect.stringMatching(/^\/share-punches\//));
    expect(screen.queryByTestId('card-route')).toBeNull();
    await fireEvent.press(screen.getByTestId('card-check-in'));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/check-in?cafe=grove-coffee');
  });

  it('shows a card started at the counter, with nothing since', async () => {
    await show(CardScreen, { cafe: 'ferrow' });
    const visits = screen.getAllByTestId('card-visit');
    expect(visits).toHaveLength(1);
    expect(visits[0]).toHaveAccessibleName('1 punch · joined at the counter, 9 Dec, 11:20\u00a0am');
  });

  it('says so where the customer holds no card', async () => {
    await show(CardScreen, { cafe: 'no-such-cafe' });
    expect(
      screen.getByText('You have no card here yet. Your first drink starts one.'),
    ).toBeTruthy();
  });
});

describe('Reward ready (10.4)', () => {
  it('plays the success once for each reward, not each time the page opens', async () => {
    const success = jest.spyOn(haptics, 'success');
    const first = await show(RewardScreen, { cafe: 'lantern' });
    expect(success).toHaveBeenCalledTimes(1);
    await first.unmount();
    await show(RewardScreen, { cafe: 'lantern' });
    expect(success).toHaveBeenCalledTimes(1);
  });

  it('at the café, says until when and opens the code: there is no Route', async () => {
    await show(RewardScreen, { cafe: 'grove-coffee' }, FULL);
    expect(screen.getByRole('header')).toHaveTextContent('1 free drink\nat Grove Coffee');
    expect(screen.getByTestId('reward-state')).toHaveTextContent('Reward ready');
    expect(screen.getByTestId('reward-state')).toHaveStyle({ color: colors.pink });
    expect(screen.getByTestId('reward-keep')).toHaveTextContent('Keep it until 15 March');
    expect(screen.getByTestId('reward-keep')).not.toHaveStyle({ color: colors.caution });
    expect(screen.queryByTestId('reward-place')).toBeNull();
    expect(screen.queryByTestId('reward-route')).toBeNull();
    const redeem = screen.getByTestId('redeem');
    expect(redeem).toHaveAccessibleName('Get my free drink');
    await fireEvent.press(redeem);
    expect(mockRouter.push).toHaveBeenLastCalledWith(
      `/redeem?cafe=grove-coffee&reward=${readyAt('grove')}`,
    );
  });

  it('draws its street to the end of the page, also where the words need more than the screen', async () => {
    await show(RewardScreen, { cafe: 'lantern' });
    const hidden = { includeHiddenElements: true };
    const { height } = Dimensions.get('window');
    const street = () => screen.getByTestId('reward-street', hidden);
    expect(street()).toHaveStyle({ height });
    await fireEvent(screen.getByTestId('reward-scroll'), 'contentSizeChange', 360, height + 180);
    expect(street()).toHaveStyle({ height: height + 180 });
  });

  it('away from it, Route is the main button and the code still opens', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show(RewardScreen, { cafe: 'lantern', reward: '' });
    expect(screen.getByTestId('reward-keep')).toHaveTextContent('Keep it until 20 December');
    expect(screen.getByTestId('reward-keep')).toHaveStyle({ color: colors.caution });
    expect(screen.getByTestId('reward-place')).toHaveTextContent('It works at any Lantern café.');
    await fireEvent.press(screen.getByTestId('reward-route'));
    await pass(0);
    expect(openURL).toHaveBeenCalledWith(mapsLink('lantern'));
    await fireEvent.press(screen.getByTestId('redeem'));
    expect(mockRouter.push).toHaveBeenLastCalledWith(
      `/redeem?cafe=lantern&reward=${readyAt('lantern')}`,
    );
  });

  it('turns the code’s button off while the café is closed, and says so', async () => {
    await show(RewardScreen, { cafe: 'lantern' }, '10.4 Reward ready, the café closed');
    expect(screen.getByTestId('redeem-off')).toHaveTextContent(
      'Lantern is closed now. Get your free drink when it opens.',
    );
    await fireEvent.press(screen.getByTestId('redeem'));
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('is never turned off by the listed hours for somebody who is there', async () => {
    await openBoard('10.4 Reward ready, the café closed');
    const lanternCard = boardWallet()!.cards.find((c) => c.brand.id === 'lantern')!;
    const placed = { ...placeCard(lanternCard, NOWHERE), open: false };
    const [reward] = readyRewards(lanternCard.rewards ?? [], NOW);
    const onGet = jest.fn();
    const page = (here: boolean) => (
      <RewardReady
        one={{ card: { ...placed, here }, reward: reward!, saved: false }}
        now={NOW}
        savedAt={null}
        offline={false}
        onClose={() => {}}
        onGet={onGet}
      />
    );
    const view = await render(page(false));
    expect(screen.getByTestId('redeem')).toBeDisabled();
    await view.rerender(page(true));
    expect(screen.queryByTestId('redeem-off')).toBeNull();
    await fireEvent.press(screen.getByTestId('redeem'));
    expect(onGet).toHaveBeenCalledTimes(1);
  });

  it('closes to where they came from', async () => {
    await show(RewardScreen, { cafe: 'lantern' });
    await fireEvent.press(screen.getByTestId('reward-close'));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('shows the card instead when no reward is ready', async () => {
    await show(RewardScreen, { cafe: 'grove-coffee' });
    expect(mockRouter.replace).toHaveBeenCalledWith('/wallet/grove-coffee');
  });
});

describe('Redeem (10.5)', () => {
  const W = windowAt(OPENED_AT);
  const shownCode = () => screen.getByTestId('redeem-qr', hidden).props.children as string;
  /** The redeem page in a board's world, at the reward that board is about. */
  async function redeeming(cafe: string, brandId: string, board: string) {
    await openBoard(board);
    mockParams = { cafe, reward: readyAt(brandId) };
    await render(<RedeemScreen />);
    await pass(0);
  }
  const AT_GROVE = '10.5 Redeem at Grove';
  const AT_LANTERN = '10.5 Redeem at a chain (Lantern)';

  const readOut = () => screen.queryByTestId('redeem-read-out');

  it('shows the code in the pink frame, the time left and 4 digits to read out', async () => {
    await redeeming('grove-coffee', 'grove', AT_GROVE);
    const code = (await dataSource().redeemPass('grove-coffee', readyAt('grove')))!;
    expect(screen.getByRole('header', { name: 'Show this to the barista' })).toBeTruthy();
    expect(screen.getByTestId('redeem-what')).toHaveTextContent('1 free drink at Grove Coffee');
    expect(shownCode()).toBe(code.codeFor(W));
    expect(screen.getByTestId('pass-timer')).toHaveAccessibleName('New code in 18 seconds');
    await pass(1);
    const first = (await dataSource().rewardDigits(readyAt('grove')))!;
    expect(first.digits).toMatch(/^\d{4}$/);
    expect(readOut()).toHaveTextContent(`Or read out this code${first.digits}`);
    // The code changes every 30 seconds and the digits do not. New ones come before they end.
    await pass(60_000);
    expect(shownCode()).not.toBe(code.codeFor(W));
    expect(readOut()).toHaveTextContent(`Or read out this code${first.digits}`);
    await pass(31_000);
    const next = (await dataSource().rewardDigits(readyAt('grove')))!;
    expect(next.digits).not.toBe(first.digits);
    expect(readOut()).toHaveTextContent(`Or read out this code${next.digits}`);
  });

  it('leaves the digits out without internet, and the code works as before', async () => {
    await openBoard(AT_GROVE);
    const ask = jest.spyOn(dataSource(), 'rewardDigits').mockRejectedValue(new Error('offline'));
    mockParams = { cafe: 'grove-coffee', reward: readyAt('grove') };
    await render(<RedeemScreen />);
    await pass(1);
    expect(screen.getByTestId('redeem-card')).toBeTruthy();
    expect(readOut()).toBeNull();
    ask.mockResolvedValue({ digits: '4821', goodFor: 120, askAgainIn: 90 });
    await pass(15_000);
    expect(readOut()).toHaveTextContent('Or read out this code4821');
    // It is gone again: these stay until they end, and not a second longer.
    ask.mockRejectedValue(new Error('offline'));
    await pass(118_000);
    expect(readOut()).toHaveTextContent('Or read out this code4821');
    await pass(3_000);
    expect(readOut()).toBeNull();
    ask.mockRestore();
  });

  it('does not ask for digits over and over in the last second before new ones', async () => {
    await openBoard(AT_GROVE);
    const ask = jest
      .spyOn(dataSource(), 'rewardDigits')
      .mockResolvedValue({ digits: '4821', goodFor: 30, askAgainIn: 0 });
    mockParams = { cafe: 'grove-coffee', reward: readyAt('grove') };
    await render(<RedeemScreen />);
    await pass(1);
    for (let i = 0; i < 9; i++) await pass(100);
    expect(ask).toHaveBeenCalledTimes(1);
    await pass(200);
    expect(ask).toHaveBeenCalledTimes(2);
    ask.mockRestore();
  });

  it('keeps the reward from "Not now" and from Close: showing the code redeems nothing', async () => {
    await redeeming('grove-coffee', 'grove', AT_GROVE);
    const reward = readyAt('grove');
    // Filled, as Done is: the street does not show behind its words.
    expect(screen.getByTestId('keep-reward')).toHaveStyle({ backgroundColor: colors.bg });
    await fireEvent.press(screen.getByTestId('keep-reward'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('pass-close'));
    expect(mockRouter.back).toHaveBeenCalledTimes(2);
    const card = await dataSource().walletCard('grove-coffee');
    expect(card?.rewards?.map((r) => r.id)).toEqual([reward]);
  });

  it('says so once the barista has scanned it, and the reward leaves the card', async () => {
    const success = jest.spyOn(haptics, 'success');
    await redeeming('grove-coffee', 'grove', AT_GROVE);
    await act(async () => {
      await setCounter({ redeem: true });
    });
    await pass(COUNTER_DELAY_MS);
    await pass(0);
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(screen.getByRole('header')).toHaveTextContent('1 free drink\nat Grove Coffee');
    expect(screen.getByTestId('reward-gone')).toHaveTextContent(/^Used today, .*[ap]m$/);
    expect(success).toHaveBeenCalledTimes(1);
    const card = await dataSource().walletCard('grove-coffee');
    expect(card).toMatchObject({ punches: 0, rewards: [] });
    await fireEvent.press(screen.getByTestId('reward-used-done'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  /** The order that filled the card is undone at the counter: the server takes the reward back. */
  const takeBack = () =>
    act(async () => {
      const at = new Date().toISOString();
      updateWorld(({ loyalty }) => ({
        loyalty: {
          ...loyalty,
          rewards: loyalty.rewards.map((r) =>
            r.brandId === 'grove' && !r.redeemedAt ? { ...r, voidedAt: at } : r,
          ),
        },
      }));
    });

  it('never says "used" of one that was taken back, also when a friend had filled the card', async () => {
    const success = jest.spyOn(haptics, 'success');
    await redeeming('grove-coffee', 'grove', AT_GROVE);
    // Nothing in the card's own history says so: the visit was the friend's.
    await takeBack();
    await pass(0);
    await pass(0);
    expect(screen.getByTestId('reward-gone')).toHaveTextContent(
      'The order that filled this card was taken back at the counter',
    );
    expect(success).not.toHaveBeenCalled();
  });

  it('says no more than it knows while the server cannot say, and then what became of it', async () => {
    const success = jest.spyOn(haptics, 'success');
    await redeeming('grove-coffee', 'grove', AT_GROVE);
    const asked = jest.spyOn(dataSource(), 'rewardEnd').mockRejectedValue(new Error('no answer'));
    await takeBack();
    await pass(0);
    await pass(0);
    expect(screen.getByTestId('reward-gone')).toHaveTextContent('It is not on your card any more');
    expect(success).not.toHaveBeenCalled();
    asked.mockResolvedValue({ how: 'used', at: new Date(OPENED_AT - 60_000).toISOString() });
    await act(async () => {
      await setTimeOfDay(10 * 60 + 5);
      updateWorld(({ loyalty }) => ({ loyalty: { ...loyalty } }));
    });
    await pass(0);
    expect(screen.getByTestId('reward-gone')).toHaveTextContent(/^Used today, .*9:59.am$/);
    expect(success).toHaveBeenCalledTimes(1);
  });

  it('says that its time is over when it ends while the code is open', async () => {
    await redeeming('lantern', 'lantern', AT_LANTERN);
    jest.spyOn(dataSource(), 'redeemPass').mockResolvedValue(null);
    jest.setSystemTime(OPENED_AT + 6 * DAY_MS);
    // The clock moves on: the code is read again.
    await act(async () => {
      await setTimeOfDay(17 * 60 + 30);
    });
    await pass(0);
    await pass(0);
    expect(screen.getByTestId('reward-gone')).toHaveTextContent('Its 90 days are over');
  });

  it('names a chain, and that any of its cafés will do', async () => {
    await redeeming('lantern', 'lantern', AT_LANTERN);
    expect(screen.getByTestId('redeem-what')).toHaveTextContent('1 free drink at Lantern');
    expect(screen.getByTestId('redeem-place')).toHaveTextContent('It works at any Lantern café.');
  });

  it('expires the code when the app comes back after its window, keeping the reward', async () => {
    const warning = jest.spyOn(haptics, 'warning');
    await redeeming('lantern', 'lantern', AT_LANTERN);
    await appState('background');
    await pass(20_000);
    await appState('active');
    expect(screen.getByTestId('redeem-expired')).toBeTruthy();
    expect(warning).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      'This code has expired. Your reward is kept.',
    );
    await fireEvent.press(screen.getByTestId('redeem-new-code'));
    await pass(0);
    expect(screen.getByTestId('redeem-page')).toBeTruthy();
  });

  it('goes back to Wallet when the reward is not there', async () => {
    await show(RedeemScreen, { cafe: 'grove-coffee', reward: 'no-such-reward' });
    expect(mockRouter.replace).toHaveBeenCalledWith('/wallet');
  });
});

describe('10.3: a punch taken back', () => {
  it('stays in the history, crossed through, with the reason', async () => {
    await openBoard('10.4 Reward ready, card full today');
    await counterUndoLast();
    mockParams = { cafe: 'grove-coffee' };
    await render(<CardScreen />);
    await pass(0);
    const reasons = screen.getAllByTestId('card-visit-undone');
    expect(reasons).toHaveLength(1);
    expect(reasons[0]).toHaveTextContent(/^Taken back by /);
    expect(screen.getAllByTestId('card-visit')[0]).toHaveAccessibleName(/Taken back by/);
  });
});

describe('the café on a card', () => {
  it('keeps its own building and paint (D65)', async () => {
    await openBoard('10.4 Reward ready at a chain, expiring');
    const wallet = await dataSource().wallet();
    const cards = wallet?.cards ?? [];
    expect(cards.length).toBeGreaterThan(0);
    const cafes = cards.flatMap((card) => card.brand.cafes);
    for (const cafe of cafes) expect(cafe.look).toEqual(LOOKS[cafe.id]);
  });
});
