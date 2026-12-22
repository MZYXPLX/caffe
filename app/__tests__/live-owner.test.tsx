// C7: Manage café on the server's rows, through the live source and the real screens, against a
// stand-in for the server. A production build, so the source is the live one.
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import ManageCafeScreen from '../src/app/owner/[cafeId]';
import CafeLookScreen from '../src/app/owner/[cafeId]/look';
import OwnerEventRequestScreen from '../src/app/owner/[cafeId]/request/[eventId]';
import ProfileScreen from '../src/app/profile';
import { dataSource, ownerData } from '../src/data';
import { emptyCommunities } from '../src/data/communityTypes';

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
    case 'explore_cafes':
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
    case 'owner_set_event_perk':
      if (!owns) return fail('42501');
      return refuse !== null ? fail(refuse) : ok(args.p_perk);
  }
  throw new Error(`No stand-in for ${name}`);
}

const table = (name: string): unknown[] =>
  ({
    users: [{ display_name: 'Hina' }],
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
  for (const step of ['select', 'eq', 'in', 'is', 'order', 'limit']) query[step] = () => query;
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

describe('the way in, on Profile (7.4)', () => {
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
    expect(asked()).toEqual(['owner_cafes']);
    expect(screen.queryByText(/^Manage /)).toBeNull();
    owned = [{ id: CAFE, name: 'Grove Coffee' }];
    offline = true;
    await show(ProfileScreen);
    expect(screen.queryByText(/^Manage /)).toBeNull();
  });

  it('is not there in the first version, which does not open Manage café', async () => {
    mockFirstVersion = true;
    await show(ProfileScreen);
    expect(screen.getByTestId('profile-name')).toBeOnTheScreen();
    expect(screen.queryByText(/^Manage /)).toBeNull();
  });

  it('costs Home nothing', async () => {
    await dataSource().home();
    expect(asked().filter((name) => name.startsWith('owner_'))).toEqual([]);
  });
});

describe('Manage café (14.1, 14.2)', () => {
  it('shows the week, the reviews, the card and the staff, and no event requests yet', async () => {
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
    // Until C6 is connected: no row, rather than "No requests waiting".
    expect(screen.queryByTestId('owner-events')).toBeNull();
    // One wave of three.
    expect(asked().sort()).toEqual(['cafe_page', 'owner_cafe', 'owner_cafes']);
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

describe('the perk of an event (14.3)', () => {
  // The request itself comes with C6; until then a stand-in for it.
  const answerEvent = jest.fn();
  beforeEach(() => {
    answerEvent.mockResolvedValue({ ok: true, already: null });
    const waiting = {
      eventId: EVENT,
      community: { id: 'c', name: 'Page turners', kind: 'books' },
      title: 'Sunday reading',
      startsAt: '2026-12-27T11:00:00Z',
      endsAt: '2026-12-27T13:00:00Z',
      answerBy: '2026-12-24T11:00:00Z',
      capacity: 12,
      note: '',
      organiser: 'Noor',
      answered: null,
    };
    jest.replaceProperty(dataSource(), 'communities', {
      ...emptyCommunities,
      requests: async () => [waiting],
      request: async () => waiting,
      answerEvent,
    } as never);
  });

  it('is saved before the event is accepted', async () => {
    await show(OwnerEventRequestScreen, { cafeId: CAFE, eventId: EVENT });
    await tap('perk-none');
    await tap('request-accept');
    expect(calls.find((c) => c.name === 'owner_set_event_perk')!.args).toEqual({
      p_event_id: EVENT,
      p_perk: 'none',
    });
    expect(answerEvent).toHaveBeenCalledWith(EVENT, { accept: true, perk: 'none' }, 'staff-1');
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('accepts nothing when the perk did not save, and lets the answer say it was too late', async () => {
    refuse = '';
    await show(OwnerEventRequestScreen, { cafeId: CAFE, eventId: EVENT });
    await tap('request-accept');
    expect(answerEvent).not.toHaveBeenCalled();
    expect(
      screen.getByText('That did not send. Check your connection and try again.'),
    ).toBeOnTheScreen();
    refuse = 'CF033';
    answerEvent.mockResolvedValue({ ok: false, reason: 'lapsed' });
    await tap('request-accept');
    expect(
      screen.getByText('This request lapsed: nobody answered within 48 hours.'),
    ).toBeOnTheScreen();
  });
});
