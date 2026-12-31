// How many requests each screen's read sends, and how many of them wait for another to answer first
// (owner's direction 2: "run reads together where they wait for each other"). The Supabase client is
// the real one, with a stand-in for the network that takes the same time for every answer, so a
// request sent after the first answer counts as a second wave.
import type * as SecureStorage from '../src/lib/secureStorage';
import { eventItem } from '../testing/eventItems';

jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'prod' }));

const id = (n: number) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`;
const [ME, CAFE, BRAND, ROOM, EVENT, CHALLENGE] = [1, 2, 3, 4, 5, 6].map(id) as [
  string,
  string,
  string,
  string,
  string,
  string,
];
const WHEN = '2026-12-01T09:00:00Z';
const LATER = '2099-12-01T09:00:00Z';
const SERVER_MS = 100;

const brand = { id: BRAND, name: 'Grove Coffee', card_slots: 6, reward_text: '6 punches = 1 tea' };
const cafe = {
  id: CAFE,
  name: 'Grove Coffee',
  area: 'Gulberg III',
  city: 'Lahore',
  brand_id: BRAND,
  building: 'kiosk',
  paint: 'denim',
  status: 'live',
  location: { type: 'Point', coordinates: [74.35, 31.51] },
};
const punches = [{ visit_id: 'v-1', delta: 1, reason: 'visit' }];
const role = { user_id: ME, role: 'organiser', display_name: 'Ayesha Khan', created_at: WHEN };
const community = {
  id: ROOM,
  name: 'Reading Room',
  kind: 'Book circle',
  tag: 'Books',
  area: 'Gulberg III',
  often: 'Every Thursday',
  about: 'We read together.',
  whatsapp: null,
  photos: [],
  mark: null,
  member_count: 1,
  community_roles: [role],
  community_members: [{ user_id: ME }],
  community_followers: [],
  community_alerts: [],
};
const row = {
  ...cafe,
  short_name: 'Grove',
  lat: 31.51,
  lon: 74.35,
  hours: {},
  has_card: true,
  hours_confirmed: true,
  slots: 6,
  punches: 1,
  reward_ready: false,
  events: [],
};
const challenge = {
  id: CHALLENGE,
  kind: 'new_cafes',
  title: 'Try 3 cafés',
  short_title: 'New',
  xp: 90,
  done: 1,
  goal: 3,
  unit: 'cafés',
  unit_one: 'café',
  completed_at: null,
  xp_paid: 0,
  starts_at: WHEN,
  ends_at: LATER,
};

const EVENT_ITEM = eventItem(
  { communities: [community], cafes: [cafe] },
  {
    id: EVENT,
    community_id: ROOM,
    cafe_id: CAFE,
    title: 'First chapters',
    description: 'Bring a book.',
    starts_at: LATER,
    ends_at: '2099-12-01T11:00:00Z',
    capacity: 12,
    status: 'confirmed',
    going_count: 3,
    places_left: 9,
    audience: 'open',
  },
);

/** Lists as PostgREST sends them; `rpc/` answers as the functions do. */
const answers: Record<string, unknown> = {
  users: [{ display_name: 'Ayesha Khan', show_name: true, show_name_asked: true }],
  cards: [
    {
      brand_id: BRAND,
      punches: 1,
      slots: 6,
      created_at: WHEN,
      brands: { ...brand, cafes: [cafe] },
    },
  ],
  rewards: [],
  brands: [brand],
  cafes: [{ ...cafe, brands: { ...brand, cafes: [cafe], cards: [{ punches: 1 }] } }],
  visits: [
    {
      id: 'v-1',
      cafe_id: CAFE,
      created_at: WHEN,
      drinks: 1,
      method: 'pass',
      undone_at: null,
      punch_ledger: punches,
    },
  ],
  punch_ledger: punches,
  cafe_scores: [],
  communities: [community],
  community_roles: [role],
  community_members: [{ community_id: ROOM, user_id: ME }],
  'rpc/season_board': {
    season: '2026-12',
    city: 'Lahore',
    people: 0,
    top: [],
    you: { name: 'Ayesha', rank: null, xp: 0, ahead: null },
    list: [],
  },
  'rpc/my_challenges': { season: '2026-12', xp_earned: 0, challenges: [challenge] },
  'rpc/my_challenge_cafes': [
    { cafe_id: CAFE, challenge_id: CHALLENGE, short_title: 'New', steps_left: 2 },
  ],
  'rpc/challenge_detail': { ...challenge, steps: [], cafes: [] },
  'rpc/explore_map': [row],
  'rpc/cafe_page': { cafe: row, details: { reward_text: '6 punches = 1 tea' } },
  'rpc/cafe_reviews': {
    rating: null,
    count: 0,
    rank: null,
    parts: null,
    spread: [],
    tags: [],
    access: { kind: 'noVisit' },
    total: 0,
    reviews: [],
  },
  'rpc/community_events': [EVENT_ITEM],
  'rpc/communities_meet_at': {},
  'rpc/community_more': { meets_at: [], past: [] },
  'rpc/my_events': [EVENT_ITEM],
  'rpc/my_home': {
    area: null,
    event: { ...EVENT_ITEM, hosting: false, place: null },
    first_day: false,
  },
  'rpc/event_page': EVENT_ITEM,
  'rpc/my_community_request': null,
  'rpc/community_announcements': [],
  'rpc/community_board': null,
  'rpc/organiser_events': [
    {
      id: EVENT,
      state: 'requested',
      pending: 0,
      cafe_id: CAFE,
      cafe: { id: CAFE, name: 'Grove Coffee' },
      change: null,
    },
  ],
};

let asked: { name: string; at: number }[];
const realFetch = global.fetch;

beforeEach(async () => {
  jest.useFakeTimers();
  // Each screen as on a new launch: nothing read before.
  jest.resetModules();
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon';
  asked = [];
  global.fetch = jest.fn(async (url: string) => {
    const name = String(url).split('?')[0]!.split('/v1/')[1]!;
    asked.push({ name, at: Date.now() });
    await new Promise((resolve) => setTimeout(resolve, SERVER_MS));
    const body = JSON.stringify(answers[name] ?? null);
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: new Headers({ 'content-type': 'application/json' }),
      text: async () => body,
      json: async () => JSON.parse(body),
    };
  }) as never;
  const session = {
    access_token: 'access',
    refresh_token: 'refresh',
    token_type: 'bearer',
    expires_in: 864_000,
    expires_at: Math.floor(Date.now() / 1000) + 864_000,
    user: { id: ME, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: WHEN },
  };
  // Asked for after the reset, so it is the store the source will read.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { secureSessionStorage } = require('../src/lib/secureStorage') as typeof SecureStorage;
  await secureSessionStorage.setItem('sb-localhost-auth-token', JSON.stringify(session));
});
afterEach(() => {
  jest.useRealTimers();
  global.fetch = realFetch;
});

type Source = typeof import('../src/data/live/source').liveSource;

/** The requests of one read, and in how many waves they went out. */
async function cost(read: (source: Source) => Promise<unknown>, before?: typeof read) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { liveSource } = require('../src/data/live/source') as { liveSource: Source };
  if (before) {
    void before(liveSource);
    await jest.advanceTimersByTimeAsync(5000);
    asked = [];
  }
  const from = Date.now();
  const found = read(liveSource);
  await jest.advanceTimersByTimeAsync(5000);
  expect(await found).toBeTruthy();
  const waves = Math.max(...asked.map(({ at }) => Math.floor((at - from) / SERVER_MS))) + 1;
  return { requests: asked.length, waves };
}

type Read = (s: Source) => Promise<unknown>;
const explore: Read = (s) => s.explore();

it.each<[string, Read, Read | undefined, number, number]>([
  ['Home', (s) => s.home(), undefined, 6, 1],
  ['Explore, opened first', explore, undefined, 2, 1],
  ['Explore, after Home', explore, (s) => s.home(), 2, 1],
  ['Communities', (s) => s.communities.tab(), undefined, 4, 1],
  [
    'what waits at a community they run',
    (s) => s.communities.managedNeeds([ROOM]),
    undefined,
    1,
    1,
  ],
  ['Leaderboard, people', (s) => s.season.people(), undefined, 1, 1],
  ['Leaderboard, communities', (s) => s.communities.board(), undefined, 1, 1],
  ['Leaderboard, challenges', (s) => s.season.challenges(), undefined, 1, 1],
  ['a café page, after Explore', (s) => s.cafePage(CAFE), explore, 2, 1],
  ['a café page, opened first', (s) => s.cafePage(CAFE), undefined, 2, 1],
  ['a community page', (s) => s.communities.community(ROOM), undefined, 5, 1],
  ['an event page', (s) => s.communities.event(EVENT), undefined, 1, 1],
  ['the wallet', (s) => s.wallet(), undefined, 4, 1],
  ['one card', (s) => s.walletCard(CAFE), undefined, 4, 1],
])('%s', async (_screen, read, before, requests, waves) => {
  expect(await cost(read, before)).toEqual({ requests, waves });
});
