// S1 step 2: Home in each state (canvas 2 and 2b), where each part of it leads, and the dates it
// writes.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking, StyleSheet } from 'react-native';

import HomeScreen from '../src/app/(tabs)/home';
import { dataSource } from '../src/data';
import { currentWorld, simSendCode, simSignOut, simVerifyCode } from '../src/data/sim';
import { getAppEnv } from '../src/lib/appEnv';
import { clock, daysLeftText, greeting, longDay, startsText } from '../src/lib/dates';
import { checkServer } from '../src/lib/supabase';
import { borderWidth, colors, home } from '../src/theme';
import { openBoard } from '../testing/world';

// The Leaderboard is hidden (lib/leaderboardShown): its kept code is checked as it shows.
jest.mock('../src/lib/leaderboardShown', () => ({ LEADERBOARD_SHOWN: true }));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: jest.fn() }));
jest.mock('../src/lib/supabase', () => ({ checkServer: jest.fn() }));
// Home alone has no sign-in around it; a case sets this to be signed out.
let mockAuthStatus: 'signedOut' | null = null;
jest.mock('../src/lib/auth', () => ({
  useAuthIfAny: () => (mockAuthStatus ? { status: mockAuthStatus } : null),
}));
const mockRouter = { navigate: jest.fn(), push: jest.fn() };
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
const BOARD_NOW = new Date(2026, 9, 29, 20, 0);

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

const RETURNING = '7.1 Home, a returning customer';
const FIRST_DAY = '7.2 Home, the first day';
const AWAY = '7.1 Home, not near a café';

/** Home in a board's world, at 5 pm on the day the canvas draws. */
async function renderHome(board: string | null = RETURNING) {
  if (board) await openBoard(board);
  await render(<HomeScreen />);
  await screen.findByRole('button', { name: 'Profile' });
}

const styleOf = (element: { props: { style?: unknown } }) =>
  StyleSheet.flatten(element.props.style as never) as Record<string, unknown>;
const header = (name: string) => screen.queryByRole('header', { name });
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const wentTo = () => mockRouter.navigate.mock.calls.at(-1)?.[0];

describe('7.1 Home, a returning customer', () => {
  it('greets by time of day, with initials, area and today', async () => {
    await renderHome();
    expect(screen.getByRole('header', { name: 'Evening, Ayesha.' })).toBeOnTheScreen();
    expect(screen.getByText('Gulberg III · Thursday 29 Oct')).toBeOnTheScreen();
    expect(screen.getByText('AR')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Notifications, 2 new' })).toBeOnTheScreen();
  });

  it('offers check-in at the café in reach, as the one primary button', async () => {
    await renderHome();
    expect(screen.getByText('You are at Grove Coffee')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Check in at Grove' })).toHaveStyle({
      backgroundColor: colors.action,
    });
  });

  it('shows the reward with a pink border, and no other Home card has one', async () => {
    await renderHome();
    const reward = screen.getByTestId('home-reward');
    expect(screen.getByText('1 free drink at Lantern')).toBeOnTheScreen();
    expect(screen.getByText('6 min walk · show your code at the counter')).toBeOnTheScreen();
    expect(styleOf(reward)).toMatchObject({
      borderWidth: borderWidth.hairline,
      borderColor: colors.pink,
    });
    for (const id of ['home-event', 'home-challenge', 'home-season']) {
      expect(styleOf(screen.getByTestId(id)).borderWidth).toBeUndefined();
    }
    for (const card of screen.getAllByTestId('home-card')) {
      expect(styleOf(card).borderWidth).toBeUndefined();
    }
  });

  it('shows the next event with the community mark', async () => {
    await renderHome();
    expect(screen.getByText('October read, open discussion')).toBeOnTheScreen();
    expect(screen.getByText('Margin Notes · Juniper · tonight 9 pm')).toBeOnTheScreen();
    expect(screen.getByText('MN', hidden)).toBeOnTheScreen();
  });

  it('shows the cards with their cups, and how many there are', async () => {
    await renderHome();
    expect(screen.getAllByTestId('home-card')).toHaveLength(4);
    expect(
      screen.getByRole('button', {
        name: 'Grove Coffee, Gulberg III, 4 of 6 punches, 2 more for your reward',
      }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Lantern, Gulberg III, Card full, reward ready' }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'All 4 cards' })).toBeOnTheScreen();
  });

  it('shows the challenge and the season in cyan', async () => {
    await renderHome();
    expect(screen.getByText('+150 XP')).toHaveStyle({ color: colors.cyan });
    expect(styleOf(screen.getByTestId('challenge-progress'))).toMatchObject({
      width: '60%',
      backgroundColor: colors.cyan,
    });
    expect(screen.getByText('3 of 5 neighbourhoods')).toBeOnTheScreen();
    expect(screen.getByText('Ends 31 Oct')).toBeOnTheScreen();
    expect(header('October leaderboard')).toBeOnTheScreen();
    expect(screen.getByText('#47')).toHaveStyle({ color: colors.cyan });
    expect(screen.getByText('890 XP in Lahore')).toBeOnTheScreen();
    expect(screen.getByText('30 XP behind #46 · 2 days left')).toHaveStyle({ color: colors.cyan });
  });

  it('leads each part to its place', async () => {
    await renderHome();
    const goes: [() => Promise<unknown>, string][] = [
      [() => press('Check in at Grove'), '/check-in?cafe=grove-coffee'],
      // Rewards ready opens all the cards (10.1); Oakline's card (10.3); the event page (12.6).
      [() => fireEvent.press(screen.getByTestId('home-reward')), '/wallet?from=/home'],
      [() => fireEvent.press(screen.getByTestId('home-event')), '/communities/event/margin-notes'],
      [() => fireEvent.press(screen.getAllByTestId('home-card')[2]!), '/wallet/oakline?from=/home'],
      [() => press('All 4 cards'), '/wallet?from=/home'],
      // 11.3 Challenges.
      [() => fireEvent.press(screen.getByTestId('home-challenge')), '/leaderboard?show=challenges'],
      [() => press('All 3'), '/leaderboard?show=challenges'],
      [() => fireEvent.press(screen.getByTestId('home-season')), '/leaderboard'],
      [() => press('Profile'), '/profile'],
      [() => press(/^Notifications/), '/notifications'],
    ];
    for (const [tap, path] of goes) {
      await tap();
      expect(wentTo()).toBe(path);
    }
    expect(mockRouter.navigate).toHaveBeenCalledTimes(goes.length);
  });

  it('widens the card tiles with large text, up to half as much again', async () => {
    await renderHome();
    expect(styleOf(screen.getAllByTestId('home-card')[0]!).width).toBe(home.cardTileWidth);
    await screen.unmount();
    mockWindow = { ...mockWindow, fontScale: 2 };
    await renderHome();
    expect(styleOf(screen.getAllByTestId('home-card')[0]!).width).toBe(home.cardTileWidth * 1.5);
  });

  it('uses the narrow gutter at 360 wide', async () => {
    await renderHome();
    expect(screen.getByTestId('home').props.contentContainerStyle).toEqual(
      expect.arrayContaining([expect.objectContaining({ paddingHorizontal: 16 })]),
    );
  });
});

describe('7.2 Home, the first day', () => {
  it('shows one card, the way to the first reward, one challenge and the leaderboard', async () => {
    await renderHome(FIRST_DAY);
    expect(screen.getByRole('header', { name: 'Evening, Hira.' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeOnTheScreen();
    expect(screen.queryByTestId('bell-dot')).toBeNull();
    expect(
      screen.getByText('Ordering another drink? Check in and it adds a punch.'),
    ).toBeOnTheScreen();
    expect(screen.getAllByTestId('home-card')).toHaveLength(1);
    expect(screen.getByText('Gulberg III · joined today')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^All/ })).toBeNull();
    expect(screen.getByTestId('home-first-reward')).toHaveTextContent(
      'Your first reward is 5 punches away at Grove Coffee.',
    );
    expect(screen.getByText('5 punches away')).toHaveStyle({ color: colors.pink });
    expect(header('A challenge to start')).toBeOnTheScreen();
    expect(screen.getByText('Try 3 partner cafés this month')).toBeOnTheScreen();
    expect(screen.getByText('+100 XP')).toHaveStyle({ color: colors.cyan });
    // The counter visit earned 50 XP (10 for the drink, 40 for a first visit), so she is on it.
    expect(screen.getByText('#88')).toHaveStyle({ color: colors.cyan });
    expect(screen.getByText('50 XP in Lahore')).toBeOnTheScreen();
  });

  it('says how to join the leaderboard before any XP this season', async () => {
    await openBoard(FIRST_DAY);
    const data = (await dataSource().home())!;
    jest
      .spyOn(dataSource(), 'home')
      .mockResolvedValue({ ...data, season: { ...data.season!, standing: null } });
    await renderHome(null);
    expect(
      screen.getByText('Check in once more to join the October leaderboard.'),
    ).toBeOnTheScreen();
  });

  it('asks someone who has never checked in to check in, not once more', async () => {
    await openBoard(FIRST_DAY);
    await simSignOut();
    await simSendCode('+923211234567');
    const { code } = currentWorld()!.auth.codes.find((c) => c.phone === '+923211234567')!;
    expect(await simVerifyCode('+923211234567', code)).toMatchObject({ ok: true });
    await renderHome(null);
    expect(screen.getByText('Check in to join the October leaderboard.')).toBeOnTheScreen();
    expect(screen.queryByText(/once more/)).toBeNull();
  });

  it('has no rewards, event or challenge under way', async () => {
    await renderHome(FIRST_DAY);
    for (const title of ['Rewards ready', 'Your next event', 'Challenges']) {
      expect(header(title)).toBeNull();
    }
  });

  it("opens the card the counter just started, in the first day's wallet", async () => {
    await renderHome(FIRST_DAY);
    await fireEvent.press(screen.getByTestId('home-card'));
    expect(wentTo()).toBe('/wallet/grove-coffee?from=/home');
  });

  it('starts the challenge and joins the board from the leaderboard', async () => {
    await renderHome(FIRST_DAY);
    await press('Start');
    // 11.4 One challenge.
    expect(wentTo()).toMatch(/^\/leaderboard\/challenge\/.+/);
    await fireEvent.press(screen.getByTestId('home-season'));
    expect(wentTo()).toBe('/leaderboard');
  });
});

describe('Home away from any café', () => {
  it('has no check-in, and everything else stays', async () => {
    await renderHome(AWAY);
    expect(screen.queryByTestId('home-check-in')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Check in/ })).toBeNull();
    expect(screen.queryByText(/You are at/)).toBeNull();
    expect(header('Rewards ready')).toBeOnTheScreen();
    expect(header('Your cards')).toBeOnTheScreen();
  });

  it('offers Route to the nearest café instead, which opens Google Maps with the walk', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderHome(AWAY);
    expect(screen.getByText('Nearest café: Grove Coffee')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('route'));
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/travelmode=walking/));
    expect(screen.getByTestId('route').props.accessibilityLabel).toMatch(
      /^Route to Grove Coffee, \d+ min walk\. Opens Google Maps$/,
    );
  });

  it.each([
    [150, true],
    [151, false],
  ])('offers check-in at %i m: %s', async (distanceMetres, offered) => {
    await openBoard(RETURNING);
    const data = (await dataSource().home())!;
    jest
      .spyOn(dataSource(), 'home')
      .mockResolvedValue({ ...data, nearby: { ...data.nearby!, distanceMetres } });
    await renderHome(null);
    expect(screen.queryByTestId('home-check-in') !== null).toBe(offered);
  });

  it('leaves out every section that has nothing to show', async () => {
    await openBoard(RETURNING);
    const data = (await dataSource().home())!;
    jest.spyOn(dataSource(), 'home').mockResolvedValue({
      ...data,
      nearby: null,
      rewards: [],
      nextEvent: null,
      cards: [],
      firstReward: null,
      challenge: null,
      challengeCount: 0,
      suggestion: null,
      season: null,
    });
    await renderHome(null);
    // Its own headline, and what a punch card is: no tab says that.
    expect(screen.getByTestId('wallet-empty')).toBeOnTheScreen();
    expect(screen.getAllByRole('header')).toHaveLength(2);
  });
});

describe('Home outside dev and staging', () => {
  beforeEach(() => mockGetAppEnv.mockReturnValue('prod'));

  it('shows nothing invented and no status lines', async () => {
    await renderHome(null);
    expect(screen.getByRole('header', { name: 'Evening.' })).toBeOnTheScreen();
    expect(screen.getByText('Thursday 29 Oct')).toBeOnTheScreen();
    expect(screen.queryByText(/Ayesha|Hira|Grove|Lantern|XP/)).toBeNull();
    expect(screen.queryByTestId('preview-link')).toBeNull();
    expect(screen.queryByText('Preview')).toBeNull();
    expect(screen.queryByTestId('env-update')).toBeNull();
    expect(checkServer).not.toHaveBeenCalled();
    expect(currentWorld()).toBeNull();
    await press('Profile');
    expect(wentTo()).toBe('/profile');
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
  const at = (hour: number, day = 29, minute = 0) => new Date(2026, 9, day, hour, minute);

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
      '12 am',
      '12 pm',
      '8:30 pm',
    ]);
    expect(startsText(at(21), at(9))).toBe('tonight 9 pm');
    expect(startsText(at(15), at(9))).toBe('today 3 pm');
    expect(startsText(at(21, 30), at(22))).toBe('tomorrow 9 pm');
    expect(startsText(at(17, 31), at(9))).toBe('Saturday 31 Oct, 5 pm');
    expect(daysLeftText(at(23, 31), at(20))).toBe('2 days left');
    expect(daysLeftText(at(23, 30), at(20))).toBe('1 day left');
    expect(daysLeftText(at(23), at(20))).toBe('last day');
  });
});

describe('Home with nobody signed in', () => {
  it('offers the way in and Explore, and nothing invented', async () => {
    mockAuthStatus = 'signedOut';
    await openBoard('7.1 Home, nobody signed in');
    await render(<HomeScreen />);
    await press('Sign in');
    expect(mockRouter.push).toHaveBeenCalledWith('/sign-in?next=%2Fhome');
    await press('Explore cafés nearby');
    expect(wentTo()).toBe('/explore');
    expect(screen.queryByText(/Ayesha|Grove/)).toBeNull();
  });
});
