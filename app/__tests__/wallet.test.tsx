// S1 step 7: Wallet and rewards (canvas 8a to 8d). When a reward expires and when it says so,
// where a reward is used at a single café and at a chain (D48), saving a reward for later, the
// order Wallet shows the cards in, and the four screens. Nothing on the phone redeems a reward:
// only a barista's scan does (M5).
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, AppState, Linking } from 'react-native';

import RewardScreen from '../src/app/(tabs)/wallet/[cafe]/reward';
import CardScreen from '../src/app/(tabs)/wallet/[cafe]/index';
import WalletScreen from '../src/app/(tabs)/wallet/index';
import RedeemScreen from '../src/app/redeem';
import { dataSource, type KnownCard, type WalletCard, type WalletReward } from '../src/data';
import {
  ferrow,
  groveCoffee,
  lantern,
  lanternModelTown,
  oakline,
} from '../src/data/invented/cafes';
import { counterUndoLast, currentWorld, setCounter, setTimeOfDay } from '../src/data/sim';
import { COUNTER_DELAY_MS } from '../src/data/sim/counter';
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
  cardRule,
  EXPIRY_NOTICE_DAYS,
  expiryNotice,
  filledText,
  firstSight,
  isExpired,
  punchCard,
  readyRewards,
  redeemHref,
  redeemLabel,
  redeemNote,
  REWARD_LIFETIME_DAYS,
  rewardExpiresAt,
  rewardHref,
  rewardPlace,
  sinceText,
  sortCards,
  visitDetail,
  visitTitle,
  walletSummary,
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
const named = (cards: WalletCard[]) => cards.map((card) => card.brand.name);

const FULL = '10.4 Reward ready, card full today';
const FULL_AND_NEW = '10.4 Reward kept, a new card (3 drinks)';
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

describe('Where a reward is used (D48)', () => {
  it('names the café for a single café, and any of its cafés for a chain', () => {
    expect(rewardPlace(GROVE)).toBe('Your reward is used at Grove Coffee.');
    expect(rewardPlace(LANTERN)).toBe('Your reward works at any Lantern café.');
  });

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
    expect(redeemNote(later, later.rewards[0]!)).toBe(
      'They scan it to give you your drink. Your new card stays at 2 of 6.',
    );
    expect(redeemNote(filled, filled.rewards[0]!)).toBe(
      'They scan it to give you your drink. Your card starts again at 0 of 6.',
    );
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
    expect(redeemNote(after, after.rewards[0]!)).toBe(
      'They scan it to give you your drink. You keep your other reward.',
    );
  });
});

describe('Wallet order (canvas 8a)', () => {
  it('orders the board’s cards whatever order they come in', () => {
    const cards = invented();
    const board = ['Lantern', 'Grove Coffee', 'Oakline', 'Ferrow'];
    expect(named(sortCards(cards, NOW))).toEqual(board);
    expect(named(sortCards([...cards].reverse(), NOW))).toEqual(board);
    const [a, b, c, d] = cards;
    expect(named(sortCards([c!, a!, d!, b!], NOW))).toEqual(board);
  });

  it('puts the reward that expires first at the front', () => {
    // After the check-in boards' scan, Grove has a reward for 90 days and Lantern's ends in 5.
    expect(named(sortCards(invented('filled'), NOW))).toEqual([
      'Lantern',
      'Grove Coffee',
      'Oakline',
      'Ferrow',
    ]);
  });

  it('puts the card punched most recently first when two are as full', () => {
    const grove = { ...emptyGrove(), punches: 3 };
    const recent: WalletCard = {
      ...grove,
      brand: brand('Zed', 'Zed', [oakline]),
      history: [
        {
          id: 'z',
          at: new Date(NOW.getTime() - 1000).toISOString(),
          punches: 3,
          by: null,
          joined: true,
          cafe: oakline,
        },
      ],
    };
    const older = { ...grove, joinedAt: new Date(NOW.getTime() - DAY_MS).toISOString() };
    expect(named(sortCards([older, recent], NOW))).toEqual(['Zed', 'Grove Coffee']);
  });
});

describe('Wallet words (canvas 8a to 8d)', () => {
  it('writes the rewards, rules and dates as the boards do', () => {
    const cards = sortCards(invented(), NOW);
    const [lanternCard, grove, , ferrowCard] = cards;
    expect(walletSummary(cards)).toBe('4 cards · 1 reward ready.');
    expect(walletSummary(invented('firstDay'))).toBe('1 card.');
    expect(cardRule(grove!)).toBe('6 = 1 free drink');
    expect(cardRule(lanternCard!)).toBe('1 free drink');
    expect(redeemLabel('1 free drink')).toBe('Redeem free drink');
    expect(redeemLabel('Any slice of cake')).toBe('Redeem reward');
    expect(sinceText(new Date(grove!.joinedAt))).toBe('since 3 Sep');
    expect(visitTitle(grove!.history[0]!)).toBe('1 punch');
    expect(visitDetail(grove!.history[0]!, grove!.brand)).toBe('24 Oct, 8:40\u00a0am · by Bilal');
    expect(visitTitle(ferrowCard!.history[0]!)).toBe('1 punch · joined at the counter');
    expect(filledText(NOW, NOW)).toBe('Card full today');
    expect(filledText(new Date(lahoreMoment(2026, 11, 14, 18)), NOW)).toBe('Card full yesterday');
    expect(filledText(new Date(lahoreMoment(2026, 9, 24)), NOW)).toBe('Card full on 24 Oct');
  });

  it('leads each card, reward and code to its route', () => {
    expect(cardHref('grove-coffee')).toBe('/wallet/grove-coffee');
    expect(rewardHref('lantern')).toBe('/wallet/lantern/reward');
    expect(redeemHref('lantern', 'r1')).toBe('/redeem?cafe=lantern&reward=r1');
  });

  it('follows a check-in into the wallet it leaves', () => {
    const grove = (state: WalletState) => {
      const card = invented(state).find((c) => c.brand.id === 'grove')!;
      return { punches: card.punches, rewards: card.rewards.length };
    };
    expect(grove('returning')).toEqual({ punches: 4, rewards: 0 });
    expect(grove('filled')).toEqual({ punches: 0, rewards: 1 });
    expect(grove('filledAndNew')).toEqual({ punches: 1, rewards: 1 });
  });

  it('plays a reward’s success once in a run', () => {
    expect(firstSight('only-once')).toBe(true);
    expect(firstSight('only-once')).toBe(false);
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

describe('8a: Wallet', () => {
  it('lists the cards in the board’s order, with what each gives', async () => {
    await show(WalletScreen);
    expect(screen.getByRole('header', { name: 'Wallet' })).toBeTruthy();
    expect(screen.getByText('Your punch cards')).toBeTruthy();
    expect(screen.getByTestId('wallet-summary')).toHaveTextContent(
      '4 cards · 1 reward ready. Punches stay with the café that gave them.',
    );
    const cards = screen.getAllByTestId('wallet-card');
    expect(within(cards[0]!).getByText('Lantern')).toBeTruthy();
    expect(within(cards[0]!).getByText('Gulberg III and Model Town')).toBeTruthy();
    expect(within(cards[0]!).getByText('1 free drink')).toBeTruthy();
    expect(within(cards[1]!).getByText('Grove Coffee')).toBeTruthy();
    expect(within(cards[1]!).getByText('6 = 1 free drink')).toBeTruthy();
    expect(within(cards[2]!).getByText('Oakline')).toBeTruthy();
    expect(within(cards[3]!).getByText('Ferrow')).toBeTruthy();
    expect(cards[1]).toHaveAccessibleName(
      'Grove Coffee, Gulberg III, 4 of 6 punches, 2 more for your reward, 6 = 1 free drink',
    );
  });

  it('marks the card with a reward in pink, and its expiry in the caution colour', async () => {
    await show(WalletScreen);
    const [ready, ...others] = screen.getAllByTestId('wallet-card');
    expect(ready).toHaveStyle({ borderColor: colors.pink, borderWidth: 1 });
    for (const card of others) expect(card).not.toHaveStyle({ borderColor: colors.pink });
    const expiry = screen.getAllByTestId('wallet-card-expiry');
    expect(expiry).toHaveLength(1);
    expect(within(ready!).getByText('Reward expires in 5 days, on 20 Dec')).toHaveStyle({
      color: colors.caution,
    });
  });

  // The line under the cards that leads to the leaderboard is in leaderboard-kept.test.
  it('has nothing about XP, on the cards or under them, and no cyan', async () => {
    await show(WalletScreen);
    expect(screen.getAllByTestId('wallet-card').length).toBeGreaterThan(0);
    expect(screen.queryByText(/XP/)).toBeNull();
    expect(screen.queryByTestId('wallet-leaderboard')).toBeNull();
    expect(JSON.stringify(screen.toJSON())).not.toContain(colors.cyan);
  });

  it('opens a card with a reward at its reward, and the others at the card', async () => {
    await show(WalletScreen);
    const cards = screen.getAllByTestId('wallet-card');
    await fireEvent.press(cards[0]!);
    expect(mockRouter.push).toHaveBeenLastCalledWith('/wallet/lantern/reward');
    await fireEvent.press(cards[1]!);
    expect(mockRouter.push).toHaveBeenLastCalledWith('/wallet/grove-coffee');
    // It is a page from the ticket: Back, and no bell of its own.
    expect(screen.queryByLabelText('Notifications')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/explore');
  });

  it('shows the first day’s one card', async () => {
    await show(WalletScreen, {}, '10.2 Wallet, the first day');
    expect(screen.getByTestId('wallet-summary')).toHaveTextContent(
      '1 card. Punches stay with the café that gave them.',
    );
    const [card] = screen.getAllByTestId('wallet-card');
    expect(card).toHaveAccessibleName(
      'Grove Coffee, Gulberg III, 1 of 6 punches, 5 more for your reward, 6 = 1 free drink',
    );
    await fireEvent.press(card!);
    expect(mockRouter.push).toHaveBeenLastCalledWith('/wallet/grove-coffee');
  });

  it('shows what a card is and three steps when there is no card yet (board 10.2)', async () => {
    await show(WalletScreen, {}, '10.2 Wallet, no cards yet');
    expect(screen.getByTestId('wallet-empty')).toBeTruthy();
    expect(screen.getByText('Each café keeps its own card for you.')).toBeTruthy();
    expect(screen.getByText('Your first card starts with your first drink')).toBeTruthy();
    expect(
      screen.getByLabelText('Step 2. Order, then show your code at the counter.'),
    ).toBeTruthy();
    // No fake card and no sample café.
    expect(screen.queryAllByTestId('wallet-card')).toHaveLength(0);
    expect(screen.queryByTestId('wallet-leaderboard')).toBeNull();
    await fireEvent.press(screen.getByTestId('wallet-find-cafe'));
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/explore');
  });

  /** Each card's opacity and rise as drawn now, top to bottom. */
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

describe('8b: a card', () => {
  it('shows Grove’s card as the board draws it', async () => {
    await show(CardScreen, { cafe: 'grove-coffee' });
    expect(screen.getByText('Grove Coffee card')).toBeTruthy();
    expect(screen.getByText('Gulberg III · since 3 Sep')).toBeTruthy();
    expect(screen.getByTestId('card-punches')).toHaveAccessibleName('Punch card, 4 of 6');
    expect(screen.getByText('2 more for your reward', hidden)).toBeTruthy();
    expect(screen.getByText("Grove's rules")).toBeTruthy();
    const rules = screen.getByTestId('card-rules');
    expect(within(rules).getByText('6 punches = 1 free drink.')).toBeTruthy();
    expect(within(rules).getByText('Your reward is used at Grove Coffee.')).toBeTruthy();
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

  it('shows a chain’s card from either café, with its reward and where it works', async () => {
    await show(CardScreen, { cafe: 'lantern-model-town' });
    expect(screen.getByText('Lantern card')).toBeTruthy();
    expect(screen.getByText('Gulberg III and Model Town · since 18 Jul')).toBeTruthy();
    expect(screen.getByText('Your reward works at any Lantern café.')).toBeTruthy();
    const row = screen.getByTestId('reward-row');
    expect(within(row).getByText('Expires in 5 days, on 20 Dec')).toHaveStyle({
      color: colors.caution,
    });
    expect(screen.getAllByTestId('card-visit')[0]).toHaveAccessibleName(
      '2 punches, 21 Sep, 6:10\u00a0pm · Lantern · by Mahnoor',
    );
    await fireEvent.press(row);
    expect(mockRouter.push).toHaveBeenLastCalledWith(
      `/redeem?cafe=lantern&reward=${readyAt('lantern')}`,
    );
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

describe('8c: a reward ready', () => {
  it('plays the success once for each reward, not each time the page opens', async () => {
    const success = jest.spyOn(haptics, 'success');
    const first = await show(RewardScreen, { cafe: 'lantern' });
    expect(success).toHaveBeenCalledTimes(1);
    await first.unmount();
    await show(RewardScreen, { cafe: 'lantern' });
    expect(success).toHaveBeenCalledTimes(1);
  });

  it('shows the full card and its reward after the check-in fills it', async () => {
    await show(RewardScreen, { cafe: 'grove-coffee' }, FULL);
    expect(screen.getByText('1 reward ready')).toBeTruthy();
    expect(screen.getByTestId('reward-ready-card')).toHaveStyle({ borderColor: colors.pink });
    expect(screen.getByTestId('reward-place')).toHaveTextContent(
      'Your reward is used at Grove Coffee. Show your code at the counter to redeem.',
    );
    expect(screen.getByText('6 of 6 · full')).toHaveStyle({ color: colors.pink });
    expect(screen.getByText('Card full today')).toBeTruthy();
    expect(screen.getByText('For a full card · card starts again after')).toBeTruthy();
    expect(screen.queryByTestId('reward-expiry')).toBeNull();
    const redeem = screen.getByTestId('redeem');
    expect(redeem).toHaveAccessibleName('Redeem free drink');
    await fireEvent.press(redeem);
    expect(mockRouter.push).toHaveBeenLastCalledWith(
      `/redeem?cafe=grove-coffee&reward=${readyAt('grove')}`,
    );
  });

  it('keeps the reward while the rest of the order starts a new card', async () => {
    await show(RewardScreen, { cafe: 'grove-coffee' }, FULL_AND_NEW);
    expect(screen.getByText('1 of 6 · new card')).toBeTruthy();
    expect(
      screen.getByText('Card full today. Your reward is kept, and new punches go on this card.'),
    ).toBeTruthy();
    expect(screen.getByText('For the card you filled today')).toBeTruthy();
  });

  /** The sparkle's opacity and size as drawn now. */
  const sparkle = () => {
    const style = drawnStyle(screen.getByTestId('reward-sparkle', hidden));
    return {
      opacity: style.opacity as number,
      scale: (style.transform as { scale: number }[])[0]!.scale,
    };
  };

  it('grows the sparkle once from 80%, standard and ease out', async () => {
    await show(RewardScreen, { cafe: 'grove-coffee' }, FULL);
    await pass(16);
    expect(sparkle()).toEqual({ opacity: 1, scale: 0.8 });
    // It waits 240 ms, then grows over 240 ms: ease out, so most of the way in the first half.
    await pass(240 + 120);
    expect(sparkle().scale).toBeGreaterThan(0.9);
    expect(sparkle().scale).toBeLessThan(1);
    await pass(200);
    expect(sparkle()).toEqual({ opacity: 1, scale: 1 });
  });

  it('fades the sparkle in over 120 ms with less motion', async () => {
    reduceMotion.mockResolvedValue(true);
    await show(RewardScreen, { cafe: 'grove-coffee' }, FULL);
    await pass(60);
    expect(sparkle().scale).toBe(1);
    expect(sparkle().opacity).toBeGreaterThan(0);
    expect(sparkle().opacity).toBeLessThan(1);
    await pass(80);
    expect(sparkle()).toEqual({ opacity: 1, scale: 1 });
  });

  it('says at a chain that the reward works at any of its cafés, and when it expires', async () => {
    await show(RewardScreen, { cafe: 'lantern' });
    expect(screen.getByTestId('reward-place')).toHaveTextContent(
      'Your reward works at any Lantern café. Show your code at the counter to redeem.',
    );
    expect(within(screen.getByTestId('reward-expiry')).getByText(/Expires in 5 days/)).toHaveStyle({
      color: colors.caution,
    });
    expect(screen.getByTestId('redeem')).toHaveAccessibleName('Redeem free drink');
  });

  it('shows the card instead when no reward is ready', async () => {
    await show(RewardScreen, { cafe: 'grove-coffee' });
    expect(mockRouter.replace).toHaveBeenCalledWith('/wallet/grove-coffee');
  });
});

describe('8d: redeem', () => {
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

  it('shows the code and when it changes, with no digits to read out (D101)', async () => {
    await redeeming('grove-coffee', 'grove', AT_GROVE);
    const code = (await dataSource().redeemPass('grove-coffee', readyAt('grove')))!;
    expect(screen.getByText('Redeem at Grove Coffee')).toBeTruthy();
    expect(screen.getByText('1 free drink')).toBeTruthy();
    expect(screen.getByText('Show this to the barista')).toBeTruthy();
    expect(screen.getByTestId('redeem-note')).toHaveTextContent(
      'They scan it to give you your drink. Your card starts again at 0 of 6.',
    );
    expect(screen.getByTestId('redeem-card')).toHaveStyle({ borderColor: colors.pink });
    expect(shownCode()).toBe(code.codeFor(W));
    expect(screen.queryByText('Or read out this code', hidden)).toBeNull();
    expect(screen.queryByTestId('redeem-read-out', hidden)).toBeNull();
    expect(screen.getByTestId('redeem-countdown', hidden)).toHaveTextContent('0:18');
    expect(screen.getByTestId('redeem-countdown', hidden)).toHaveStyle({
      fontVariant: ['tabular-nums'],
    });
    // A reward 90 days from expiring says nothing about it.
    expect(screen.queryByTestId('redeem-expiry')).toBeNull();

    await pass(18_000);
    expect(shownCode()).toBe(code.codeFor(W + 1));
  });

  it('keeps the reward from "Not now" and from Close: showing the code redeems nothing', async () => {
    await redeeming('grove-coffee', 'grove', AT_GROVE);
    const reward = readyAt('grove');
    await fireEvent.press(screen.getByTestId('keep-reward'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('redeem-close'));
    expect(mockRouter.back).toHaveBeenCalledTimes(2);
    const card = await dataSource().walletCard('grove-coffee');
    expect(card?.rewards?.map((r) => r.id)).toEqual([reward]);
  });

  it('goes back once the barista has redeemed it, and the reward leaves the card', async () => {
    await redeeming('grove-coffee', 'grove', AT_GROVE);
    await act(async () => {
      await setCounter({ redeem: true });
    });
    await pass(COUNTER_DELAY_MS);
    await pass(0);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    const card = await dataSource().walletCard('grove-coffee');
    expect(card).toMatchObject({ punches: 0, rewards: [] });
  });

  it('says a chain’s reward works at any of its cafés, and when it expires', async () => {
    await redeeming('lantern', 'lantern', AT_LANTERN);
    expect(screen.getByText('Redeem at any Lantern café')).toBeTruthy();
    expect(screen.getByText('Expires in 5 days, on 20 Dec')).toHaveStyle({
      color: colors.caution,
    });
  });

  it('tells a new card it stays as it is', async () => {
    await redeeming('grove-coffee', 'grove', FULL_AND_NEW);
    expect(screen.getByTestId('redeem-note')).toHaveTextContent(
      'They scan it to give you your drink. Your new card stays at 1 of 6.',
    );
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
    expect(screen.getByTestId('redeem')).toBeTruthy();
  });

  it('goes back to Wallet when the reward is not there', async () => {
    await show(RedeemScreen, { cafe: 'grove-coffee', reward: 'no-such-reward' });
    expect(mockRouter.replace).toHaveBeenCalledWith('/wallet');
  });
});

describe('10.4: a closed café', () => {
  it('turns Redeem off while every café of the brand is closed', async () => {
    await openBoard('10.4 Reward ready at a chain, expiring');
    await setTimeOfDay(3 * 60 + 10);
    mockParams = { cafe: 'lantern' };
    await render(<RewardScreen />);
    await pass(0);
    expect(screen.getByTestId('redeem-closed')).toHaveTextContent(
      'Lantern is closed now. Redeem when it opens.',
    );
    await fireEvent.press(screen.getByTestId('redeem'));
    expect(mockRouter.push).not.toHaveBeenCalled();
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
