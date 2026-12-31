// Home in each of its states (docs/LAUNCH-FLOWS.md, flow 20; boards 7.1, 7.2 and 7.35 to 7.41): what comes
// first, what stays under it, where each part leads, and the dates it writes. What comes before what is
// tested on its own (home-first.test.ts).
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Text } from 'react-native';

import HomeScreen from '../src/app/(tabs)/home';
import { dataSource } from '../src/data';
import { currentWorld } from '../src/data/sim';
import { MARGIN_NOTES_EVENT } from '../src/data/invented';
import { checkedIn, friendsAt } from '../src/data/sim/boards/atCafes';
import { setConnection } from '../src/data/sim/connection';
import { updateWorld } from '../src/data/sim/store';
import { getAppEnv } from '../src/lib/appEnv';
import { clock, daysLeftText, greeting, longDay, startsText } from '../src/lib/dates';
import { lahoreMoment } from '../src/lib/lahore';
import { checkServer } from '../src/lib/supabase';
import { useAskedCafe } from '../src/lib/openCafeOnMap';
import { colors } from '../src/theme';
import { openBoard } from '../testing/world';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
jest.mock('../src/lib/supabase', () => ({ checkServer: jest.fn() }));
// Home alone has no sign-in around it; a case sets this to be signed out.
let mockAuthStatus: 'signedOut' | null = null;
jest.mock('../src/lib/auth', () => ({
  useAuthIfAny: () => (mockAuthStatus ? { status: mockAuthStatus } : null),
}));
const mockRouter = { navigate: jest.fn(), push: jest.fn(), dismissAll: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
let mockWindow = { width: 360, height: 780, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));

const mockGetAppEnv = jest.mocked(getAppEnv);
const hidden = { includeHiddenElements: true };

/** The day the canvas draws: Thursday 29 October, in the evening. */
const BOARD_NOW = new Date(lahoreMoment(2026, 9, 29, 20, 0));

beforeEach(() => {
  jest.useFakeTimers({ now: BOARD_NOW });
  jest.clearAllMocks();
  mockParams = {};
  mockAuthStatus = null;
  mockWindow = { width: 360, height: 780, scale: 3, fontScale: 1 };
  mockGetAppEnv.mockReturnValue('dev');
  jest.mocked(checkServer).mockResolvedValue('reachable');
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const HERE = '7.1 Home, checked in at a café';
const SOMEBODY_NEW = '7.2 Home, somebody new';
const EVENING = '7.35 Home, an ordinary evening';
const TONIGHT = '7.36 Home, your event is tonight';
const IN = '7.36 Home, you are in';
const HOSTING = '7.36 Home, an event you host';
const FULL = '7.38 Home, after your card is full';
const NO_CARD = '7.39 Home, at a café without a punch card';
const AWAY = '7.1 Home, not near a café';

const settle = (ms = 400) => act(async () => jest.advanceTimersByTimeAsync(ms));

/** Home in a board's world, on the day the boards draw. */
async function renderHome(board: string | null = HERE) {
  if (board) await openBoard(board);
  await render(shown);
  await screen.findByRole('button', { name: 'Your page' });
  await settle();
}

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const tap = (id: string) => fireEvent.press(screen.getByTestId(id));
const wentTo = () => mockRouter.navigate.mock.calls.at(-1)?.[0];
/** Every testID of a scene: only one comes first. */
const SCENES = [
  'home-first-here',
  'home-first-friend',
  'home-first-event',
  'home-first-reward',
  'home-first-day',
  'home-first-near',
];
const scenes = () => SCENES.filter((id) => screen.queryByTestId(id));
/** The café the map was asked for, by its id. */
function onMap() {
  expect(wentTo()).toBe('/explore');
  return String(screen.getByTestId('asked').props.children);
}
function Asked() {
  return <Text testID="asked">{useAskedCafe()?.id}</Text>;
}
const shown = (
  <>
    <HomeScreen />
    <Asked />
  </>
);

describe('the top of Home', () => {
  it('greets by time of day, with their initials, area and today', async () => {
    await renderHome();
    expect(screen.getByRole('header', { name: 'Afternoon, Ayesha' })).toBeOnTheScreen();
    expect(screen.getByText('Gulberg III · Thursday 29 Oct')).toBeOnTheScreen();
    expect(screen.getByText('AR')).toBeOnTheScreen();
    await press(/^Notifications/);
    expect(wentTo()).toBe('/notifications');
    await tap('home-ticket');
    expect(wentTo()).toBe('/wallet?from=/home');
  });

  it('opens Your page from the round at the left', async () => {
    await renderHome();
    await tap('home-profile');
    expect(wentTo()).toBe('/profile/page');
  });

  it('uses the narrow gutter at 360 wide', async () => {
    await renderHome();
    expect(screen.getByTestId('home').props.contentContainerStyle).toEqual(
      expect.arrayContaining([expect.objectContaining({ paddingHorizontal: 16 })]),
    );
  });

  it('says nothing of XP, seasons, challenges or a place', async () => {
    for (const board of [HERE, EVENING, SOMEBODY_NEW]) {
      await renderHome(board);
      expect(screen.queryByText(/XP|leaderboard|challenge|season/i)).toBeNull();
      await screen.unmount();
    }
  });
});

it.each([
  [HERE, 'home-first-here'],
  [NO_CARD, 'home-first-here'],
  [EVENING, 'home-first-friend'],
  [TONIGHT, 'home-first-event'],
  ['7.1 Home, a free drink is ready', 'home-first-reward'],
  ['7.1 Home, only the nearest café', 'home-first-near'],
  ['7.1 Home, location off', 'home-first-near'],
  [SOMEBODY_NEW, 'home-first-day'],
])('%s: only %s comes first', async (board, scene) => {
  await renderHome(board);
  expect(scenes()).toEqual([scene]);
  if (board.endsWith('location off')) expect(screen.queryByText(/min walk|Nearest/)).toBeNull();
});

describe('7.1 Home, checked in', () => {
  it('shows that café with their card there, and one primary button', async () => {
    await renderHome();
    expect(scenes()).toEqual(['home-first-here']);
    expect(screen.getByText(/^You're here · until 4:\d\d pm$/)).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: /^You are at Grove Coffee, .*Opens the café$/ }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Show my card' })).toHaveStyle({
      backgroundColor: colors.action,
    });
    expect(screen.getByText(/more for your reward/)).toHaveStyle({ color: colors.pink });
    // Grove's card stands above; the others are under it.
    expect(screen.getByRole('header', { name: 'Your other cards' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Grove Coffee, .* punches/ })).toBeNull();
  });

  it('opens the café on the map, the card and a hangout', async () => {
    await renderHome();
    await tap('home-first-here');
    expect(onMap()).toBe('grove-coffee');
    await press('Show my card');
    expect(wentTo()).toEqual({ pathname: '/check-in', params: { cafe: 'grove-coffee' } });
    await press(/^Start a hangout at/);
    await settle();
    expect(JSON.stringify([mockRouter.push.mock.calls, wentTo()])).toContain('grove-coffee');
  });

  it('keeps the reward as a row, and its way back leads here', async () => {
    await renderHome();
    await tap('home-reward');
    expect(wentTo()).toMatch(/^\/wallet\/lantern\/reward\?reward=[^&]+&from=\/home$/);
  });

  it('goes on to the next thing after "I\'ve left"', async () => {
    await renderHome();
    await press(/^I've left/);
    await settle();
    expect(screen.queryByTestId('home-first-here')).toBeNull();
    expect(screen.queryByText(/You're here/)).toBeNull();
    expect(scenes()).toHaveLength(1);
  });

  it('goes on to the next thing when the two hours end while it is open', async () => {
    await renderHome();
    await act(async () => void (await jest.advanceTimersByTimeAsync(2 * 3_600_000 + 60_000)));
    expect(screen.queryByText(/You're here/)).toBeNull();
    expect(scenes()).toHaveLength(1);
    expect(scenes()).not.toContain('home-first-here');
  });

  it('starts a full card again at 0, with its reward as a row that says they are there', async () => {
    await renderHome(FULL);
    const rewards = screen.getAllByTestId('home-reward');
    expect(rewards[0]!.props.accessibilityLabel).toMatch(
      /at Grove Coffee, reward ready, You're here$/,
    );
    expect(screen.getByText('6 more for your reward')).toBeOnTheScreen();
  });

  it('has no card and one button at a café without one, and says nothing about that', async () => {
    await renderHome(NO_CARD);
    expect(scenes()).toEqual(['home-first-here']);
    expect(screen.queryByRole('button', { name: 'Show my card' })).toBeNull();
    expect(screen.getByRole('button', { name: /^Start a hangout at/ })).toBeOnTheScreen();
    expect(screen.queryByText(/no punch card|no card|without a/i)).toBeNull();
    expect(screen.getByRole('header', { name: 'Your cards' })).toBeOnTheScreen();
  });
});

describe('7.35 Home, a friend is out', () => {
  it('says who is where, and opens that café', async () => {
    await renderHome(EVENING);
    expect(scenes()).toEqual(['home-first-friend']);
    expect(screen.getByText(/ is at Grove Coffee$/)).toBeOnTheScreen();
    expect(screen.getByTestId('home-scene-line')).toHaveTextContent(
      '4 min walk · Closes at 6\u00a0pm, in 30 min',
    );
    await tap('home-first-friend');
    expect(onMap()).toBe('grove-coffee');
  });

  it('says the same of a friend whose page is private, with a letter for a face', async () => {
    await openBoard(EVENING);
    updateWorld(({ pages }) => ({
      pages: {
        ...pages,
        pages: Object.fromEntries(
          Object.entries(pages.pages).map(([id, page]) => [id, { ...page, audience: 'hangouts' }]),
        ),
      },
    }));
    await renderHome(null);
    expect(scenes()).toEqual(['home-first-friend']);
    const words = screen.getByText(/ is at Grove Coffee$/);
    const [name] = String(words.props.children);
    const door = within(screen.getByTestId('home-people', hidden));
    expect(door.getByText(name!, hidden)).toBeTruthy();
    expect(screen.queryByText(/private/i)).toBeNull();
    await tap('home-first-friend');
    expect(onMap()).toBe('grove-coffee');
  });

  it('has everybody at that door, and only counts who is elsewhere', async () => {
    await openBoard(EVENING);
    await friendsAt('grove-coffee', 2);
    await renderHome(null);
    const door = within(screen.getByTestId('home-people', hidden));
    expect(door.getByText('+1', hidden)).toBeTruthy();
    expect(screen.queryByText(/more friend/)).toBeNull();
  });

  it('shows none of them without internet, and says nothing false', async () => {
    await renderHome(EVENING);
    await act(async () => setConnection('offline'));
    await settle();
    expect(screen.queryByTestId('home-first-friend')).toBeNull();
    expect(screen.queryByText(/ is at /)).toBeNull();
    expect(scenes()).toHaveLength(1);
    await act(async () => setConnection('online'));
  });

  it('says so when nobody is seen by friends, and lets them be', async () => {
    await openBoard(EVENING);
    await checkedIn('grove-coffee', false);
    await renderHome(null);
    expect(screen.getByText("Friends don't see you ·")).toBeOnTheScreen();
    await tap('let-friends-see');
    await settle();
    expect(screen.queryByText("Friends don't see you ·")).toBeNull();
  });
});

describe('7.36 Home, an event tonight', () => {
  it("puts the community's mark over the café, and opens your ticket", async () => {
    await renderHome(TONIGHT);
    expect(scenes()).toEqual(['home-first-event']);
    expect(screen.getByText(/, tonight$/)).toBeOnTheScreen();
    expect(screen.getByText('Open my ticket')).toBeOnTheScreen();
    expect(within(screen.getByTestId('home-street', hidden)).getByText('MN', hidden)).toBeTruthy();
    // It stands above, so it is no row.
    expect(screen.queryByTestId('home-event')).toBeNull();
    await tap('home-first-event');
    expect(wentTo()).toBe(`/communities/ticket/${MARGIN_NOTES_EVENT}`);
  });

  it('is a row with the ticket beside it while something else comes first', async () => {
    await renderHome(TONIGHT);
    await act(() => friendsAt('grove-coffee', 1));
    await settle();
    expect(scenes()).toEqual(['home-first-friend']);
    expect(screen.getByTestId('home-event')).toBeOnTheScreen();
    await press(/^Open my ticket for /);
    expect(wentTo()).toBe(`/communities/ticket/${MARGIN_NOTES_EVENT}`);
    await tap('home-event');
    expect(wentTo()).toBe(`/communities/event/${MARGIN_NOTES_EVENT}`);
  });

  it('says that you are in once the host has scanned it, and opens the event', async () => {
    await renderHome(IN);
    expect(scenes()).toEqual(['home-first-event']);
    expect(screen.getByText("You're in")).toBeOnTheScreen();
    expect(screen.queryByText(/ticket/i)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /\. You're in\. Opens the event$/ }));
    expect(wentTo()).toBe(`/communities/event/${MARGIN_NOTES_EVENT}`);
  });

  it('opens their own page of it for an organiser', async () => {
    await renderHome(HOSTING);
    expect(screen.getByText('Open your event')).toBeOnTheScreen();
    expect(screen.queryByText(/ticket/i)).toBeNull();
    await tap('home-first-event');
    expect(wentTo()).toMatch(/^\/organiser\/margin-notes\/event\//);
  });
});

describe('7.2 Home, the first day', () => {
  it('says how far the first coffee is, and has a friend to add', async () => {
    await renderHome(SOMEBODY_NEW);
    expect(scenes()).toEqual(['home-first-day']);
    expect(
      screen.getByRole('header', { name: /^Your first coffee is \d+\sminutes away$/ }),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('home-will-show')).toBeOnTheScreen();
    expect(screen.queryByTestId('home-cards')).toBeNull();
    await tap('home-see-cafe');
    expect(onMap()).toBeTruthy();
    await tap('home-add-friend');
    expect(wentTo()).toBe('/friends/code');
  });
});

describe('Home when nothing is on', () => {
  /** A world with nobody out, no event tonight and no reward. */
  async function quiet(board = AWAY) {
    await openBoard(board);
    await friendsAt('', 0);
    const data = (await dataSource().home())!;
    jest.spyOn(dataSource(), 'home').mockResolvedValue({ ...data, rewards: [], event: null });
  }

  it('shows the nearest café, with the walk and until when it is open', async () => {
    await quiet();
    await renderHome(null);
    expect(scenes()).toEqual(['home-first-near']);
    expect(screen.getByTestId('home-scene-line')).toHaveTextContent(
      /^Nearest café · \d+ min walk · Open until /,
    );
    expect(screen.queryByTestId('home-coming-up')).toBeNull();
  });

  it('shows the best ranked near home with location off, and no walk', async () => {
    await quiet();
    const map = (await dataSource().explore())!;
    jest.spyOn(dataSource(), 'explore').mockResolvedValue({
      ...map,
      position: null,
      cafes: map.cafes.map((cafe) => ({ ...cafe, walkMinutes: null })),
    } as never);
    await renderHome(null);
    expect(scenes()).toEqual(['home-first-near']);
    expect(screen.queryByText(/min walk|Nearest/)).toBeNull();
  });

  it('puts the ready reward first when there is no event tonight', async () => {
    await quiet();
    const data = (await dataSource().home())!;
    jest.mocked(dataSource().home).mockResolvedValue({
      ...data,
      rewards: [
        {
          id: 'r',
          cafe: data.cards.find((c) => c.cafe.id === 'lantern')!.cafe,
          place: null,
          item: '1 free drink',
          walkMinutes: null,
        },
      ],
    } as never);
    await renderHome(null);
    expect(scenes()).toEqual(['home-first-reward']);
    expect(screen.getByText('Reward ready')).toHaveStyle({ color: colors.pink });
    expect(screen.queryByTestId('home-reward')).toBeNull();
    await tap('home-first-reward');
    expect(wentTo()).toMatch(/^\/wallet\/lantern\/reward\?reward=[^&]+&from=\/home$/);
  });

  it('says what will show here when there is no row at all', async () => {
    await quiet();
    const data = (await dataSource().home())!;
    jest.mocked(dataSource().home).mockResolvedValue({ ...data, cards: [] });
    await renderHome(null);
    expect(screen.getByTestId('home-will-show')).toBeOnTheScreen();
  });

  it('leads each card to its place, and all of them to the wallet', async () => {
    await quiet();
    await renderHome(null);
    expect(screen.getAllByTestId('home-card')).toHaveLength(2);
    await fireEvent.press(screen.getAllByTestId('home-card')[0]!);
    expect(wentTo()).toMatch(/^\/wallet\/[a-z-]+\?from=\/home$/);
    await press(/^All \d+ punch cards$/);
    expect(wentTo()).toBe('/wallet?from=/home');
  });
});

describe('an event before it is known where', () => {
  it('is a row without its café or a ticket, and never comes first', async () => {
    await openBoard(AWAY);
    await friendsAt('', 0);
    const data = (await dataSource().home())!;
    jest.spyOn(dataSource(), 'home').mockResolvedValue({
      ...data,
      rewards: [],
      event: { ...data.event!, place: null, verification: 'none' },
    } as never);
    await renderHome(null);
    expect(scenes()).toEqual(['home-first-near']);
    expect(screen.getByText(/Verify to see where$/)).toBeOnTheScreen();
    expect(screen.queryByTestId('home-event-ticket')).toBeNull();
    expect(screen.queryByText(new RegExp(data.event!.cafe.name))).toBeNull();
  });
});

describe('large text', () => {
  it.each([360, 390])(
    'keeps every part, and the event has its whole row, %i wide',
    async (width) => {
      mockWindow = { ...mockWindow, width, fontScale: 2 };
      await renderHome();
      expect(screen.getByRole('header', { name: 'Afternoon, Ayesha' })).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: 'Show my card' })).toBeOnTheScreen();
      expect(screen.getByTestId('home-event')).toBeOnTheScreen();
      expect(screen.getByTestId('home-event-ticket')).toBeOnTheScreen();
    },
  );
});

describe('Home that did not load, or is not new', () => {
  it('says that it did not load, and asks again', async () => {
    await openBoard(AWAY);
    const read = jest.spyOn(dataSource(), 'home').mockRejectedValue(new Error('no'));
    await render(shown);
    await settle(12_000);
    expect(scenes()).toEqual([]);
    read.mockRestore();
    await press(/try again/i);
    await settle(1_000);
    expect(scenes()).toHaveLength(1);
  });
});

describe('Home outside dev and staging', () => {
  beforeEach(() => mockGetAppEnv.mockReturnValue('prod'));

  it('shows nothing invented and no status lines', async () => {
    await renderHome(null);
    expect(screen.getByRole('header', { name: 'Evening' })).toBeOnTheScreen();
    expect(screen.getByText('Thursday 29 Oct')).toBeOnTheScreen();
    expect(screen.queryByText(/Ayesha|Hira|Grove|Lantern|XP/)).toBeNull();
    expect(screen.queryByTestId('preview-link')).toBeNull();
    expect(screen.queryByText('Preview')).toBeNull();
    expect(screen.queryByTestId('env-update')).toBeNull();
    expect(checkServer).not.toHaveBeenCalled();
    expect(currentWorld()).toBeNull();
    await press('Your page');
    expect(wentTo()).toBe('/profile/page');
  });
});

describe('Dev and staging way into the preview page', () => {
  it('has one small Preview link at the bottom, and no status lines', async () => {
    await renderHome();
    const link = screen.getByTestId('preview-link');
    expect(link).toHaveTextContent('Preview');
    expect(screen.getByText('Preview')).toHaveStyle({ color: colors.textMuted });
    // The status lines are on the preview page now (docs/PREVIEWS.md).
    expect(screen.queryByTestId('env-update')).toBeNull();
    expect(screen.queryByText(/server/)).toBeNull();
    expect(checkServer).not.toHaveBeenCalled();
    await fireEvent.press(link);
    expect(wentTo()).toBe('/preview');
  });
});

describe('dates', () => {
  const at = (hour: number, day = 29, minute = 0) =>
    new Date(lahoreMoment(2026, 9, day, hour, minute));

  it('greets morning, afternoon and evening', () => {
    expect([4, 5, 11, 12, 16, 17, 23].map((hour) => greeting(at(hour)))).toEqual([
      'Evening',
      'Morning',
      'Morning',
      'Afternoon',
      'Afternoon',
      'Evening',
      'Evening',
    ]);
  });

  it('writes days and times as the app does', () => {
    expect(longDay(at(20))).toBe('Thursday 29 Oct');
    expect([clock(at(0)), clock(at(12)), clock(at(20, 29, 30))]).toEqual([
      '12\u00a0am',
      '12\u00a0pm',
      '8:30\u00a0pm',
    ]);
    expect(startsText(at(21), at(9))).toBe('tonight 9\u00a0pm');
    expect(startsText(at(15), at(9))).toBe('today 3\u00a0pm');
    expect(startsText(at(21, 30), at(22))).toBe('tomorrow 9\u00a0pm');
    expect(startsText(at(17, 31), at(9))).toBe('Saturday 31 Oct, 5\u00a0pm');
    expect(daysLeftText(at(23, 31), at(20))).toBe('2 days left');
    expect(daysLeftText(at(23, 30), at(20))).toBe('1 day left');
    expect(daysLeftText(at(23), at(20))).toBe('last day');
  });
});

describe('Home with nobody signed in', () => {
  it('offers the way in and Explore, and nothing of anybody', async () => {
    mockAuthStatus = 'signedOut';
    await openBoard('7.1 Home, nobody signed in');
    await render(shown);
    await settle();
    expect(screen.getByTestId('home-signed-out')).toBeOnTheScreen();
    await press('Sign in');
    expect(mockRouter.push).toHaveBeenCalledWith('/sign-in?next=%2Fhome');
    await press('Explore cafés nearby');
    expect(wentTo()).toBe('/explore');
    expect(screen.queryByText(/Ayesha|Grove/)).toBeNull();
    // There is no page of theirs yet: Settings is behind the round, and it says so.
    expect(screen.queryByRole('button', { name: 'Your page' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Settings' })).toBeOnTheScreen();
    await tap('home-profile');
    expect(wentTo()).toBe('/profile');
  });
});
