// C4: the leaderboard on the server's answers, through the live source and the real screens, against
// a stand-in for the server. A production build, so the source is the live one.
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import LeaderboardScreen from '../src/app/(tabs)/leaderboard/index';
import PastSeasonsScreen from '../src/app/(tabs)/leaderboard/seasons';
import SeasonResultScreen from '../src/app/leaderboard/result/[id]';
import {
  ATTENDANCE_NOTE,
  COMMUNITIES_LINE,
  NO_COMMUNITY_BOARD,
} from '../src/components/season/CommunitiesBoard';
import { SeasonResultOpener } from '../src/components/season/SeasonResultOpener';
import { dataSource } from '../src/data';
import {
  liveLeaderboard,
  noSeasonYet,
  type BoardJson,
  type ChallengeXpRow,
  type CommunityBoardJson,
  type PastJson,
} from '../src/data/live/leaderboard';
import { lahoreMoment } from '../src/lib/lahore';

// The Leaderboard is hidden (lib/leaderboardShown): its kept code is checked as it shows.
jest.mock('../src/lib/leaderboardShown', () => ({ LEADERBOARD_SHOWN: true }));

const ME = '11111111-1111-4111-8111-111111111111';

let mockUser: string | null;
let offline: boolean;
let mockFirstVersion: boolean;
let board: BoardJson | null;
let past: PastJson;
let communities: CommunityBoardJson | null;
let xp: ChallengeXpRow[];
let toOpen: string | null;
let calls: { name: string; args: Record<string, unknown> }[];

const place = (rank: number, over: object = {}) => ({
  rank,
  name: `Person ${rank}`,
  xp: 1000 - rank * 10,
  you: false,
  ...over,
});
/** Someone who hides from boards, as the server sends them (D108): no name, nothing to open. */
const hiddenPlace = (rank: number) => ({
  rank,
  xp: 1000 - rank * 10,
  you: false,
  hidden: true,
});
/** A board of 60 with Ayesha 47th: the server gives everyone from the 4th place on. */
const ranked = (): BoardJson => {
  const all = Array.from({ length: 60 }, (_, i) =>
    place(i + 1, i === 46 ? { name: 'Ayesha', you: true } : {}),
  );
  return {
    season: '2026-12',
    city: 'Lahore',
    people: 60,
    top: all.slice(0, 3),
    you: { name: 'Ayesha', rank: 47, xp: 530, ahead: { rank: 46, xp: 10 } },
    list: all.slice(3),
  };
};
/** With no XP the list is the last 49 places, and nobody in it is you. */
const notYet = (): BoardJson => ({
  ...ranked(),
  list: Array.from({ length: 49 }, (_, i) => place(i + 12)),
  you: { name: 'Ayesha', rank: null, xp: 0, ahead: null },
});

const NOVEMBER = '2026-10-31T19:00:00+00:00';
const DECEMBER = '2026-11-30T19:00:00+00:00';
const pastSeasons = (): PastJson => ({
  best_rank: 12,
  joined_on: '2026-10-03T09:00:00Z',
  current: { season: '2026-12' },
  seasons: [
    {
      season: '2026-11',
      city: 'Lahore',
      starts_at: NOVEMBER,
      rank: 12,
      xp: 640,
      people: 80,
      top_xp: 2610,
      top: [place(1, { name: 'Bilal', xp: 2610 }), place(2), hiddenPlace(3)],
      cafes: 6,
      events: 1,
      before: { season: '2026-10', rank: 20 },
      best: true,
    },
  ],
});
const challenge = (id: number, starts_at: string, city = 'Lahore'): ChallengeXpRow => ({
  id,
  source: 'challenge',
  source_id: `c-${id}`,
  seasons: { city, starts_at },
});

const NETWORK = { data: null, error: { code: '', message: 'Network request failed' } };
const ok = (data: unknown) => ({ data, error: null });

function mockAnswer(name: string) {
  switch (name) {
    case 'season_board':
      return ok(board);
    case 'community_board':
      return ok(communities);
    case 'my_past_seasons':
      return ok(past);
    case 'season_result_to_open':
      return ok(toOpen);
    case 'mark_season_result_seen':
      return ok(true);
    case 'my_events':
      return ok([]);
    case 'my_home':
      return ok({ area: null, event: null, first_day: false });
  }
  throw new Error(`No stand-in for ${name}`);
}
const mockTables: Record<string, () => unknown[]> = {
  xp_ledger: () => xp,
  users: () => [{ display_name: 'Ayesha' }],
};
function mockFrom(table: string) {
  const run = () => (offline ? NETWORK : ok(mockTables[table]?.() ?? []));
  const query: Record<string, unknown> = {
    maybeSingle: async () => {
      const { data, error } = run();
      return { data: (data as unknown[] | null)?.[0] ?? null, error };
    },
    then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
      Promise.resolve(run()).then(resolve, reject),
  };
  for (const step of ['select', 'eq', 'gt', 'is', 'in', 'order', 'limit'])
    query[step] = () => query;
  return query;
}
const mockDb = {
  from: mockFrom,
  rpc: async (name: string, args: Record<string, unknown>) => {
    calls.push({ name, args });
    return offline ? NETWORK : mockAnswer(name);
  },
  auth: {
    getSession: async () => ({
      data: { session: mockUser ? { user: { id: mockUser } } : null },
    }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
  },
};
jest.mock('../src/lib/supabase', () => ({ getSupabase: () => mockDb }));
jest.mock('../src/data/location', () => ({
  phonePosition: async () => null,
  positionIfAllowed: async () => null,
}));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'prod' }));
jest.mock('../src/lib/firstVersion', () => ({
  ...jest.requireActual('../src/lib/firstVersion'),
  useFirstVersion: () => mockFirstVersion,
}));
jest.mock('../src/lib/counterMode', () => ({
  ...jest.requireActual('../src/lib/counterMode'),
  useCounterMode: () => 'off',
}));
jest.mock('../src/lib/useReduceMotion', () => ({ useReduceMotion: () => true }));
const mockRouter = {
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: () => true,
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  usePathname: () => '/',
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const show = async (what: React.ReactElement) => {
  await render(what);
  await act(async () => {});
};
const asked = (name: string) => calls.filter((c) => c.name === name);
const NOBODY = 'Nobody has XP yet this season. The first check-in tops the board.';
const FAILED = 'This did not load';

// The server's answers below are of December 2026, and a board says "check in once to join" only
// while its season runs: every test is on a day of that month.
const TODAY = lahoreMoment(2026, 11, 22, 10);

beforeEach(() => {
  jest.useFakeTimers({ now: TODAY, doNotFake: ['nextTick', 'setImmediate'] });
  jest.clearAllMocks();
  mockUser = ME;
  offline = false;
  mockFirstVersion = false;
  board = ranked();
  past = pastSeasons();
  communities = { season: '2026-12', rows: [] };
  xp = [];
  toOpen = null;
  calls = [];
  mockParams = {};
});

afterEach(() => {
  jest.useRealTimers();
});

describe('People (11.1)', () => {
  it('shows the top three, the list opened at the person, and how far the next is', async () => {
    await show(<LeaderboardScreen />);
    expect(asked('season_board')).toEqual([{ name: 'season_board', args: { p_city: 'Lahore' } }]);
    expect(screen.getByText('December season')).toBeOnTheScreen();
    expect(screen.getByLabelText('Number 1, Person 1, 990 XP')).toBeOnTheScreen();
    expect(screen.getByText('43 above you, 13 below')).toBeOnTheScreen();
    expect(screen.getByTestId('season-place-46')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Number 47, Ayesha (you), 530 XP, 10 XP behind #46'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('season-place-48')).toBeOnTheScreen();
    expect(screen.getByTestId('season-place-49')).toBeOnTheScreen();
    // The rest of the list is there to scroll to, not drawn yet.
    expect(screen.queryByTestId('season-place-4')).toBeNull();
  });

  it('reads a past month when a link asks for one, and goes back to this month with the switch', async () => {
    mockParams = { show: 'people', season: '2026-11' };
    board = { ...ranked(), season: '2026-11' };
    await show(<LeaderboardScreen />);
    expect(asked('season_board').map((c) => c.args)).toEqual([
      { p_city: 'Lahore', p_season: '2026-11' },
    ]);
    expect(screen.getByText('November season')).toBeOnTheScreen();
    expect(screen.getByTestId('season-you')).toBeOnTheScreen();
    expect(noSeasonYet(new Date(TODAY), '2026-11')).toMatchObject({
      id: '2026-11',
      month: 'November',
      daysLeft: 0,
    });
  });

  it('shows someone who hides from boards in their place, without a name or anything to open', async () => {
    board!.top[1] = hiddenPlace(2);
    board!.list[42] = hiddenPlace(46);
    await show(<LeaderboardScreen />);
    for (const label of [
      'Number 2, A Commotion member, 980 XP',
      'Number 46, A Commotion member, 540 XP',
    ]) {
      const row = screen.getByLabelText(label);
      expect(row).not.toHaveProp('accessibilityRole');
      // No initials: the row's only text is the place, the words and the XP.
      expect(within(row).queryByText(/^[A-Z]{1,2}$/)).toBeNull();
      await fireEvent.press(row);
    }
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Number 48, Person 48, 520 XP')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Number 47, Ayesha (you), 530 XP, 10 XP behind #46'),
    ).toBeOnTheScreen();
  });

  it('shows a hidden person their own row as themselves', async () => {
    board!.list[43] = { ...board!.list[43]!, hidden: true };
    await show(<LeaderboardScreen />);
    expect(screen.getByTestId('season-you')).toHaveTextContent(/Ayesha \(you\)/);
    expect(screen.queryByText('A Commotion member')).toBeNull();
  });

  it('asks a person with no XP to check in, under everyone else', async () => {
    board = notYet();
    await show(<LeaderboardScreen />);
    expect(screen.getByText('49 above you')).toBeOnTheScreen();
    expect(screen.getByText('Check in once to join')).toBeOnTheScreen();
  });

  it('says so when nobody has XP yet, and when the city has no season', async () => {
    board = { ...notYet(), people: 0, top: [], list: [] };
    await show(<LeaderboardScreen />);
    expect(screen.getByText(NOBODY)).toBeOnTheScreen();
    expect(screen.getByText('Check in once to join')).toBeOnTheScreen();
    await screen.unmount();

    board = null;
    await show(<LeaderboardScreen />);
    expect(screen.getByText(NOBODY)).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(noSeasonYet(new Date(TODAY))).toMatchObject({
      id: '2026-12',
      month: 'December',
      daysLeft: 9,
      people: 0,
    });
  });

  it('blames the connection only when the read fails, and tries again', async () => {
    offline = true;
    await show(<LeaderboardScreen />);
    expect(screen.getByText(FAILED)).toBeOnTheScreen();
    expect(screen.queryByText(NOBODY)).toBeNull();
    offline = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await act(async () => {});
    expect(screen.queryByText(FAILED)).toBeNull();
    expect(screen.getByText('December season')).toBeOnTheScreen();
  });

  it('asks a signed-out person to sign in, and asks the server nothing', async () => {
    mockUser = null;
    await show(<LeaderboardScreen />);
    expect(screen.getByText('Sign in to see the leaderboard.')).toBeOnTheScreen();
    expect(calls).toEqual([]);
  });
});

describe('Communities (11.2)', () => {
  const ROOM = '55555555-5555-4555-8555-555555555555';
  const row = (rank: number, name: string, over: object = {}) => ({
    rank,
    community: { id: ROOM.replaceAll('5', String(rank)), name, kind: 'Book circle' },
    events: 2,
    cafes: ['Grove Coffee', 'Oakline'],
    attended: 30 - rank,
    yours: false,
    ...over,
  });
  const NO_BOARD = 'This did not load';
  beforeEach(() => {
    mockParams = { show: 'communities' };
  });

  it('ranks the running season as the server does, and opens a community', async () => {
    communities!.rows = [
      row(1, 'Reading Room', { yours: true }),
      row(2, 'Canal Run', { events: 1, cafes: null }),
    ];
    await show(<LeaderboardScreen />);
    expect(JSON.parse(JSON.stringify(asked('community_board')))).toEqual([
      { name: 'community_board', args: { p_city: 'Lahore' } },
    ]);
    expect(screen.getByText('December season')).toBeOnTheScreen();
    expect(screen.getByText(ATTENDANCE_NOTE)).toBeOnTheScreen();
    expect(screen.getByLabelText('Number 2, Canal Run, 1 event, 28 attended')).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByLabelText(
        'Number 1, Reading Room (yours), 2 events · Grove Coffee, Oakline, 29 attended',
      ),
    );
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/communities/[id]',
      params: { id: ROOM.replaceAll('5', '1') },
    });
  });

  it('shows a past month, until the switch is used', async () => {
    mockParams = { show: 'communities', season: '2026-11' };
    communities = { season: '2026-11', rows: [row(1, 'Reading Room')] };
    await show(<LeaderboardScreen />);
    expect(screen.getByText('November season')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'People' }));
    await act(async () => {});
    await fireEvent.press(screen.getByRole('tab', { name: 'Communities' }));
    await act(async () => {});
    expect(asked('community_board').map((c) => c.args.p_season)).toEqual(['2026-11', undefined]);
  });

  it('says it has not started when nobody was scanned at an event, or there is no season', async () => {
    await show(<LeaderboardScreen />);
    expect(screen.getByText('December season')).toBeOnTheScreen();
    expect(screen.getByText(COMMUNITIES_LINE)).toBeOnTheScreen();
    expect(screen.getByText(NO_COMMUNITY_BOARD)).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
    await screen.unmount();

    communities = null;
    mockParams = { show: 'communities', season: '2026-08' };
    await show(<LeaderboardScreen />);
    expect(screen.getByText('August season')).toBeOnTheScreen();
    expect(screen.getByText(NO_COMMUNITY_BOARD)).toBeOnTheScreen();
  });

  it('keeps a failed read and a signed-out person apart from an empty board', async () => {
    offline = true;
    await show(<LeaderboardScreen />);
    expect(screen.getByText(NO_BOARD)).toBeOnTheScreen();
    expect(screen.queryByText(NO_COMMUNITY_BOARD)).toBeNull();
    offline = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await act(async () => {});
    expect(screen.getByText(NO_COMMUNITY_BOARD)).toBeOnTheScreen();
    await screen.unmount();

    mockUser = null;
    calls = [];
    await show(<LeaderboardScreen />);
    expect(screen.getByText('Sign in to see the community board.')).toBeOnTheScreen();
    expect(calls).toEqual([]);
  });
});

describe('Past seasons and the result (11.5, 11.6)', () => {
  it('lists a season with its challenges, leaving out undone ones and other cities', async () => {
    xp = [
      challenge(1, NOVEMBER),
      challenge(2, NOVEMBER),
      challenge(3, DECEMBER),
      challenge(4, NOVEMBER, 'Karachi'),
      { id: 5, source: 'undo', source_id: '2', seasons: { city: 'Lahore', starts_at: NOVEMBER } },
    ];
    await show(<PastSeasonsScreen />);
    expect(screen.getByText('1 challenge · 6 cafés · top score 2,610 XP')).toBeOnTheScreen();
    expect(screen.getByText('#12 · 640 XP')).toBeOnTheScreen();
    expect(screen.getByText('2 done')).toBeOnTheScreen();
    expect(screen.getByText('You joined on 3 Oct')).toBeOnTheScreen();
  });

  it('has a first season, and a failed read of its own', async () => {
    past = { ...pastSeasons(), best_rank: null, joined_on: null, seasons: [] };
    await show(<PastSeasonsScreen />);
    expect(screen.getByText('This is your first season')).toBeOnTheScreen();
    await screen.unmount();
    offline = true;
    await show(<PastSeasonsScreen />);
    expect(screen.getByText('This did not load')).toBeOnTheScreen();
  });

  it('shows one season, and says when there is no result for a month', async () => {
    mockParams = { id: '2026-11' };
    await show(<SeasonResultScreen />);
    expect(screen.getByText('November is done')).toBeOnTheScreen();
    expect(screen.getByText('Lahore · 1 to 30 Nov')).toBeOnTheScreen();
    expect(screen.getByText('Your best yet, 8 places up on October.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Number 3, A Commotion member, 970 XP')).toBeOnTheScreen();
    expect(screen.getByText('See the December season')).toBeOnTheScreen();
    await screen.unmount();
    mockParams = { id: '2026-09' };
    await show(<SeasonResultScreen />);
    expect(screen.getByText('There is no result for this season.')).toBeOnTheScreen();
  });

  it('opens by itself and is marked seen, in the first version too; not when there is none', async () => {
    await show(<SeasonResultOpener />);
    expect(mockRouter.push).not.toHaveBeenCalled();
    await screen.unmount();

    toOpen = '2026-11';
    mockFirstVersion = true;
    await show(<SeasonResultOpener />);
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledWith('/leaderboard/result/2026-11');
    expect(asked('mark_season_result_seen')).toEqual([
      { name: 'mark_season_result_seen', args: { p_city: 'Lahore', p_season: '2026-11' } },
    ]);
  });
});

describe('Home', () => {
  it('has the person’s place from the same board', async () => {
    expect((await dataSource().home())!.season).toEqual({
      city: 'Lahore',
      endsAt: new Date(lahoreMoment(2026, 11, 31, 23, 59)).toISOString(),
      checkedIn: false,
      standing: { rank: 47, xp: 530, ahead: { rank: 46, xp: 10 } },
    });
    board = notYet();
    expect((await dataSource().home())!.season!.standing).toBeNull();
    board = null;
    expect((await dataSource().home())!.season).toBeNull();
  });

  it('is not held up by a board that cannot be read', async () => {
    offline = true;
    const { forOthers } = liveLeaderboard({
      client: () => mockDb as never,
      signedInUser: async () => mockUser,
    });
    expect(await forOthers(mockDb as never)).toBeNull();
  });
});
