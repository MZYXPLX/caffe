// D65: one café has one building and one colour, the same on every screen that reads the server.
// The Supabase client is the real one, with a stand-in network that sends only the columns asked
// for, so a read that forgets the look fails here.
import { createClient } from '@supabase/supabase-js';

import { liveSource } from '../src/data/live/source';
import { cafeOf, type CafeRow } from '../src/data/live/map';
import type { Cafe } from '../src/data/types';
import { cafeLook } from '../src/lib/cafeIcon';
import { selected } from '../testing/embeds';
import { wholeEvent } from '../testing/wholeEvent';
import { eventItem } from '../testing/eventItems';

const USER = '11111111-1111-4111-8111-111111111111';
const CAFE = '22222222-2222-4222-8222-222222222222';
const BRAND = '33333333-3333-4333-8333-333333333333';
const COMMUNITY = '44444444-4444-4444-8444-444444444444';
const EVENT = '55555555-5555-4555-8555-555555555555';
const OTHER_EVENT = '66666666-6666-4666-8666-666666666666';
const REWARD = '66666666-6666-4666-8666-666666666666';
const NOW = Date.now();
const HOUR = 3_600_000;
const at = (hours: number) => new Date(NOW + hours * HOUR).toISOString();
const place = { lat: 31.51, lon: 74.35 };
const look = { building: 'kiosk', paint: 'denim' } as const;

let mockDb: unknown;
jest.mock('../src/lib/supabase', () => ({ getSupabase: () => mockDb }));
jest.mock('../src/lib/appEnv', () => ({ getAppEnv: () => 'prod' }));
jest.mock('../src/lib/device', () => ({
  accountMoved: async () => false,
  ensureDeviceRegistered: jest.fn(),
  getStoredDevice: async () => ({ id: 'd-1', userId: '11111111-1111-4111-8111-111111111111' }),
  getDeviceSecret: async () => 'JBSWY3DPEHPK3PXP',
}));
jest.mock('../src/data/location', () => ({
  phonePosition: async () => ({ lat: 31.51, lon: 74.35 }),
  positionIfAllowed: async () => ({ lat: 31.51, lon: 74.35 }),
}));

const cafe = {
  id: CAFE,
  name: 'Grove Coffee',
  area: 'Gulberg III',
  city: 'Lahore',
  brand_id: BRAND,
  status: 'live',
  location: { type: 'Point', coordinates: [place.lon, place.lat] },
  ...look,
};
const tables: Record<string, Record<string, unknown>[]> = {
  users: [{ display_name: 'Ayesha', show_name: false, show_name_asked: true }],
  cafes: [cafe],
  brands: [{ id: BRAND, name: 'Grove Coffee', card_slots: 6, reward_text: '1 free drink' }],
  cards: [{ brand_id: BRAND, punches: 1, created_at: at(-48) }],
  rewards: [
    {
      id: REWARD,
      brand_id: BRAND,
      cafe_id: CAFE,
      created_at: at(-24),
      expires_at: at(240),
      reward_text: '1 free drink',
      redeemed_at: null,
    },
  ],
  visits: [],
  cafe_scores: [],
  communities: [
    {
      id: COMMUNITY,
      name: 'Page Turners',
      kind: 'book',
      tag: 'Books',
      often: 'Weekly',
      area: 'Gulberg III',
      about: 'We read.',
      whatsapp: null,
      photos: [],
      member_count: 3,
    },
  ],
  community_members: [{ community_id: COMMUNITY }],
  community_roles: [],
};
const event = eventItem(tables, {
  id: EVENT,
  community_id: COMMUNITY,
  cafe_id: CAFE,
  title: 'Book night',
  description: 'A quiet hour.',
  starts_at: at(24),
  ends_at: at(26),
  capacity: 20,
  status: 'confirmed',
  going_count: 3,
  places_left: 17,
  audience: 'open',
});
const explored = {
  id: CAFE,
  name: 'Grove Coffee',
  short_name: 'Grove',
  area: 'Gulberg III',
  city: 'Lahore',
  ...place,
  ...look,
  hours: null,
  has_card: true,
  hours_confirmed: true,
  slots: 6,
  punches: 1,
  reward_ready: true,
  events: [],
  rating: null,
  reviews: 0,
  rank_in_area: null,
  rank_in_city: null,
  check_ins_last_hour: 0,
  is_popular: false,
  days_since_joined: 40,
  cafes_in_area: 1,
};
const functions: Record<string, unknown> = {
  explore_map: [explored],
  my_challenge_cafes: [],
  my_challenges: { season: '2026-12', xp_earned: 0, challenges: [] },
  season_board: null,
  // The first stands on top of the Communities tab, the next in its rows.
  community_events: [event, { ...event, id: OTHER_EVENT }],
  event_page: event,
  my_events: [],
  my_home: { area: null, event: null, first_day: false },
  community_announcements: [],
};

/** As PostgREST answers: the rows of a table, each with only the columns in `select`. */
async function network(input: unknown): Promise<Response> {
  const url = new URL(String(input));
  const name = url.pathname.split('/v1/')[1]!;
  const columns = url.searchParams.get('select') ?? undefined;
  const body = name.startsWith('rpc/')
    ? functions[name.slice(4)]
    : (tables[name] ?? []).map((row) => selected(tables, name, row, columns));
  const text = JSON.stringify(body ?? null);
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    headers: new Headers({ 'content-type': 'application/json' }),
    text: async () => text,
    json: async () => JSON.parse(text),
  } as Response;
}

beforeEach(() => {
  const db = createClient('http://localhost:54321', 'anon', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: network as typeof fetch },
  });
  jest
    .spyOn(db.auth, 'getSession')
    .mockResolvedValue({ data: { session: { user: { id: USER } } }, error: null } as never);
  mockDb = db;
});

it('shows a café with the same building and colour on every screen', async () => {
  // Not what its id alone would give, so a screen on the fallback cannot pass by luck.
  expect(cafeLook({ id: CAFE })).not.toEqual(look);

  const home = await liveSource.home();
  const wallet = await liveSource.wallet();
  const tab = await liveSource.communities.tab();
  const community = await liveSource.communities.community(COMMUNITY);
  const event = wholeEvent(await liveSource.communities.event(EVENT));
  const pass = await liveSource.checkInPass(CAFE);
  const redeem = await liveSource.redeemPass(CAFE, REWARD);
  const shown: Record<string, Cafe | null | undefined> = {
    explore: (await liveSource.explore())?.cafes[0],
    homeNearby: home?.nearby?.cafe,
    homeNearbyCard: home?.nearby?.card?.cafe,
    homeCard: home?.cards[0]?.cafe,
    homeReward: home?.rewards?.[0]?.cafe,
    wallet: wallet?.cards[0]?.brand.cafes[0],
    walletReward: wallet?.cards[0]?.rewards?.[0]?.cafe,
    punchCard: (await liveSource.walletCard(CAFE))?.brand.cafes[0],
    cardCheckIn: await liveSource.cardCheckIn(CAFE),
    checkInPass: pass?.cafe,
    checkInPassCard: pass?.card?.cafe,
    rewardCode: redeem?.card.brand.cafes[0],
    communitiesTop: tab?.top?.cafe,
    communitiesWeek: tab?.week[0]?.cafe,
    communitiesMine: tab?.mine[0]?.next?.cafe,
    communityNextEvent: community?.nextEvent?.cafe,
    event: event.cafe,
    eventCafe: event.cafeDetails,
  };
  const looks = Object.entries(shown).map(([screen, c]) => [screen, c && cafeLook(c)]);
  expect(Object.fromEntries(looks)).toEqual(
    Object.fromEntries(Object.keys(shown).map((screen) => [screen, look])),
  );
});

it('falls back to the look from the id only for a row with no building', () => {
  const bare = cafeOf({ ...cafe, building: null } as unknown as CafeRow);
  expect(bare.look).toBeUndefined();
  expect(cafeLook(bare)).toEqual(cafeLook({ id: CAFE }));
});
