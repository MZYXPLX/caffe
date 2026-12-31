// The wallet when something is missing or odd (flow 19; 18.4): a kept copy, no internet, a slow answer, nobody
// signed in, a long name, a reward that is no drink, and the largest text on a narrow phone.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, PixelRatio } from 'react-native';

import { lahoreMoment } from '../src/lib/lahore';
import CardScreen from '../src/app/(tabs)/wallet/[cafe]/index';
import RewardScreen from '../src/app/(tabs)/wallet/[cafe]/reward';
import WalletScreen from '../src/app/(tabs)/wallet/index';
import { WalletList } from '../src/components/wallet/WalletList';
import { howItWorks } from '../src/components/wallet/WalletEmpty';
import type { Loaded, MapCafe, Wallet, WalletCard } from '../src/data';
import { fromCopy } from '../src/data/copies';
import { NOWHERE, placeCard, sortCards, waitingRewards } from '../src/lib/wallet';
import { boardWallet, openBoard } from '../testing/world';

const mockRouter = {
  back: jest.fn(),
  navigate: jest.fn(),
  push: jest.fn(),
  replace: jest.fn(),
  setParams: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  usePathname: () => '/wallet',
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
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn(() => 'staging') }));
let mockAuth: { status: string } | null = null;
jest.mock('../src/lib/auth', () => ({
  ...jest.requireActual('../src/lib/auth'),
  useAuth: () => mockAuth,
  useAuthIfAny: () => mockAuth,
}));
let mockOffline = false;
jest.mock('../src/lib/connection', () => ({
  ...jest.requireActual('../src/lib/connection'),
  useNoInternet: () => mockOffline,
  useOnline: () => !mockOffline,
}));
let mockCard: Loaded<WalletCard | null> | null = null;
jest.mock('../src/data', () => {
  const actual = jest.requireActual('../src/data');
  return {
    ...actual,
    useWalletCard: (cafe: string | undefined) => mockCard ?? actual.useWalletCard(cafe),
  };
});

const NOW = new Date(lahoreMoment(2026, 11, 15, 17, 30));
const READ_AT = lahoreMoment(2026, 11, 15, 17, 14);
const BOARD = '10.1 Wallet, all punch cards';
const settle = () => act(async () => void jest.advanceTimersByTime(0));

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  jest.clearAllMocks();
  mockParams = {};
  mockCard = null;
  mockAuth = null;
  mockOffline = false;
  await openBoard(BOARD);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

/** The wallet as the phone kept it: `old` once the server could not be reached, else while it updates. */
function kept(old: boolean): Loaded<Wallet | null> & { status: 'ready' } {
  const data = fromCopy({ cards: boardWallet()!.cards } as Wallet, old);
  return old
    ? { status: 'ready', data, asOf: READ_AT }
    : { status: 'ready', data, updating: true, savedAt: READ_AT };
}
const plain = (one: { props: { accessibilityLabel?: string } }) =>
  one.props.accessibilityLabel!.replace(/\u00a0/g, ' ');

function list(loaded: Loaded<Wallet | null>, more: Partial<Parameters<typeof WalletList>[0]> = {}) {
  const held = loaded.status === 'ready' ? (loaded.data?.cards ?? []) : [];
  const cards = held.map((card) => placeCard(card, NOWHERE));
  return render(
    <WalletList
      loaded={loaded}
      rewards={waitingRewards(cards, NOWHERE, NOW)}
      cards={sortCards(cards)}
      nearest={null}
      settled
      clock={0}
      now={NOW}
      onReward={() => {}}
      onCard={() => {}}
      onCafe={() => {}}
      onFindCafe={() => {}}
      onBack={() => {}}
      {...more}
    />,
  );
}

describe('From a kept copy', () => {
  it('without internet, says how old it is, and a reward is saved, never ready', async () => {
    mockOffline = true;
    await list(kept(true));
    expect(screen.getByTestId('saved-line')).toHaveTextContent(
      /No internet\..*Showing your cards as of 5:14.pm\./,
    );
    expect(plain(screen.getByTestId('wallet-first-reward'))).toMatch(
      /^1 free drink at Lantern, Saved, 5:14 pm/,
    );
    expect(screen.queryByText('Reward ready')).toBeNull();
    // The cards as they were, and the code still works.
    expect(plain(screen.getAllByTestId('wallet-card')[0]!)).toMatch(/^Grove Coffee, 4 of 6/);
    expect(screen.getByTestId('my-code')).toHaveAccessibleName('Show my card');
  });

  it('while it updates, the reward keeps its row and says it is saved; then it is ready in place', async () => {
    const view = await list(kept(false));
    expect(screen.queryByTestId('saved-line')).toBeNull();
    expect(plain(screen.getByTestId('wallet-first-reward'))).toMatch(/Saved, 5:14 pm/);
    await view.unmount();
    await list({ status: 'ready', data: boardWallet() });
    expect(plain(screen.getByTestId('wallet-first-reward'))).not.toMatch(/Saved/);
  });

  it('the reward opens, and its button says that it needs the internet', async () => {
    mockOffline = true;
    const card = boardWallet()!.cards.find((one) => one.brand.id === 'lantern')!;
    mockCard = { status: 'ready', data: fromCopy(card as WalletCard, true), asOf: READ_AT };
    mockParams = { cafe: 'lantern' };
    await render(<RewardScreen />);
    await settle();
    expect(screen.getByTestId('reward-state')).toHaveTextContent(/Saved, 5:14.pm/);
    expect(screen.getByTestId('redeem-off')).toHaveTextContent(
      'No internet. You need it to get your free drink.',
    );
    expect(screen.getByTestId('redeem')).toBeDisabled();
  });

  it('the reward says why its button waits while the copy is checked', async () => {
    const card = boardWallet()!.cards.find((one) => one.brand.id === 'lantern')!;
    mockCard = {
      status: 'ready',
      data: fromCopy(card as WalletCard, false),
      updating: true,
      savedAt: READ_AT,
    };
    mockParams = { cafe: 'lantern' };
    await render(<RewardScreen />);
    await settle();
    expect(screen.getByTestId('redeem')).toBeDisabled();
    expect(screen.getByTestId('redeem-off')).toHaveTextContent(
      'Checking that your reward is still there.',
    );
  });

  it('what was fresh a moment ago is saved too, once the internet is gone', async () => {
    mockOffline = true;
    const card = boardWallet()!.cards.find((one) => one.brand.id === 'lantern')!;
    mockCard = { status: 'ready', data: card, asOf: READ_AT };
    mockParams = { cafe: 'lantern' };
    await render(<CardScreen />);
    await settle();
    expect(plain(screen.getByTestId('wallet-reward'))).toMatch(/Saved, 5:14 pm/);
    expect(screen.getByTestId('saved-line')).toHaveTextContent(/your card as of 5:14.pm/);
  });

  it('a copy from before the scan waits for the answer, and does not send them to the card', async () => {
    const card = boardWallet()!.cards.find((one) => one.brand.id === 'grove')!;
    mockCard = { status: 'ready', data: fromCopy(card as WalletCard, false), updating: true };
    mockParams = { cafe: 'grove-coffee', get: '1' };
    await render(<RewardScreen />);
    await settle();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(screen.getByTestId('no-card')).toBeTruthy();
  });
});

describe('Signed out', () => {
  const signIn = async () => {
    expect(screen.queryByText(/first card|no card here/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
  };

  it('the wallet asks them to sign in, and does not say that they have no card', async () => {
    mockAuth = { status: 'signedOut' };
    await list({ status: 'ready', data: null });
    await signIn();
    expect(mockRouter.push).toHaveBeenCalledWith('/sign-in?next=%2Fwallet');
  });

  it('so do a card and a reward, as from an old link', async () => {
    mockAuth = { status: 'signedOut' };
    mockCard = { status: 'ready', data: null };
    mockParams = { cafe: 'lantern' };
    for (const Page of [CardScreen, RewardScreen]) {
      const view = await render(<Page />);
      await settle();
      await signIn();
      await view.unmount();
    }
    expect(mockRouter.push).toHaveBeenCalledTimes(2);
  });

  it('somebody signed in with no card reads that the first drink starts one', async () => {
    mockAuth = { status: 'signedIn' };
    await list({ status: 'ready', data: null });
    expect(screen.getByTestId('wallet-empty')).toBeTruthy();
  });
});

describe('Before anything is known', () => {
  it('shows its title and an outline, also while the first of two rewards could still change', async () => {
    const view = await list({ status: 'loading' });
    expect(screen.getByRole('header', { name: 'Your punch cards' })).toBeTruthy();
    expect(screen.queryByTestId('wallet-empty')).toBeNull();
    await view.unmount();
    await list({ status: 'ready', data: boardWallet() }, { settled: false });
    expect(screen.queryByTestId('wallet-first-reward')).toBeNull();
  });

  it('with no café known, leads to the map', async () => {
    const onFindCafe = jest.fn();
    await list({ status: 'ready', data: null }, { onFindCafe });
    expect(screen.queryByTestId('wallet-see-cafe')).toBeNull();
    await fireEvent.press(screen.getByTestId('wallet-find-cafe'));
    expect(onFindCafe).toHaveBeenCalled();
  });

  it('says what it could not load', async () => {
    await list({ status: 'error' });
    expect(screen.getByTestId('wallet')).toHaveTextContent(/This did not load/);
  });
});

describe('Odd cafés and phones', () => {
  it('puts the café’s own words where its reward is no drink', () => {
    const cake = { rewardText: '8 punches = 1 slice of cake' } as MapCafe;
    expect(howItWorks(cake)).toMatch(/a full card is a slice of cake\.$/);
    expect(howItWorks(null)).toMatch(/a full card is a free drink\.$/);
  });

  it('shows whole names at 360 wide with the largest text', async () => {
    const window = { width: 360, height: 640, scale: 2, fontScale: 2 };
    jest.spyOn(Dimensions, 'get').mockReturnValue(window);
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(2);
    const wallet = boardWallet()!;
    const [first, ...rest] = wallet.cards;
    const name = 'The Corner House Coffee and Reading Room';
    const long = { ...first!, brand: { ...first!.brand, name } };
    await list({ status: 'ready', data: { cards: [long, ...rest] } });
    const words = screen.getAllByText(new RegExp(name));
    expect(words.length).toBeGreaterThan(0);
    for (const one of words) expect(one.props.numberOfLines).toBeUndefined();
  });

  it('the wallet of the board opens as a page with the way back', async () => {
    await render(<WalletScreen />);
    await settle();
    await fireEvent.press(screen.getByTestId('top-bar-back'));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/explore');
  });
});
