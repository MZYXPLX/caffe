// C7: Manage café on the server's rows, through the live source and the real screens, against a
// stand-in for the server. A production build, so the source is the live one.
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import ManageCafeScreen from '../src/app/owner/[cafeId]';
import OwnerCounterScreen from '../src/app/owner/[cafeId]/counter';
import CafeLookScreen from '../src/app/owner/[cafeId]/look';
import OwnerEventRequestScreen from '../src/app/owner/[cafeId]/request/[eventId]';
import ProfileScreen from '../src/app/profile';
import { communitiesData, dataSource, ownerData } from '../src/data';

const id = (n: number) => `${String(n).padStart(8, '0')}-1111-4111-8111-000000000001`;
const HINA = id(1);
const AYESHA = id(2);
const CAFE = id(3);
const SECOND = id(4);
const BRAND = id(5);
const EVENT = id(6);
const NEXT = '2027-01-21T09:00:00+00:00';

type Look = { building: string; paint: string };
type Args = Record<string, unknown>;

let mockUser: string | null;
let mockFirstVersion: boolean;
let offline: boolean;
let owned: { id: string; name: string }[];
let firstWeek: boolean;
let look: Look;
let nextChange: string | null;
/** What the server refuses the next write with. */
let refuse: string | null;
let waiting: Record<string, unknown>[];
let answered: unknown;
let run: string[];
/** Whether she has a PIN of her own, as the server says; a string is its refusal. */
let myPin: boolean | string;
let staffRows: unknown[];
let calls: { name: string; args: Args }[];

const ok = (data: unknown) => ({ data, error: null });
const fail = (code: string) => ({ data: null, error: { code, message: 'refused' } });
const NETWORK = fail('');

const cafeRow = () => ({
  id: CAFE,
  name: 'Grove Coffee',
  short_name: 'Grove',
  area: 'Gulberg III',
  city: 'Lahore',
  lat: 31.51,
  lon: 74.35,
  ...look,
  hours: null,
  has_card: true,
  hours_confirmed: true,
  slots: 6,
  punches: null,
  reward_ready: false,
  rating: null,
  reviews: 0,
  rank_in_area: null,
  rank_in_city: null,
  events: [],
});
const WEEK = {
  from: '2026-12-15T00:00:00+05:00',
  to: '2026-12-21T00:00:00+05:00',
  visits: { now: 31, before: 24 },
  punches: { now: 40, before: 42 },
  rewards: { now: 3, before: 3 },
  new_cards: { now: 9, before: 4 },
  days: [3, 4, 5, 2, 6, 7, 4].map((visits, i) => ({
    day: `2026-12-${15 + i}T00:00:00+05:00`,
    visits,
  })),
};
const lookNow = () => ({ cafe_id: CAFE, ...look, next_change_at: nextChange });

function answer(name: string, args: Args) {
  const owns = owned.length > 0;
  switch (name) {
    case 'explore_map':
      return ok([cafeRow()]);
    case 'cafe_page':
      return ok({ cafe: cafeRow(), details: { address: 'MM Alam Road', reward_text: '' } });
    case 'cafe_reviews':
    case 'season_board':
      return ok(null);
    case 'my_challenge_cafes':
      return ok([]);
    case 'my_challenges':
      return ok({ season: '2026-12', xp_earned: 0, challenges: [] });
    case 'owner_cafes':
      return ok(owned);
    case 'owner_cafe':
      if (!owns) return fail('42501');
      return ok({
        cafe_id: CAFE,
        staff_id: 'staff-1',
        first_week: firstWeek,
        week: firstWeek ? null : WEEK,
        reviews: firstWeek
          ? { rating: null, count: 0, rank: null, no_reply: 0 }
          : {
              rating: 4.62,
              count: 12,
              rank: { area: 'Gulberg III', in_area: 2, in_city: 14 },
              no_reply: 3,
            },
        look,
        punch_card: { slots: 6, reward_text: '6 punches = 1 free drink' },
        staff: ['Bilal', 'Sana'],
      });
    case 'owner_look':
      return owns ? ok(lookNow()) : fail('42501');
    case 'owner_save_look':
      if (!owns) return fail('42501');
      if (refuse !== null) return fail(refuse);
      look = { building: String(args.p_building), paint: String(args.p_paint) };
      nextChange = NEXT;
      return ok(lookNow());
    case 'owner_event_requests':
      return owns ? ok(waiting) : fail('42501');
    case 'owner_event_request':
      return ok(owns ? { ...waiting[0], answered } : null);
    case 'owner_answer_event':
      answered = { by: 'Hina', at: '2026-12-22T09:00:00Z', accepted: args.p_accept };
      return ok({ already: null, state: 'confirmed' });
    case 'owner_event_run':
      return ok(owns ? run : null);
    case 'my_events':
      return ok([]);
    case 'my_home':
      return ok({ area: null, event: null, first_day: false });
    case 'my_owner_pin_is_set':
      return typeof myPin === 'string' ? fail(myPin) : ok(myPin);
    case 'make_counter_code':
      return ok({ code: 'K7P4-8QMX', expires_at: new Date(Date.now() + 600_000).toISOString() });
    case 'owner_set_event_perk':
      return refuse !== null ? fail(refuse) : ok(args.p_perk);
  }
  throw new Error(`No stand-in for ${name}`);
}

const table = (name: string): unknown[] =>
  ({
    users: [{ display_name: 'Hina' }],
    cafe_staff: staffRows,
    cafes: [
      {
        ...cafeRow(),
        brand_id: BRAND,
        status: 'live',
        location: { type: 'Point', coordinates: [74.35, 31.51] },
      },
    ],
  })[name] ?? [];

function mockFrom(name: string) {
  const result = () => (offline ? NETWORK : ok(table(name)));
  const query: Record<string, unknown> = {
    maybeSingle: async () => (offline ? NETWORK : ok(table(name)[0] ?? null)),
    then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
      Promise.resolve(result()).then(resolve, reject),
  };
  for (const step of ['select', 'eq', 'in', 'is', 'gt', 'order', 'limit'])
    query[step] = () => query;
  return query;
}

const mockDb = {
  from: (name: string) => mockFrom(name),
  rpc: async (name: string, args: Args = {}) => {
    calls.push({ name, args });
    return offline ? NETWORK : answer(name, args);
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
  phonePosition: async () => ({ lat: 31.51, lon: 74.35 }),
  positionIfAllowed: async () => ({ lat: 31.51, lon: 74.35 }),
}));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'prod' }));
jest.mock('../src/lib/auth', () => ({
  useAuth: () => ({
    status: mockUser ? 'signedIn' : 'signedOut',
    userId: mockUser,
    phone: '+923001234567',
    signOut: jest.fn(),
  }),
}));
jest.mock('../src/lib/firstVersion', () => ({
  ...jest.requireActual('../src/lib/firstVersion'),
  useFirstVersion: () => mockFirstVersion,
}));
jest.mock('../src/lib/counterSource', () => ({ useCounterSource: () => null }));
jest.mock('../src/lib/profile', () => ({
  ...jest.requireActual('../src/lib/profile'),
  useProfile: () => ({
    state: {
      status: 'ready',
      profile: { display_name: 'Hina', show_name: false, hidden_from_boards: false },
    },
    reload: jest.fn(),
    save: jest.fn(),
  }),
}));
const mockRouter = {
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  canGoBack: () => true,
};
let mockParams: Record<string, string> = {};
// These screens stand alone here, with no page under them (ways-back.test.tsx has the real router).
jest.mock('../src/lib/backName', () => ({ useBackName: (otherwise: string) => otherwise }));
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  usePathname: () => '/',
  Redirect: () => null,
}));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = HINA;
  mockFirstVersion = false;
  offline = false;
  owned = [{ id: CAFE, name: 'Grove Coffee' }];
  firstWeek = false;
  look = { building: 'cottage', paint: 'olive' };
  nextChange = null;
  refuse = null;
  calls = [];
  waiting = [];
  answered = null;
  run = [EVENT];
  myPin = true;
  staffRows = [];
});
afterEach(() => jest.restoreAllMocks());

const settle = () => act(async () => new Promise((done) => setTimeout(done, 20)));
async function show(Screen: () => React.ReactElement | null, params: Record<string, string> = {}) {
  mockParams = params;
  await render(<Screen />);
  await settle();
}
async function tap(testID: string) {
  await fireEvent.press(screen.getByTestId(testID));
  await settle();
}
const asked = () => calls.map((c) => c.name);
const asCustomer = () => {
  mockUser = AYESHA;
  owned = [];
};

describe('the way in, on Settings (7.4)', () => {
  it('has a row for each café the person owns', async () => {
    owned.push({ id: SECOND, name: 'Grove Model Town' });
    await show(ProfileScreen);
    expect(screen.getByText('Manage Grove Coffee')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Manage Grove Model Town'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/owner/[cafeId]',
      params: { cafeId: SECOND },
    });
  });

  it('is not there for a customer, nor when the server cannot be reached', async () => {
    asCustomer();
    await show(ProfileScreen);
    expect(asked()).toEqual(['my_settings', 'owner_cafes', 'my_verification']);
    expect(screen.queryByText(/^Manage /)).toBeNull();
    owned = [{ id: CAFE, name: 'Grove Coffee' }];
    offline = true;
    await show(ProfileScreen);
    expect(screen.queryByText(/^Manage /)).toBeNull();
  });

  it('is there in the first version too', async () => {
    mockFirstVersion = true;
    await show(ProfileScreen);
    expect(screen.getAllByText(/^Manage /).length).toBeGreaterThan(0);
  });

  it('costs Home nothing', async () => {
    await dataSource().home();
    expect(asked().filter((name) => name.startsWith('owner_'))).toEqual([]);
  });
});

describe('Manage café (14.1, 14.2)', () => {
  it('shows the week, the reviews, the card, the staff and that no request waits', async () => {
    await show(ManageCafeScreen, { cafeId: CAFE });
    expect(screen.getByTestId('manage-cafe')).toBeOnTheScreen();
    expect(screen.getByLabelText(/Visits: 31\. 7 more than the week before/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/Punches given: 40\. 2 fewer/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/Rewards redeemed: 3\. Same as the week/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/New cards: 9\. 5 more/)).toBeOnTheScreen();
    expect(screen.getByTestId('owner-chart')).toBeOnTheScreen();
    expect(screen.getByText('4.6 · #2 in Gulberg III · 3 without a reply')).toBeOnTheScreen();
    expect(screen.getByText('Cottage in olive')).toBeOnTheScreen();
    expect(
      screen.getByText('6 punches = 1 free drink · set by the Commotion team'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Bilal, Sana · changed by the Commotion team')).toBeOnTheScreen();
    expect(screen.getByText('No requests waiting')).toBeOnTheScreen();
    // One wave of four.
    expect(asked().sort()).toEqual([
      'cafe_page',
      'owner_cafe',
      'owner_cafes',
      'owner_event_requests',
    ]);
  });

  it('shows no numbers and no chart in the first week', async () => {
    firstWeek = true;
    await show(ManageCafeScreen, { cafeId: CAFE });
    expect(screen.getByTestId('manage-first-week')).toBeOnTheScreen();
    expect(screen.getByText('Your numbers start here')).toBeOnTheScreen();
    expect(screen.queryByTestId('owner-chart')).toBeNull();
    expect(screen.queryByText('Last 7 days')).toBeNull();
    expect(screen.getByText('New · ranked from 5 reviews')).toBeOnTheScreen();
  });

  it('opens for nobody else, and says when it cannot load', async () => {
    asCustomer();
    await show(ManageCafeScreen, { cafeId: CAFE });
    expect(screen.getByText("Only the café's owner can open Manage café.")).toBeOnTheScreen();
    expect(await ownerData().look(CAFE)).toBeNull();
    expect(await ownerData().cafes()).toEqual([]);
    mockUser = null;
    expect(await ownerData().cafes()).toBeNull();
    expect(await ownerData().manage(CAFE)).toBeNull();
    mockUser = HINA;
    offline = true;
    await expect(ownerData().manage(CAFE)).rejects.toBeDefined();
  });
});

describe('icon and colour (14.8, 14.9)', () => {
  const pick = async () => {
    await show(CafeLookScreen, { cafeId: CAFE });
    await tap('building-kiosk');
    await tap('paint-denim');
    await tap('look-save');
  };

  it('saves, and the map, the café page and Home show it at the next read', async () => {
    await pick();
    expect(calls.find((c) => c.name === 'owner_save_look')!.args).toEqual({
      p_cafe_id: CAFE,
      p_building: 'kiosk',
      p_paint: 'denim',
    });
    expect(screen.getByTestId('look-saved-line')).toHaveTextContent(/again on 21 Jan/);
    expect(screen.getByLabelText(/^Grove Coffee as a kiosk in denim/)).toBeOnTheScreen();
    const saved = { building: 'kiosk', paint: 'denim' };
    expect((await dataSource().explore())!.cafes[0]!.look).toEqual(saved);
    expect((await dataSource().cafePage(CAFE))!.cafe.look).toEqual(saved);
    expect((await dataSource().home())!.nearby!.cafe.look).toEqual(saved);
    expect((await ownerData().manage(CAFE))!.look).toEqual(saved);
  });

  it('is locked until 30 days have passed', async () => {
    nextChange = NEXT;
    await show(CafeLookScreen, { cafeId: CAFE });
    await tap('building-kiosk');
    expect(screen.getByLabelText('Grove Coffee as a cottage in olive')).toBeOnTheScreen();
    expect(screen.getByTestId('look-save')).toBeDisabled();
  });

  it.each([
    ['CF031', 'You changed the look less than 30 days ago.'],
    ['CF032', 'That is the look your café has now.'],
    ['', 'Not saved yet. Check your connection and try again.'],
  ])('says why the server refused (%s) and keeps the pick', async (code, words) => {
    refuse = code;
    await pick();
    expect(screen.getByText(words)).toBeOnTheScreen();
    expect(screen.queryByTestId('look-saved-line')).toBeNull();
    expect(screen.getByLabelText(/^Grove Coffee as a kiosk in denim/)).toBeOnTheScreen();
  });
});

describe('event requests (14.1, 14.3)', () => {
  const request = (eventId: string, answerBy: string, over = {}) => ({
    event_id: eventId,
    community: { id: id(7), name: 'Page turners', kind: 'books', past_events: 2 },
    organiser: 'Noor',
    title: 'Sunday reading',
    starts_at: '2026-12-27T11:00:00Z',
    ends_at: '2026-12-27T13:00:00Z',
    capacity: 12,
    audience: 'open',
    repeat: 'none',
    note: '',
    answer_by: answerBy,
    is_change: false,
    answered: null,
    ...over,
  });
  const perks = () => calls.filter((c) => c.name === 'owner_set_event_perk').map((c) => c.args);
  const open = async (over = {}) => {
    waiting = [request(EVENT, '2026-12-24T11:00:00Z', over)];
    await show(OwnerEventRequestScreen, { cafeId: CAFE, eventId: EVENT });
  };

  it('counts them on Manage café and opens the one to answer first', async () => {
    waiting = [request(SECOND, '2026-12-25T11:00:00Z'), request(EVENT, '2026-12-24T11:00:00Z')];
    await show(ManageCafeScreen, { cafeId: CAFE });
    expect(screen.getByText(/^2 requests waiting, answer by .*24 Dec$/)).toBeOnTheScreen();
    await tap('owner-events');
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/owner/[cafeId]/request/[eventId]',
      params: { cafeId: CAFE, eventId: EVENT },
    });
    // Answered: the count reads again by itself.
    waiting = [waiting[0]!];
    await act(async () => {
      await communitiesData().answerEvent(EVENT, { accept: false, reason: 'Busy' }, 'staff-1');
    });
    await settle();
    expect(screen.getByText(/^1 request waiting, answer by .*25 Dec$/)).toBeOnTheScreen();
  });

  it('accepts, then saves the perk', async () => {
    await open();
    await tap('request-accept');
    expect(asked().indexOf('owner_answer_event')).toBeLessThan(
      asked().indexOf('owner_set_event_perk'),
    );
    expect(perks()).toEqual([{ p_event_id: EVENT, p_perk: 'double_punch' }]);
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('saves it for every event of a run', async () => {
    run = [EVENT, SECOND];
    await open({ repeat: 'weekly' });
    await tap('request-accept');
    expect(perks().map((p) => p.p_event_id)).toEqual([EVENT, SECOND]);
  });

  it('saves none only where the event may have a perk from before', async () => {
    await open();
    await tap('perk-none');
    await tap('request-accept');
    expect(perks()).toEqual([]);
    answered = null;
    await open({ is_change: true, repeat: 'weekly' });
    await tap('perk-none');
    await tap('request-accept');
    expect(perks()).toEqual([{ p_event_id: EVENT, p_perk: 'none' }]);
  });

  it('stays accepted, and says so, when the perk did not save', async () => {
    refuse = '';
    await open();
    await tap('request-accept');
    expect(screen.getByText('Accepted')).toBeOnTheScreen();
    expect(
      screen.getByText('The event is accepted, but its perk was not saved.'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('request-accept')).toBeNull();
    expect(mockRouter.back).not.toHaveBeenCalled();

    // Sent again: refused once more it stays, and saved it goes back. The answer is not sent twice.
    await tap('request-perk-again');
    expect(mockRouter.back).not.toHaveBeenCalled();
    refuse = null;
    await tap('request-perk-again');
    expect(perks()).toEqual(
      Array.from({ length: 3 }, () => ({ p_event_id: EVENT, p_perk: 'double_punch' })),
    );
    expect(asked().filter((name) => name === 'owner_answer_event')).toHaveLength(1);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('declines without touching the perk', async () => {
    await open();
    await tap('request-decline');
    await tap('request-send-decline');
    expect(calls.find((c) => c.name === 'owner_answer_event')!.args).toMatchObject({
      p_accept: false,
    });
    expect(perks()).toEqual([]);
  });
});

describe('making a counter code (14.10)', () => {
  beforeEach(() => {
    staffRows = [{ cafes: { name: 'Grove Coffee' } }];
  });

  it('tells an owner with no PIN not to use it on this phone, before there is a code', async () => {
    myPin = false;
    await show(OwnerCounterScreen, { cafeId: CAFE });
    expect(calls).toContainEqual({ name: 'my_owner_pin_is_set', args: { p_cafe_id: CAFE } });
    expect(screen.queryByTestId('counter-code')).toBeNull();
    expect(screen.getByText('You have no PIN yet')).toBeOnTheScreen();
    expect(screen.getByText(/^Use the code on another phone, not on this one\./)).toBeOnTheScreen();
    // It still works, and the box stays over it.
    await tap('counter-make-code');
    expect(screen.getByTestId('counter-code')).toHaveTextContent('K7P4-8QMX');
    const page = JSON.stringify(screen.toJSON());
    expect(page.indexOf('counter-my-pin-missing')).toBeGreaterThan(-1);
    expect(page.indexOf('counter-my-pin-missing')).toBeLessThan(page.indexOf('counter-code-card'));
  });

  it.each<[string, boolean | string]>([
    ['she has one', true],
    ['the server does not know the question yet', 'PGRST202'],
    ['there is no answer', ''],
  ])('says nothing about a PIN when %s', async (_, said) => {
    myPin = said;
    await show(OwnerCounterScreen, { cafeId: CAFE });
    await tap('counter-make-code');
    expect(screen.getByTestId('counter-code')).toBeOnTheScreen();
    expect(screen.queryByTestId('counter-my-pin-missing')).toBeNull();
  });
});
