// D1 (D110): the first version's screens in a nearly empty app. The launch day world has 4 cafés,
// none ranked, 5 people with XP, one challenge and one community that has not met. Beside it: 3
// and 5 cafés, no reviews, one person or nobody on the board, no challenge, no location.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';

import CommunitiesScreen from '../src/app/(tabs)/communities';
import CommunityScreen from '../src/app/(tabs)/communities/[id]';
import ExploreScreen from '../src/app/(tabs)/explore';
import CafeScreen from '../src/app/(tabs)/explore/cafe/[id]';
import CafeListScreen from '../src/app/(tabs)/explore/list';
import ReviewsScreen from '../src/app/(tabs)/explore/reviews/[id]';
import HomeScreen from '../src/app/(tabs)/home';
import LeaderboardScreen from '../src/app/(tabs)/leaderboard';
import ChallengeScreen from '../src/app/(tabs)/leaderboard/challenge/[id]';
import SeasonsScreen from '../src/app/(tabs)/leaderboard/seasons';
import WalletScreen from '../src/app/(tabs)/wallet';
import ResultScreen from '../src/app/leaderboard/result/[id]';
import OrganiserScreen from '../src/app/organiser/[communityId]';
import AnnounceScreen from '../src/app/organiser/[communityId]/announce';
import EditPageScreen from '../src/app/organiser/[communityId]/edit';
import PostedScreen from '../src/app/organiser/[communityId]/posted';
import PostEventScreen from '../src/app/organiser/[communityId]/post';
import ManageCafeScreen from '../src/app/owner/[cafeId]';
import OwnerReviewsScreen from '../src/app/owner/[cafeId]/reviews';
import WriteReviewScreen from '../src/app/write-review/[id]';
import { ExploreStateProvider } from '../src/components/explore/selection';
import { TOO_FEW_CAFES } from '../src/components/season/ChallengeView';
import { dataSource } from '../src/data';
import {
  playAsCustomer,
  resetWorld,
  setLocation,
  skipToNextMonth,
  startLaunchDay,
} from '../src/data/sim';
import type { LaunchOptions } from '../src/data/sim/seed';
import { getAppEnv } from '../src/lib/appEnv';
import { setFirstVersion } from '../src/lib/firstVersion';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn(() => 'dev') }));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('../src/lib/auth', () => ({
  useAuth: () => ({ status: 'signedIn' }),
  useAuthIfAny: () => null,
}));
const mockRouter = {
  navigate: jest.fn(),
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: () => true,
};
let mockParams: Record<string, string> = {};
// These screens stand alone here, with no page under them (ways-back.test.tsx has the real router).
jest.mock('../src/lib/backName', () => ({ useBackName: (otherwise: string) => otherwise }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    useNavigation: () => ({ getParent: () => undefined, isFocused: () => true }),
    usePathname: () => '/explore',
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
    useIsFocused: () => true,
    Redirect: () => null,
  };
});
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
const NORMAL = { width: 390, height: 780, scale: 3, fontScale: 1 };
/** The smallest phone with the largest text: 360 wide at 200%. */
const TIGHT = { width: 360, height: 640, scale: 3, fontScale: 2 };
let mockWindow = NORMAL;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getAppEnv).mockReturnValue('dev');
  mockWindow = NORMAL;
  mockParams = {};
  setFirstVersion(true);
});
afterEach(async () => {
  setFirstVersion(false);
  await resetWorld();
});

type Screen = ComponentType;

async function show(Screen: Screen, params: Record<string, string> = {}) {
  mockParams = params;
  await render(
    <ExploreStateProvider>
      <Screen />
    </ExploreStateProvider>,
  );
  await act(async () => {});
  const map = screen.queryByTestId('map-area');
  if (map) {
    await fireEvent(map, 'layout', {
      nativeEvent: { layout: { width: mockWindow.width, height: 560 } },
    });
  }
  await act(async () => {});
}

type Node = { props?: Record<string, unknown>; children?: unknown[] | null } | string | null;

/** Every word on the screen, seen or spoken. */
function words(): string[] {
  const found: string[] = [];
  const walk = (node: Node | Node[]) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node === null) return;
    if (typeof node === 'string') return void found.push(node);
    const label = node.props?.accessibilityLabel;
    if (typeof label === 'string') found.push(label);
    const children = (node.children ?? []) as Node[];
    // One text in pieces reads as one line.
    if (children.length && children.every((c) => typeof c === 'string')) {
      found.push(children.join(''));
    } else children.forEach(walk);
  };
  walk(screen.toJSON() as unknown as Node);
  return found;
}

/** What must never be said in a nearly empty app. */
const ODD =
  /(^|\D)1 (people|cafés|reviews|members|events|others|challenges|places|visits|punches)\b|\b1 of 1\b|\b0 of 0\b|undefined|NaN|\bnull\b|Infinity|[!—]/;

const CAFES: LaunchOptions['cafes'] = [
  ['grove-coffee', 0],
  ['juniper', 2],
  ['ferrow', 0],
  ['kiln-house', 1],
  ['lantern', 0],
];

const WORLDS: [name: string, options: LaunchOptions, located: boolean][] = [
  ['launch day', {}, true],
  ['3 cafés with no reviews', { cafes: CAFES.slice(0, 3).map(([id]) => [id, 0]) }, true],
  ['5 cafés', { cafes: CAFES }, true],
  ['only you on the board', { others: 0 }, true],
  ['nobody on the board', { others: 0, checkedIn: false }, true],
  ['no challenges', { challenges: [] }, true],
  ['location off', {}, false],
];

/** Every screen a customer reaches from the four tabs, and what shows it has drawn. */
const CUSTOMER: [name: string, Screen: Screen, params: Record<string, string>, testID: string][] = [
  ['Home', HomeScreen, {}, 'home'],
  ['the map', ExploreScreen, {}, 'map-card'],
  ['the list', CafeListScreen, {}, 'cafe-list'],
  ['search, ready to type', CafeListScreen, { type: '1' }, 'search-list'],
  ['search, nothing found', CafeListScreen, { search: 'zzz' }, 'search-empty'],
  ['a café with no reviews', CafeScreen, { id: 'grove-coffee' }, 'cafe-rating-new'],
  ['a café with 1 or 2 reviews', CafeScreen, { id: 'juniper' }, 'cafe-rating-new'],
  ['reviews, none', ReviewsScreen, { id: 'grove-coffee' }, 'reviews-summary'],
  ['reviews, 1 or 2', ReviewsScreen, { id: 'juniper' }, 'reviews-summary'],
  ['write a review', WriteReviewScreen, { id: 'grove-coffee' }, ''],
  ['the people board', LeaderboardScreen, {}, 'leaderboard-people'],
  ['the communities board', LeaderboardScreen, { show: 'communities' }, 'leaderboard-communities'],
  ['the challenges', LeaderboardScreen, { show: 'challenges' }, 'leaderboard-challenges'],
  ['past seasons', SeasonsScreen, {}, 'past-joined'],
  ['communities', CommunitiesScreen, {}, 'communities-none'],
  ['the community', CommunityScreen, { id: 'margin-notes' }, 'community-page'],
  ['the wallet', WalletScreen, {}, 'wallet'],
];

/** The screens whose top bar has the bell. */
const BELL = new Set([
  'Home',
  'the map',
  'the list',
  'the people board',
  'the communities board',
  'the challenges',
  'past seasons',
  'communities',
]);

describe.each(WORLDS)('%s', (_name, options, located) => {
  beforeEach(async () => {
    await startLaunchDay(options);
    if (!located) await setLocation({ kind: 'off' });
  });

  it.each(CUSTOMER)('%s says nothing odd, at 360 wide and 200% text too', async (...row) => {
    const [name, Screen, params, testID] = row;
    for (const window of [NORMAL, TIGHT]) {
      mockWindow = window;
      await show(Screen, params);
      if (testID) expect(screen.getByTestId(testID)).toBeOnTheScreen();
      const said = words();
      expect(said.length).toBeGreaterThan(2);
      expect(said.filter((line) => ODD.test(line))).toEqual([]);
      // Nothing is ranked, so no café shows a place or a score.
      // The list's order may be called top rated; no café is.
      const order = /^(Order: .+|Top rated)$/;
      const claims = said.filter((line) => !/-list$/.test(testID) || !order.test(line));
      expect(claims.filter((line) => /#\d+ in|Top cafés|Best ranked|Top rated/.test(line))).toEqual(
        [],
      );
      // The bell (D111) in the tabs' bars, and nowhere a word about a push.
      expect(screen.queryAllByRole('button', { name: /^Notifications/ })).toHaveLength(
        BELL.has(name) ? 1 : 0,
      );
      expect(said.filter((line) => /\bpush|alerts?\b/i.test(line))).toEqual([]);
      await screen.unmount();
    }
  });
});

describe('launch day, screen by screen', () => {
  beforeEach(async () => void (await startLaunchDay()));

  it('has every café on the map, all new, and the list too', async () => {
    const explore = await dataSource().explore();
    expect(explore!.cafes).toHaveLength(4);
    expect(explore!.cafes.every((cafe) => cafe.rank === null)).toBe(true);
    await show(ExploreScreen);
    expect(screen.getByText('Gulberg III · 4 cafés')).toBeOnTheScreen();
    expect(screen.getByText(/· 1 of 4$/)).toBeOnTheScreen();
    await screen.unmount();
    await show(CafeListScreen);
    expect(screen.getByText('Gulberg III · 4 cafés')).toBeOnTheScreen();
    expect(screen.getAllByText('New')).toHaveLength(4);
    expect(screen.queryByText(/#\d/)).toBeNull();
  });

  it('gives a café on its own no place in an order, and no way further up', async () => {
    await startLaunchDay({ cafes: [['grove-coffee', 0]] });
    await show(ExploreScreen);
    expect(screen.getByText('4 min walk · Open until 6 pm')).toBeOnTheScreen();
    const pan = createGestureController('scroll-map-pan');
    await act(async () => {
      pan.begin({ translationY: 0, velocityY: 0 });
      pan.activate({ translationY: 0, velocityY: 0 });
      pan.update({ translationY: -60, velocityY: 0 });
    });
    await act(async () => {});
    expect(screen.queryByTestId('map-hint')).toBeNull();
    await act(async () => pan.end({ translationY: -60, velocityY: 0 }));
  });

  it('promises no notification when there are no events', async () => {
    await show(ExploreScreen);
    await fireEvent.press(screen.getByRole('button', { name: 'Events' }));
    expect(screen.getByText('No events this week')).toBeOnTheScreen();
    expect(screen.queryByText(/Follow a community/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Show as a list' }));
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/explore/list');
  });

  it('says a café has one review, with nothing to sort', async () => {
    await show(CafeScreen, { id: 'kiln-house' });
    expect(screen.getByRole('button', { name: 'See the review' })).toBeOnTheScreen();
    await screen.unmount();
    await show(ReviewsScreen, { id: 'kiln-house' });
    expect(screen.getByText('1 review · Not ranked yet')).toBeOnTheScreen();
    expect(screen.queryByTestId('sort-recent')).toBeNull();
    await screen.unmount();
    await show(ReviewsScreen, { id: 'juniper' });
    expect(screen.getByTestId('sort-recent')).toBeOnTheScreen();
  });

  it('counts the others under the top three when you are in it', async () => {
    await show(LeaderboardScreen);
    expect(screen.getByTestId('season-top-3')).toHaveTextContent(/Ayesha Rana \(you\)/);
    expect(screen.getByText('2 others')).toBeOnTheScreen();
  });

  it('leaves no empty steps with only you on the board, and asks for a first check-in with nobody', async () => {
    await startLaunchDay({ others: 0 });
    await show(LeaderboardScreen);
    expect(screen.getByTestId('season-top').children).toHaveLength(1);
    expect(screen.getByLabelText('Top of the board')).toBeOnTheScreen();
    await screen.unmount();
    await startLaunchDay({ others: 0, checkedIn: false });
    await show(LeaderboardScreen);
    expect(screen.getByTestId('season-empty')).toBeOnTheScreen();
    expect(screen.getByText('Check in once to join')).toBeOnTheScreen();
  });

  it('ranks no community before an attendance, and has the one challenge or a line for none', async () => {
    await show(LeaderboardScreen, { show: 'communities' });
    expect(screen.queryByTestId('community-row-margin-notes')).toBeNull();
    expect(screen.getByText('The community board has not started yet.')).toBeOnTheScreen();
    await screen.unmount();
    await show(LeaderboardScreen, { show: 'challenges' });
    expect(screen.getAllByTestId(/^challenge-/)).toHaveLength(1);
    expect(screen.getByText('1 of 3 cafés')).toBeOnTheScreen();
    await screen.unmount();
    await startLaunchDay({ challenges: [] });
    await show(LeaderboardScreen, { show: 'challenges' });
    expect(screen.getByText('There are no challenges this season yet.')).toBeOnTheScreen();
  });

  it('says when a challenge asks for more than there is', async () => {
    await show(ChallengeScreen, { id: 'three-cafes' });
    expect(screen.queryByText(TOO_FEW_CAFES)).toBeNull();
    expect(screen.getAllByTestId('challenge-cafe')).toHaveLength(2);
    await screen.unmount();
    // Five neighbourhoods, and the cafés stand in three.
    await startLaunchDay({ challenges: ['neighbourhoods'] });
    await show(ChallengeScreen, { id: 'neighbourhoods' });
    expect(screen.getByText(TOO_FEW_CAFES)).toBeOnTheScreen();
    expect(screen.getAllByTestId('challenge-cafe')).toHaveLength(2);
    // Mornings can all be at the same café.
    await screen.unmount();
    await startLaunchDay({ challenges: ['early-bird'] });
    await show(ChallengeScreen, { id: 'early-bird' });
    expect(screen.queryByText(TOO_FEW_CAFES)).toBeNull();
  });

  it('ends the first season with the few who were in it', async () => {
    await startLaunchDay({ others: 1 });
    await skipToNextMonth();
    const id = await dataSource().season.resultToOpen();
    await show(ResultScreen, { id: id! });
    expect(screen.getByText('Top of the season')).toBeOnTheScreen();
    expect(screen.getByLabelText(/1 café, 0 challenges, 0 events\.$/)).toBeOnTheScreen();
    expect(words().filter((line) => ODD.test(line))).toEqual([]);
  });

  it('shows the community with 1 member and no organiser tools to a customer', async () => {
    await show(CommunityScreen, { id: 'margin-notes' });
    expect(screen.getByText('Hosted by Hira Javed · 1 member')).toBeOnTheScreen();
    expect(screen.queryByTestId(/^organiser-/)).toBeNull();
    expect(screen.queryByText('Organiser')).toBeNull();
  });
});

describe('the owner and the organiser on launch day', () => {
  beforeEach(async () => void (await startLaunchDay()));

  it.each([
    ['Manage café', ManageCafeScreen],
    ['its reviews', OwnerReviewsScreen],
  ] as [string, Screen][])('has %s with nothing in it yet', async (_name, Screen) => {
    await playAsCustomer('hina');
    for (const window of [NORMAL, TIGHT]) {
      mockWindow = window;
      await show(Screen, { cafeId: 'grove-coffee' });
      expect(words().filter((line) => ODD.test(line))).toEqual([]);
      expect(words().filter((line) => /Every review has a reply/.test(line))).toEqual([]);
      await screen.unmount();
    }
    await show(OwnerReviewsScreen, { cafeId: 'grove-coffee' });
    expect(screen.queryByTestId('filter-noReply')).toBeNull();
  });

  it('has the organiser with no events and 1 member, an event to post and a page to write on', async () => {
    await playAsCustomer('hira');
    const screens: Screen[] = [
      OrganiserScreen,
      PostEventScreen,
      CommunityScreen,
      AnnounceScreen,
      PostedScreen,
      EditPageScreen,
    ];
    for (const window of [NORMAL, TIGHT]) {
      mockWindow = window;
      for (const Screen of screens) {
        await show(Screen, { communityId: 'margin-notes', id: 'margin-notes' });
        expect(words().length).toBeGreaterThan(3);
        expect(words().filter((line) => ODD.test(line) || /push/i.test(line))).toEqual([]);
        await screen.unmount();
      }
    }
    await show(EditPageScreen, { communityId: 'margin-notes' });
    expect(screen.getByTestId('edit-page')).toBeOnTheScreen();
    expect(screen.getByTestId('edit-mark')).toBeOnTheScreen();
    expect(screen.getByText('0 of 6')).toBeOnTheScreen();
  });

  it('refuses anyone else in words, not with a blank page', async () => {
    for (const Screen of [ManageCafeScreen, OwnerReviewsScreen, OrganiserScreen, PostEventScreen]) {
      await show(Screen as Screen, { cafeId: 'grove-coffee', communityId: 'margin-notes' });
      expect(words().join(' ')).toMatch(/owner|organiser/i);
      expect(screen.queryByTestId('owner-events')).toBeNull();
      await screen.unmount();
    }
  });
});
