// How often the app reads the server (the fix for slow loading on real data). The Supabase client
// is the real one, with a stand-in for the network that counts; the phone behaves as Android does:
// asking for location puts the app away and brings it back, even when location is allowed.
import { act, render, screen } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { AppState, Text, type AppStateStatus } from 'react-native';

import { useExplore, useHome } from '../src/data';
import {
  AWAY_MS,
  forgetPositionForTests,
  liveSource,
  POSITION_KEPT_MS,
} from '../src/data/live/source';
import { SETTLE_MS } from '../src/lib/connection';
import { OnScreen, type ScreenFocus } from '../src/lib/onScreen';
import { clearSaved, forgetSavedForTests } from '../src/lib/savedReads';
import { secureSessionStorage } from '../src/lib/secureStorage';
import { getSupabase } from '../src/lib/supabase';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'prod' }));
const { __setNetwork } = jest.requireMock('expo-network');

const USER = '11111111-1111-4111-8111-111111111111';
const CAFE = '22222222-2222-4222-8222-222222222222';
const BRAND = '33333333-3333-4333-8333-333333333333';
const WHEN = '2026-12-01T09:00:00Z';
const SERVER_MS = 110;
/** A question the phone answers by itself, opened and closed. */
const DIALOG_MS = 200;

/** What one Home load asks the server, and one Explore load. */
const HOME_LOAD = [
  'cafes',
  'cards',
  'rewards',
  // The person's challenges and place on the leaderboard, sent at the same moment as the cards.
  'rpc/my_challenges',
  // Their neighbourhood and next event, sent at the same moment as the cards.
  'rpc/my_home',
  'rpc/season_board',
  'users',
  'visits',
];
// The ratings and ranks, and the cafés that count toward a challenge, are reads of their own, sent
// at the same moment as the cafés.
const EXPLORE_LOAD = ['cafe_scores', 'rpc/explore_map', 'rpc/my_challenge_cafes'];
/** The next tab's data, read once Explore has settled (data/early.ts). */
const NEXT_TAB = [
  'communities',
  'rpc/communities_meet_at',
  'rpc/community_events',
  'rpc/my_community_request',
];
const LOAD = [...HOME_LOAD, ...EXPLORE_LOAD];

const CHALLENGE = {
  id: '44444444-4444-4444-8444-444444444444',
  kind: 'neighbourhoods',
  title: 'Visit cafés in 5 neighbourhoods',
  short_title: 'Areas',
  xp: 150,
  done: 1,
  goal: 5,
  completed_at: null,
  ends_at: '2099-12-31T19:00:00Z',
};

const session = () => ({
  access_token: 'access',
  refresh_token: 'refresh',
  token_type: 'bearer',
  expires_in: 864_000,
  expires_at: Math.floor(Date.now() / 1000) + 864_000,
  user: { id: USER, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: WHEN },
});
const ROW = {
  id: CAFE,
  name: 'Grove Coffee',
  area: 'Gulberg III',
  city: 'Lahore',
  brand_id: BRAND,
  status: 'live',
  location: { type: 'Point', coordinates: [74.35, 31.51] },
};
const answers = (): Record<string, unknown> => ({
  users: [{ display_name: 'Ayesha' }],
  cards: [
    {
      brand_id: BRAND,
      punches: 1,
      created_at: WHEN,
      brands: {
        id: BRAND,
        name: 'Grove Coffee',
        card_slots: 6,
        reward_text: '1 free drink',
        cafes: [ROW],
      },
    },
  ],
  rewards: [],
  cafes: [ROW],
  visits: [
    {
      id: 'v-1',
      cafe_id: CAFE,
      created_at: WHEN,
      drinks: 1,
      method: 'phone',
      undone_at: null,
      punch_ledger: [{ visit_id: 'v-1', delta: 1, reason: 'visit' }],
    },
  ],
  communities: [],
  'rpc/community_events': [],
  'rpc/my_events': [],
  'rpc/my_home': { area: null, event: null, first_day: false },
  cafe_scores: [],
  'rpc/explore_map': [
    {
      id: CAFE,
      name: 'Grove Coffee',
      area: 'Gulberg III',
      lat: 31.51,
      lon: 74.35,
      hours: {},
      has_card: true,
      hours_confirmed: true,
      slots: 6,
      events: [],
    },
  ],
  'rpc/season_board': {
    season: '2026-12',
    city: 'Lahore',
    people: 0,
    top: [],
    you: { name: 'Ayesha', rank: null, xp: 0, ahead: null },
    list: [],
  },
  'rpc/my_challenges': { season: '2026-12', xp_earned: 0, challenges: [CHALLENGE] },
  // Its kind is not here: Explore takes it from Home's read, with no request of its own (D107).
  'rpc/my_challenge_cafes': [
    { cafe_id: CAFE, challenge_id: CHALLENGE.id, short_title: 'Areas', steps_left: 4 },
  ],
  verify: session(),
});

/** Every request since the test began, by table or function. */
let asked: string[];
const realFetch = global.fetch;
function mockNetwork() {
  global.fetch = jest.fn(async (url: string) => {
    const name = String(url).split('?')[0]!.split('/v1/')[1]!;
    asked.push(name);
    // A loop fails the test by its count; without this it would never end.
    if (asked.length > 300) return new Promise(() => {});
    await new Promise((resolve) => setTimeout(resolve, SERVER_MS));
    const body = JSON.stringify(answers()[name] ?? {});
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: new Headers({ 'content-type': 'application/json' }),
      text: async () => body,
      json: async () => JSON.parse(body),
    };
  }) as never;
}

const appStates = new Set<(state: AppStateStatus) => void>();
const appIs = (state: AppStateStatus) => [...appStates].forEach((listener) => listener(state));
async function awayFor(ms: number) {
  appIs('background');
  await act(async () => jest.advanceTimersByTimeAsync(ms));
  appIs('active');
}

const granted = { status: 'granted', granted: true, canAskAgain: true } as never;
const wait = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
/** Until all is in, then what follows the last drawing: effects run only as an `act` ends. */
const settle = async () => {
  await wait(30_000);
  await wait(5000);
};
/** The position takes this long; there is no last known one. */
let positionMs: number;

function Screens() {
  const home = useHome();
  const explore = useExplore();
  const nearby = home.status === 'ready' ? (home.data?.nearby?.cafe.name ?? 'none') : home.status;
  return (
    <>
      <Text testID="nearby">{nearby}</Text>
      <Text>{explore.status}</Text>
    </>
  );
}
const nearby = () => screen.getByTestId('nearby').props.children;

beforeEach(async () => {
  jest.clearAllMocks();
  // No copies from the test before: a young one is not read again early.
  forgetSavedForTests();
  await clearSaved();
  jest.useFakeTimers();
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon';
  asked = [];
  positionMs = 5000;
  mockNetwork();
  forgetPositionForTests();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appStates.add(listener as never);
    return { remove: () => appStates.delete(listener as never) } as never;
  });
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(granted);
  let dialogs: Promise<unknown> = Promise.resolve();
  jest.mocked(Location.requestForegroundPermissionsAsync).mockImplementation(() => {
    // Android shows one at a time and queues the rest.
    const answer = dialogs.then(async () => {
      appIs('background');
      await new Promise((resolve) => setTimeout(resolve, DIALOG_MS));
      return granted;
    });
    dialogs = answer.then(() => appIs('active'));
    return answer;
  });
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(null);
  jest.mocked(Location.getCurrentPositionAsync).mockImplementation(async () => {
    await new Promise((resolve) => setTimeout(resolve, positionMs));
    return { coords: { latitude: 31.51, longitude: 74.35 } } as never;
  });
  await secureSessionStorage.setItem('sb-localhost-auth-token', JSON.stringify(session()));
});
afterEach(() => {
  appStates.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
  global.fetch = realFetch;
});

// First in the file: the auth client starts here, and finds the session kept on the phone.
it('starts with two loads: one at once, one when the slow position comes', async () => {
  await render(<Screens />);
  await wait(1000);
  const early = nearby();
  await wait(29_000);
  expect([...asked].sort()).toEqual([...LOAD, ...LOAD, ...NEXT_TAB].sort());
  expect([early, nearby()]).toEqual(['none', 'Grove Coffee']);
  expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  expect(Location.getCurrentPositionAsync).toHaveBeenCalledTimes(1);
});

it('starts with one load when the position is quick', async () => {
  positionMs = 300;
  await render(<Screens />);
  await settle();
  expect(nearby()).toBe('Grove Coffee');
  expect([...asked].sort()).toEqual([...LOAD, ...NEXT_TAB].sort());
});

it('asks for everything at once: nothing waits for another answer', async () => {
  void Promise.all([liveSource.home(), liveSource.explore()]);
  // Before the first answer.
  await wait(SERVER_MS - 10);
  expect([...asked].sort()).toEqual([...LOAD].sort());
  await wait(30_000);
  expect(asked).toHaveLength(LOAD.length);
});

it('reads once for a real return, and not for a dialog or for returns close together', async () => {
  const onChange = jest.fn();
  const stop = liveSource.watch(['cards'], onChange);
  await awayFor(AWAY_MS);
  for (let i = 0; i < 9; i++) await awayFor(100);
  expect(onChange).toHaveBeenCalledTimes(1);
  await awayFor(60_000);
  expect(onChange).toHaveBeenCalledTimes(2);
  // iOS goes through inactive on the way out: away since the first of the two.
  appIs('inactive');
  await wait(AWAY_MS);
  await awayFor(0);
  expect(onChange).toHaveBeenCalledTimes(3);
  stop();
  await awayFor(60_000);
  expect(onChange).toHaveBeenCalledTimes(3);
});

it('uses the position again for a minute, for Home and Explore', async () => {
  positionMs = 10;
  const both = async () => {
    const read = Promise.all([liveSource.home(), liveSource.explore()]);
    await wait(1000);
    return read;
  };
  await both();
  await both();
  expect(Location.getCurrentPositionAsync).toHaveBeenCalledTimes(1);
  await wait(POSITION_KEPT_MS);
  await both();
  expect(Location.getCurrentPositionAsync).toHaveBeenCalledTimes(2);
});

it('reads at once after signing out and after signing in', async () => {
  const onChange = jest.fn();
  const stop = liveSource.watch(['account'], onChange);
  await wait(1000);
  expect(onChange).not.toHaveBeenCalled();
  void getSupabase().auth.signOut({ scope: 'local' });
  await wait(1000);
  expect(onChange).toHaveBeenCalledTimes(1);
  void getSupabase().auth.verifyOtp({ phone: '+923001234567', token: '123456', type: 'sms' });
  await wait(1000);
  expect(onChange).toHaveBeenCalledTimes(2);
  stop();
});

it('reads what is on screen once when the internet is back, also with the app back at the front', async () => {
  positionMs = 10;
  await render(<Screens />);
  await settle();
  const load = asked.length;
  expect(load).toBe(LOAD.length + NEXT_TAB.length);
  __setNetwork({ isConnected: false });
  // Away and back with no internet: nothing to ask yet.
  await awayFor(60_000);
  await wait(1000);
  expect(asked).toHaveLength(load);
  // Signal that comes and goes, then holds, as the app comes back to the front.
  for (let i = 0; i < 4; i++) {
    __setNetwork({ isConnected: true });
    await wait(SETTLE_MS / 2);
    __setNetwork({ isConnected: false });
  }
  appIs('background');
  await wait(AWAY_MS);
  __setNetwork({ isConnected: true });
  await wait(SETTLE_MS);
  appIs('active');
  await wait(30_000);
  // The next tab's copy is still young.
  expect(asked).toHaveLength(load + LOAD.length);
  expect(nearby()).toBe('Grove Coffee');
});

it('leaves a screen under another until it shows again', async () => {
  positionMs = 10;
  let shows = false;
  const focus = new Set<() => void>();
  const under: ScreenFocus = {
    isFocused: () => shows,
    onFocus: (call) => {
      focus.add(call);
      return () => focus.delete(call);
    },
    markOld: () => () => {},
    drawsLine: () => () => {},
  };
  await render(
    <OnScreen.Provider value={under}>
      <Screens />
    </OnScreen.Provider>,
  );
  await wait(30_000);
  __setNetwork({ isConnected: false });
  __setNetwork({ isConnected: true });
  await wait(30_000);
  // Nothing early either while it is not on screen.
  expect(asked).toHaveLength(LOAD.length);
  const own = () => asked.filter((name) => !NEXT_TAB.includes(name));
  shows = true;
  await act(async () => focus.forEach((call) => call()));
  await wait(30_000);
  expect(own()).toHaveLength(LOAD.length * 2);
  await act(async () => focus.forEach((call) => call()));
  await wait(30_000);
  expect(own()).toHaveLength(LOAD.length * 2);
});
