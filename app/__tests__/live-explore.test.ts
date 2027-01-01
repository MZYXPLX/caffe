// C2: Explore, the ranked lists, search and the café page on real data, against a stand-in for
// the server. The jest.mock calls below run before these imports.
import { hoursNow, weekOf, type ExploreRow } from '../src/data/live/explore';
import { forgetPositionForTests, liveSource } from '../src/data/live/source';
import { positionIfAllowed, turnOnLocation } from '../src/data/location';
import { cafeButtons, hoursLine } from '../src/lib/cafe';
import { cafeAdditions } from '../src/lib/map/additions';
import {
  eventHours,
  eventsAt,
  focusNote,
  focusOffer,
  isOpen,
  mapOrder,
  NO_FILTERS,
  rewardReady,
  shownCafes,
  spokenCafe,
  subLine,
} from '../src/lib/map/cafes';
import { foundNothing } from '../src/lib/search';

const NEAR = '22222222-2222-4222-8222-222222222222';
const FAR = '33333333-3333-4333-8333-333333333333';
const EVERY_DAY = Object.fromEntries(
  ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((day) => [day, [['08:00', '23:00']]]),
);

const mockRpc = jest.fn();
let mockSignedIn = true;
jest.mock('../src/data/location', () => ({
  phonePosition: jest.fn(async () => null),
  positionIfAllowed: jest.fn(async () => null),
  turnOnLocation: jest.fn(async () => null),
}));
jest.mock('../src/lib/firstVersion', () => ({ ASK_LOCATION_ON_HOME: false }));
jest.mock('../src/lib/supabase', () => ({
  getSupabase: () => ({
    rpc: mockRpc,
    // No café has a review here; live-reviews.test.tsx has the ratings and ranks.
    from: () => ({ select: async () => ({ data: [], error: null }) }),
    auth: {
      getSession: async () => ({
        data: { session: mockSignedIn ? { user: { id: 'someone' } } : null },
      }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  }),
}));

const row = (over: Partial<ExploreRow> = {}): ExploreRow => ({
  id: NEAR,
  name: 'Grove Coffee',
  short_name: 'Grove',
  brand_id: 'brand-1',
  brand_name: 'Grove Coffee',
  area: 'Gulberg III',
  city: 'Lahore',
  lat: 31.51,
  lon: 74.35,
  building: 'cottage',
  paint: 'olive',
  hours: EVERY_DAY,
  slots: 6,
  punches: null,
  reward_ready: false,
  check_ins_last_hour: 0,
  popular_place: null,
  cafes_in_area: 2,
  is_popular: false,
  days_since_joined: 90,
  is_new: false,
  rating: null,
  reviews: 0,
  rank_in_area: null,
  rank_in_city: null,
  events: [],
  has_card: true,
  hours_confirmed: true,
  visits_30_days: null,
  reward_text: '6 punches = 1 free drink',
  ...over,
});
const far = (over: Partial<ExploreRow> = {}) =>
  row({ id: FAR, name: 'Anar', short_name: 'Anar', area: 'Model Town', lat: 31.48, ...over });

const event = (over: object = {}) => ({
  id: 'event-1',
  starts_at: '2026-12-22T14:00:00Z',
  ends_at: '2026-12-22T16:00:00Z',
  day: 0,
  going: 9,
  capacity: 12,
  community: { id: 'club-1', name: 'Margin Notes', kind: 'Books', mark: null },
  ...over,
});

/** What each function answers. */
let answers: Record<string, { data: unknown; error: unknown }>;
const answer = (name: string, data: unknown) => (answers[name] = { data, error: null });

const at = (iso: string) => jest.setSystemTime(new Date(iso));
const located = { lat: 31.51, lon: 74.3505 };

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['setTimeout', 'clearTimeout', 'setImmediate', 'nextTick'] });
  // Tuesday, 6 pm in Lahore.
  at('2026-12-22T13:00:00Z');
  mockSignedIn = true;
  answers = {};
  answer('explore_map', [far(), row()]);
  answer('cafe_reviews', null);
  mockRpc.mockReset().mockImplementation(async (name: string) => answers[name]);
  jest.mocked(positionIfAllowed).mockReset().mockResolvedValue(null);
  forgetPositionForTests();
});
afterEach(() => jest.useRealTimers());

describe('the map', () => {
  it('shows the city nearest first, with the walk, the building and the hours', async () => {
    jest.mocked(positionIfAllowed).mockResolvedValue(located);
    const explore = (await liveSource.explore())!;
    expect(explore).toMatchObject({ area: 'Gulberg III', city: 'Lahore', clock: 18 * 60 });
    expect(mapOrder(explore).map((c) => c.id)).toEqual([NEAR, FAR]);
    expect(explore.cafes[0]).toMatchObject({
      name: 'Grove Coffee',
      shortName: 'Grove',
      look: { building: 'cottage', paint: 'olive' },
      opens: 8 * 60,
      closes: 23 * 60,
      punches: null,
      challenge: false,
      walkMinutes: 1,
      rating: null,
      reviews: 0,
      rank: null,
    });
    expect(focusNote(explore.cafes[0]!)).toEqual({ tone: 'white', text: 'New' });
    expect(cafeButtons(located, explore.cafes[0]!)).toEqual(['showCard', 'checkIn']);
    expect(focusOffer(explore.cafes[0]!)).toBe('6 punches = 1 free drink');
    expect(mockRpc).toHaveBeenCalledWith('explore_map', {});
  });

  it('with location off keeps the order given, by name, with no walk, and names the city', async () => {
    const explore = (await liveSource.explore())!;
    expect(mapOrder(explore).map((c) => c.name)).toEqual(['Anar', 'Grove Coffee']);
    expect(explore.cafes.every((c) => c.walkMinutes === null)).toBe(true);
    expect(subLine(explore, NO_FILTERS, explore.cafes)).toBe('Lahore · location is off');
  });

  it('answers a signed-out person, who has no card', async () => {
    mockSignedIn = false;
    const explore = (await liveSource.explore())!;
    expect(explore.cafes).toHaveLength(2);
    expect(shownCafes(explore, { ...NO_FILTERS, myCards: true })).toEqual([]);
  });

  it('takes a waiting reward from the server, never from the punches', async () => {
    answer('explore_map', [
      // An emptied card with its reward, a reward kept while a new card runs, a card begun, and
      // one begun before the café lowered its slots.
      row({ id: 'ready', punches: 0, reward_ready: true }),
      row({ id: 'kept', punches: 2, reward_ready: true }),
      row({ id: 'begun', punches: 0 }),
      row({ id: 'over', punches: 7 }),
      row({ id: 'none' }),
    ]);
    const { cafes } = (await liveSource.explore())!;
    expect(cafes.map((c) => [c.id, c.punches, rewardReady(c)])).toEqual([
      ['ready', 6, true],
      ['kept', 2, true],
      ['begun', 0, false],
      ['over', 5, false],
      ['none', null, false],
    ]);
    expect(cafes.slice(0, 4).map((c) => focusNote(c)?.text)).toEqual([
      'Reward ready · 1 free drink',
      'Reward ready · 1 free drink',
      '6 more for your reward',
      '1 more for your reward',
    ]);
    expect(spokenCafe(cafes[1]!, 18 * 60)).toBe(
      'Grove Coffee, your card, reward ready, open until 11\u00a0pm',
    );
  });

  it('draws the first two additions the server says are true', async () => {
    const busy = { check_ins_last_hour: 10, is_popular: true, days_since_joined: 3 };
    answer('explore_map', [
      row({ id: 'a', reward_ready: true, punches: 0, events: [event()], ...busy }),
      row({ id: 'b', ...busy }),
      row({ id: 'c', is_popular: true, days_since_joined: 29 }),
      row({ id: 'd', days_since_joined: 30 }),
    ]);
    const { cafes, events, clock } = (await liveSource.explore())!;
    const drawn = cafes.map((cafe) =>
      cafeAdditions(cafe, {
        now: clock,
        cafes,
        events: events.filter((e) => e.cafeId === cafe.id),
      }),
    );
    expect(drawn).toEqual([['reward', 'event'], ['busy', 'popular'], ['popular', 'new'], []]);
  });

  it('says at which events the host has recorded the person', async () => {
    answer('explore_map', [
      row({
        events: [
          event({ in: true }),
          event({ id: 'event-2', in: false }),
          event({ id: 'event-3' }),
        ],
      }),
    ]);
    const { events } = (await liveSource.explore())!;
    expect(events.map((e) => e.checkedIn)).toEqual([true, false, undefined]);
  });

  it('gives tonight and later this week, for the Events filter', async () => {
    const later = event({
      id: 'event-2',
      day: 3,
      starts_at: '2026-12-25T18:00:00Z',
      ends_at: '2026-12-25T20:00:00Z',
    });
    answer('explore_map', [far(), row({ events: [event(), later] })]);
    const explore = (await liveSource.explore())!;
    expect(shownCafes(explore, { ...NO_FILTERS, events: true }).map((c) => c.id)).toEqual([NEAR]);
    expect(eventsAt(explore, NEAR)).toEqual([
      {
        id: 'event-1',
        cafeId: NEAR,
        community: { id: 'club-1', name: 'Margin Notes', kind: 'Books' },
        day: 0,
        starts: 19 * 60,
        ends: 21 * 60,
        going: 9,
        capacity: 12,
      },
      expect.objectContaining({ day: 3, starts: 23 * 60, ends: 25 * 60 }),
    ]);
  });

  it('keeps last night’s event on after midnight', async () => {
    // 00:20 on Wednesday; it runs 10:30 pm to 1 am.
    at('2026-12-22T19:20:00Z');
    const late = event({ starts_at: '2026-12-22T17:30:00Z', ends_at: '2026-12-22T20:00:00Z' });
    answer('explore_map', [row({ events: [late] })]);
    const { events } = (await liveSource.explore())!;
    expect(events[0]).toMatchObject({ day: 0, starts: -90, ends: 60 });
    expect(eventHours(events[0]!)).toBe('10:30\u00a0pm to 1\u00a0am');
  });

  it('says a café’s visits in the last 30 days, or nothing where the server does not', async () => {
    answer('explore_map', [row({ visits_30_days: 42 }), far()]);
    const { cafes } = (await liveSource.explore())!;
    expect(cafes.map((c) => c.visits30Days)).toEqual([42, null]);
    answer('cafe_page', {
      cafe: row({ visits_30_days: 42 }),
      details: { description: null, address: null, phone: null, reward_text: null },
    });
    expect((await liveSource.cafePage(NEAR))!.cafe.visits30Days).toBe(42);
  });

  it('is empty with no cafés, and fails when the server does', async () => {
    answer('explore_map', []);
    expect(await liveSource.explore()).toBeNull();
    answers.explore_map = { data: null, error: new Error('down') };
    await expect(liveSource.explore()).rejects.toThrow('down');
    await expect(liveSource.rankedCafes({ kind: 'city' })).rejects.toThrow('down');
  });

  it('reads again once location is turned on', async () => {
    const onChange = jest.fn();
    const stop = liveSource.watch(['location', 'cards'], onChange);
    await liveSource.turnOnLocation();
    expect(onChange).not.toHaveBeenCalled();
    jest.mocked(turnOnLocation).mockResolvedValueOnce(located);
    await liveSource.turnOnLocation();
    expect(onChange).toHaveBeenCalledTimes(1);
    stop();
  });
});

describe('a city of 3,000 cafés', () => {
  it('shows every one, the nearest first', async () => {
    jest.mocked(positionIfAllowed).mockResolvedValue(located);
    // Evenly spread, in an order that has nothing to do with how far they are.
    answer(
      'explore_map',
      Array.from({ length: 3000 }, (_, i) => {
        const n = (i * 7919) % 3000;
        return row({ id: `cafe-${n}`, name: `Café ${i}`, lat: 31.51 + n * 0.0001 });
      }),
    );
    const { cafes } = (await liveSource.explore())!;
    expect(cafes).toHaveLength(3000);
    expect(cafes.map((c) => c.id)).toEqual(Array.from({ length: 3000 }, (_, n) => `cafe-${n}`));
    expect((await liveSource.rankedCafes({ kind: 'city' }))!.cafes).toHaveLength(3000);
  });
});

describe('the ranked lists', () => {
  it('lists the nearest neighbourhood, the city, and one by name', async () => {
    jest.mocked(positionIfAllowed).mockResolvedValue(located);
    expect(await liveSource.rankedCafes({ kind: 'nearby' })).toMatchObject({
      area: 'Gulberg III',
      cafes: [{ id: NEAR }],
    });
    expect(await liveSource.rankedCafes({ kind: 'city' })).toMatchObject({
      area: null,
      city: 'Lahore',
      cafes: [{ name: 'Anar' }, { name: 'Grove Coffee' }],
    });
    answer('explore_map', [far()]);
    expect(await liveSource.rankedCafes({ kind: 'area', area: 'Model Town' })).toMatchObject({
      area: 'Model Town',
      cafes: [{ id: FAR }],
    });
    expect(mockRpc).toHaveBeenCalledWith('explore_map', { p_area: 'Model Town' });
  });

  it('lists the city with location off, and nothing for an area with no cafés', async () => {
    expect(await liveSource.rankedCafes({ kind: 'nearby' })).toMatchObject({ area: null });
    answer('explore_map', []);
    expect(await liveSource.rankedCafes({ kind: 'area', area: 'Nowhere' })).toBeNull();
  });
});

describe('search', () => {
  it('gives the server’s cafés and neighbourhoods', async () => {
    answer('search_cafes', {
      query: 'gulb',
      city: null,
      groups: [{ name: 'Gulberg', cafes: 2, areas: ['Gulberg III', 'Gulberg II'] }],
      neighbourhoods: [{ name: 'Gulberg III', cafes: 1 }],
      in_area: {
        area: 'Gulberg',
        areas: ['Gulberg III', 'Gulberg II'],
        total: 2,
        cafes: [row({ punches: 0, reward_ready: true })],
      },
      named: [far()],
      named_total: 51,
    });
    const found = (await liveSource.searchCafes('gulb'))!;
    expect(mockRpc).toHaveBeenCalledWith('search_cafes', { p_query: 'gulb' });
    expect(found).toMatchObject({
      query: 'gulb',
      groups: [{ name: 'Gulberg', cafes: 2, areas: ['Gulberg III', 'Gulberg II'] }],
      neighbourhoods: [{ name: 'Gulberg III', cafes: 1 }],
      inArea: {
        area: 'Gulberg',
        areas: ['Gulberg III', 'Gulberg II'],
        total: 2,
        cafes: [{ id: NEAR, rewardReady: true }],
      },
      named: [{ id: FAR }],
      namedTotal: 51,
      clock: 18 * 60,
    });
  });

  it('finds nothing, and fails when the server does', async () => {
    const none = {
      query: 'zz',
      city: null,
      groups: [],
      neighbourhoods: [],
      in_area: null,
      named: [],
      named_total: 0,
    };
    answer('search_cafes', none);
    expect(foundNothing((await liveSource.searchCafes('zz'))!)).toBe(true);
    answers.search_cafes = { data: null, error: new Error('down') };
    await expect(liveSource.searchCafes('zz')).rejects.toThrow('down');
  });
});

describe('a café that is missing', () => {
  it('goes to the server, with the neighbourhood only when there is one', async () => {
    answer('tell_missing_cafe', null);
    expect(await liveSource.tellMissingCafe('Fernhouse', ' ')).toEqual({ ok: true });
    expect(mockRpc).toHaveBeenLastCalledWith('tell_missing_cafe', { p_name: 'Fernhouse' });
    expect(await liveSource.tellMissingCafe('Fernhouse', 'Gulberg')).toEqual({ ok: true });
    expect(mockRpc).toHaveBeenLastCalledWith('tell_missing_cafe', {
      p_name: 'Fernhouse',
      p_area: 'Gulberg',
    });
  });

  it.each([
    [{ code: '22023', details: 'name' }, 'name'],
    [{ code: '22023', details: 'area' }, 'area'],
    [{ code: 'CF073', details: 'words' }, 'words'],
    [{ code: 'CF122', details: 'day' }, 'day'],
    [{ code: '42501', details: null }, 'signed_out'],
    [{ code: '', details: 'TypeError: Network request failed' }, 'not_saved'],
  ])('says why it was not sent: %o', async (error, reason) => {
    answers.tell_missing_cafe = { data: null, error };
    expect(await liveSource.tellMissingCafe('Fernhouse')).toEqual({ ok: false, reason });
  });
});

describe('the café page', () => {
  const details = {
    description: 'Quiet upstairs.',
    address: '18-B Example Road',
    phone: null,
    photos: ['front.jpg'],
    reward_text: '6 punches = 1 free drink',
  };

  it('reads one café with its week, its card and its events', async () => {
    answer('cafe_page', { cafe: row({ punches: 3, events: [event()] }), details });
    const page = (await liveSource.cafePage(NEAR))!;
    expect(mockRpc).toHaveBeenCalledWith('cafe_page', { p_cafe_id: NEAR });
    expect(page).toMatchObject({
      cafe: { id: NEAR, punches: 3, rewardReady: false },
      position: null,
      events: [{ id: 'event-1', cafeId: NEAR }],
    });
    expect(page.details).toEqual({
      description: 'Quiet upstairs.',
      address: '18-B Example Road',
      photos: [],
      week: [{ days: 'Every day', hours: '8\u00a0am to 11\u00a0pm', today: true }],
      rewardText: '6 punches = 1 free drink',
      scores: null,
      tags: [],
      reviews: [],
    });
  });

  it('is null for a café that does not exist, and fails when the server does', async () => {
    expect(await liveSource.cafePage('grove-coffee')).toBeNull();
    expect(mockRpc).not.toHaveBeenCalled();
    answer('cafe_page', null);
    expect(await liveSource.cafePage(NEAR)).toBeNull();
    answers.cafe_page = { data: null, error: new Error('down') };
    await expect(liveSource.cafePage(NEAR)).rejects.toThrow('down');
  });
});

describe('opening hours', () => {
  // 22 December 2026 is a Tuesday. Times are given in Lahore's.
  const lahore = (day: number, time: string) => new Date(`2026-12-${day}T${time}:00+05:00`);
  const hours = {
    mon: [['18:00', '02:00']],
    tue: [
      ['14:00', '20:00'],
      ['08:00', '12:00'],
    ],
    wed: [],
    thu: [['09:00', '01:30']],
    fri: [['00:00', '00:00']],
    sat: [],
    sun: [],
  };
  const says = (day: number, time: string) => {
    const now = lahore(day, time);
    const pair = hoursNow(hours, now);
    const [h, m] = time.split(':').map(Number);
    const minute = h! * 60 + m!;
    return [isOpen(pair, minute), hoursLine(pair, minute)];
  };

  it.each([
    [22, '01:00', true, 'Open until 2\u00a0am'],
    [22, '03:00', false, 'Closed now · opens 8\u00a0am'],
    [22, '11:45', true, 'Closes at 12\u00a0pm, in 15 min'],
    [22, '13:00', false, 'Closed now · opens 2\u00a0pm'],
    [22, '21:00', false, 'Closed now · opens 9\u00a0am tomorrow'],
    // Thursday closes at 1:30 am on Friday; the night before Thursday it was closed.
    [24, '01:00', false, 'Closed now · opens 9\u00a0am'],
    [24, '23:00', true, 'Open until 1:30\u00a0am'],
    [25, '15:00', true, 'Open 24 hours'],
  ])('on the %i at %s', (day, time, open, line) => {
    expect(says(day, time)).toEqual([open, line]);
  });

  it('writes the week, days alike together, with today marked', () => {
    expect(weekOf(hours, lahore(27, '10:00'))).toEqual([
      { days: 'Monday', hours: '6\u00a0pm to 2\u00a0am', today: false },
      { days: 'Tuesday', hours: '8\u00a0am to 12\u00a0pm, 2\u00a0pm to 8\u00a0pm', today: false },
      { days: 'Wednesday', hours: 'Closed', today: false },
      { days: 'Thursday', hours: '9\u00a0am to 1:30\u00a0am', today: false },
      { days: 'Friday', hours: 'Open 24 hours', today: false },
      { days: 'Saturday and Sunday', hours: 'Closed', today: true },
    ]);
  });

  it('reads as closed with no week when a café has given no hours', () => {
    expect(isOpen(hoursNow({}, lahore(22, '12:00')), 12 * 60)).toBe(false);
    expect(weekOf({}, lahore(22, '12:00'))).toEqual([]);
  });
});
