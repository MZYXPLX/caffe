// C5: challenges from the server, against a stand-in for its three functions.
import { liveChallenges, withChallenges } from '../src/data/live/challenges';
import { checkInVisitOf } from '../src/data/live/map';
import { forgetPositionForTests, liveSource } from '../src/data/live/source';
import { phonePosition, positionIfAllowed } from '../src/data/location';
import { emptySource, type DataSource } from '../src/data/source';
import { clock } from '../src/lib/dates';
import type { MapCafe } from '../src/data/types';
import { hutTone, mapOrder } from '../src/lib/map/cafes';

// The Leaderboard is hidden (lib/leaderboardShown): its kept code is checked as it shows.
jest.mock('../src/lib/leaderboardShown', () => ({ LEADERBOARD_SHOWN: true }));

const ID = '11111111-1111-4111-8111-111111111111';
const NOW = new Date('2026-12-22T07:00:00Z'); // Tuesday noon in Lahore.

let mockUser: string | null;
let mockAnswers: Record<string, { data: unknown; error: unknown }>;
let mockScores: unknown[];
let mockVisits: { id: string; cafe_id: string; created_at: string; undone_at: string | null }[];
const mockRpc = jest.fn(async (name: string, _args: unknown) => mockAnswers[name]);

// Tables answer empty, but for the person's one card and their visits.
jest.mock('../src/lib/supabase', () => {
  const from = (table: string) => {
    const data = () =>
      table === 'visits'
        ? mockVisits
        : table === 'cards'
          ? [{ brand_id: 'b-1', punches: 1, created_at: '2026-12-01T05:00:00Z' }]
          : table === 'cafe_scores'
            ? mockScores
            : [];
    const query: Record<string, unknown> = {
      maybeSingle: async () => ({ data: null, error: null }),
      then: (resolve: (value: unknown) => unknown) =>
        Promise.resolve({ data: data(), error: null }).then(resolve),
    };
    for (const step of ['select', 'eq', 'gt', 'is', 'in', 'order', 'limit'])
      query[step] = () => query;
    return query;
  };
  return {
    getSupabase: () => ({
      from,
      rpc: (name: string, args: unknown) => mockRpc(name, args),
      auth: {
        getSession: async () => ({
          data: { session: mockUser ? { user: { id: mockUser } } : null },
        }),
      },
    }),
  };
});
jest.mock('../src/data/location', () => ({
  phonePosition: jest.fn(async () => null),
  positionIfAllowed: jest.fn(async () => null),
}));

const card = (over: Record<string, unknown> = {}) => ({
  id: ID,
  kind: 'neighbourhoods',
  title: 'Visit cafés in 3 neighbourhoods this month',
  short_title: 'Visit cafés in 3 neighbourhoods',
  xp: 150,
  done: 1,
  goal: 3,
  unit: 'neighbourhoods',
  unit_one: 'neighbourhood',
  completed_at: null,
  xp_paid: 0,
  starts_at: '2026-11-30T19:00:00Z',
  ends_at: '2026-12-31T19:00:00Z',
  ...over,
});
const paid = card({
  id: 'paid',
  kind: 'early',
  title: 'Check in before 9 am 2 times',
  short_title: 'Check in before 9 am 2 times',
  xp: 90,
  done: 2,
  goal: 2,
  unit: 'mornings',
  unit_one: 'morning',
  completed_at: '2026-12-14T03:12:00Z',
  xp_paid: 80,
});
const fresh = card({ id: 'fresh', kind: 'new_cafes', title: 'Try 4 cafés', done: 0, goal: 4 });
const list = (challenges: unknown[], xp_earned = 0) => ({
  season: '2026-12',
  city: 'Lahore',
  starts_at: '2026-11-30T19:00:00Z',
  ends_at: '2026-12-31T19:00:00Z',
  xp_earned,
  challenges,
});

const step = (n: number, name: string, area: string, at: string) => ({
  n,
  key: area,
  cafe_id: `s-${n}`,
  cafe_name: name,
  area,
  at,
});
const cafe = (id: string, area: string, lat: number, hours: unknown = {}) => ({
  id,
  name: `${id} Coffee`,
  short_name: id,
  area,
  city: 'Lahore',
  building: 'kiosk',
  paint: 'denim',
  lat,
  lon: 74.35,
  hours,
  has_card: true,
  hours_confirmed: true,
  slots: 6,
  punches: null,
  rating: null,
  reviews: 0,
  rank_in_area: null,
  rank_in_city: null,
  events: [],
});
const unmarked = ({ challengeTitle: _, ...rest }: MapCafe): MapCafe => ({
  ...rest,
  challenge: false,
});
const counts = (id: string, yes = true) => ({
  cafe_id: id,
  name: id,
  area: '',
  done: !yes,
  counts: yes,
});
const everyDay = (range: [string, string]) =>
  Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, [range]]));
const ok = (data: unknown) => ({ data, error: null });
const down = { data: null, error: { code: '57014', message: 'timed out' } };
const visit = (id: string, created_at: string, undone_at: string | null = null) => ({
  id,
  cafe_id: 'c-1',
  created_at,
  undone_at,
});

const counting = () =>
  liveChallenges({
    client: () => ({ rpc: mockRpc }) as never,
    signedInUser: async () => mockUser,
    rows: (result) => {
      if (result.error) throw result.error;
      return result.data ?? [];
    },
    city: async () => null,
  }).counting();

beforeEach(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
  mockRpc.mockClear();
  forgetPositionForTests();
  mockUser = 'me';
  mockScores = [];
  mockVisits = [visit('v-1', '2026-12-10T05:00:00Z'), visit('v-2', '2026-12-14T03:12:00Z')];
  mockAnswers = {
    my_events: ok([]),
    my_home: ok({ area: null, event: null, first_day: false }),
    my_challenges: ok(list([card(), fresh, paid], 80)),
    challenge_detail: ok(null),
    explore_map: ok([]),
    my_challenge_cafes: ok([]),
  };
});
afterEach(() => jest.useRealTimers());

it('knows nothing signed out, and asks the server nothing', async () => {
  mockUser = null;
  expect(await liveSource.season.challenges()).toBeNull();
  expect(await liveSource.season.challenge(ID)).toBeNull();
  expect(await liveSource.home()).toBeNull();
  expect((await counting()).rows).toEqual([]);
  expect(mockRpc).not.toHaveBeenCalled();
});

it('gives an error to the screen, so it shows its error state', async () => {
  mockAnswers = {
    my_challenges: down,
    challenge_detail: down,
    explore_map: down,
    my_challenge_cafes: down,
  };
  await expect(liveSource.season.challenges()).rejects.toEqual(down.error);
  await expect(liveSource.season.challenge(ID)).rejects.toEqual(down.error);
  await expect(counting()).rejects.toEqual(down.error);
  mockAnswers.challenge_detail = ok({ ...card(), steps: [], cafes: [] });
  await expect(liveSource.season.challenge(ID)).rejects.toEqual(down.error);
});

describe('the list (11.3)', () => {
  it('has the season, and no challenges when the team has made none', async () => {
    mockAnswers.my_challenges = ok(list([]));
    expect(await liveSource.season.challenges()).toEqual({
      id: '2026-12',
      month: 'December',
      challenges: [],
      xpEarned: 0,
    });
    expect(mockRpc).toHaveBeenCalledWith('my_challenges', { p_city: 'Lahore' });
  });

  it('keeps the order, progress and XP the server gives', async () => {
    const found = await liveSource.season.challenges();
    expect(found!.xpEarned).toBe(80);
    expect(found!.challenges.map((c) => c.id)).toEqual([ID, 'fresh', 'paid']);
    expect(found!.challenges[0]).toEqual({
      id: ID,
      title: 'Visit cafés in 3 neighbourhoods this month',
      shortTitle: 'Visit cafés in 3 neighbourhoods',
      xp: 150,
      done: 1,
      goal: 3,
      unit: 'neighbourhoods',
      unitOne: 'neighbourhood',
      completedAt: null,
      // Still 31 Dec in Lahore.
      endsAt: '2026-12-31T18:59:00.000Z',
    });
    // The XP that was paid, not what the challenge gives now.
    expect(found!.challenges[2]).toMatchObject({ xp: 80, completedAt: '2026-12-14T03:12:00Z' });
  });
});

describe('one challenge (11.4)', () => {
  const underWay = {
    ...card(),
    steps: [step(1, 'The Grove Coffee', 'Gulberg III', '2026-12-10T07:00:00Z')],
    cafes: [counts('Done', false), ...['Far', 'Near', 'Mid', 'Next'].map((id) => counts(id))],
  };
  const city = [
    cafe('Far', 'Model Town', 31.6),
    cafe('Mid', 'Cantt', 31.53, everyDay(['18:00', '02:00'])),
    cafe('Near', 'DHA', 31.51, everyDay(['08:00', '23:30'])),
    cafe('Next', 'DHA', 31.52, { wed: [['09:00', '17:00']] }),
    cafe('Done', 'Gulberg III', 31.5),
  ];

  it('is null for an id that is not the server kind, or one the server does not know', async () => {
    expect(await liveSource.season.challenge('early-bird')).toBeNull();
    expect(mockRpc).not.toHaveBeenCalled();
    expect(await liveSource.season.challenge(ID)).toBeNull();
  });

  it('shows the steps made, the nearest left and the nearest cafés that count', async () => {
    const here = { lat: 31.5, lon: 74.35 };
    // The first read of a launch asks the phone; later ones only look.
    jest.mocked(phonePosition).mockResolvedValue(here);
    jest.mocked(positionIfAllowed).mockResolvedValue(here);
    mockAnswers.challenge_detail = ok(underWay);
    mockAnswers.explore_map = ok(city);
    const detail = await liveSource.season.challenge(ID);
    expect(detail!.challenge).toMatchObject({ done: 1, goal: 3, completedAt: null });
    expect(detail!.steps).toEqual([
      { label: 'Gulberg III', earned: 'Grove · 10 Dec' },
      { label: 'DHA', earned: null },
      { label: 'Cantt', earned: null },
    ]);
    // One in each of the two neighbourhoods listed: not Next, the second in DHA.
    expect(detail!.cafes.map((c) => c.cafe.id)).toEqual(['Near', 'Mid']);
    expect(detail!.cafes[0]).toMatchObject({
      cafe: { opens: 480, closes: 1410, challenge: true, look: { building: 'kiosk' } },
      walkMinutes: expect.any(Number),
      onMap: true,
    });
    expect(detail!.cafes[0]!.cafe.walkMinutes).toBe(detail!.cafes[0]!.walkMinutes);
    // Closed until 6 pm: it still counts.
    expect(detail!.cafes[1]!.cafe).toMatchObject({ opens: 1080, closes: 1560 });
  });

  it('lists by name with location off and no ranks, as many as are left', async () => {
    jest.mocked(positionIfAllowed).mockResolvedValue(null);
    jest.mocked(phonePosition).mockResolvedValue(null);
    mockAnswers.challenge_detail = ok({ ...underWay, kind: 'new_cafes', goal: 3 });
    mockAnswers.explore_map = ok(city);
    const detail = await liveSource.season.challenge(ID);
    expect(detail!.cafes.map((c) => c.cafe.id)).toEqual(['Far', 'Mid']);
    expect(detail!.cafes[0]!.walkMinutes).toBeNull();
    expect(detail!.steps).toEqual([
      { label: 'The Grove Coffee', earned: 'Gulberg III · 10 Dec' },
      { label: 'A café you have not visited', earned: null },
      { label: 'A café you have not visited', earned: null },
    ]);
  });

  it('shows a finished one with the XP paid and no cafés', async () => {
    const at = '2026-12-14T03:12:00Z';
    mockAnswers.challenge_detail = ok({
      ...paid,
      steps: [step(1, 'Grove Coffee', 'DHA', at), step(2, 'Grove Coffee', 'DHA', at)],
      cafes: [],
    });
    const detail = await liveSource.season.challenge(ID);
    expect(detail).toMatchObject({ challenge: { xp: 80, completedAt: at }, cafes: [] });
    expect(detail!.steps).toHaveLength(2);
    expect(detail!.steps[0]!.earned).toBe(`Grove · ${clock(new Date(at))}`);
    expect(mockRpc.mock.calls.filter(([name]) => name === 'challenge_detail')).toHaveLength(1);
    // The cafés are asked for beside it, before it is known to be finished. It does without them.
    mockAnswers.explore_map = down;
    expect(await liveSource.season.challenge(ID)).toMatchObject({ cafes: [] });
  });

  it('is null once it ended unfinished', async () => {
    mockAnswers.challenge_detail = ok({ ...underWay, ends_at: '2026-12-20T19:00:00Z' });
    expect(await liveSource.season.challenge(ID)).toBeNull();
  });
});

describe('Home', () => {
  it('shows the one furthest along, and how many there are', async () => {
    expect(await liveSource.home()).toMatchObject({
      challenge: { id: ID, xp: 150, done: 1, goal: 3, unit: 'neighbourhoods' },
      challengeCount: 3,
      suggestion: null,
    });
  });

  it('offers one to start on the first day and with none under way', async () => {
    const offer = { challenge: null, challengeCount: 0, suggestion: { id: 'fresh', xp: 150 } };
    mockVisits = [visit('v-1', '2026-12-22T05:00:00Z'), visit('v-0', '2026-12-10T05:00:00Z', 'x')];
    expect(await liveSource.home()).toMatchObject(offer);
    mockVisits = [visit('v-1', '2026-12-10T05:00:00Z'), visit('v-2', '2026-12-14T03:12:00Z')];
    mockAnswers.my_challenges = ok(list([fresh, paid]));
    expect(await liveSource.home()).toMatchObject(offer);
  });

  it('leaves the section out with none to start, or when they cannot be read', async () => {
    const none = { challenge: null, challengeCount: 0, suggestion: null };
    mockAnswers.my_challenges = ok(list([paid]));
    expect(await liveSource.home()).toMatchObject(none);
    mockAnswers.my_challenges = down;
    expect(await liveSource.home()).toMatchObject(none);
  });
});

it('lands a challenge the visit finished in its XP, apart from the drinks', () => {
  const { xp } = checkInVisitOf({
    visit: { ...visit('v-9', NOW.toISOString()), drinks: 1, method: 'pass' },
    cafe: {
      id: 'c-1',
      name: 'Grove Coffee',
      area: 'DHA',
      city: 'Lahore',
      brand_id: 'b-1',
      building: 'kiosk',
      paint: 'denim',
    },
    brand: { id: 'b-1', name: 'Grove Coffee', card_slots: 6, reward_text: '1 free drink' },
    card: null,
    ledger: [],
    xp: [
      { season_id: 's', delta: 10, source: 'visit' },
      { season_id: 's', delta: 80, source: 'challenge' },
    ],
    seasonTotal: 140,
  });
  expect(xp).toEqual({
    added: 90,
    fromDrinks: 10,
    fromChallenges: 80,
    seasonTotal: 140,
    ahead: null,
  });
});

describe('the cyan (D107)', () => {
  const HERE = { lat: 31.5, lon: 74.35 };
  // Ten cafés in five neighbourhoods, two in each, c0 the nearest. The best ranked is the furthest.
  const city = Array.from({ length: 10 }, (_, i) => ({
    ...cafe(`c${i}`, `Area ${Math.floor(i / 2)}`, 31.5 + i / 100),
    punches: i === 1 ? 2 : null,
  }));
  const scores = city.map((c, i) => ({
    cafe_id: c.id,
    reviews: 9,
    rating: 4,
    rank_in_area: 1,
    rank_in_city: 10 - i,
  }));
  const ids = city.map((c) => c.id);
  const row = (challenge_id: string, short_title: string, steps_left: number, of = ids) =>
    of.map((cafe_id) => ({ cafe_id, challenge_id, short_title, steps_left }));
  const marked = (cafes: readonly MapCafe[]) => cafes.filter((c) => c.challenge).map((c) => c.id);
  const at = (place: typeof HERE | null) => {
    jest.mocked(phonePosition).mockResolvedValue(place);
    jest.mocked(positionIfAllowed).mockResolvedValue(place);
  };

  beforeEach(() => {
    at(HERE);
    mockScores = scores;
    mockAnswers.explore_map = ok(city);
  });

  it('marks only the nearest still needed where many count; a card stays pink', async () => {
    mockAnswers.my_challenge_cafes = ok(row('fresh', 'New', 3));
    const { cafes } = (await liveSource.explore())!;
    expect(cafes.map(hutTone).slice(0, 5)).toEqual(['cyan', 'pink', 'cyan', 'white', 'white']);
    expect(marked(cafes)).toEqual(['c0', 'c1', 'c2']);
  });

  it('marks one café, the nearest, in each of the nearest neighbourhoods still needed', async () => {
    // Been to Area 0 already: its cafés do not count.
    mockAnswers.my_challenge_cafes = ok(row(ID, 'Areas', 2, ids.slice(2)));
    expect(marked((await liveSource.explore())!.cafes)).toEqual(['c2', 'c4']);
    // Best ranked with location off, neighbourhoods in the same order.
    at(null);
    forgetPositionForTests();
    expect(marked(mapOrder((await liveSource.explore())!))).toEqual(['c9', 'c7']);
  });

  it('takes two challenges apart, each café with the first that needs it', async () => {
    mockAnswers.my_challenge_cafes = ok([
      ...row(ID, 'Areas', 1, ids.slice(2)),
      ...row('fresh', 'New', 3),
    ]);
    const { cafes } = (await liveSource.explore())!;
    expect(cafes.slice(0, 5).map((c) => c.challengeTitle)).toEqual([
      'New',
      'New',
      'Areas',
      undefined,
      undefined,
    ]);
    expect(marked(cafes)).toHaveLength(3);
  });

  it('marks nothing for a finished one, or when the challenges cannot be read', async () => {
    // The server leaves a finished one out; none left to do marks none either.
    mockAnswers.my_challenge_cafes = ok(row('paid', 'Early', 0));
    expect(marked((await liveSource.explore())!.cafes)).toEqual([]);
    mockAnswers.my_challenge_cafes = down;
    const { cafes } = (await liveSource.explore())!;
    expect(cafes).toHaveLength(10);
    expect(marked(cafes)).toEqual([]);
  });

  it('takes the best ranked first with location off, as the map does', async () => {
    at(null);
    mockAnswers.my_challenge_cafes = ok(row('fresh', 'New', 3));
    const explore = (await liveSource.explore())!;
    expect(marked(mapOrder(explore))).toEqual(['c9', 'c8', 'c7']);
    expect(
      mapOrder(explore)
        .slice(0, 3)
        .every((c) => c.challenge),
    ).toBe(true);
    mockAnswers.challenge_detail = ok({
      ...fresh,
      goal: 3,
      steps: [],
      cafes: ids.map((id) => counts(id)),
    });
    const detail = (await liveSource.season.challenge(ID))!;
    expect(detail.cafes.map((c) => c.cafe.id)).toEqual(['c9', 'c8', 'c7']);
  });

  it('agrees on the map, the lists, search, the café page and the challenge', async () => {
    const pageId = ID;
    const placed = city.map((c) => (c.id === 'c2' ? { ...c, id: pageId } : c));
    const all = placed.map((c) => c.id);
    mockAnswers.explore_map = ok(placed);
    mockAnswers.my_challenge_cafes = ok(row('fresh', 'New', 3, all));
    const base = await liveSource.explore();
    const source: DataSource = {
      ...emptySource,
      explore: async () => base && { ...base, cafes: base.cafes.map(unmarked) },
      rankedCafes: async () =>
        ({ area: 'Area 1', position: HERE, cafes: base!.cafes.slice(2, 4).map(unmarked) }) as never,
      searchCafes: async () =>
        ({
          inArea: { area: 'Area 1', cafes: base!.cafes.slice(2, 4).map(unmarked) },
          named: base!.cafes.slice(1, 5).map(unmarked),
        }) as never,
      cafePage: async () => ({ position: HERE, cafe: unmarked(base!.cafes[2]!) }) as never,
    };
    const counting = async () => ({ rows: row('fresh', 'New', 3, all), byArea: new Set<string>() });
    // Each on its own, so none leans on the map having been read first.
    const reads = () => withChallenges(source, counting);
    expect(marked(base!.cafes)).toEqual(['c0', 'c1', pageId]);
    expect(marked((await reads().explore())!.cafes)).toEqual(['c0', 'c1', pageId]);
    // The nearest of the whole city, not of the list.
    expect(marked((await reads().rankedCafes({ kind: 'nearby' }))!.cafes)).toEqual([pageId]);
    const search = (await reads().searchCafes('x'))!;
    expect(marked(search.inArea!.cafes)).toEqual([pageId]);
    expect(marked(search.named)).toEqual(['c1', pageId]);
    expect((await reads().cafePage(pageId))!.cafe.challengeTitle).toBe('New');

    mockAnswers.challenge_detail = ok({
      ...fresh,
      goal: 3,
      steps: [],
      cafes: all.map((id) => counts(id)),
    });
    const detail = (await liveSource.season.challenge(ID))!;
    expect(detail.cafes.map((c) => c.cafe.id)).toEqual(['c0', 'c1', pageId]);

    const failing = withChallenges(source, () => Promise.reject(new Error('down')));
    expect(marked((await failing.explore())!.cafes)).toEqual([]);
    expect(await withChallenges(emptySource, counting).explore()).toBeNull();
  });

  it('lists on the challenge page every café it marks, also when more than three are left', async () => {
    mockAnswers.my_challenge_cafes = ok(row('fresh', 'New', 4));
    mockAnswers.challenge_detail = ok({ ...fresh, steps: [], cafes: ids.map((id) => counts(id)) });
    const detail = (await liveSource.season.challenge(ID))!;
    expect(detail.cafes.map((c) => c.cafe.id)).toEqual(['c0', 'c1', 'c2', 'c3']);
    expect(marked((await liveSource.explore())!.cafes)).toEqual(['c0', 'c1', 'c2', 'c3']);
  });

  it('asks for the kinds itself only when Home has not read them', async () => {
    const kindsAsked = () => mockRpc.mock.calls.filter(([name]) => name === 'my_challenges').length;
    mockAnswers.my_challenge_cafes = ok(row('new-kind', 'Areas', 2));
    mockAnswers.my_challenges = ok(list([card({ id: 'new-kind' })]));
    expect(marked((await liveSource.explore())!.cafes)).toEqual(['c0', 'c2']);
    expect(kindsAsked()).toBe(1);
    await liveSource.explore();
    expect(kindsAsked()).toBe(1);
  });
});
